const { app } = require('electron');
const http = require('http');
const dgram = require('dgram');
const os = require('os');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const { WebSocketServer, WebSocket } = require('ws');
const { SyncEngine } = require('./syncEngine.cjs');
const { getLicenseStatus } = require('./licensing.cjs');

let cachedLicenseInfo = null;
let cachedLicenseAt = 0;
const LICENSE_CACHE_MS = 30 * 1000;

function getServerLicenseSummary(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && cachedLicenseInfo && now - cachedLicenseAt < LICENSE_CACHE_MS) {
    return cachedLicenseInfo;
  }
  try {
    const st = getLicenseStatus();
    cachedLicenseInfo = {
      activated: Boolean(st.activated),
      isTrialExpired: Boolean(st.isTrialExpired),
      daysRemaining: Number(st.daysRemaining || 0),
      licensed: Boolean(st.activated),
    };
  } catch {
    cachedLicenseInfo = {
      activated: false,
      isTrialExpired: false,
      daysRemaining: 0,
      licensed: false,
    };
  }
  cachedLicenseAt = now;
  return cachedLicenseInfo;
}

function broadcastLicenseStatus() {
  const serverLicense = getServerLicenseSummary(true);
  broadcastJson({
    type: 'sync:license',
    serverTime: Date.now(),
    serverLicense,
  });
  return serverLicense;
}

const DISCOVERY_PORT = 4546;
const DISCOVERY_MAGIC = 'WAEL_GAMENET_DISCOVER_V1';
const DEFAULT_PORT = 4545;

let httpServer = null;
let wss = null;
let udpServer = null;
let syncEngine = null;
const connectedClients = new Map();
let isRunning = false;

function getConfigPath() {
  return path.join(app.getPath('userData'), 'lan-config.json');
}

function getDbPath() {
  return path.join(app.getPath('userData'), 'gamenet-shared-db.json');
}

function generateRandomPin() {
  return String(crypto.randomInt(100000, 1000000));
}

function sanitizePort(port) {
  const n = Number(port);
  if (!Number.isInteger(n) || n < 1024 || n > 65535) return DEFAULT_PORT;
  return n;
}

function sanitizePin(pin) {
  const cleaned = String(pin || '').replace(/[^a-zA-Z0-9]/g, '').slice(0, 16);
  return cleaned;
}

function getLocalIPv4Addresses() {
  const interfaces = os.networkInterfaces();
  const ips = [];
  for (const name of Object.keys(interfaces)) {
    const list = interfaces[name] || [];
    for (const iface of list) {
      if (iface.family === 'IPv4' && !iface.internal) {
        ips.push(iface.address);
      }
    }
  }
  // Prefer private LAN ranges first (192.168.x.x, 10.x.x.x, 172.16-31.x.x)
  return ips.sort((a, b) => {
    const score = (ip) => (ip.startsWith('192.168.') ? 0 : ip.startsWith('10.') ? 1 : 2);
    return score(a) - score(b);
  });
}

function getBroadcastAddresses() {
  const interfaces = os.networkInterfaces();
  const broadcasts = new Set(['255.255.255.255']);
  for (const name of Object.keys(interfaces)) {
    const list = interfaces[name] || [];
    for (const iface of list) {
      if (iface.family === 'IPv4' && !iface.internal && iface.netmask) {
        try {
          const ipParts = iface.address.split('.').map(Number);
          const maskParts = iface.netmask.split('.').map(Number);
          if (ipParts.length === 4 && maskParts.length === 4) {
            const bcast = ipParts.map((part, i) => (part | (~maskParts[i] & 255))).join('.');
            broadcasts.add(bcast);
          }
        } catch {
          // Ignore malformed netmask
        }
      }
    }
  }
  return Array.from(broadcasts);
}

function loadLanConfig() {
  const defaultConfig = {
    role: 'standalone',
    port: DEFAULT_PORT,
    pin: generateRandomPin(),
    serverHost: '',
    serverPort: DEFAULT_PORT,
    clientPin: '',
    clientName: os.hostname() || 'سیستم مدیریت',
  };

  try {
    const configPath = getConfigPath();
    if (fs.existsSync(configPath)) {
      const raw = fs.readFileSync(configPath, 'utf8');
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        const merged = {
          role: parsed.role === 'server' || parsed.role === 'client' ? parsed.role : 'standalone',
          port: sanitizePort(parsed.port),
          pin: sanitizePin(parsed.pin) || defaultConfig.pin,
          serverHost: typeof parsed.serverHost === 'string' ? parsed.serverHost.trim().slice(0, 128) : '',
          serverPort: sanitizePort(parsed.serverPort),
          clientPin: sanitizePin(parsed.clientPin),
          clientName: typeof parsed.clientName === 'string' && parsed.clientName.trim()
            ? parsed.clientName.trim().slice(0, 64)
            : defaultConfig.clientName,
        };
        if (!parsed.pin) {
          saveLanConfigRaw(merged);
        }
        return merged;
      }
    }
  } catch {
    // Fall back to default
  }

  saveLanConfigRaw(defaultConfig);
  return defaultConfig;
}

