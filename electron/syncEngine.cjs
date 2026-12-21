const fs = require('fs');
const path = require('path');

const RECEIPT_RETENTION_MS = 10 * 24 * 60 * 60 * 1000;

function getReceiptTimestamp(rec) {
  if (!rec || typeof rec !== 'object') return 0;
  return Number(rec.endTime || rec.startTime || 0);
}

function pruneReceiptsOlderThan(receipts, cutoffMs) {
  if (!Array.isArray(receipts)) return [];
  return receipts.filter((rec) => {
    const ts = getReceiptTimestamp(rec);
    if (!ts || ts <= 0) return true;
    return ts >= cutoffMs;
  });
}

function reverseReceiptDebtOnCustomers(customers, target) {
  if (!target || target.paymentMethod !== 'debt' || Number(target.finalAmount || 0) <= 0) {
    return customers;
  }
  return customers.map((c) => {
    const matchById = target.customerId && c.id === target.customerId;
    const matchByName =
      !target.customerId &&
      target.customerName &&
      c.name &&
      c.name.trim().toLowerCase() === target.customerName.trim().toLowerCase();
    if (!matchById && !matchByName) return c;
    const history = Array.isArray(c.history) ? c.history : [];
    let nextHistory = history;
    let delta = Number(target.finalAmount || 0);
    if (target.debtTxId) {
      const foundTx = history.find((h) => h.id === target.debtTxId);
      if (foundTx) {
        delta = Number(foundTx.amount || target.finalAmount || 0);
        nextHistory = history.filter((h) => h.id !== target.debtTxId);
      }
    }
    return {
      ...c,
      balance: Number(c.balance || 0) - delta,
      history: nextHistory,
    };
  });
}

function getStationHourlyRate(station, pads = 1) {
  if (!station) return 0;
  if (pads === 1) return Number(station.rate1 ?? station.rate ?? 0);
  if (pads === 2) return Number(station.rate2 ?? station.rate1 ?? station.rate ?? 0);
  if (pads === 3) return Number(station.rate3 ?? station.rate2 ?? station.rate1 ?? station.rate ?? 0);
  if (pads >= 4) return Number(station.rate4 ?? station.rate3 ?? station.rate2 ?? station.rate1 ?? station.rate ?? 0);
  return Number(station.rate ?? station.rate1 ?? 0);
}

function resetStationToFree(s) {
  return {
    ...s,
    status: 'free',
    startTime: 0,
    realStartTime: 0,
    pausedAt: 0,
    elapsedOnPause: 0,
    customerName: '',
    customerPhone: undefined,
    prepaidAmount: 0,
    targetMinutes: 0,
    controllersCount: 1,
    isExpired: false,
    gamepadRounds: [],
    sessionBuffetOrders: [],
    matchInfo: undefined,
  };
}

class SyncEngine {
  constructor(dbFilePath = null) {
    this.dbFilePath = dbFilePath;
    this.processedActionIds = [];
    this.processedActionSet = new Set();
    this.state = {
      revision: 0,
      updatedAt: Date.now(),
      stations: [],
      receipts: [],
      customers: [],
      buffetItems: [],
      shopName: '',
    };
    this.loadFromDisk();
  }

