import { Station, SessionReceipt, CustomerAccount, BuffetItem } from '../types';

export type LanRole = 'standalone' | 'server' | 'client';

export interface ServerLicenseInfo {
  activated: boolean;
  isTrialExpired: boolean;
  daysRemaining: number;
  licensed: boolean;
}

export interface LanClientPresence {
  id: string;
  name: string;
  ip: string;
  isHost: boolean;
  connectedAt: number;
}

export interface DiscoveredLanServer {
  ip: string;
  port: number;
  serverName: string;
}

export interface LanConfig {
  role: LanRole;
  port: number;
  pin: string;
  serverHost: string;
  serverPort: number;
  clientPin: string;
  clientName: string;
  localIps?: string[];
  serverName?: string;
}

export interface LanServerStatus {
  role: LanRole;
  running: boolean;
  port: number;
  pin: string;
  localIps: string[];
  serverName: string;
  connectedClients: LanClientPresence[];
  revision: number;
}

export interface SyncStateSnapshot {
  revision: number;
  updatedAt: number;
  stations: Station[];
  receipts: SessionReceipt[];
  customers: CustomerAccount[];
  buffetItems: BuffetItem[];
  shopName?: string;
}

export type SyncActionType =
  | 'db:seed-if-empty'
  | 'db:restore'
  | 'station:upsert'
  | 'station:delete'
  | 'station:add-buffet'
  | 'station:transfer'
  | 'station:checkout'
  | 'stations:reset-shift'
  | 'buffet:checkout'
  | 'receipt:add'
  | 'receipt:delete'
  | 'receipts:delete-day'
  | 'receipts:prune-old'
  | 'receipts:clear'
  | 'customers:set'
  | 'buffet:set'
  | 'branding:set';

export interface SyncAction {
  id: string;
  type: SyncActionType;
  payload?: Record<string, unknown>;
}

export type LanConnectionState = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'auth_error';

declare global {
  interface Window {
    waelLan?: {
      getConfig: () => Promise<LanConfig>;
      saveConfig: (partial: Partial<LanConfig>) => Promise<{ config: LanConfig; status: LanServerStatus }>;
      regeneratePin: () => Promise<{ pin: string; config: LanConfig; status: LanServerStatus }>;
      getServerStatus: () => Promise<LanServerStatus>;
      discoverServers: () => Promise<DiscoveredLanServer[]>;
    };
    waelBranding?: {
      getShopName: () => Promise<{ shopName: string }>;
      setShopName: (shopName: string) => Promise<{ shopName: string }>;
    };
  }
}

const BROWSER_LAN_CFG_KEY = 'wael_browser_lan_config_v1';
const CLIENT_ID_KEY = 'wael_lan_client_id_v1';
const SHOP_NAME_STORAGE_KEY = 'gamenet_shop_name_v1';

export function isElectronLanSupported(): boolean {
  return Boolean(typeof window !== 'undefined' && window.waelLan);
}

export async function fetchBrandingShopName(): Promise<string> {
  if (typeof window !== 'undefined' && window.waelBranding) {
    try {
      const res = await window.waelBranding.getShopName();
      if (res && typeof res.shopName === 'string' && res.shopName.trim()) {
        try {
          localStorage.setItem(SHOP_NAME_STORAGE_KEY, res.shopName.trim());
        } catch {}
        return res.shopName.trim();
      }
    } catch {
      // Fall back to localStorage
    }
  }
  try {
    return (localStorage.getItem(SHOP_NAME_STORAGE_KEY) || '').trim();
  } catch {
    return '';
  }
}

