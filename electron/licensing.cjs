const { app } = require('electron');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const TRIAL_DAYS = 7;
const TRIAL_MS = TRIAL_DAYS * 24 * 60 * 60 * 1000;
const CLOCK_TAMPER_TOLERANCE_MS = 60 * 60 * 1000; // 1 hour tolerance

// Secret used for HMAC-SHA256 activation keys & state signatures
const ACTIVATION_SECRET = 'WAEL-GN-2026-ACTIVATION-MASTER-KEY-9841';
const STATE_SIGN_SECRET = 'WAEL-GN-2026-STATE-INTEGRITY-SECRET-7319';

const REG_PATH = 'HKCU\\Software\\WaelSysCache';
const REG_VALUE_NAME = 'CoreState';

function hmacHex(secret, message) {
  return crypto.createHmac('sha256', secret).update(String(message)).digest('hex');
}

function getWindowsMachineGuid() {
  if (process.platform !== 'win32') return '';
  try {
    const out = execFileSync(
      'reg',
      ['query', 'HKLM\\SOFTWARE\\Microsoft\\Cryptography', '/v', 'MachineGuid'],
      { encoding: 'utf8', windowsHide: true, timeout: 3000 }
    );
    const match = out.match(/MachineGuid\s+REG_SZ\s+([^\r\n]+)/i);
    return match ? match[1].trim() : '';
  } catch {
    return '';
  }
}

function getDeviceId() {
  const machineGuid = getWindowsMachineGuid();
  const cpus = os.cpus();
  const cpuModel = cpus && cpus.length > 0 ? cpus[0].model : 'unknown-cpu';
  const rawFingerprint = [
    process.platform,
    os.arch(),
    machineGuid || os.hostname(),
    cpuModel,
    os.totalmem(),
  ].join('|');

  const hash = crypto.createHash('sha256').update(rawFingerprint).digest('hex').toUpperCase();
  return `WAEL-${hash.slice(0, 4)}-${hash.slice(4, 8)}-${hash.slice(8, 12)}`;
}

function computeExpectedActivationKey(deviceId) {
  const normalizedId = String(deviceId || '').trim().toUpperCase();
  const digest = hmacHex(ACTIVATION_SECRET, normalizedId).toUpperCase();
  return `${digest.slice(0, 4)}-${digest.slice(4, 8)}-${digest.slice(8, 12)}-${digest.slice(12, 16)}`;
}

function normalizeKey(input) {
  const clean = String(input || '')
    .toUpperCase()
    .replace(/[^A-F0-9]/g, '');
  if (clean.length !== 16) return '';
  return `${clean.slice(0, 4)}-${clean.slice(4, 8)}-${clean.slice(8, 12)}-${clean.slice(12, 16)}`;
}

function signState(payload, deviceId) {
  const canonical = `${deviceId}|${payload.trialStartMs}|${payload.lastSeenMs}|${payload.activated ? 1 : 0}|${payload.activatedAt || 0}|${payload.licenseKey || ''}`;
  return hmacHex(STATE_SIGN_SECRET, canonical);
}

function encodeSignedState(payload, deviceId) {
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
  return Buffer.from(JSON.stringify(full), 'utf8').toString('base64');
}

