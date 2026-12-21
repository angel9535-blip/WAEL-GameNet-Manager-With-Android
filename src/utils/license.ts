export interface LicenseStatus {
  deviceId: string;
  activated: boolean;
  activatedAt: number | null;
  trialStartMs: number;
  trialEndMs: number;
  daysTotal: number;
  daysRemaining: number;
  isTrialExpired: boolean;
  clockTampered: boolean;
  source: 'electron-native' | 'browser-storage';
}

export interface ActivateResult {
  success: boolean;
  status: LicenseStatus;
}

declare global {
  interface Window {
    waelLicense?: {
      getStatus: () => Promise<LicenseStatus>;
      activate: (key: string) => Promise<ActivateResult>;
    };
  }
}

const TRIAL_DAYS = 7;
const TRIAL_MS = TRIAL_DAYS * 24 * 60 * 60 * 1000;
const CLOCK_TAMPER_TOLERANCE_MS = 60 * 60 * 1000;

const ACTIVATION_SECRET = 'WAEL-GN-2026-ACTIVATION-MASTER-KEY-9841';
const STATE_SIGN_SECRET = 'WAEL-GN-2026-STATE-INTEGRITY-SECRET-7319';

const LS_STATE_KEY = 'wael_sys_license_state_v1';
const LS_DEVICE_KEY = 'wael_sys_device_id_v1';
const IDB_NAME = 'WaelSysLicenseDB';
const IDB_STORE = 'state';

// Pure-JS UTF-8 + SHA-256 + HMAC-SHA256 (identical to Node crypto.createHmac('sha256'))
function utf8Bytes(str: string): Uint8Array {
  return new TextEncoder().encode(str);
}

const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function rotr(x: number, n: number): number {
  return (x >>> n) | (x << (32 - n));
}