function saveLanConfigRaw(config) {
  try {
    const configPath = getConfigPath();
    const dir = path.dirname(configPath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const tmp = `${configPath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(config, null, 2), 'utf8');
    fs.renameSync(tmp, configPath);
  } catch {
    // Best effort
  }
}

function safeComparePins(a, b) {
  const strA = String(a || '');
  const strB = String(b || '');
  if (!strA || !strB || strA.length !== strB.length) return false;
  return crypto.timingSafeEqual(Buffer.from(strA, 'utf8'), Buffer.from(strB, 'utf8'));
}

function getPresenceList() {
  return Array.from(connectedClients.values()).map((c) => ({
    id: c.id,
    name: c.name,
    ip: c.ip,
    isHost: c.isHost,
    connectedAt: c.connectedAt,
  }));
}

function broadcastJson(payload, excludeClientId = null) {
  const encoded = JSON.stringify(payload);
  for (const [id, client] of connectedClients.entries()) {
    if (excludeClientId && id === excludeClientId) continue;
    if (client.ws.readyState === WebSocket.OPEN) {
      try {
        client.ws.send(encoded);
      } catch {
        // Ignore transient write error
      }
    }
  }
}

function startLanServer() {
  const config = loadLanConfig();
  if (config.role !== 'server') {
    return Promise.resolve(getServerStatus());
  }
  if (isRunning) {
    return Promise.resolve(getServerStatus());
  }

  return new Promise((resolve) => {
    syncEngine = new SyncEngine(getDbPath());
    const expressApp = express();
    const distPath = path.join(__dirname, '../dist');

    expressApp.get('/api/lan/info', (_req, res) => {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.json({
        app: 'wael-gamenet',
        serverName: os.hostname(),
        port: config.port,
        pinRequired: true,
        revision: syncEngine ? syncEngine.state.revision : 0,
        serverLicense: getServerLicenseSummary(),
      });
    });

    if (fs.existsSync(distPath)) {
      expressApp.use(express.static(distPath));
      expressApp.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }

    httpServer = http.createServer(expressApp);
    wss = new WebSocketServer({ noServer: true, maxPayload: 5 * 1024 * 1024 });

    httpServer.on('upgrade', (request, socket, head) => {
      try {
        const reqUrl = new URL(request.url || '/', 'http://localhost');
        if (reqUrl.pathname !== '/ws/sync') {
          socket.destroy();
          return;
        }
        const providedPin = sanitizePin(reqUrl.searchParams.get('pin') || '');
        const currentCfg = loadLanConfig();
        if (!safeComparePins(providedPin, currentCfg.pin)) {
          socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
          socket.destroy();
          return;
        }

        wss.handleUpgrade(request, socket, head, (ws) => {
          wss.emit('connection', ws, request, reqUrl);
        });
      } catch {
        socket.destroy();
      }
    });

    wss.on('connection', (ws, request, reqUrl) => {
      const clientId =
        String(reqUrl.searchParams.get('clientId') || '').slice(0, 64) ||
        `cl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const clientName =
        String(reqUrl.searchParams.get('clientName') || 'سیستم کلاینت').trim().slice(0, 64) || 'سیستم کلاینت';
      const isHost = reqUrl.searchParams.get('isHost') === '1';
      const rawIp = String(request.socket.remoteAddress || '').replace(/^::ffff:/, '');

      const clientRecord = {
        id: clientId,
        name: clientName,
        ip: rawIp || '127.0.0.1',
        isHost,
        connectedAt: Date.now(),
        ws,
      };
      connectedClients.set(clientId, clientRecord);

      try {
        ws.send(
          JSON.stringify({
            type: 'sync:init',
            serverTime: Date.now(),
            state: syncEngine.getSnapshot(),
            clients: getPresenceList(),
            serverLicense: getServerLicenseSummary(),
          })
        );
      } catch {
        // Ignore send failure
      }

      broadcastJson({
        type: 'sync:presence',
        clients: getPresenceList(),
        serverTime: Date.now(),
      });

      ws.on('message', (data) => {
        try {
          const msg = JSON.parse(String(data));
          if (!msg || typeof msg !== 'object') return;

          if (msg.type === 'sync:ping') {
            ws.send(
              JSON.stringify({
                type: 'sync:pong',
                clientSentAt: Number(msg.clientSentAt || 0),
                serverTime: Date.now(),
                revision: syncEngine.state.revision,
                serverLicense: getServerLicenseSummary(),
              })
            );
            return;
          }

          if (msg.type === 'sync:request-full') {
            ws.send(
              JSON.stringify({
                type: 'sync:state',
                serverTime: Date.now(),
                state: syncEngine.getSnapshot(),
                clients: getPresenceList(),
                serverLicense: getServerLicenseSummary(),
              })
            );
            return;
          }

          if (msg.type === 'action:dispatch') {
            const action = msg.action;
            const licenseInfo = getServerLicenseSummary();
            if (!isHost && !licenseInfo.licensed) {
              ws.send(
                JSON.stringify({
                  type: 'action:ack',
                  actionId: action && action.id ? action.id : '',
                  applied: false,
                  duplicate: false,
                  error: 'server_not_activated',
                  revision: syncEngine.state.revision,
                  serverTime: Date.now(),
                  serverLicense: licenseInfo,
                })
              );
              return;
            }
            const result = syncEngine.applyAction(action);
            ws.send(
              JSON.stringify({
                type: 'action:ack',
                actionId: action && action.id ? action.id : '',
                applied: result.applied,
                duplicate: Boolean(result.duplicate),
                error: result.error || null,
                revision: result.state.revision,
                serverTime: Date.now(),
              })
            );

            if (result.applied) {
              broadcastJson({
                type: 'sync:state',
                serverTime: Date.now(),
                state: syncEngine.getSnapshot(),
                sourceClientId: clientId,
                serverLicense: getServerLicenseSummary(),
              });
            }
          }
        } catch {
          // Ignore malformed WS messages
        }
      });

      ws.on('close', () => {
        const current = connectedClients.get(clientId);
        if (current && current.ws === ws) {
          connectedClients.delete(clientId);
          broadcastJson({
            type: 'sync:presence',
            clients: getPresenceList(),
            serverTime: Date.now(),
          });
        }
      });

      ws.on('error', () => {
        const current = connectedClients.get(clientId);
        if (current && current.ws === ws) {
          connectedClients.delete(clientId);
        }
      });
    });

    httpServer.on('error', () => {
      isRunning = false;
      resolve(getServerStatus());
    });

    httpServer.listen(config.port, '0.0.0.0', () => {
      isRunning = true;
      startUdpDiscoveryResponder(config.port);
      resolve(getServerStatus());
    });
  });
}