export async function saveBrandingShopName(shopName: string): Promise<string> {
  const cleaned = String(shopName || '').trim().slice(0, 64);
  try {
    if (cleaned) {
      localStorage.setItem(SHOP_NAME_STORAGE_KEY, cleaned);
    } else {
      localStorage.removeItem(SHOP_NAME_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota errors
  }
  if (typeof window !== 'undefined' && window.waelBranding) {
    try {
      const res = await window.waelBranding.setShopName(cleaned);
      if (res && typeof res.shopName === 'string') {
        return res.shopName;
      }
    } catch {
      // Best effort
    }
  }
  return cleaned;
}

export function getOrCreateClientId(): string {
  try {
    const existing = localStorage.getItem(CLIENT_ID_KEY);
    if (existing) return existing;
    const created = `pc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    localStorage.setItem(CLIENT_ID_KEY, created);
    return created;
  } catch {
    return `pc-${Date.now().toString(36)}`;
  }
}

export function createActionId(): string {
  return `act-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function getDefaultBrowserConfig(): LanConfig {
  const host = typeof window !== 'undefined' ? window.location.hostname : 'localhost';
  const port = typeof window !== 'undefined' && window.location.port ? Number(window.location.port) : 3000;
  return {
    role: 'standalone',
    port: port || 3000,
    pin: '',
    serverHost: host || 'localhost',
    serverPort: port || 4545,
    clientPin: '',
    clientName: 'سیستم صندوق ۲',
    localIps: host ? [host] : [],
    serverName: host || 'Browser Host',
  };
}

export async function fetchLanConfig(): Promise<LanConfig> {
  if (window.waelLan) {
    return window.waelLan.getConfig();
  }
  try {
    const raw = localStorage.getItem(BROWSER_LAN_CFG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return { ...getDefaultBrowserConfig(), ...parsed };
    }
  } catch {
    // Ignore invalid JSON
  }
  return getDefaultBrowserConfig();
}

export async function saveLanConfig(
  partial: Partial<LanConfig>
): Promise<{ config: LanConfig; status: LanServerStatus }> {
  if (window.waelLan) {
    return window.waelLan.saveConfig(partial);
  }

  const current = await fetchLanConfig();
  const next: LanConfig = {
    ...current,
    ...partial,
  };

  if (next.role === 'server' && next.pin) {
    try {
      await fetch('/api/lan/setup-pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: next.pin }),
      });
    } catch {
      // Ignore if already configured or offline
    }
  }

  try {
    localStorage.setItem(BROWSER_LAN_CFG_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }

  return {
    config: next,
    status: {
      role: next.role,
      running: next.role === 'server',
      port: next.port,
      pin: next.pin,
      localIps: next.localIps || [],
      serverName: next.serverName || 'Web Server',
      connectedClients: [],
      revision: 0,
    },
  };
}

export async function regenerateLanPin(): Promise<{ pin: string; config: LanConfig; status: LanServerStatus }> {
  if (window.waelLan) {
    return window.waelLan.regeneratePin();
  }
  const randomPin = String(Math.floor(100000 + Math.random() * 900000));
  const res = await saveLanConfig({ pin: randomPin });
  return { pin: randomPin, ...res };
}

export async function fetchLanServerStatus(): Promise<LanServerStatus | null> {
  if (window.waelLan) {
    return window.waelLan.getServerStatus();
  }
  return null;
}

export async function discoverLanServers(): Promise<DiscoveredLanServer[]> {
  if (window.waelLan) {
    return window.waelLan.discoverServers();
  }
  // Browser fallback: probe current origin
  try {
    const res = await fetch('/api/lan/info');
    if (res.ok) {
      const info = await res.json();
      if (info && info.app === 'wael-gamenet') {
        return [
          {
            ip: window.location.hostname,
            port: Number(info.port || window.location.port || 3000),
            serverName: String(info.serverName || window.location.hostname),
          },
        ];
      }
    }
  } catch {
    // Ignore probe errors
  }
  return [];
}

export async function testLanServerReachable(host: string, port: number): Promise<{
  reachable: boolean;
  serverName?: string;
  serverLicense?: ServerLicenseInfo;
}> {
  const cleanHost = String(host || '').trim();
  if (!cleanHost) return { reachable: false };
  const isSameOrigin =
    typeof window !== 'undefined' &&
    cleanHost === window.location.hostname &&
    Number(port) === Number(window.location.port || (window.location.protocol === 'https:' ? 443 : 80));

  const protocol = isSameOrigin && window.location.protocol === 'https:' ? 'https:' : 'http:';
  const url = `${protocol}//${cleanHost}:${port}/api/lan/info`;
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3000);
    const res = await fetch(url, { signal: controller.signal });
    window.clearTimeout(timer);
    if (!res.ok) return { reachable: false };
    const data = await res.json();
    if (data && data.app === 'wael-gamenet') {
      return {
        reachable: true,
        serverName: String(data.serverName || cleanHost),
        serverLicense: data.serverLicense && typeof data.serverLicense === 'object' ? (data.serverLicense as ServerLicenseInfo) : undefined,
      };
    }
  } catch {
    // Unreachable
  }
  return { reachable: false };
}

export interface LanSyncCallbacks {
  onStatusChange: (status: LanConnectionState) => void;
  onStateSnapshot: (snapshot: SyncStateSnapshot, isInit: boolean) => void;
  onPresenceUpdate: (clients: LanClientPresence[]) => void;
  onClockOffsetChange: (offsetMs: number) => void;
  onServerLicenseChange?: (info: ServerLicenseInfo | null) => void;
}

export class LanSyncClient {
  private ws: WebSocket | null = null;
  private config: LanConfig;
  private callbacks: LanSyncCallbacks;
  private clientId: string;
  private destroyed = false;
  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;
  private pendingActions: SyncAction[] = [];

  constructor(config: LanConfig, callbacks: LanSyncCallbacks) {
    this.config = config;
    this.callbacks = callbacks;
    this.clientId = getOrCreateClientId();
  }

  public start() {
    this.destroyed = false;
    this.connect();
  }

  public stop() {
    this.destroyed = true;
    this.clearTimers();
    if (this.ws) {
      try {
        this.ws.close(1000, 'Stopped');
      } catch {
        // Ignore
      }
      this.ws = null;
    }
    this.callbacks.onServerLicenseChange?.(null);
    this.callbacks.onStatusChange('idle');
  }

  public dispatch(action: SyncAction) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify({ type: 'action:dispatch', action }));
        return;
      } catch {
        // Queue below if send failed
      }
    }
    this.pendingActions.push(action);
    if (this.pendingActions.length > 100) {
      this.pendingActions.shift();
    }
  }

  private clearTimers() {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private buildWsUrl(): string | null {
    if (this.config.role === 'standalone') return null;

    const params = new URLSearchParams({
      clientId: this.clientId,
      clientName: this.config.clientName || (this.config.role === 'server' ? 'سیستم سرور اصلی' : 'سیستم کلاینت'),
    });

    if (this.config.role === 'server') {
      params.set('pin', this.config.pin || '');
      params.set('isHost', '1');
      if (isElectronLanSupported()) {
        return `ws://127.0.0.1:${this.config.port}/ws/sync?${params.toString()}`;
      }
      const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      return `${wsProto}//${window.location.host}/ws/sync?${params.toString()}`;
    }

    // Client mode
    const host = (this.config.serverHost || '').trim();
    if (!host) return null;
    params.set('pin', this.config.clientPin || '');
    const isSamePageHost =
      typeof window !== 'undefined' &&
      host === window.location.hostname &&
      Number(this.config.serverPort) ===
        Number(window.location.port || (window.location.protocol === 'https:' ? 443 : 80));
    const wsProto = isSamePageHost && window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const portSuffix = this.config.serverPort ? `:${this.config.serverPort}` : '';
    return `${wsProto}//${host}${portSuffix}/ws/sync?${params.toString()}`;
  }

  private connect() {
    if (this.destroyed) return;
    const url = this.buildWsUrl();
    if (!url) {
      this.callbacks.onStatusChange('idle');
      return;
    }

    this.clearTimers();
    this.callbacks.onStatusChange(this.ws ? 'reconnecting' : 'connecting');

    let openedAtLeastOnce = false;
    try {
      const socket = new WebSocket(url);
      this.ws = socket;

      socket.onopen = () => {
        if (this.destroyed) {
          socket.close();
          return;
        }
        openedAtLeastOnce = true;
        this.callbacks.onStatusChange('connected');

        // Flush any queued actions accumulated during brief disconnect
        while (this.pendingActions.length > 0 && socket.readyState === WebSocket.OPEN) {
          const next = this.pendingActions.shift();
          if (next) {
            socket.send(JSON.stringify({ type: 'action:dispatch', action: next }));
          }
        }

        // Start 5s heartbeat for clock offset & link health
        this.pingTimer = window.setInterval(() => {
          if (socket.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify({ type: 'sync:ping', clientSentAt: Date.now() }));
          }
        }, 5000);
      };

      socket.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data));
          if (!msg || typeof msg !== 'object') return;

          if (typeof msg.serverTime === 'number') {
            this.callbacks.onClockOffsetChange(msg.serverTime - Date.now());
          }

          if (msg.serverLicense && typeof msg.serverLicense === 'object') {
            this.callbacks.onServerLicenseChange?.(msg.serverLicense as ServerLicenseInfo);
          }

          if (msg.type === 'sync:license') {
            return;
          }

          if (msg.type === 'sync:pong') {
            if (typeof msg.serverTime === 'number' && typeof msg.clientSentAt === 'number') {
              const rtt = Math.max(0, Date.now() - msg.clientSentAt);
              const estimatedServerNow = msg.serverTime + Math.round(rtt / 2);
              this.callbacks.onClockOffsetChange(estimatedServerNow - Date.now());
            }
            return;
          }

          if (msg.type === 'sync:presence' && Array.isArray(msg.clients)) {
            this.callbacks.onPresenceUpdate(msg.clients);
            return;
          }

          if (msg.type === 'sync:init' && msg.state) {
            if (Array.isArray(msg.clients)) {
              this.callbacks.onPresenceUpdate(msg.clients);
            }
            this.callbacks.onStateSnapshot(msg.state as SyncStateSnapshot, true);
            return;
          }

          if (msg.type === 'sync:state' && msg.state) {
            if (Array.isArray(msg.clients)) {
              this.callbacks.onPresenceUpdate(msg.clients);
            }
            this.callbacks.onStateSnapshot(msg.state as SyncStateSnapshot, false);
          }
        } catch {
          // Ignore invalid JSON frames
        }
      };

      socket.onclose = (event) => {
        if (this.destroyed) return;
        this.clearTimers();
        this.callbacks.onServerLicenseChange?.(null);
        // Browser WebSocket closes before open with 1006 when server returns 401 Unauthorized
        if (event.code === 4001 || (!openedAtLeastOnce && this.config.role === 'client' && event.code === 1006)) {
          // Check if server is actually reachable; if reachable, 1006 on handshake was 401 Wrong PIN
          if (event.code === 4001) {
            this.callbacks.onStatusChange('auth_error');
            return;
          }
          testLanServerReachable(this.config.serverHost, this.config.serverPort).then((probe) => {
            if (this.destroyed) return;
            if (probe.reachable) {
              this.callbacks.onStatusChange('auth_error');
            } else {
              this.callbacks.onStatusChange('reconnecting');
              this.scheduleReconnect();
            }
          });
          return;
        }

        this.callbacks.onStatusChange('reconnecting');
        this.scheduleReconnect();
      };

      socket.onerror = () => {
        // Handled by onclose
      };
    } catch {
      this.callbacks.onStatusChange('reconnecting');
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect() {
    if (this.destroyed || this.reconnectTimer !== null) return;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, 2000);
  }
}
