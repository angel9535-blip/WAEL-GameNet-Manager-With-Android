import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Gamepad2, Coffee, Users, BarChart3, Wifi, WifiOff, BellRing, X, Lock } from 'lucide-react';
import {
  BuffetItem,
  CustomerAccount,
  SessionBuffetOrder,
  SessionReceipt,
  Station,
  StationMatchInfo,
} from '../types';
import { DEFAULT_BUFFET_ITEMS, DEFAULT_CUSTOMERS, DEFAULT_STATIONS } from '../utils/defaults';
import { calculateCurrentStationBill, getStationHourlyRate } from '../utils/billing';
import { formatCurrency } from '../utils/formatters';
import {
  createActionId,
  LanClientPresence,
  LanConnectionState,
  LanSyncClient,
  ServerLicenseInfo,
  SyncAction,
} from '../utils/lanSync';
import {
  createReceiptNumber,
  getDayKey,
  getReceiptDayKey,
  pruneReceiptsOlderThan,
  RETENTION_DAYS,
} from './utils/mobileHelpers';
import { MobileStationsTab } from './components/MobileStationsTab';
import {
  EndMatchSheet,
  ExtendPrepaidSheet,
  InvoiceSheet,
  MatchRoundSheet,
  StartSessionSheet,
  StationBuffetSheet,
  TransferSheet,
} from './components/MobileStationSheets';
import { MobileBuffetTab } from './components/MobileBuffetTab';
import { MobileCustomersTab } from './components/MobileCustomersTab';
import { MobileReportsTab } from './components/MobileReportsTab';
import { MobileConnectTab, MobileLanSettings } from './components/MobileConnectTab';
import {
  AlertPermissionState,
  checkAlertPermission,
  checkBatteryOptimizationExempt,
  ensureAlertChannel,
  getLastBackgroundSnapshot,
  MobileAlertPreferences,
  pickDeviceAlertSound,
  playSelectedAlertSound,
  requestAlertPermission,
  requestBatteryOptimizationExemption,
  scheduleTestLockScreenAlert,
  showInstantNotification,
  startNativeBackgroundSync,
  stopNativeBackgroundSync,
  syncPrepaidExpiryNotifications,
} from './utils/mobileAlerts';

type MobileTabId = 'stations' | 'buffet' | 'customers' | 'reports' | 'connect';

const STORAGE_KEYS = {
  stations: 'wael_mobile_stations_v1',
  buffet: 'wael_mobile_buffet_v1',
  customers: 'wael_mobile_customers_v1',
  receipts: 'wael_mobile_receipts_v1',
  lan: 'wael_mobile_lan_cfg_v1',
  alerts: 'wael_mobile_alerts_v1',
  theme: 'wael_mobile_theme_v1',
  lang: 'wael_mobile_lang_v1',
};