function startUdpDiscoveryResponder(tcpPort) {
  stopUdpDiscoveryResponder();
  try {
    udpServer = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    udpServer.on('message', (msg, rinfo) => {
      if (String(msg).trim() === DISCOVERY_MAGIC) {
        const reply = JSON.stringify({
          app: 'wael-gamenet',
          serverName: os.hostname(),
          port: tcpPort,
        });
        udpServer.send(reply, rinfo.port, rinfo.address, () => {});
      }
    });
    udpServer.on('error', () => {
      // Best effort discovery responder
    });
    udpServer.bind(DISCOVERY_PORT, '0.0.0.0');
  } catch {
    // Ignore UDP bind errors
  }
}

function stopUdpDiscoveryResponder() {
  if (udpServer) {
    try {
      udpServer.close();
    } catch {
      // Ignore
    }
    udpServer = null;
  }
}

function stopLanServer() {
  stopUdpDiscoveryResponder();
  for (const client of connectedClients.values()) {
    try {
      client.ws.close(1001, 'Server stopped');
    } catch {
      // Ignore
    }
  }
  connectedClients.clear();

  if (wss) {
    try {
      wss.close();
    } catch {
      // Ignore
    }
    wss = null;
  }

  return new Promise((resolve) => {
    if (httpServer) {
      try {
        httpServer.close(() => {
          httpServer = null;
          isRunning = false;
          resolve(true);
        });
      } catch {
        httpServer = null;
        isRunning = false;
        resolve(true);
      }
    } else {
      isRunning = false;
      resolve(true);
    }
  });
}

