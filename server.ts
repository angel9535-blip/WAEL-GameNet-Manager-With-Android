import express from 'express';
import http from 'http';
import path from 'path';
import os from 'os';
import fs from 'fs';
import crypto from 'crypto';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';

const require = createRequire(import.meta.url);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const { SyncEngine } = require('./electron/syncEngine.cjs') as {
  SyncEngine: new (dbPath?: string | null) => {
    state: {
      revision: number;
      updatedAt: number;
      stations: unknown[];
      receipts: unknown[];
      customers: unknown[];
      buffetItems: unknown[];
      shopName?: string;
    };
    getSnapshot: () => unknown;
    applyAction: (action: unknown) => {
      applied: boolean;
      duplicate?: boolean;
      error?: string;
      state: { revision: number };
    };
  };
};

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Runtime PIN verification (prefers process.env.LAN_SYNC_PIN; otherwise first-run claim stored hashed in memory)
let claimedPinSalt = '';
let claimedPinHash = '';

function hashPin(pin: string, salt: string): string {
  return crypto.scryptSync(pin, salt, 32).toString('hex');
}

function isPinConfigured(): boolean {
  const envPin = String(process.env.LAN_SYNC_PIN || '').trim();
  return Boolean(envPin || claimedPinHash);
}

function verifyPin(candidate: string): boolean {
  const cleanCandidate = String(candidate || '').trim();
  if (!cleanCandidate) return false;

  const envPin = String(process.env.LAN_SYNC_PIN || '').trim();
  if (envPin) {
    if (cleanCandidate.length !== envPin.length) return false;
    return crypto.timingSafeEqual(Buffer.from(cleanCandidate, 'utf8'), Buffer.from(envPin, 'utf8'));
  }

  if (!claimedPinHash || !claimedPinSalt) return false;
  const candidateHash = hashPin(cleanCandidate, claimedPinSalt);
  return crypto.timingSafeEqual(Buffer.from(candidateHash, 'hex'), Buffer.from(claimedPinHash, 'hex'));
}

interface ConnectedClient {
  id: string;
  name: string;
  ip: string;
  isHost: boolean;
  connectedAt: number;
  ws: WebSocket;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  const syncEngine = new SyncEngine(null);
  const connectedClients = new Map<string, ConnectedClient>();

  const getPresenceList = () =>
    Array.from(connectedClients.values()).map((c) => ({
      id: c.id,
      name: c.name,
      ip: c.ip,
      isHost: c.isHost,
      connectedAt: c.connectedAt,
    }));

  const broadcastJson = (payload: unknown) => {
    const encoded = JSON.stringify(payload);
    for (const client of connectedClients.values()) {
      if (client.ws.readyState === WebSocket.OPEN) {
        try {
          client.ws.send(encoded);
        } catch {
          // Ignore transient send failure
        }
      }
    }
  };

  app.get('/api/lan/info', (_req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.json({
      app: 'wael-gamenet',
      serverName: os.hostname(),
      port: PORT,
      pinConfigured: isPinConfigured(),
      revision: syncEngine.state.revision,
    });
  });

  app.post('/api/lan/setup-pin', (req, res) => {
    if (isPinConfigured()) {
      res.status(409).json({ ok: false, error: 'PIN is already configured' });
      return;
    }
    const rawPin = String(req.body?.pin || '').replace(/[^a-zA-Z0-9]/g, '').slice(0, 16);
    if (rawPin.length < 4) {
      res.status(400).json({ ok: false, error: 'PIN must be at least 4 characters' });
      return;
    }
    claimedPinSalt = crypto.randomBytes(16).toString('hex');
    claimedPinHash = hashPin(rawPin, claimedPinSalt);
    res.json({ ok: true, pinConfigured: true });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true, maxPayload: 5 * 1024 * 1024 });

  server.on('upgrade', (request, socket, head) => {
    try {
      const reqUrl = new URL(request.url || '/', 'http://localhost');
      if (reqUrl.pathname !== '/ws/sync') {
        if (isProduction) {
          socket.destroy();
        }
        return;
      }

      const providedPin = String(reqUrl.searchParams.get('pin') || '').trim();
      if (!verifyPin(providedPin)) {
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

  wss.on('connection', (ws: WebSocket, request: http.IncomingMessage, reqUrl: URL) => {
    const clientId =
      String(reqUrl.searchParams.get('clientId') || '').slice(0, 64) ||
      `cl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const clientName =
      String(reqUrl.searchParams.get('clientName') || 'سیستم کلاینت').trim().slice(0, 64) ||
      'سیستم کلاینت';
    const isHost = reqUrl.searchParams.get('isHost') === '1';
    const rawIp = String(request.socket.remoteAddress || '').replace(/^::ffff:/, '');

    connectedClients.set(clientId, {
      id: clientId,
      name: clientName,
      ip: rawIp || '127.0.0.1',
      isHost,
      connectedAt: Date.now(),
      ws,
    });

    try {
      ws.send(
        JSON.stringify({
          type: 'sync:init',
          serverTime: Date.now(),
          state: syncEngine.getSnapshot(),
          clients: getPresenceList(),
        })
      );
    } catch {
      // Ignore send error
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
            })
          );
          return;
        }

        if (msg.type === 'action:dispatch') {
          const action = msg.action as { id?: string } | undefined;
          const result = syncEngine.applyAction(action);
          ws.send(
            JSON.stringify({
              type: 'action:ack',
              actionId: action?.id || '',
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
            });
          }
        }
      } catch {
        // Ignore malformed messages
      }
    });

    ws.on('close', () => {
      connectedClients.delete(clientId);
      broadcastJson({
        type: 'sync:presence',
        clients: getPresenceList(),
        serverTime: Date.now(),
      });
    });

    ws.on('error', () => {
      connectedClients.delete(clientId);
    });
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