  loadFromDisk() {
    if (!this.dbFilePath) return;
    try {
      if (fs.existsSync(this.dbFilePath)) {
        const raw = fs.readFileSync(this.dbFilePath, 'utf8');
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          const rawReceipts = Array.isArray(parsed.receipts) ? parsed.receipts : [];
          const cutoff = Date.now() - RECEIPT_RETENTION_MS;
          const prunedReceipts = pruneReceiptsOlderThan(rawReceipts, cutoff);
          this.state = {
            revision: Number(parsed.revision || 0),
            updatedAt: Number(parsed.updatedAt || Date.now()),
            stations: Array.isArray(parsed.stations) ? parsed.stations : [],
            receipts: prunedReceipts,
            customers: Array.isArray(parsed.customers) ? parsed.customers : [],
            buffetItems: Array.isArray(parsed.buffetItems) ? parsed.buffetItems : [],
            shopName: typeof parsed.shopName === 'string' ? parsed.shopName : '',
          };
          if (prunedReceipts.length !== rawReceipts.length) {
            this.persistToDisk();
          }
        }
      }
    } catch {
      // Keep clean default state if file unreadable
    }
  }

  persistToDisk() {
    if (!this.dbFilePath) return;
    try {
      const dir = path.dirname(this.dbFilePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      const tmpPath = `${this.dbFilePath}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(this.state), 'utf8');
      fs.renameSync(tmpPath, this.dbFilePath);
    } catch {
      // Best effort atomic write
    }
  }

  markActionProcessed(actionId) {
    if (!actionId || typeof actionId !== 'string') return;
    if (this.processedActionSet.has(actionId)) return;
    this.processedActionSet.add(actionId);
    this.processedActionIds.push(actionId);
    if (this.processedActionIds.length > 1000) {
      const oldest = this.processedActionIds.shift();
      if (oldest) this.processedActionSet.delete(oldest);
    }
  }

  getSnapshot() {
    return {
      revision: this.state.revision,
      updatedAt: this.state.updatedAt,
      stations: this.state.stations,
      receipts: this.state.receipts,
      customers: this.state.customers,
      buffetItems: this.state.buffetItems,
      shopName: this.state.shopName || '',
    };
  }

  applyAction(action) {
    if (!action || typeof action !== 'object' || typeof action.type !== 'string') {
      return { applied: false, error: 'Invalid action format', state: this.state };
    }

    const actionId = typeof action.id === 'string' ? action.id : '';
    if (actionId && this.processedActionSet.has(actionId)) {
      return { applied: false, duplicate: true, state: this.state };
    }

    const payload = action.payload && typeof action.payload === 'object' ? action.payload : {};
    const now = Date.now();
    let changed = false;

    switch (action.type) {
      case 'db:seed-if-empty': {
        if (this.state.revision === 0 && this.state.stations.length === 0) {
          this.state.stations = Array.isArray(payload.stations) ? payload.stations : [];
          this.state.receipts = Array.isArray(payload.receipts) ? payload.receipts : [];
          this.state.customers = Array.isArray(payload.customers) ? payload.customers : [];
          this.state.buffetItems = Array.isArray(payload.buffetItems) ? payload.buffetItems : [];
          if (typeof payload.shopName === 'string' && payload.shopName.trim()) {
            this.state.shopName = payload.shopName.trim().slice(0, 64);
          }
          changed = true;
        }
        break;
      }

      case 'db:restore': {
        if (Array.isArray(payload.stations)) this.state.stations = payload.stations;
        if (Array.isArray(payload.receipts)) this.state.receipts = payload.receipts;
        if (Array.isArray(payload.customers)) this.state.customers = payload.customers;
        if (Array.isArray(payload.buffetItems)) this.state.buffetItems = payload.buffetItems;
        if (typeof payload.shopName === 'string') {
          this.state.shopName = payload.shopName.trim().slice(0, 64);
        }
        changed = true;
        break;
      }

      case 'station:upsert': {
        const st = payload.station;
        if (!st || typeof st !== 'object' || typeof st.id !== 'string') {
          return { applied: false, error: 'Invalid station payload', state: this.state };
        }
        const idx = this.state.stations.findIndex((s) => s.id === st.id);
        if (idx >= 0) {
          this.state.stations = this.state.stations.map((s, i) => (i === idx ? st : s));
        } else {
          this.state.stations = [...this.state.stations, st];
        }
        changed = true;
        break;
      }

      case 'station:delete': {
        const stationId = payload.stationId;
        if (typeof stationId !== 'string') {
          return { applied: false, error: 'Invalid stationId', state: this.state };
        }
        const next = this.state.stations.filter((s) => s.id !== stationId);
        if (next.length !== this.state.stations.length) {
          this.state.stations = next;
          changed = true;
        }
        break;
      }

      case 'station:add-buffet': {
        const { stationId, orders } = payload;
        if (typeof stationId !== 'string' || !Array.isArray(orders)) {
          return { applied: false, error: 'Invalid buffet order payload', state: this.state };
        }
        this.state.stations = this.state.stations.map((s) => {
          if (s.id !== stationId) return s;
          const existing = Array.isArray(s.sessionBuffetOrders) ? s.sessionBuffetOrders : [];
          const existingIds = new Set(existing.map((o) => o.id));
          const uniqueNew = orders.filter((o) => o && o.id && !existingIds.has(o.id));
          if (uniqueNew.length === 0) return s;
          changed = true;
          return {
            ...s,
            sessionBuffetOrders: [...existing, ...uniqueNew],
          };
        });
        break;
      }

      case 'station:transfer': {
        const { sourceId, targetId } = payload;
        if (typeof sourceId !== 'string' || typeof targetId !== 'string' || sourceId === targetId) {
          return { applied: false, error: 'Invalid transfer stations', state: this.state };
        }
        const source = this.state.stations.find((s) => s.id === sourceId);
        const target = this.state.stations.find((s) => s.id === targetId);
        if (!source || !target || source.status === 'free' || target.status !== 'free') {
          return { applied: false, error: 'Transfer precondition failed', state: this.state };
        }

        const sourcePaused = source.status === 'paused';
        const effectivePausedAt = sourcePaused ? (source.pausedAt || now) : 0;
        const effectiveNow = sourcePaused ? effectivePausedAt : now;
        const pads = source.controllersCount || 1;

        const sourceRounds = Array.isArray(source.gamepadRounds)
          ? source.gamepadRounds.map((r) => ({ ...r }))
          : [];
        if (sourceRounds.length > 0) {
          const lastRound = sourceRounds[sourceRounds.length - 1];
          if (!lastRound.endTime) {
            lastRound.endTime = effectiveNow;
            lastRound.durationSec = Math.max(0, Math.floor((effectiveNow - lastRound.startTime) / 1000));
            lastRound.hourlyRate = lastRound.hourlyRate ?? getStationHourlyRate(source, lastRound.pads);
          }
        } else if (source.startTime) {
          sourceRounds.push({
            id: `gr-${source.startTime}`,
            pads,
            startTime: source.startTime,
            endTime: effectiveNow,
            durationSec: Math.max(0, Math.floor((effectiveNow - source.startTime) / 1000)),
            hourlyRate: getStationHourlyRate(source, pads),
          });
        }

        sourceRounds.push({
          id: `gr-${effectiveNow}-tr`,
          pads,
          startTime: effectiveNow,
          hourlyRate: getStationHourlyRate(target, pads),
        });

        this.state.stations = this.state.stations.map((s) => {
          if (s.id === sourceId) {
            return resetStationToFree(s);
          }
          if (s.id === targetId) {
            return {
              ...s,
              status: sourcePaused ? 'paused' : 'busy',
              startTime: source.startTime,
              realStartTime: source.realStartTime || source.startTime,
              pausedAt: sourcePaused ? effectivePausedAt : undefined,
              elapsedOnPause: source.elapsedOnPause || 0,
              customerName: source.customerName,
              customerPhone: source.customerPhone,
              controllersCount: pads,
              mode: source.mode,
              prepaidAmount: source.prepaidAmount,
              targetMinutes: source.targetMinutes,
              isExpired: source.isExpired,
              gamepadRounds: sourceRounds,
              sessionBuffetOrders: Array.isArray(source.sessionBuffetOrders)
                ? [...source.sessionBuffetOrders]
                : [],
              matchInfo: source.matchInfo ? { ...source.matchInfo } : undefined,
            };
          }
          return s;
        });
        changed = true;
        break;
      }

      case 'station:checkout': {
        const { stationId, receipt, customerUpdate } = payload;
        if (typeof stationId !== 'string' || !receipt || typeof receipt.id !== 'string') {
          return { applied: false, error: 'Invalid checkout payload', state: this.state };
        }

        const alreadyExists = this.state.receipts.some((r) => r.id === receipt.id);
        if (!alreadyExists) {
          this.state.receipts = [receipt, ...this.state.receipts];
          changed = true;
        }

        if (
          customerUpdate &&
          typeof customerUpdate.customerId === 'string' &&
          customerUpdate.tx &&
          typeof customerUpdate.tx.id === 'string'
        ) {
          this.state.customers = this.state.customers.map((c) => {
            if (c.id !== customerUpdate.customerId) return c;
            const history = Array.isArray(c.history) ? c.history : [];
            if (history.some((h) => h.id === customerUpdate.tx.id)) return c;
            const delta =
              customerUpdate.tx.type === 'payment'
                ? -Number(customerUpdate.tx.amount || 0)
                : Number(customerUpdate.tx.amount || 0);
            changed = true;
            return {
              ...c,
              balance: Number(c.balance || 0) + delta,
              history: [customerUpdate.tx, ...history],
            };
          });
        }

        const targetStation = this.state.stations.find((s) => s.id === stationId);
        if (targetStation && targetStation.status !== 'free') {
          this.state.stations = this.state.stations.map((s) =>
            s.id === stationId ? resetStationToFree(s) : s
          );
          changed = true;
        }
        break;
      }

      case 'stations:reset-shift': {
        this.state.stations = this.state.stations.map((s) => resetStationToFree(s));
        changed = true;
        break;
      }

      case 'buffet:checkout': {
        const { receipt, customerUpdate } = payload;
        if (!receipt || typeof receipt.id !== 'string') {
          return { applied: false, error: 'Invalid buffet checkout payload', state: this.state };
        }
        if (!this.state.receipts.some((r) => r.id === receipt.id)) {
          this.state.receipts = [receipt, ...this.state.receipts];
          changed = true;
        }
        if (
          customerUpdate &&
          typeof customerUpdate.customerId === 'string' &&
          customerUpdate.tx &&
          typeof customerUpdate.tx.id === 'string'
        ) {
          this.state.customers = this.state.customers.map((c) => {
            if (c.id !== customerUpdate.customerId) return c;
            const history = Array.isArray(c.history) ? c.history : [];
            if (history.some((h) => h.id === customerUpdate.tx.id)) return c;
            const delta =
              customerUpdate.tx.type === 'payment'
                ? -Number(customerUpdate.tx.amount || 0)
                : Number(customerUpdate.tx.amount || 0);
            changed = true;
            return {
              ...c,
              balance: Number(c.balance || 0) + delta,
              history: [customerUpdate.tx, ...history],
            };
          });
        }
        break;
      }

      case 'receipt:add': {
        const rec = payload.receipt;
        if (!rec || typeof rec.id !== 'string') {
          return { applied: false, error: 'Invalid receipt payload', state: this.state };
        }
        if (!this.state.receipts.some((r) => r.id === rec.id)) {
          this.state.receipts = [rec, ...this.state.receipts];
          changed = true;
        }
        break;
      }

      case 'receipt:delete': {
        const receiptId = payload.receiptId;
        const revertCustomerDebt = Boolean(payload.revertCustomerDebt);
        if (typeof receiptId !== 'string') {
          return { applied: false, error: 'Invalid receiptId', state: this.state };
        }
        const target = this.state.receipts.find((r) => r.id === receiptId);
        if (!target) break;
        this.state.receipts = this.state.receipts.filter((r) => r.id !== receiptId);
        if (revertCustomerDebt) {
          this.state.customers = reverseReceiptDebtOnCustomers(this.state.customers, target);
        }
        changed = true;
        break;
      }

      case 'receipts:delete-day': {
        const receiptIds = Array.isArray(payload.receiptIds) ? payload.receiptIds : [];
        const revertCustomerDebt = Boolean(payload.revertCustomerDebt);
        if (receiptIds.length === 0) break;
        const idSet = new Set(receiptIds.filter((id) => typeof id === 'string'));
        const targets = this.state.receipts.filter((r) => idSet.has(r.id));
        if (targets.length === 0) break;
        this.state.receipts = this.state.receipts.filter((r) => !idSet.has(r.id));
        if (revertCustomerDebt) {
          let nextCustomers = this.state.customers;
          for (const target of targets) {
            nextCustomers = reverseReceiptDebtOnCustomers(nextCustomers, target);
          }
          this.state.customers = nextCustomers;
        }
        changed = true;
        break;
      }

      case 'receipts:prune-old': {
        const cutoff =
          typeof payload.cutoffTime === 'number'
            ? payload.cutoffTime
            : now - RECEIPT_RETENTION_MS;
        const nextReceipts = pruneReceiptsOlderThan(this.state.receipts, cutoff);
        if (nextReceipts.length !== this.state.receipts.length) {
          this.state.receipts = nextReceipts;
          changed = true;
        }
        break;
      }

      case 'receipts:clear': {
        if (this.state.receipts.length > 0) {
          this.state.receipts = [];
          changed = true;
        }
        break;
      }

      case 'branding:set': {
        const nextName =
          typeof payload.shopName === 'string' ? payload.shopName.trim().slice(0, 64) : '';
        if (nextName && nextName !== this.state.shopName) {
          this.state.shopName = nextName;
          changed = true;
        }
        break;
      }

      case 'customers:set': {
        if (!Array.isArray(payload.customers)) {
          return { applied: false, error: 'Invalid customers array', state: this.state };
        }
        this.state.customers = payload.customers;
        changed = true;
        break;
      }

      case 'buffet:set': {
        if (!Array.isArray(payload.buffetItems)) {
          return { applied: false, error: 'Invalid buffetItems array', state: this.state };
        }
        this.state.buffetItems = payload.buffetItems;
        changed = true;
        break;
      }

      default:
        return { applied: false, error: `Unknown action: ${action.type}`, state: this.state };
    }

    if (changed) {
      this.state.revision += 1;
      this.state.updatedAt = now;
      this.markActionProcessed(actionId);
      this.persistToDisk();
    } else if (actionId) {
      this.markActionProcessed(actionId);
    }

    return { applied: changed, state: this.state };
  }
}

module.exports = {
  SyncEngine,
  getStationHourlyRate,
  resetStationToFree,
};