const DEFAULT_ALERT_PREFS: MobileAlertPreferences = {
  enabled: true,
  sound: true,
  vibrate: true,
  soundUri: '',
  soundTitle: 'صدای پیش‌فرض گوشی',
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function getDefaultLanSettings(): MobileLanSettings {
  const rawHost = typeof window !== 'undefined' ? window.location.hostname : '';
  const isLocalOrigin = !rawHost || rawHost === 'localhost' || rawHost === '127.0.0.1';
  const rawPort = typeof window !== 'undefined' && window.location.port ? Number(window.location.port) : 4545;
  return {
    enabled: false,
    host: isLocalOrigin ? '' : rawHost,
    port: isLocalOrigin ? 4545 : rawPort || 4545,
    pin: '',
    deviceName: 'موبایل مدیر',
  };
}

export const MobileApp: React.FC = () => {
  const [activeTab, setActiveTab] = useState<MobileTabId>('connect');
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.theme) === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });
  const [lang, setLang] = useState<'fa' | 'en'>(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.lang) === 'en' ? 'en' : 'fa';
    } catch {
      return 'fa';
    }
  });

  const [stations, setStations] = useState<Station[]>(() => readJson(STORAGE_KEYS.stations, DEFAULT_STATIONS));
  const [buffetItems, setBuffetItems] = useState<BuffetItem[]>(() => readJson(STORAGE_KEYS.buffet, DEFAULT_BUFFET_ITEMS));
  const [customers, setCustomers] = useState<CustomerAccount[]>(() => readJson(STORAGE_KEYS.customers, DEFAULT_CUSTOMERS));
  const [receipts, setReceipts] = useState<SessionReceipt[]>(() =>
    pruneReceiptsOlderThan(readJson(STORAGE_KEYS.receipts, []), RETENTION_DAYS)
  );
  const [shopName, setShopName] = useState<string>('');

  // LAN Sync State (client-only)
  const [lanSettings, setLanSettings] = useState<MobileLanSettings>(() => {
    const saved = readJson(STORAGE_KEYS.lan, getDefaultLanSettings());
    const hasHost = Boolean(saved.host && saved.host.trim());
    return hasHost ? { ...saved, enabled: true } : saved;
  });
  const [connectionState, setConnectionState] = useState<LanConnectionState>('idle');
  const [serverLicense, setServerLicense] = useState<ServerLicenseInfo | null>(null);
  const [connectedClients, setConnectedClients] = useState<LanClientPresence[]>([]);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const lanClientRef = useRef<LanSyncClient | null>(null);

  const isServerAuthorized = connectionState === 'connected' && Boolean(serverLicense?.activated);

  useEffect(() => {
    if (!isServerAuthorized && activeTab !== 'connect') {
      setActiveTab('connect');
    }
  }, [isServerAuthorized, activeTab]);

  // Alert & Vibration State
  const [alertPrefs, setAlertPrefs] = useState<MobileAlertPreferences>(() =>
    readJson(STORAGE_KEYS.alerts, DEFAULT_ALERT_PREFS)
  );
  const [alertPermission, setAlertPermission] = useState<AlertPermissionState>('prompt');
  const [batteryExempt, setBatteryExempt] = useState<boolean>(true);
  const [expiryBanner, setExpiryBanner] = useState<string | null>(null);
  const alertedExpiredRef = useRef<Set<string>>(new Set());

  // Live 1s Clock
  const [tick, setTick] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setTick(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const now = tick + clockOffsetMs;

  // Toast
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const notify = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2400);
  }, []);

  // Init alert channel, permission status & battery exemption
  useEffect(() => {
    ensureAlertChannel(alertPrefs).catch(() => {});
    checkAlertPermission().then(setAlertPermission).catch(() => {});
    checkBatteryOptimizationExempt().then(setBatteryExempt).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.alerts, JSON.stringify(alertPrefs));
    } catch {}
  }, [alertPrefs]);

  // Schedule exact Android lock-screen alerts whenever stations/clock/prefs change
  useEffect(() => {
    syncPrepaidExpiryNotifications(stations, now, alertPrefs, lang).catch(() => {});
  }, [stations, alertPrefs, lang, clockOffsetMs, alertPermission]);

  // Detect live prepaid expiry transitions (sound + vibrate + banner)
  useEffect(() => {
    const currentlyExpired = new Set<string>();
    for (const station of stations) {
      if (station.status !== 'busy' || station.mode !== 'prepaid') continue;
      const bill = calculateCurrentStationBill(station, now);
      if (bill.isExpired) {
        const key = `${station.id}:${station.startTime}:${station.prepaidAmount}`;
        currentlyExpired.add(key);
        if (!alertedExpiredRef.current.has(key)) {
          alertedExpiredRef.current.add(key);
          const customerPart = station.customerName ? ` (${station.customerName})` : '';
          const msg =
            lang === 'fa'
              ? `زمان پیش‌پرداخت ${station.name}${customerPart} تمام شد!`
              : `Prepaid time expired for ${station.name}${customerPart}!`;
          setExpiryBanner(msg);
          if (alertPrefs.enabled) {
            showInstantNotification(
              lang === 'fa' ? `پایان زمان ${station.name}` : `${station.name} Expired`,
              msg,
              alertPrefs
            ).catch(() => {});
          }
        }
      }
    }
    // Prune keys that are no longer active/expired
    for (const key of Array.from(alertedExpiredRef.current)) {
      if (!currentlyExpired.has(key)) {
        alertedExpiredRef.current.delete(key);
      }
    }
  }, [stations, now, alertPrefs, lang]);

  // Theme & Lang DOM sync
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
      root.setAttribute('data-theme', 'neon');
    } else {
      root.classList.remove('dark');
      root.setAttribute('data-theme', 'light');
    }
    try {
      localStorage.setItem(STORAGE_KEYS.theme, theme);
    } catch {}
  }, [theme]);

  useEffect(() => {
    const root = document.documentElement;
    root.dir = lang === 'fa' ? 'rtl' : 'ltr';
    root.lang = lang;
    try {
      localStorage.setItem(STORAGE_KEYS.lang, lang);
    } catch {}
  }, [lang]);

  // Persist standalone localStorage data
  useEffect(() => {
    if (lanSettings.enabled && connectionState === 'connected') return;
    try {
      localStorage.setItem(STORAGE_KEYS.stations, JSON.stringify(stations));
      localStorage.setItem(STORAGE_KEYS.buffet, JSON.stringify(buffetItems));
      localStorage.setItem(STORAGE_KEYS.customers, JSON.stringify(customers));
      localStorage.setItem(STORAGE_KEYS.receipts, JSON.stringify(receipts));
    } catch {}
  }, [stations, buffetItems, customers, receipts, lanSettings.enabled, connectionState]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.lan, JSON.stringify(lanSettings));
    } catch {}
  }, [lanSettings]);

  // LAN Sync Client lifecycle
  useEffect(() => {
    if (lanClientRef.current) {
      lanClientRef.current.stop();
      lanClientRef.current = null;
    }

    if (!lanSettings.enabled || !lanSettings.host.trim()) {
      setConnectionState('idle');
      setServerLicense(null);
      setConnectedClients([]);
      setClockOffsetMs(0);
      stopNativeBackgroundSync().catch(() => {});
      return;
    }

    // Start native Android ForegroundService so server updates stay synced even while screen is locked
    startNativeBackgroundSync({
      host: lanSettings.host.trim(),
      port: lanSettings.port,
      pin: lanSettings.pin,
      deviceName: lanSettings.deviceName || 'موبایل مدیر',
    }).catch(() => {});

    // Hydrate latest snapshot saved by native background service immediately on unlock/open
    const hydrateFromBg = () => {
      getLastBackgroundSnapshot()
        .then(({ snapshot }) => {
          if (!snapshot) return;
          if (Array.isArray(snapshot.stations)) setStations(snapshot.stations as Station[]);
          if (Array.isArray(snapshot.buffetItems)) setBuffetItems(snapshot.buffetItems as BuffetItem[]);
          if (Array.isArray(snapshot.customers)) setCustomers(snapshot.customers as CustomerAccount[]);
          if (Array.isArray(snapshot.receipts)) {
            setReceipts(pruneReceiptsOlderThan(snapshot.receipts as SessionReceipt[], RETENTION_DAYS));
          }
          if (typeof snapshot.shopName === 'string') setShopName(snapshot.shopName);
        })
        .catch(() => {});
    };
    hydrateFromBg();

    const onVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        hydrateFromBg();
        checkBatteryOptimizationExempt().then(setBatteryExempt).catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', onVisibilityOrFocus);
    window.addEventListener('focus', onVisibilityOrFocus);

    const client = new LanSyncClient(
      {
        role: 'client',
        port: lanSettings.port,
        pin: '',
        serverHost: lanSettings.host.trim(),
        serverPort: lanSettings.port,
        clientPin: lanSettings.pin,
        clientName: lanSettings.deviceName || 'موبایل مدیر',
      },
      {
        onStatusChange: (st) => {
          setConnectionState(st);
          if (st === 'connected') {
            client.dispatch({ id: createActionId(), type: 'receipts:prune-old', payload: { days: RETENTION_DAYS } });
          }
        },
        onStateSnapshot: (snapshot) => {
          if (Array.isArray(snapshot.stations)) setStations(snapshot.stations);
          if (Array.isArray(snapshot.buffetItems)) setBuffetItems(snapshot.buffetItems);
          if (Array.isArray(snapshot.customers)) setCustomers(snapshot.customers);
          if (Array.isArray(snapshot.receipts)) {
            setReceipts(pruneReceiptsOlderThan(snapshot.receipts, RETENTION_DAYS));
          }
          if (typeof snapshot.shopName === 'string') setShopName(snapshot.shopName);
        },
        onPresenceUpdate: (clients) => setConnectedClients(clients),
        onClockOffsetChange: (offset) => setClockOffsetMs(offset),
        onServerLicenseChange: (info) => setServerLicense(info),
      }
    );

    lanClientRef.current = client;
    client.start();

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityOrFocus);
      window.removeEventListener('focus', onVisibilityOrFocus);
      client.stop();
      lanClientRef.current = null;
    };
  }, [lanSettings.enabled, lanSettings.host, lanSettings.port, lanSettings.pin, lanSettings.deviceName]);

  const dispatchLan = useCallback((action: Omit<SyncAction, 'id'>) => {
    if (lanClientRef.current) {
      lanClientRef.current.dispatch({ ...action, id: createActionId() });
    }
  }, []);

  // Active Station Action Sheets
  const [startTarget, setStartTarget] = useState<Station | null>(null);
  const [buffetTarget, setBuffetTarget] = useState<Station | null>(null);
  const [extendTarget, setExtendTarget] = useState<Station | null>(null);
  const [transferTarget, setTransferTarget] = useState<Station | null>(null);
  const [matchTarget, setMatchTarget] = useState<Station | null>(null);
  const [endMatchTarget, setEndMatchTarget] = useState<Station | null>(null);
  const [checkoutTarget, setCheckoutTarget] = useState<Station | null>(null);

  const liveBuffetTarget = buffetTarget ? stations.find((s) => s.id === buffetTarget.id) || null : null;
  const liveExtendTarget = extendTarget ? stations.find((s) => s.id === extendTarget.id) || null : null;
  const liveTransferTarget = transferTarget ? stations.find((s) => s.id === transferTarget.id) || null : null;
  const liveMatchTarget = matchTarget ? stations.find((s) => s.id === matchTarget.id) || null : null;
  const liveEndMatchTarget = endMatchTarget ? stations.find((s) => s.id === endMatchTarget.id) || null : null;
  const liveCheckoutTarget = checkoutTarget ? stations.find((s) => s.id === checkoutTarget.id) || null : null;

  // Today's revenue
  const todayRevenue = useMemo(() => {
    const todayKey = getDayKey(now);
    return receipts
      .filter((r) => getReceiptDayKey(r) === todayKey)
      .reduce((sum, r) => sum + (r.finalAmount || 0), 0);
  }, [receipts, now]);

  /* ───── Station Mutations ───── */
  const handleStartSession = (
    station: Station,
    options: {
      mode: 'incremental' | 'prepaid';
      customerName: string;
      customerPhone?: string;
      controllersCount: number;
      prepaidAmount: number;
      targetMinutes?: number;
      matchInfo?: StationMatchInfo;
    }
  ) => {
    const ts = now;
    const updated: Station = {
      ...station,
      status: 'busy',
      startTime: ts,
      realStartTime: ts,
      pausedAt: 0,
      elapsedOnPause: 0,
      mode: options.mode,
      customerName: options.customerName,
      customerPhone: options.customerPhone,
      controllersCount: options.controllersCount,
      prepaidAmount: options.prepaidAmount,
      targetMinutes: options.targetMinutes,
      isExpired: false,
      gamepadRounds: [
        {
          id: `r-${ts}`,
          pads: options.controllersCount,
          startTime: ts,
          hourlyRate: getStationHourlyRate(station, options.controllersCount),
        },
      ],
      sessionBuffetOrders: [],
      matchInfo: options.matchInfo,
    };

    setStations((prev) => prev.map((s) => (s.id === station.id ? updated : s)));
    dispatchLan({ type: 'station:upsert', payload: { station: updated } });
    if (options.mode === 'prepaid' && alertPrefs.enabled && alertPermission === 'prompt') {
      requestAlertPermission().then(setAlertPermission).catch(() => {});
    }
    notify(lang === 'fa' ? `${station.name} شروع شد` : `${station.name} started`);
  };

  const handleTogglePause = (station: Station) => {
    const ts = now;
    let updated: Station;
    if (station.status === 'paused') {
      const pauseDuration = station.pausedAt ? Math.max(0, ts - station.pausedAt) : 0;
      updated = {
        ...station,
        status: 'busy',
        startTime: station.startTime + pauseDuration,
        pausedAt: 0,
        gamepadRounds: station.gamepadRounds.map((r) => ({
          ...r,
          startTime: r.startTime + pauseDuration,
          endTime: r.endTime ? r.endTime + pauseDuration : undefined,
        })),
      };
    } else {
      updated = {
        ...station,
        status: 'paused',
        pausedAt: ts,
      };
    }
    setStations((prev) => prev.map((s) => (s.id === station.id ? updated : s)));
    dispatchLan({ type: 'station:upsert', payload: { station: updated } });
  };

  const handleChangePads = (station: Station, pads: number) => {
    if (station.controllersCount === pads) return;
    const ts = now;
    const rounds = [...(station.gamepadRounds || [])];
    if (rounds.length > 0 && !rounds[rounds.length - 1].endTime) {
      rounds[rounds.length - 1] = { ...rounds[rounds.length - 1], endTime: ts };
    }
    rounds.push({
      id: `r-${ts}`,
      pads,
      startTime: ts,
      hourlyRate: getStationHourlyRate(station, pads),
    });

    const updated: Station = { ...station, controllersCount: pads, gamepadRounds: rounds };
    setStations((prev) => prev.map((s) => (s.id === station.id ? updated : s)));
    dispatchLan({ type: 'station:upsert', payload: { station: updated } });
  };

  const handleAddStationBuffet = (station: Station, item: BuffetItem, quantity: number) => {
    const order: SessionBuffetOrder = {
      id: `bo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      buffetItemId: item.id,
      name: item.name,
      price: item.price,
      quantity,
      timestamp: now,
    };
    const updated: Station = {
      ...station,
      sessionBuffetOrders: [...(station.sessionBuffetOrders || []), order],
    };
    setStations((prev) => prev.map((s) => (s.id === station.id ? updated : s)));
    dispatchLan({ type: 'station:add-buffet', payload: { stationId: station.id, order } });
    notify(lang === 'fa' ? `${item.name} اضافه شد` : `${item.name} added`);
  };

  const handleRemoveStationBuffet = (station: Station, orderId: string) => {
    const updated: Station = {
      ...station,
      sessionBuffetOrders: (station.sessionBuffetOrders || []).filter((o) => o.id !== orderId),
    };
    setStations((prev) => prev.map((s) => (s.id === station.id ? updated : s)));
    dispatchLan({ type: 'station:upsert', payload: { station: updated } });
  };

  const handleExtendPrepaid = (station: Station, addedAmount: number) => {
    const bill = calculateCurrentStationBill(station, now);
    const baseInitial = station.prepaidAmount > 0 ? station.prepaidAmount : bill.initialPrepaidAmount;
    const nextAmount = baseInitial + addedAmount;
    const hourlyRate = getStationHourlyRate(station, station.controllersCount || 1);
    const updated: Station = {
      ...station,
      mode: 'prepaid',
      prepaidAmount: nextAmount,
      targetMinutes: hourlyRate > 0 ? Math.round((nextAmount / hourlyRate) * 60) : station.targetMinutes,
      isExpired: bill.totalStationCost >= nextAmount,
    };
    setStations((prev) => prev.map((s) => (s.id === station.id ? updated : s)));
    dispatchLan({ type: 'station:upsert', payload: { station: updated } });
    notify(lang === 'fa' ? `شارژ به میزان ${formatCurrency(addedAmount, lang)} افزایش یافت` : 'Prepaid extended');
  };

  const handleTransfer = (source: Station, target: Station) => {
    const moved: Station = {
      ...target,
      status: source.status,
      startTime: source.startTime,
      realStartTime: source.realStartTime,
      pausedAt: source.pausedAt,
      elapsedOnPause: source.elapsedOnPause,
      prepaidAmount: source.prepaidAmount,
      targetMinutes: source.targetMinutes,
      mode: source.mode,
      customerName: source.customerName,
      customerPhone: source.customerPhone,
      controllersCount: source.controllersCount,
      isExpired: source.isExpired,
      gamepadRounds: source.gamepadRounds,
      sessionBuffetOrders: source.sessionBuffetOrders,
      matchInfo: source.matchInfo,
    };
    const cleared: Station = {
      ...source,
      status: 'free',
      startTime: 0,
      realStartTime: 0,
      pausedAt: 0,
      elapsedOnPause: 0,
      prepaidAmount: 0,
      targetMinutes: 0,
      mode: 'incremental',
      customerName: '',
      customerPhone: '',
      controllersCount: 1,
      isExpired: false,
      gamepadRounds: [],
      sessionBuffetOrders: [],
      matchInfo: undefined,
    };
    setStations((prev) => prev.map((s) => (s.id === source.id ? cleared : s.id === target.id ? moved : s)));
    dispatchLan({ type: 'station:transfer', payload: { sourceId: source.id, targetId: target.id } });
    notify(lang === 'fa' ? `منتقل شد به ${target.name}` : `Transferred to ${target.name}`);
  };

  const handleRecordMatchRound = (station: Station, loser: 'player1' | 'player2') => {
    if (!station.matchInfo) return;
    const m = station.matchInfo;
    const winner = loser === 'player1' ? 'player2' : 'player1';
    const effectiveNow = station.status === 'paused' && station.pausedAt ? station.pausedAt : now;
    const bill = calculateCurrentStationBill(station, effectiveNow);
    const existingRounds = m.rounds || [];
    const hasStoredTotals = existingRounds.every((r) => typeof r.durationSec === 'number' && typeof r.cost === 'number');
    const prevElapsed = hasStoredTotals
      ? existingRounds.reduce((sum, r) => sum + (r.durationSec || 0), 0)
      : existingRounds.length > 0
        ? Math.max(0, Math.floor((existingRounds[existingRounds.length - 1].timestamp - (station.realStartTime || station.startTime)) / 1000))
        : 0;
    const prevCost = hasStoredTotals
      ? existingRounds.reduce((sum, r) => sum + (r.cost || 0), 0)
      : existingRounds.length > 0
        ? calculateCurrentStationBill(station, existingRounds[existingRounds.length - 1].timestamp).totalStationCost
        : 0;
    const roundDurationSec = Math.max(0, bill.elapsedSeconds - prevElapsed);
    const roundCost = Math.max(0, bill.totalStationCost - prevCost);

    const nextMatch: StationMatchInfo = {
      ...m,
      score1: (m.score1 || 0) + (winner === 'player1' ? 1 : 0),
      score2: (m.score2 || 0) + (winner === 'player2' ? 1 : 0),
      currentRound: (m.currentRound || 1) + 1,
      rounds: [
        ...existingRounds,
        {
          roundNumber: m.currentRound || 1,
          loser,
          winner,
          timestamp: effectiveNow,
          durationSec: roundDurationSec,
          cost: roundCost,
        },
      ],
    };
    const updated: Station = { ...station, matchInfo: nextMatch };
    setStations((prev) => prev.map((s) => (s.id === station.id ? updated : s)));
    dispatchLan({ type: 'station:upsert', payload: { station: updated } });
    notify(lang === 'fa' ? 'نتیجه راند ثبت شد' : 'Round recorded');
  };

  const handleOpenCheckout = (station: Station) => {
    let updatedStation = station;
    if (station.status === 'busy') {
      updatedStation = {
        ...station,
        status: 'paused',
        pausedAt: now,
      };
      setStations((prev) => prev.map((s) => (s.id === station.id ? updatedStation : s)));
      dispatchLan({ type: 'station:upsert', payload: { station: updatedStation } });
    }

    if (updatedStation.matchInfo) {
      setEndMatchTarget(updatedStation);
    } else {
      setCheckoutTarget(updatedStation);
    }
  };

  const handleConfirmEndMatch = (
    stationId: string,
    outcome: 'player1_loss' | 'player2_loss' | 'skip'
  ) => {
    const station = stations.find((s) => s.id === stationId);
    if (!station || !station.matchInfo) {
      setEndMatchTarget(null);
      return;
    }

    const effectiveEnd = station.status === 'paused' && station.pausedAt ? station.pausedAt : now;
    const bill = calculateCurrentStationBill(station, effectiveEnd);
    const existingRounds = station.matchInfo.rounds || [];
    const hasStoredTotals = existingRounds.every((r) => typeof r.durationSec === 'number' && typeof r.cost === 'number');
    const prevElapsed = hasStoredTotals
      ? existingRounds.reduce((sum, r) => sum + (r.durationSec || 0), 0)
      : existingRounds.length > 0
        ? Math.max(0, Math.floor((existingRounds[existingRounds.length - 1].timestamp - (station.realStartTime || station.startTime)) / 1000))
        : 0;
    const prevCost = hasStoredTotals
      ? existingRounds.reduce((sum, r) => sum + (r.cost || 0), 0)
      : existingRounds.length > 0
        ? calculateCurrentStationBill(station, existingRounds[existingRounds.length - 1].timestamp).totalStationCost
        : 0;

    const roundDurationSec = Math.max(0, bill.elapsedSeconds - prevElapsed);
    const roundCost = Math.max(0, bill.totalStationCost - prevCost);

    let s1 = station.matchInfo.score1 || 0;
    let s2 = station.matchInfo.score2 || 0;
    const curRound = station.matchInfo.currentRound || 1;
    const newRounds = [...existingRounds];

    if (outcome === 'player1_loss') {
      s2 += 1;
      newRounds.push({
        roundNumber: curRound,
        loser: 'player1',
        winner: 'player2',
        timestamp: effectiveEnd,
        durationSec: roundDurationSec,
        cost: roundCost,
      });
    } else if (outcome === 'player2_loss') {
      s1 += 1;
      newRounds.push({
        roundNumber: curRound,
        loser: 'player2',
        winner: 'player1',
        timestamp: effectiveEnd,
        durationSec: roundDurationSec,
        cost: roundCost,
      });
    }

    const finalizedStation: Station = {
      ...station,
      matchInfo: {
        ...station.matchInfo,
        score1: s1,
        score2: s2,
        rounds: newRounds,
      },
    };

    setStations((prev) => prev.map((s) => (s.id === stationId ? finalizedStation : s)));
    dispatchLan({ type: 'station:upsert', payload: { station: finalizedStation } });
    setEndMatchTarget(null);
    setCheckoutTarget(finalizedStation);
  };

  const handleCheckoutStation = ({
    station,
    paymentMethod,
    discount,
    customerName,
    customerId,
    includeOvertime,
  }: {
    station: Station;
    paymentMethod: 'pos' | 'cash' | 'debt';
    discount: number;
    customerName: string;
    customerId?: string;
    includeOvertime: boolean;
  }) => {
    const effectiveEnd = station.status === 'paused' && station.pausedAt ? station.pausedAt : now;
    const bill = calculateCurrentStationBill(station, effectiveEnd);
    const hasOvertime = station.mode === 'prepaid' && bill.overtimeCost > 0;
    const effectiveStationCost = hasOvertime && !includeOvertime
      ? Math.max(0, bill.totalStationCost - bill.overtimeCost)
      : bill.totalStationCost;
    const finalAmount = Math.max(0, effectiveStationCost + bill.totalBuffetCost - discount);

    const matchSummaryText = station.matchInfo
      ? `${station.matchInfo.player1} (${station.matchInfo.score1 || 0}) - (${station.matchInfo.score2 || 0}) ${station.matchInfo.player2}`
      : undefined;

    let matchDetailsData: SessionReceipt['matchDetails'] = undefined;
    let matchNote: string | undefined = undefined;
    if (station.matchInfo) {
      const m = station.matchInfo;
      const lossesP1 = m.score2 || 0;
      const lossesP2 = m.score1 || 0;
      const loserName =
        lossesP1 > lossesP2
          ? m.player1
          : lossesP2 > lossesP1
            ? m.player2
            : `${m.player1} و ${m.player2}`;

      matchNote =
        lossesP1 > lossesP2
          ? `بازنده اصلی با بیشترین باخت: ${m.player1} (${lossesP1} باخت از ${lossesP1 + lossesP2} بازی)`
          : lossesP2 > lossesP1
            ? `بازنده اصلی با بیشترین باخت: ${m.player2} (${lossesP2} باخت از ${lossesP1 + lossesP2} بازی)`
            : `تعداد باخت‌ها برابر است (${lossesP1} - ${lossesP2})`;

      const rawRounds = m.rounds || [];
      const fallbackPerRoundSec = rawRounds.length > 0 ? Math.round(bill.elapsedSeconds / rawRounds.length) : 0;
      const fallbackPerRoundCost = rawRounds.length > 0 ? Math.round(effectiveStationCost / rawRounds.length) : 0;

      matchDetailsData = {
        player1: m.player1,
        player2: m.player2,
        score1: m.score1 || 0,
        score2: m.score2 || 0,
        loserName,
        rounds: rawRounds.map((r) => ({
          roundNumber: r.roundNumber,
          loser: r.loser,
          loserName: r.loser === 'player1' ? m.player1 : m.player2,
          winnerName: r.winner === 'player1' ? m.player1 : m.player2,
          durationSec: r.durationSec ?? fallbackPerRoundSec,
          cost: r.cost ?? fallbackPerRoundCost,
        })),
      };
    }

    const receipt: SessionReceipt = {
      id: `rcp-${now}-${Math.random().toString(36).slice(2, 6)}`,
      receiptNumber: createReceiptNumber(),
      stationId: station.id,
      stationName: station.name,
      category: station.category,
      customerName,
      customerPhone: station.customerPhone,
      startTime: station.startTime,
      endTime: effectiveEnd,
      durationMinutes: Math.max(1, Math.round(bill.elapsedSeconds / 60)),
      durationSeconds: bill.elapsedSeconds,
      controllersCount: station.controllersCount || 1,
      stationCost: effectiveStationCost,
      overtimeCost: bill.overtimeCost,
      overtimeIncluded: hasOvertime ? includeOvertime : undefined,
      buffetOrders: station.sessionBuffetOrders || [],
      buffetCost: bill.totalBuffetCost,
      discount,
      finalAmount,
      paymentMethod,
      customerId,
      date: new Date(effectiveEnd).toISOString(),
      note: matchNote,
      matchSummary: matchSummaryText,
      matchDetails: matchDetailsData,
    };

    const cleared: Station = {
      ...station,
      status: 'free',
      startTime: 0,
      realStartTime: 0,
      pausedAt: 0,
      elapsedOnPause: 0,
      prepaidAmount: 0,
      targetMinutes: 0,
      mode: 'incremental',
      customerName: '',
      customerPhone: '',
      controllersCount: 1,
      isExpired: false,
      gamepadRounds: [],
      sessionBuffetOrders: [],
      matchInfo: undefined,
    };

    setStations((prev) => prev.map((s) => (s.id === station.id ? cleared : s)));
    setReceipts((prev) => pruneReceiptsOlderThan([receipt, ...prev], RETENTION_DAYS, now));

    let nextCustomers = customers;
    if (paymentMethod === 'debt' && finalAmount > 0) {
      const targetId = customerId || customers.find((c) => c.name.trim() === customerName.trim())?.id;
      const dateStr = new Date(now).toLocaleDateString('fa-IR');
      const txId = `tx-${now}`;
      if (targetId) {
        nextCustomers = customers.map((c) =>
          c.id === targetId
            ? {
                ...c,
                balance: c.balance + finalAmount,
                history: [
                  {
                    id: txId,
                    date: dateStr,
                    amount: finalAmount,
                    description: `فاکتور بازی ${station.name} (${receipt.receiptNumber})`,
                    type: 'debt' as const,
                  },
                  ...c.history,
                ],
              }
            : c
        );
      } else {
        nextCustomers = [
          {
            id: `cust-${now}`,
            name: customerName,
            phone: '',
            balance: finalAmount,
            createdAt: new Date(now).toISOString(),
            history: [
              {
                id: txId,
                date: dateStr,
                amount: finalAmount,
                description: `فاکتور بازی ${station.name} (${receipt.receiptNumber})`,
                type: 'debt' as const,
              },
            ],
          },
          ...customers,
        ];
      }
      setCustomers(nextCustomers);
    }

    dispatchLan({
      type: 'station:checkout',
      payload: {
        stationId: station.id,
        receipt,
        nextCustomers: paymentMethod === 'debt' ? nextCustomers : undefined,
      },
    });
    notify(lang === 'fa' ? `فاکتور ${formatCurrency(finalAmount, lang)} ثبت شد` : 'Invoice completed');
  };

  /* ───── Buffet Standalone Checkout ───── */
  const handleCheckoutBuffet = ({
    items,
    paymentMethod,
    customerName,
    customerId,
  }: {
    items: Array<{ item: BuffetItem; quantity: number }>;
    paymentMethod: 'pos' | 'cash' | 'debt';
    customerName: string;
    customerId?: string;
  }) => {
    const orders: SessionBuffetOrder[] = items.map(({ item, quantity }) => ({
      id: `bo-${now}-${item.id}`,
      buffetItemId: item.id,
      name: item.name,
      price: item.price,
      quantity,
      timestamp: now,
    }));
    const total = orders.reduce((s, o) => s + o.price * o.quantity, 0);

    const receipt: SessionReceipt = {
      id: `rcp-buf-${now}`,
      receiptNumber: createReceiptNumber(),
      stationId: 'buffet-direct',
      stationName: lang === 'fa' ? 'فروش مستقیم بوفه' : 'Direct Buffet',
      category: 'console',
      customerName,
      startTime: now,
      endTime: now,
      durationMinutes: 0,
      controllersCount: 0,
      stationCost: 0,
      buffetOrders: orders,
      buffetCost: total,
      discount: 0,
      finalAmount: total,
      paymentMethod,
      customerId,
      date: new Date(now).toISOString(),
    };

    setReceipts((prev) => pruneReceiptsOlderThan([receipt, ...prev], RETENTION_DAYS, now));

    let nextCustomers = customers;
    if (paymentMethod === 'debt' && total > 0) {
      const targetId = customerId || customers.find((c) => c.name.trim() === customerName.trim())?.id;
      const dateStr = new Date(now).toLocaleDateString('fa-IR');
      const txId = `tx-${now}`;
      if (targetId) {
        nextCustomers = customers.map((c) =>
          c.id === targetId
            ? {
                ...c,
                balance: c.balance + total,
                history: [
                  {
                    id: txId,
                    date: dateStr,
                    amount: total,
                    description: `خرید بوفه (${receipt.receiptNumber})`,
                    type: 'debt' as const,
                  },
                  ...c.history,
                ],
              }
            : c
        );
      } else {
        nextCustomers = [
          {
            id: `cust-${now}`,
            name: customerName,
            phone: '',
            balance: total,
            createdAt: new Date(now).toISOString(),
            history: [
              {
                id: txId,
                date: dateStr,
                amount: total,
                description: `خرید بوفه (${receipt.receiptNumber})`,
                type: 'debt' as const,
              },
            ],
          },
          ...customers,
        ];
      }
      setCustomers(nextCustomers);
    }

    dispatchLan({
      type: 'buffet:checkout',
      payload: {
        receipt,
        nextCustomers: paymentMethod === 'debt' ? nextCustomers : undefined,
      },
    });
    notify(lang === 'fa' ? `سفارش بوفه ${formatCurrency(total, lang)} ثبت شد` : 'Buffet order recorded');
  };

  /* ───── Customers ───── */
  const handleAddCustomer = (data: { name: string; phone: string; notes?: string }) => {
    const newCust: CustomerAccount = {
      id: `cust-${Date.now()}`,
      name: data.name,
      phone: data.phone,
      notes: data.notes,
      balance: 0,
      history: [],
      createdAt: new Date().toISOString(),
    };
    const next = [newCust, ...customers];
    setCustomers(next);
    dispatchLan({ type: 'customers:set', payload: { customers: next } });
    notify(lang === 'fa' ? `${data.name} به دفتر اضافه شد` : 'Customer added');
  };

  const handleAddCustomerTx = (
    customerId: string,
    type: 'debt' | 'payment',
    amount: number,
    description: string
  ) => {
    const dateStr = new Date(now).toLocaleDateString('fa-IR');
    const next = customers.map((c) => {
      if (c.id !== customerId) return c;
      const delta = type === 'debt' ? amount : -amount;
      return {
        ...c,
        balance: c.balance + delta,
        history: [
          { id: `tx-${Date.now()}`, date: dateStr, amount, description, type },
          ...c.history,
        ],
      };
    });
    setCustomers(next);
    dispatchLan({ type: 'customers:set', payload: { customers: next } });
    notify(lang === 'fa' ? 'تراکنش ثبت شد' : 'Transaction saved');
  };

  /* ───── Reports / Receipts ───── */
  const handleDeleteReceipt = (receiptId: string) => {
    setReceipts((prev) => prev.filter((r) => r.id !== receiptId));
    dispatchLan({ type: 'receipt:delete', payload: { id: receiptId } });
    notify(lang === 'fa' ? 'فاکتور حذف شد (دفتر بدون تغییر)' : 'Invoice deleted');
  };

  const handleDeleteDay = (dayKey: string) => {
    setReceipts((prev) => prev.filter((r) => getReceiptDayKey(r) !== dayKey));
    dispatchLan({ type: 'receipts:delete-day', payload: { dayKey } });
    notify(lang === 'fa' ? 'فاکتورهای روز حذف شد (دفتر بدون تغییر)' : 'Day invoices deleted');
  };

  const navItems: Array<{ id: MobileTabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'stations', label: lang === 'fa' ? 'ایستگاه‌ها' : 'Stations', icon: Gamepad2 },
    { id: 'buffet', label: lang === 'fa' ? 'بوفه' : 'Buffet', icon: Coffee },
    { id: 'customers', label: lang === 'fa' ? 'دفتر' : 'Ledger', icon: Users },
    { id: 'reports', label: lang === 'fa' ? 'گزارش' : 'Reports', icon: BarChart3 },
    { id: 'connect', label: lang === 'fa' ? 'شبکه' : 'Sync', icon: connectionState === 'connected' ? Wifi : WifiOff },
  ];

  return (
    <div className="min-h-dvh bg-[#f1f5f9] dark:bg-[#080c17] text-slate-900 dark:text-slate-100">
      {/* Compact Sticky Top Bar (52px) */}
      <header className="sticky top-0 z-30 h-[52px] border-b border-slate-200/80 dark:border-slate-800/80 bg-white/95 dark:bg-[#0c101d]/95 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-6xl items-center justify-between px-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="./pwa-192x192.png"
              alt="Logo"
              className="h-8 w-8 rounded-lg object-cover border border-slate-200 dark:border-slate-700"
            />
            <div className="min-w-0">
              <h1 className="truncate text-sm font-extrabold text-slate-900 dark:text-white leading-tight">
                {shopName || (lang === 'fa' ? 'گیم‌نت موبایل' : 'GameNet Mobile')}
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setActiveTab('connect')}
            className="flex h-9 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70"
          >
            {isServerAuthorized ? (
              <>
                <Wifi className="h-3.5 w-3.5 text-emerald-500" />
                <span className="text-emerald-600 dark:text-emerald-400">
                  {lang === 'fa' ? 'متصل و فعال' : 'Live'}
                </span>
              </>
            ) : connectionState === 'connected' ? (
              <>
                <WifiOff className="h-3.5 w-3.5 text-rose-500" />
                <span className="text-rose-500">
                  {lang === 'fa' ? 'سرور غیرفعال' : 'Unactivated'}
                </span>
              </>
            ) : connectionState === 'auth_error' ? (
              <>
                <WifiOff className="h-3.5 w-3.5 text-rose-500" />
                <span className="text-rose-500">
                  {lang === 'fa' ? 'خطای PIN' : 'PIN Error'}
                </span>
              </>
            ) : connectionState === 'connecting' || connectionState === 'reconnecting' ? (
              <>
                <WifiOff className="h-3.5 w-3.5 text-amber-500" />
                <span className="text-amber-500">
                  {lang === 'fa' ? 'در حال اتصال...' : 'Connecting...'}
                </span>
              </>
            ) : (
              <>
                <WifiOff className="h-3.5 w-3.5 text-slate-400" />
                <span>{lang === 'fa' ? 'قطع' : 'Offline'}</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Live Expiry Alert Banner */}
      {expiryBanner && (
        <div className="sticky top-[52px] z-20 mx-auto max-w-6xl px-3.5 pt-2">
          <div className="flex items-center justify-between gap-2 rounded-xl border border-rose-500/60 bg-rose-600 px-3.5 py-2.5 text-xs font-bold text-white shadow-lg">
            <div className="flex items-center gap-2 min-w-0">
              <BellRing className="h-4 w-4 shrink-0" />
              <span className="truncate">{expiryBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setExpiryBanner(null)}
              aria-label="بستن هشدار"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/15 hover:bg-white/25"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="mx-auto max-w-6xl px-3.5 pt-3.5 pb-[calc(5.25rem+env(safe-area-inset-bottom))]">
        {isServerAuthorized && activeTab === 'stations' && (
          <MobileStationsTab
            stations={stations}
            now={now}
            lang={lang}
            todayRevenue={todayRevenue}
            onOpenStart={setStartTarget}
            onTogglePause={handleTogglePause}
            onChangePads={handleChangePads}
            onOpenBuffet={setBuffetTarget}
            onOpenExtend={setExtendTarget}
            onOpenTransfer={setTransferTarget}
            onOpenMatch={setMatchTarget}
            onOpenCheckout={handleOpenCheckout}
          />
        )}

        {isServerAuthorized && activeTab === 'buffet' && (
          <MobileBuffetTab
            buffetItems={buffetItems}
            customers={customers}
            lang={lang}
            onCheckoutBuffet={handleCheckoutBuffet}
          />
        )}

        {isServerAuthorized && activeTab === 'customers' && (
          <MobileCustomersTab
            customers={customers}
            lang={lang}
            onAddCustomer={handleAddCustomer}
            onAddTransaction={handleAddCustomerTx}
          />
        )}

        {isServerAuthorized && activeTab === 'reports' && (
          <MobileReportsTab
            receipts={receipts}
            lang={lang}
            now={now}
            onDeleteReceipt={handleDeleteReceipt}
            onDeleteDay={handleDeleteDay}
          />
        )}

        {(activeTab === 'connect' || !isServerAuthorized) && (
          <MobileConnectTab
            lanSettings={lanSettings}
            connectionState={connectionState}
            serverLicense={serverLicense}
            connectedClients={connectedClients}
            theme={theme}
            lang={lang}
            shopName={shopName}
            alertPrefs={alertPrefs}
            alertPermission={alertPermission}
            batteryExempt={batteryExempt}
            onRequestBatteryExempt={async () => {
              const already = await requestBatteryOptimizationExemption();
              const check = await checkBatteryOptimizationExempt();
              setBatteryExempt(check);
              if (already || check) {
                notify(
                  lang === 'fa'
                    ? 'برنامه از محدودیت باتری خارج است (همگام‌سازی دائم فعال)'
                    : 'Battery optimization disabled'
                );
              }
            }}
            onChangeAlertPrefs={setAlertPrefs}
            onRequestAlertPermission={async () => {
              const res = await requestAlertPermission(alertPrefs);
              setAlertPermission(res);
              notify(
                res === 'granted'
                  ? lang === 'fa'
                    ? 'مجوز هشدار فعال شد'
                    : 'Alerts enabled'
                  : lang === 'fa'
                    ? 'مجوز اعلان رد شد؛ از تنظیمات گوشی فعال کنید'
                    : 'Permission denied'
              );
            }}
            onPickAlertSound={async () => {
              const picked = await pickDeviceAlertSound(alertPrefs);
              if (!picked.supported) {
                await playSelectedAlertSound(alertPrefs);
                notify(
                  lang === 'fa'
                    ? 'انتخاب صدا از گوشی در نسخه اندروید (APK) در دسترس است'
                    : 'Device sound picker is available in the Android APK'
                );
                return;
              }
              if (!picked.cancelled) {
                const nextPrefs: MobileAlertPreferences = {
                  ...alertPrefs,
                  sound: true,
                  soundUri: picked.uri || '',
                  soundTitle: picked.title || 'صدای پیش‌فرض گوشی',
                };
                setAlertPrefs(nextPrefs);
                await playSelectedAlertSound(nextPrefs);
                notify(
                  lang === 'fa'
                    ? `صدای «${nextPrefs.soundTitle}» انتخاب شد`
                    : `Selected "${nextPrefs.soundTitle}"`
                );
              }
            }}
            onResetAlertSound={async () => {
              const nextPrefs: MobileAlertPreferences = {
                ...alertPrefs,
                soundUri: '',
                soundTitle: 'صدای پیش‌فرض گوشی',
              };
              setAlertPrefs(nextPrefs);
              await ensureAlertChannel(nextPrefs);
              notify(lang === 'fa' ? 'صدای هشدار به پیش‌فرض گوشی بازگشت' : 'Reset to default sound');
            }}
            onTestAlert={async () => {
              await scheduleTestLockScreenAlert(alertPrefs, lang);
              const res = await checkAlertPermission();
              setAlertPermission(res);
              notify(
                lang === 'fa'
                  ? 'صدای انتخابی و ویبره ۳ ثانیه‌ای اجرا شد (اعلان قفل صفحه ۳ ثانیه بعد)'
                  : 'Alert & 3s vibration triggered (lock-screen test in 3s)'
              );
            }}
            onSaveAndConnect={(next) => {
              setLanSettings(next);
              notify(lang === 'fa' ? 'در حال اتصال به سرور...' : 'Connecting...');
            }}
            onDisconnect={() => {
              setServerLicense(null);
              setLanSettings((prev) => ({ ...prev, enabled: false }));
              notify(lang === 'fa' ? 'اتصال از سرور قطع شد' : 'Disconnected from server');
            }}
            onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
            onToggleLang={() => setLang((prev) => (prev === 'fa' ? 'en' : 'fa'))}
          />
        )}
      </main>

      {/* Fixed Bottom Navigation Tab Bar (64px + safe area) */}
      <nav
        aria-label="منوی اصلی"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/80 dark:border-slate-800/80 bg-white/95 dark:bg-[#0c101d]/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]"
      >
        <div className="mx-auto grid h-16 max-w-6xl grid-cols-5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const isLocked = !isServerAuthorized && item.id !== 'connect';
            return (
              <button
                key={item.id}
                type="button"
                disabled={isLocked}
                onClick={() => {
                  if (!isLocked) setActiveTab(item.id);
                }}
                className={`relative flex flex-col items-center justify-center gap-1 text-[11px] font-bold transition-colors ${
                  isLocked
                    ? 'opacity-40 cursor-not-allowed text-slate-400 dark:text-slate-600'
                    : active
                    ? 'text-indigo-600 dark:text-indigo-400'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {active && !isLocked && (
                  <span className="absolute top-0 h-0.5 w-8 rounded-b-full bg-indigo-600 dark:bg-indigo-400" />
                )}
                <div className="relative">
                  <Icon className="h-5 w-5" />
                  {isLocked && (
                    <Lock className="absolute -top-1 -right-1.5 h-3 w-3 text-slate-400 dark:text-slate-500" />
                  )}
                </div>
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Toast Notification */}
      {toast && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-50 flex justify-center px-4">
          <div className="rounded-xl bg-slate-900 dark:bg-white px-4 py-2.5 text-xs font-bold text-white dark:text-slate-900 shadow-lg">
            {toast}
          </div>
        </div>
      )}

      {/* Station Action Bottom Sheets */}
      <StartSessionSheet
        station={startTarget}
        customers={customers}
        lang={lang}
        onClose={() => setStartTarget(null)}
        onStart={handleStartSession}
      />

      <ExtendPrepaidSheet
        station={liveExtendTarget}
        now={now}
        lang={lang}
        onClose={() => setExtendTarget(null)}
        onExtend={handleExtendPrepaid}
      />

      <StationBuffetSheet
        station={liveBuffetTarget}
        buffetItems={buffetItems}
        lang={lang}
        onClose={() => setBuffetTarget(null)}
        onAddOrder={handleAddStationBuffet}
        onRemoveOrder={handleRemoveStationBuffet}
      />

      <TransferSheet
        station={liveTransferTarget}
        allStations={stations}
        lang={lang}
        onClose={() => setTransferTarget(null)}
        onTransfer={handleTransfer}
      />

      <MatchRoundSheet
        station={liveMatchTarget}
        lang={lang}
        onClose={() => setMatchTarget(null)}
        onRecordRound={handleRecordMatchRound}
      />

      <EndMatchSheet
        station={liveEndMatchTarget}
        lang={lang}
        onClose={() => setEndMatchTarget(null)}
        onConfirmEndMatch={handleConfirmEndMatch}
      />

      <InvoiceSheet
        station={liveCheckoutTarget}
        now={now}
        customers={customers}
        lang={lang}
        onClose={() => setCheckoutTarget(null)}
        onConfirmCheckout={handleCheckoutStation}
      />
    </div>
  );
};