function sha256Bytes(data: Uint8Array): Uint8Array {
  const bitLen = data.length * 8;
  const paddedLen = Math.ceil((data.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(data);
  padded[data.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  const out = new Uint8Array(32);
  const outView = new DataView(out.buffer);
  outView.setUint32(0, h0, false);
  outView.setUint32(4, h1, false);
  outView.setUint32(8, h2, false);
  outView.setUint32(12, h3, false);
  outView.setUint32(16, h4, false);
  outView.setUint32(20, h5, false);
  outView.setUint32(24, h6, false);
  outView.setUint32(28, h7, false);
  return out;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hmacSha256Hex(secret: string, message: string): string {
  let keyBytes = utf8Bytes(secret);
  if (keyBytes.length > 64) {
    keyBytes = sha256Bytes(keyBytes);
  }
  const paddedKey = new Uint8Array(64);
  paddedKey.set(keyBytes);

  const oKeyPad = new Uint8Array(64);
  const iKeyPad = new Uint8Array(64);
  for (let i = 0; i < 64; i++) {
    oKeyPad[i] = paddedKey[i] ^ 0x5c;
    iKeyPad[i] = paddedKey[i] ^ 0x36;
  }

  const msgBytes = utf8Bytes(message);
  const inner = new Uint8Array(64 + msgBytes.length);
  inner.set(iKeyPad);
  inner.set(msgBytes, 64);
  const innerHash = sha256Bytes(inner);

  const outer = new Uint8Array(64 + 32);
  outer.set(oKeyPad);
  outer.set(innerHash, 64);
  return bytesToHex(sha256Bytes(outer));
}

function normalizeKey(input: string): string {
  const clean = String(input || '')
    .toUpperCase()
    .replace(/[^A-F0-9]/g, '');
  if (clean.length !== 16) return '';
  return `${clean.slice(0, 4)}-${clean.slice(4, 8)}-${clean.slice(8, 12)}-${clean.slice(12, 16)}`;
}

function computeExpectedActivationKey(deviceId: string): string {
  const normalizedId = String(deviceId || '').trim().toUpperCase();
  const digest = hmacSha256Hex(ACTIVATION_SECRET, normalizedId).toUpperCase();
  return `${digest.slice(0, 4)}-${digest.slice(4, 8)}-${digest.slice(8, 12)}-${digest.slice(12, 16)}`;
}

interface StoredStatePayload {
  trialStartMs: number;
  lastSeenMs: number;
  activated: boolean;
  activatedAt: number;
  licenseKey: string;
}

function signState(payload: StoredStatePayload, deviceId: string): string {
  const canonical = `${deviceId}|${payload.trialStartMs}|${payload.lastSeenMs}|${payload.activated ? 1 : 0}|${payload.activatedAt || 0}|${payload.licenseKey || ''}`;
  return hmacSha256Hex(STATE_SIGN_SECRET, canonical);
}

function encodeSignedState(payload: StoredStatePayload, deviceId: string): string {
  const full = {
    v: 1,
    d: deviceId,
    ts: payload.trialStartMs,
    ls: payload.lastSeenMs,
    act: payload.activated ? 1 : 0,
    aa: payload.activatedAt || 0,
    lk: payload.licenseKey || '',
    sig: signState(payload, deviceId),
  };
  return btoa(unescape(encodeURIComponent(JSON.stringify(full))));
}

function decodeSignedState(encoded: string | null, expectedDeviceId: string): StoredStatePayload | null {
  if (!encoded || typeof encoded !== 'string') return null;
  try {
    const raw = decodeURIComponent(escape(atob(encoded.trim())));
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.v !== 1 || parsed.d !== expectedDeviceId) return null;
    const payload: StoredStatePayload = {
      trialStartMs: Number(parsed.ts),
      lastSeenMs: Number(parsed.ls),
      activated: Boolean(parsed.act),
      activatedAt: Number(parsed.aa || 0),
      licenseKey: String(parsed.lk || ''),
    };
    if (!Number.isFinite(payload.trialStartMs) || !Number.isFinite(payload.lastSeenMs)) {
      return null;
    }
    const expectedSig = signState(payload, expectedDeviceId);
    if (parsed.sig !== expectedSig) return null;
    if (payload.activated) {
      if (normalizeKey(payload.licenseKey) !== computeExpectedActivationKey(expectedDeviceId)) {
        return null;
      }
    }
    return payload;
  } catch {
    return null;
  }
}

function openLicenseDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null);
      return;
    }
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGet(key: string): Promise<string | null> {
  const db = await openLicenseDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(key);
      req.onsuccess = () => resolve(typeof req.result === 'string' ? req.result : null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbSet(key: string, val: string): Promise<void> {
  const db = await openLicenseDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put(val, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function getBrowserDeviceId(): Promise<string> {
  const lsId = localStorage.getItem(LS_DEVICE_KEY);
  const idbId = await idbGet(LS_DEVICE_KEY);
  const existing = lsId || idbId;
  if (existing && existing.startsWith('WAEL-')) {
    if (!lsId) localStorage.setItem(LS_DEVICE_KEY, existing);
    if (!idbId) await idbSet(LS_DEVICE_KEY, existing);
    return existing;
  }
  const seed = `${navigator.userAgent}|${navigator.language}|${screen.width}x${screen.height}|${Date.now()}|${Math.random()}`;
  const hash = bytesToHex(sha256Bytes(utf8Bytes(seed))).toUpperCase();
  const newId = `WAEL-${hash.slice(0, 4)}-${hash.slice(4, 8)}-${hash.slice(8, 12)}`;
  localStorage.setItem(LS_DEVICE_KEY, newId);
  await idbSet(LS_DEVICE_KEY, newId);
  return newId;
}

function buildBrowserStatus(
  state: StoredStatePayload,
  deviceId: string,
  now: number,
  wasClockRolledBack = false
): LicenseStatus {
  const clockTampered = wasClockRolledBack || now + CLOCK_TAMPER_TOLERANCE_MS < state.lastSeenMs;
  const effectiveNow = Math.max(now, state.lastSeenMs);
  const elapsedMs = Math.max(0, effectiveNow - state.trialStartMs);
  const remainingMs = Math.max(0, TRIAL_MS - elapsedMs);
  const daysRemaining = state.activated ? 0 : Math.ceil(remainingMs / (24 * 60 * 60 * 1000));
  const isTrialExpired = !state.activated && elapsedMs >= TRIAL_MS;

  return {
    deviceId,
    activated: state.activated,
    activatedAt: state.activatedAt || null,
    trialStartMs: state.trialStartMs,
    trialEndMs: state.trialStartMs + TRIAL_MS,
    daysTotal: TRIAL_DAYS,
    daysRemaining,
    isTrialExpired,
    clockTampered,
    source: 'browser-storage',
  };
}

export async function fetchLicenseStatus(): Promise<LicenseStatus> {
  if (window.waelLicense) {
    return window.waelLicense.getStatus();
  }

  const deviceId = await getBrowserDeviceId();
  const now = Date.now();

  const lsState = decodeSignedState(localStorage.getItem(LS_STATE_KEY), deviceId);
  const idbState = decodeSignedState(await idbGet(LS_STATE_KEY), deviceId);
  const existing = [lsState, idbState].filter((s): s is StoredStatePayload => s !== null);

  let merged: StoredStatePayload;
  let wasClockRolledBack = false;
  if (existing.length > 0) {
    const earliestTrialStart = Math.min(...existing.map((s) => s.trialStartMs));
    const prevMaxLastSeen = Math.max(...existing.map((s) => s.lastSeenMs));
    wasClockRolledBack = now + CLOCK_TAMPER_TOLERANCE_MS < prevMaxLastSeen;
    const latestLastSeen = Math.max(prevMaxLastSeen, now);
    const activatedEntry = existing.find((s) => s.activated);
    merged = {
      trialStartMs: earliestTrialStart,
      lastSeenMs: latestLastSeen,
      activated: Boolean(activatedEntry),
      activatedAt: activatedEntry ? activatedEntry.activatedAt : 0,
      licenseKey: activatedEntry ? activatedEntry.licenseKey : '',
    };
  } else {
    merged = {
      trialStartMs: now,
      lastSeenMs: now,
      activated: false,
      activatedAt: 0,
      licenseKey: '',
    };
  }

  const encoded = encodeSignedState(merged, deviceId);
  localStorage.setItem(LS_STATE_KEY, encoded);
  await idbSet(LS_STATE_KEY, encoded);

  return buildBrowserStatus(merged, deviceId, now, wasClockRolledBack);
}

export async function submitLicenseActivation(key: string): Promise<ActivateResult> {
  if (window.waelLicense) {
    return window.waelLicense.activate(key);
  }

  const deviceId = await getBrowserDeviceId();
  const normalized = normalizeKey(key);
  const expected = computeExpectedActivationKey(deviceId);

  if (!normalized || normalized !== expected) {
    return {
      success: false,
      status: await fetchLicenseStatus(),
    };
  }

  const now = Date.now();
  const lsState = decodeSignedState(localStorage.getItem(LS_STATE_KEY), deviceId);
  const idbState = decodeSignedState(await idbGet(LS_STATE_KEY), deviceId);
  const existing = [lsState, idbState].filter((s): s is StoredStatePayload => s !== null);

  const earliestTrialStart =
    existing.length > 0 ? Math.min(...existing.map((s) => s.trialStartMs)) : now;
  const latestLastSeen =
    existing.length > 0 ? Math.max(...existing.map((s) => s.lastSeenMs), now) : now;

  const activatedState: StoredStatePayload = {
    trialStartMs: earliestTrialStart,
    lastSeenMs: latestLastSeen,
    activated: true,
    activatedAt: now,
    licenseKey: normalized,
  };

  const encoded = encodeSignedState(activatedState, deviceId);
  localStorage.setItem(LS_STATE_KEY, encoded);
  await idbSet(LS_STATE_KEY, encoded);

  return {
    success: true,
    status: buildBrowserStatus(activatedState, deviceId, now),
  };
}