function getServerStatus() {
  const cfg = loadLanConfig();
  return {
    role: cfg.role,
    running: isRunning,
    port: cfg.port,
    pin: cfg.pin,
    localIps: getLocalIPv4Addresses(),
    serverName: os.hostname(),
    connectedClients: getPresenceList(),
    revision: syncEngine ? syncEngine.state.revision : 0,
  };
}

async function saveLanConfig(partial) {
  const current = loadLanConfig();
  const next = {
    role:
      partial.role === 'server' || partial.role === 'client' || partial.role === 'standalone'
        ? partial.role
        : current.role,
    port: partial.port !== undefined ? sanitizePort(partial.port) : current.port,
    pin: partial.pin !== undefined ? sanitizePin(partial.pin) || current.pin : current.pin,
    serverHost:
      typeof partial.serverHost === 'string'
        ? partial.serverHost.trim().slice(0, 128)
        : current.serverHost,
    serverPort: partial.serverPort !== undefined ? sanitizePort(partial.serverPort) : current.serverPort,
    clientPin:
      partial.clientPin !== undefined ? sanitizePin(partial.clientPin) : current.clientPin,
    clientName:
      typeof partial.clientName === 'string' && partial.clientName.trim()
        ? partial.clientName.trim().slice(0, 64)
        : current.clientName,
  };

  saveLanConfigRaw(next);

  const needsServerRestart =
    next.role === 'server' && (current.role !== 'server' || current.port !== next.port || !isRunning);

  if (next.role !== 'server' && isRunning) {
    await stopLanServer();
  } else if (needsServerRestart) {
    if (isRunning) await stopLanServer();
    await startLanServer();
  } else if (isRunning && next.pin !== current.pin) {
    for (const [id, client] of connectedClients.entries()) {
      if (!client.isHost) {
        try {
          client.ws.close(4001, 'PIN changed');
        } catch {
          // Ignore
        }
        connectedClients.delete(id);
      }
    }
  }

  return {
    config: {
      ...next,
      localIps: getLocalIPv4Addresses(),
      serverName: os.hostname(),
    },
    status: getServerStatus(),
  };
}

function regeneratePin() {
  const current = loadLanConfig();
  const nextPin = generateRandomPin();
  const next = { ...current, pin: nextPin };
  saveLanConfigRaw(next);
  for (const [id, client] of connectedClients.entries()) {
    if (!client.isHost) {
      try {
        client.ws.close(4001, 'PIN regenerated');
      } catch {
        // Ignore
      }
      connectedClients.delete(id);
    }
  }
  return {
    pin: nextPin,
    config: {
      ...next,
      localIps: getLocalIPv4Addresses(),
      serverName: os.hostname(),
    },
    status: getServerStatus(),
  };
}

function discoverLanServers(timeoutMs = 1500) {
  return new Promise((resolve) => {
    const found = new Map();
    let sock;
    try {
      sock = dgram.createSocket('udp4');
    } catch {
      resolve([]);
      return;
    }

    const done = () => {
      try {
        sock.close();
      } catch {
        // Ignore
      }
      resolve(Array.from(found.values()));
    };

    const timer = setTimeout(done, timeoutMs);

    sock.on('message', (msg, rinfo) => {
      try {
        const parsed = JSON.parse(String(msg));
        if (parsed && parsed.app === 'wael-gamenet' && parsed.port) {
          const key = `${rinfo.address}:${parsed.port}`;
          found.set(key, {
            ip: rinfo.address,
            port: Number(parsed.port),
            serverName: String(parsed.serverName || rinfo.address),
          });
        }
      } catch {
        // Ignore malformed UDP responses
      }
    });

    sock.on('error', () => {
      clearTimeout(timer);
      done();
    });

    sock.bind(0, () => {
      try {
        sock.setBroadcast(true);
        const packet = Buffer.from(DISCOVERY_MAGIC);
        for (const bcast of getBroadcastAddresses()) {
          sock.send(packet, DISCOVERY_PORT, bcast, () => {});
        }
      } catch {
        clearTimeout(timer);
        done();
      }
    });
  });
}

module.exports = {
  loadLanConfig,
  saveLanConfig,
  regeneratePin,
  startLanServer,
  stopLanServer,
  getServerStatus,
  discoverLanServers,
  getLocalIPv4Addresses,
  broadcastLicenseStatus,
};