function decodeSignedState(encoded, expectedDeviceId) {
  if (!encoded || typeof encoded !== 'string') return null;
  try {
    const raw = Buffer.from(encoded.trim(), 'base64').toString('utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.v !== 1 || parsed.d !== expectedDeviceId) return null;
    const payload = {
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
    if (
      typeof parsed.sig !== 'string' ||
      parsed.sig.length !== expectedSig.length ||
      !crypto.timingSafeEqual(Buffer.from(parsed.sig), Buffer.from(expectedSig))
    ) {
      return null;
    }
    if (payload.activated) {
      const expectedKey = computeExpectedActivationKey(expectedDeviceId);
      if (normalizeKey(payload.licenseKey) !== expectedKey) {
        return null;
      }
    }
    return payload;
  } catch {
    return null;
  }
}

function getFileAnchorPaths() {
  const paths = [];
  if (process.platform === 'win32') {
    if (process.env.ProgramData) {
      paths.push(path.join(process.env.ProgramData, '.wael-sys-cache', 'core.dat'));
    }
    if (process.env.LOCALAPPDATA) {
      paths.push(path.join(process.env.LOCALAPPDATA, '.wael_sys_state', 'core.dat'));
    }
  }
  paths.push(path.join(os.homedir(), '.wael_gamenet_cache', 'core.dat'));
  try {
    paths.push(path.join(app.getPath('userData'), 'license-state.dat'));
  } catch {
    // Ignore if app not ready
  }
  return Array.from(new Set(paths));
}

function readRegistryAnchor() {
  if (process.platform !== 'win32') return null;
  try {
    const out = execFileSync('reg', ['query', REG_PATH, '/v', REG_VALUE_NAME], {
      encoding: 'utf8',
      windowsHide: true,
      timeout: 3000,
    });
    const match = out.match(new RegExp(`${REG_VALUE_NAME}\\s+REG_SZ\\s+([^\\r\\n]+)`, 'i'));
    return match ? match[1].trim() : null;
  } catch {
    return null;
  }
}

function writeRegistryAnchor(encoded) {
  if (process.platform !== 'win32') return;
  try {
    execFileSync(
      'reg',
      ['add', REG_PATH, '/v', REG_VALUE_NAME, '/t', 'REG_SZ', '/d', encoded, '/f'],
      { encoding: 'utf8', windowsHide: true, timeout: 3000 }
    );
  } catch {
    // Best-effort
  }
}

function readAllAnchors(deviceId) {
  const validStates = [];

  const regEncoded = readRegistryAnchor();
  const regState = decodeSignedState(regEncoded, deviceId);
  if (regState) validStates.push(regState);

  for (const filePath of getFileAnchorPaths()) {
    try {
      if (fs.existsSync(filePath)) {
        const content = fs.readFileSync(filePath, 'utf8');
        const state = decodeSignedState(content, deviceId);
        if (state) validStates.push(state);
      }
    } catch {
      // Ignore unreadable anchor
    }
  }

  return validStates;
}

function writeAllAnchors(payload, deviceId) {
  const encoded = encodeSignedState(payload, deviceId);
  writeRegistryAnchor(encoded);

  for (const filePath of getFileAnchorPaths()) {
    try {
      const dir = path.dirname(filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
        if (process.platform === 'win32') {
          try {
            execFileSync('attrib', ['+h', dir], { windowsHide: true, timeout: 2000 });
          } catch {
            // Ignore attrib failure
          }
        }
      }
      fs.writeFileSync(filePath, encoded, 'utf8');
    } catch {
      // Best-effort per anchor path
    }
  }
}

function buildStatusResponse(state, deviceId, now, wasClockRolledBack = false) {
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
    source: 'electron-native',
  };
}

function getLicenseStatus() {
  const deviceId = getDeviceId();
  const now = Date.now();
  const existing = readAllAnchors(deviceId);

  let merged;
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

  // Always re-write to all anchors so uninstalled/deleted anchors are healed immediately
  writeAllAnchors(merged, deviceId);
  return buildStatusResponse(merged, deviceId, now, wasClockRolledBack);
}

function activateLicense(inputKey) {
  const deviceId = getDeviceId();
  const normalized = normalizeKey(inputKey);
  const expected = computeExpectedActivationKey(deviceId);

  if (
    !normalized ||
    normalized.length !== expected.length ||
    !crypto.timingSafeEqual(Buffer.from(normalized), Buffer.from(expected))
  ) {
    return {
      success: false,
      status: getLicenseStatus(),
    };
  }

  const now = Date.now();
  const existing = readAllAnchors(deviceId);
  const earliestTrialStart =
    existing.length > 0 ? Math.min(...existing.map((s) => s.trialStartMs)) : now;
  const latestLastSeen =
    existing.length > 0 ? Math.max(...existing.map((s) => s.lastSeenMs), now) : now;

  const activatedState = {
    trialStartMs: earliestTrialStart,
    lastSeenMs: latestLastSeen,
    activated: true,
    activatedAt: now,
    licenseKey: normalized,
  };

  writeAllAnchors(activatedState, deviceId);
  return {
    success: true,
    status: buildStatusResponse(activatedState, deviceId, now),
  };
}

module.exports = {
  getLicenseStatus,
  activateLicense,
  getDeviceId,
  computeExpectedActivationKey,
};
