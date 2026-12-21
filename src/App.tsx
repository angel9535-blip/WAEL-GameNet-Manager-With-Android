/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Search,
  Plus,
  Bell,
  CheckCircle2,
  KeyRound,
  ShieldCheck,
  LayoutGrid,
  List,
  Menu,
  Wallet,
  Gamepad2,
  Activity,
  AlertCircle,
  Network,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  Station,
  StationCategory,
  BuffetItem,
  CustomerAccount,
  SessionReceipt,
  SessionBuffetOrder,
  StationMatchInfo,
  AppTheme,
} from './types';
import { DEFAULT_STATIONS, DEFAULT_BUFFET_ITEMS, DEFAULT_CUSTOMERS } from './utils/defaults';
import { createBackgroundTicker } from './utils/worker';
import { playSynthesizedAlarm, AlarmSoundType } from './utils/audio';
import { calculateCurrentStationBill, getStationHourlyRate } from './utils/billing';
import { formatPersianDateTime, toPersianDigits, formatCurrency } from './utils/formatters';
import { fetchLicenseStatus, LicenseStatus } from './utils/license';
import {
  showStationExpiredNotification,
  requestNotificationPermission,
  getNotificationPermissionStatus,
} from './utils/notifications';
import {
  LanConfig,
  LanConnectionState,
  LanClientPresence,
  LanSyncClient,
  ServerLicenseInfo,
  SyncActionType,
  fetchLanConfig,
  saveLanConfig,
  fetchBrandingShopName,
  saveBrandingShopName,
  createActionId,
} from './utils/lanSync';

// Components
import { Sidebar } from './components/Sidebar';
import { CategorySummaries } from './components/CategorySummaries';
import { StationCard } from './components/StationCard';
import { CompactStationsTable } from './components/CompactStationsTable';
import { DashboardView } from './components/DashboardView';
import { StartSessionModal } from './components/StartSessionModal';
import { InvoiceModal } from './components/InvoiceModal';
import { TransferModal } from './components/TransferModal';
import { SessionBuffetModal } from './components/SessionBuffetModal';
import { BuffetModal } from './components/BuffetModal';
import { LedgerModal } from './components/LedgerModal';
import { TournamentModal } from './components/TournamentModal';
import { ReportsModal } from './components/ReportsModal';
import { SettingsModal } from './components/SettingsModal';
import { AddStationModal } from './components/AddStationModal';
import { EditStationModal } from './components/EditStationModal';
import { NextRoundModal } from './components/NextRoundModal';
import { EndMatchModal } from './components/EndMatchModal';
import { ActivationModal } from './components/ActivationModal';
import { WelcomeSetupModal } from './components/WelcomeSetupModal';
import { SplashScreen } from './components/SplashScreen';
import { ExtendPrepaidModal } from './components/ExtendPrepaidModal';

const RECEIPT_RETENTION_MS = 10 * 24 * 60 * 60 * 1000;

function pruneOldReceipts(list: SessionReceipt[], nowMs: number = Date.now()): SessionReceipt[] {
  const cutoff = nowMs - RECEIPT_RETENTION_MS;
  return list.filter((rec) => {
    const ts = Number(rec.endTime || rec.startTime || 0);
    if (!ts || ts <= 0) return true;
    return ts >= cutoff;
  });
}

export default function App() {
  const [lang, setLang] = useState<'fa' | 'en'>('fa');
  const isFa = lang === 'fa';
  const [showSplash, setShowSplash] = useState<boolean>(true);
  const handleFinishSplash = useCallback(() => setShowSplash(false), []);

  // Active Navigation Tab
  const [currentTab, setCurrentTab] = useState<string>('stations');

  // UI Appearance, Sidebar & View Preferences
  const [theme, setTheme] = useState<AppTheme>(() => {
    const saved = localStorage.getItem('gamenet_theme');
    return saved === 'minimal' || saved === 'light' || saved === 'neon' ? saved : 'neon';
  });
  const [viewMode, setViewMode] = useState<'cards' | 'compact'>(() => {
    return localStorage.getItem('gamenet_view_mode') === 'compact' ? 'compact' : 'cards';
  });
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() => {
    return localStorage.getItem('gamenet_sidebar_collapsed') === 'true';
  });
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  // Filters for stations view
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<'all' | 'busy' | 'free' | 'expired'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Audio settings
  const [alarmSound, setAlarmSound] = useState<AlarmSoundType>(() => {
    return (localStorage.getItem('gamenet_alarm_sound') as AlarmSoundType) || 'classic';
  });
  const [alarmVolume, setAlarmVolume] = useState<number>(() => {
    const v = localStorage.getItem('gamenet_alarm_volume');
    return v ? Number(v) : 0.8;
  });

  // Desktop Notification Permission State
  const [notificationStatus, setNotificationStatus] = useState<string>(() =>
    getNotificationPermissionStatus()
  );

  const handleToggleOrTestNotification = async () => {
    const granted = await requestNotificationPermission();
    setNotificationStatus(getNotificationPermissionStatus());
    if (granted) {
      showStationExpiredNotification(
        isFa ? 'تست اعلان گیم‌نت' : 'GameNet Test Alert',
        isFa ? 'مدیر سیستم' : 'Admin'
      );
    }
  };

  // State: Stations
  const [stations, setStations] = useState<Station[]>(() => {
    try {
      const v4 = localStorage.getItem('gamenet_stations_v4');
      if (v4) return JSON.parse(v4);
      const v3 = localStorage.getItem('gamenet_stations_v3');
      if (v3) return JSON.parse(v3);
    } catch (err) {
      console.error(err);
    }
    return DEFAULT_STATIONS;
  });

  // State: Receipts (auto-pruned after 10 days without affecting customer debt ledger)
  const [receipts, setReceipts] = useState<SessionReceipt[]>(() => {
    try {
      const v4 = localStorage.getItem('gamenet_receipts_v4');
      if (v4) return pruneOldReceipts(JSON.parse(v4));
      const v3 = localStorage.getItem('gamenet_receipts_v3');
      if (v3) return pruneOldReceipts(JSON.parse(v3));
    } catch {}
    return [];
  });

  // State: Customers
  const [customers, setCustomers] = useState<CustomerAccount[]>(() => {
    try {
      const v4 = localStorage.getItem('gamenet_customers_v4');
      if (v4) return JSON.parse(v4);
      const v3 = localStorage.getItem('gamenet_customers_v3');
      if (v3) return JSON.parse(v3);
    } catch {}
    return DEFAULT_CUSTOMERS;
  });

  // State: Buffet Catalog
  const [buffetItems, setBuffetItems] = useState<BuffetItem[]>(() => {
    try {
      const v4 = localStorage.getItem('gamenet_buffet_v4');
      if (v4) return JSON.parse(v4);
      const v3 = localStorage.getItem('gamenet_buffet_v3');
      if (v3) return JSON.parse(v3);
    } catch {}
    return DEFAULT_BUFFET_ITEMS;
  });

  // Real-time Clock & Server Clock Offset
  const serverTimeOffsetRef = useRef<number>(0);
  const getSyncedNow = () => Date.now() + serverTimeOffsetRef.current;
  const [currentTime, setCurrentTime] = useState<number>(Date.now());
  const expiredAlarmsTriggered = useRef<Set<string>>(new Set());

  // Shop / GameNet Name Branding
  const [shopName, setShopName] = useState<string>(() => {
    try {
      return (localStorage.getItem('gamenet_shop_name_v1') || '').trim();
    } catch {
      return '';
    }
  });
  const [showShopSetupModal, setShowShopSetupModal] = useState<boolean>(false);

  // LAN Server-Client Sync State
  const [lanConfig, setLanConfig] = useState<LanConfig | null>(null);
  const [lanConnectionState, setLanConnectionState] = useState<LanConnectionState>('idle');
  const [lanClients, setLanClients] = useState<LanClientPresence[]>([]);
  const [serverLicense, setServerLicense] = useState<ServerLicenseInfo | null>(null);
  const lanClientRef = useRef<LanSyncClient | null>(null);
  const latestDataRef = useRef({ stations, receipts, customers, buffetItems, shopName });
  latestDataRef.current = { stations, receipts, customers, buffetItems, shopName };

  useEffect(() => {
    let active = true;
    Promise.all([fetchLanConfig().catch(() => null), fetchBrandingShopName().catch(() => '')]).then(
      ([cfg, resolvedName]) => {
        if (!active) return;
        if (cfg) setLanConfig(cfg);
        const finalName = (resolvedName || '').trim();
        if (finalName) {
          setShopName(finalName);
          try {
            localStorage.setItem('gamenet_shop_setup_done_v1', '1');
          } catch {}
        } else {
          const setupDone = localStorage.getItem('gamenet_shop_setup_done_v1') === '1';
          if (!setupDone && cfg?.role !== 'client') {
            setShowShopSetupModal(true);
          }
        }
      }
    );
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const clean = shopName.trim();
    document.title = clean
      ? `${clean} | ${isFa ? 'مدیریت و صندوق گیم‌نت' : 'GameNet Manager'}`
      : isFa
      ? 'مدیریت و صندوق گیم‌نت | GameNet Manager'
      : 'GameNet Manager';
  }, [shopName, isFa]);

  useEffect(() => {
    if (!lanConfig || lanConfig.role === 'standalone') {
      if (lanClientRef.current) {
        lanClientRef.current.stop();
        lanClientRef.current = null;
      }
      serverTimeOffsetRef.current = 0;
      setLanConnectionState('idle');
      setLanClients([]);
      setServerLicense(null);
      return;
    }

    const client = new LanSyncClient(lanConfig, {
      onStatusChange: (status) => {
        setLanConnectionState(status);
      },
      onClockOffsetChange: (offsetMs) => {
        serverTimeOffsetRef.current = offsetMs;
        setCurrentTime(Date.now() + offsetMs);
      },
      onPresenceUpdate: (clients) => {
        setLanClients(clients);
      },
      onServerLicenseChange: (info) => {
        setServerLicense(info);
      },
      onStateSnapshot: (snapshot, isInit) => {
        if (
          isInit &&
          lanConfig.role === 'server' &&
          snapshot.revision === 0 &&
          snapshot.stations.length === 0
        ) {
          client.dispatch({
            id: createActionId(),
            type: 'db:seed-if-empty',
            payload: {
              stations: latestDataRef.current.stations,
              receipts: latestDataRef.current.receipts,
              customers: latestDataRef.current.customers,
              buffetItems: latestDataRef.current.buffetItems,
              shopName: latestDataRef.current.shopName,
            },
          });
          return;
        }
        setStations(snapshot.stations);
        setReceipts(snapshot.receipts);
        setCustomers(snapshot.customers);
        setBuffetItems(snapshot.buffetItems);
        if (typeof snapshot.shopName === 'string' && snapshot.shopName.trim()) {
          const syncedName = snapshot.shopName.trim();
          setShopName(syncedName);
          setShowShopSetupModal(false);
          try {
            localStorage.setItem('gamenet_shop_name_v1', syncedName);
            localStorage.setItem('gamenet_shop_setup_done_v1', '1');
          } catch {}
        }
      },
    });

    lanClientRef.current = client;
    client.start();

    return () => {
      client.stop();
      if (lanClientRef.current === client) {
        lanClientRef.current = null;
      }
    };
  }, [
    lanConfig?.role,
    lanConfig?.port,
    lanConfig?.pin,
    lanConfig?.serverHost,
    lanConfig?.serverPort,
    lanConfig?.clientPin,
    lanConfig?.clientName,
  ]);

  const dispatchSyncAction = (type: SyncActionType, payload?: Record<string, unknown>) => {
    if (lanClientRef.current && lanConfig && lanConfig.role !== 'standalone') {
      lanClientRef.current.dispatch({
        id: createActionId(),
        type,
        payload,
      });
    }
  };

  const handleUpdateShopName = (nextName: string) => {
    const cleaned = nextName.trim().slice(0, 64);
    if (!cleaned) return;
    setShopName(cleaned);
    setShowShopSetupModal(false);
    try {
      localStorage.setItem('gamenet_shop_setup_done_v1', '1');
    } catch {}
    saveBrandingShopName(cleaned).catch(() => {});
    dispatchSyncAction('branding:set', { shopName: cleaned });
  };

  const handleSkipShopSetup = () => {
    setShowShopSetupModal(false);
    try {
      localStorage.setItem('gamenet_shop_setup_done_v1', '1');
    } catch {}
  };

  // Persistent Hardware-ID License & 7-Day Trial State
  const [licenseStatus, setLicenseStatus] = useState<LicenseStatus | null>(null);
  const [showActivationModal, setShowActivationModal] = useState(false);

  useEffect(() => {
    let active = true;
    const checkLicense = () => {
      fetchLicenseStatus()
        .then((st) => {
          if (active) setLicenseStatus(st);
        })
        .catch(() => {});
    };
    checkLicense();
    const timer = window.setInterval(checkLicense, 10 * 60 * 1000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const isClientMode = lanConfig?.role === 'client';
  const isClientServerAuthorized =
    isClientMode && lanConnectionState === 'connected' && Boolean(serverLicense?.activated);
  const isClientRestricted = Boolean(isClientMode && !isClientServerAuthorized);

  const isAppLocked = Boolean(
    lanConfig !== null &&
      lanConfig.role !== 'client' &&
      licenseStatus &&
      !licenseStatus.activated &&
      licenseStatus.isTrialExpired
  );

  useEffect(() => {
    if (isClientRestricted && currentTab !== 'settings') {
      setCurrentTab('settings');
    }
  }, [isClientRestricted, currentTab]);

  const handleSwitchToClientMode = async () => {
    try {
      const res = await saveLanConfig({ role: 'client' });
      setLanConfig(res.config);
      setCurrentTab('settings');
      setShowActivationModal(false);
    } catch {
      setLanConfig((prev) =>
        prev
          ? { ...prev, role: 'client' }
          : {
              role: 'client',
              port: 4545,
              pin: '',
              serverHost: '',
              serverPort: 4545,
              clientPin: '',
              clientName: isFa ? 'سیستم کلاینت' : 'Client PC',
            }
      );
      setCurrentTab('settings');
      setShowActivationModal(false);
    }
  };

  // Web Worker Background Ticker
  useEffect(() => {
    const cleanup = createBackgroundTicker(() => {
      const now = Date.now() + serverTimeOffsetRef.current;
      setCurrentTime(now);
    });
    return cleanup;
  }, []);

  // Monitor Station Expirations for Audio Alarms & Desktop Notifications
  useEffect(() => {
    stations.forEach((station) => {
      if (station.status === 'busy' && station.mode === 'prepaid') {
        const bill = calculateCurrentStationBill(station, currentTime);
        if (bill.isExpired && !expiredAlarmsTriggered.current.has(station.id)) {
          expiredAlarmsTriggered.current.add(station.id);
          playSynthesizedAlarm(alarmSound, alarmVolume);
          // Show desktop notification even if minimized or in background
          showStationExpiredNotification(station.name, station.customerName);
        }
      } else if (station.status === 'free') {
        expiredAlarmsTriggered.current.delete(station.id);
      }
    });
  }, [currentTime, stations, alarmSound, alarmVolume]);

  // 10-Day Automatic Receipt Retention (never alters customer debt ledger balances)
  useEffect(() => {
    if (lanConfig?.role === 'client') return;
    const runPrune = () => {
      const now = getSyncedNow();
      const cutoffTime = now - RECEIPT_RETENTION_MS;
      const currentList = latestDataRef.current.receipts;
      const pruned = pruneOldReceipts(currentList, now);
      if (pruned.length !== currentList.length) {
        setReceipts(pruned);
        dispatchSyncAction('receipts:prune-old', { cutoffTime });
      }
    };
    runPrune();
    const timer = window.setInterval(runPrune, 15 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [lanConfig?.role]);

  // LocalStorage Sync (skipped in client mode so server remains authoritative and local standalone data stays intact)
  useEffect(() => {
    if (lanConfig?.role === 'client') return;
    try {
      localStorage.setItem('gamenet_stations_v4', JSON.stringify(stations));
    } catch {}
  }, [stations, lanConfig?.role]);

  useEffect(() => {
    if (lanConfig?.role === 'client') return;
    try {
      localStorage.setItem('gamenet_receipts_v4', JSON.stringify(receipts));
    } catch {}
  }, [receipts, lanConfig?.role]);

  useEffect(() => {
    if (lanConfig?.role === 'client') return;
    try {
      localStorage.setItem('gamenet_customers_v4', JSON.stringify(customers));
    } catch {}
  }, [customers, lanConfig?.role]);

  useEffect(() => {
    if (lanConfig?.role === 'client') return;
    try {
      localStorage.setItem('gamenet_buffet_v4', JSON.stringify(buffetItems));
    } catch {}
  }, [buffetItems, lanConfig?.role]);

  useEffect(() => {
    localStorage.setItem('gamenet_alarm_sound', alarmSound);
  }, [alarmSound]);

  useEffect(() => {
    localStorage.setItem('gamenet_alarm_volume', String(alarmVolume));
  }, [alarmVolume]);

  // Direction & Theme sync
  useEffect(() => {
    document.documentElement.setAttribute('dir', isFa ? 'rtl' : 'ltr');
    document.documentElement.setAttribute('lang', lang);
  }, [isFa, lang]);

  useEffect(() => {
    localStorage.setItem('gamenet_theme', theme);
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.classList.toggle('dark', theme !== 'light');
  }, [theme]);

  useEffect(() => {
    localStorage.setItem('gamenet_view_mode', viewMode);
  }, [viewMode]);

  useEffect(() => {
    localStorage.setItem('gamenet_sidebar_collapsed', String(isSidebarCollapsed));
  }, [isSidebarCollapsed]);

  // Modals state
  const [activeStartModalStation, setActiveStartModalStation] = useState<Station | null>(null);
  const [activeInvoiceStation, setActiveInvoiceStation] = useState<Station | null>(null);
  const [activeTransferStation, setActiveTransferStation] = useState<Station | null>(null);
  const [activeBuffetStation, setActiveBuffetStation] = useState<Station | null>(null);
  const [activeEditStation, setActiveEditStation] = useState<Station | null>(null);
  const [activeNextRoundStation, setActiveNextRoundStation] = useState<Station | null>(null);
  const [activeEndMatchStation, setActiveEndMatchStation] = useState<Station | null>(null);
  const [activeExtendPrepaidStation, setActiveExtendPrepaidStation] = useState<Station | null>(null);
  const [showAddStationModal, setShowAddStationModal] = useState(false);
  const [transferNotice, setTransferNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!transferNotice) return;
    const timer = window.setTimeout(() => setTransferNotice(null), 4000);
    return () => clearTimeout(timer);
  }, [transferNotice]);

  // --- Handlers ---

  // 1. Start Session
  const handleConfirmStart = (config: {
    customerName: string;
    customerPhone?: string;
    controllersCount: number;
    mode: 'incremental' | 'prepaid';
    prepaidAmount: number;
    targetMinutes: number;
    matchInfo?: StationMatchInfo;
  }) => {
    if (!activeStartModalStation) return;
    const now = getSyncedNow();

    // Ask notification permission if prepaid mode
    if (config.mode === 'prepaid') {
      requestNotificationPermission().catch(() => {});
    }

    const startedStation: Station = {
      ...activeStartModalStation,
      status: 'busy',
      startTime: now,
      realStartTime: now,
      pausedAt: 0,
      elapsedOnPause: 0,
      customerName: config.customerName,
      customerPhone: config.customerPhone,
      controllersCount: config.controllersCount,
      mode: config.mode,
      prepaidAmount: config.prepaidAmount,
      targetMinutes: config.targetMinutes,
      isExpired: false,
      gamepadRounds: [
        {
          id: `gr-${now}`,
          pads: config.controllersCount,
          startTime: now,
        },
      ],
      sessionBuffetOrders: [],
      matchInfo: config.matchInfo,
    };

    setStations((prev) => prev.map((s) => (s.id === startedStation.id ? startedStation : s)));
    dispatchSyncAction('station:upsert', { station: startedStation });
    setActiveStartModalStation(null);
  };

  // 2. Pause / Resume Session (FIXED: Never resets to zero & always syncs to LAN!)
  const handlePauseResume = (station: Station) => {
    const now = getSyncedNow();
    const current = stations.find((s) => s.id === station.id) || station;
    let changedStation: Station | null = null;

    if (current.status === 'busy') {
      changedStation = {
        ...current,
        status: 'paused',
        pausedAt: now,
      };
    } else if (current.status === 'paused') {
      const pauseDuration = current.pausedAt ? Math.max(0, now - current.pausedAt) : 0;
      const newStartTime = current.startTime + pauseDuration;

      const updatedRounds = (current.gamepadRounds || []).map((r, idx, arr) => {
        if (idx === arr.length - 1 && !r.endTime) {
          return {
            ...r,
            startTime: r.startTime + pauseDuration,
          };
        }
        return r;
      });

      changedStation = {
        ...current,
        status: 'busy',
        startTime: newStartTime,
        pausedAt: undefined,
        gamepadRounds: updatedRounds,
      };
    }

    if (!changedStation) return;
    const finalized = changedStation;
    setStations((prev) => prev.map((s) => (s.id === finalized.id ? finalized : s)));
    dispatchSyncAction('station:upsert', { station: finalized });
  };

  // 3. Controller Count Change (e.g. 2 pads -> 3 pads)
  const handleControllerChange = (station: Station, newCount: number) => {
    const current = stations.find((s) => s.id === station.id) || station;
    if (current.status !== 'busy') return;
    const now = getSyncedNow();

    const updatedRounds = (current.gamepadRounds || []).map((r) => ({ ...r }));
    if (updatedRounds.length > 0) {
      const lastRound = updatedRounds[updatedRounds.length - 1];
      if (!lastRound.endTime) {
        lastRound.endTime = now;
        lastRound.durationSec = Math.max(0, Math.floor((now - lastRound.startTime) / 1000));
        lastRound.hourlyRate = lastRound.hourlyRate ?? getStationHourlyRate(current, lastRound.pads);
      }
    }

    updatedRounds.push({
      id: `gr-${now}`,
      pads: newCount,
      startTime: now,
      hourlyRate: getStationHourlyRate(current, newCount),
    });

    const changedStation: Station = {
      ...current,
      controllersCount: newCount,
      gamepadRounds: updatedRounds,
    };

    setStations((prev) => prev.map((s) => (s.id === changedStation.id ? changedStation : s)));
    dispatchSyncAction('station:upsert', { station: changedStation });
  };

  // 4. Versus Match: Record Round Loss and Advance to Next Game
  const handleConfirmNextRound = (stationId: string, loser: 'player1' | 'player2') => {
    const winner: 'player1' | 'player2' = loser === 'player1' ? 'player2' : 'player1';
    const now = getSyncedNow();
    const current = stations.find((s) => s.id === stationId);
    if (!current || !current.matchInfo) {
      setActiveNextRoundStation(null);
      return;
    }

    const bill = calculateCurrentStationBill(current, now);
    const existingRounds = current.matchInfo.rounds || [];
    const hasStoredTotals = existingRounds.every((r) => typeof r.durationSec === 'number' && typeof r.cost === 'number');
    const prevElapsed = hasStoredTotals
      ? existingRounds.reduce((sum, r) => sum + (r.durationSec || 0), 0)
      : existingRounds.length > 0
      ? Math.max(0, Math.floor((existingRounds[existingRounds.length - 1].timestamp - (current.realStartTime || current.startTime)) / 1000))
      : 0;
    const prevCost = hasStoredTotals
      ? existingRounds.reduce((sum, r) => sum + (r.cost || 0), 0)
      : existingRounds.length > 0
      ? calculateCurrentStationBill(current, existingRounds[existingRounds.length - 1].timestamp).totalStationCost
      : 0;

    const roundDurationSec = Math.max(0, bill.elapsedSeconds - prevElapsed);
    const roundCost = Math.max(0, bill.totalStationCost - prevCost);

    const currentRound = current.matchInfo.currentRound || 1;
    const newScore1 = loser === 'player2' ? (current.matchInfo.score1 || 0) + 1 : (current.matchInfo.score1 || 0);
    const newScore2 = loser === 'player1' ? (current.matchInfo.score2 || 0) + 1 : (current.matchInfo.score2 || 0);

    const newRounds = [
      ...existingRounds,
      {
        roundNumber: currentRound,
        loser,
        winner,
        timestamp: current.status === 'paused' && current.pausedAt ? current.pausedAt : now,
        durationSec: roundDurationSec,
        cost: roundCost,
      },
    ];

    const changedStation: Station = {
      ...current,
      matchInfo: {
        ...current.matchInfo,
        score1: newScore1,
        score2: newScore2,
        currentRound: currentRound + 1,
        rounds: newRounds,
      },
    };

    setStations((prev) => prev.map((s) => (s.id === changedStation.id ? changedStation : s)));
    dispatchSyncAction('station:upsert', { station: changedStation });
    setActiveNextRoundStation(null);
  };

  // 5. Session Buffet Order
  const handleAddSessionBuffetOrders = (stationId: string, orders: SessionBuffetOrder[]) => {
    setStations((prev) =>
      prev.map((s) => {
        if (s.id !== stationId) return s;
        return {
          ...s,
          sessionBuffetOrders: [...(s.sessionBuffetOrders || []), ...orders],
        };
      })
    );
    dispatchSyncAction('station:add-buffet', { stationId, orders });
    setActiveBuffetStation(null);
  };

  // 6. Transfer Station (atomic update inside setStations so game data is never lost)
  const handleConfirmTransfer = (sourceId: string, targetId: string) => {
    if (!sourceId || !targetId || sourceId === targetId) return;
    const now = getSyncedNow();
    const currentSource = stations.find((s) => s.id === sourceId);
    const currentTarget = stations.find((s) => s.id === targetId);
    if (!currentSource || !currentTarget || currentSource.status === 'free' || currentTarget.status !== 'free') {
      return;
    }

    const isPaused = currentSource.status === 'paused';
    const targetCat = currentTarget.category === 'ps5' ? 'console' : currentTarget.category;

    if (expiredAlarmsTriggered.current.has(sourceId) && currentSource.isExpired) {
      expiredAlarmsTriggered.current.add(targetId);
    }
    expiredAlarmsTriggered.current.delete(sourceId);

    setStations((prev) => {
      const source = prev.find((s) => s.id === sourceId);
      const target = prev.find((s) => s.id === targetId);
      if (!source || !target || source.status === 'free' || target.status !== 'free') {
        return prev;
      }

      const sourcePaused = source.status === 'paused';
      const effectivePausedAt = sourcePaused ? (source.pausedAt || now) : 0;
      const effectiveNow = sourcePaused ? effectivePausedAt : now;
      const pads = source.controllersCount || 1;

      const sourceRounds = (source.gamepadRounds || []).map((r) => ({ ...r }));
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

      return prev.map((s) => {
        if (s.id === sourceId) {
          return {
            ...s,
            status: 'free' as const,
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
        if (s.id === targetId) {
          return {
            ...s,
            status: sourcePaused ? ('paused' as const) : ('busy' as const),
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
            sessionBuffetOrders: [...(source.sessionBuffetOrders || [])],
            matchInfo: source.matchInfo ? { ...source.matchInfo } : undefined,
          };
        }
        return s;
      });
    });

    dispatchSyncAction('station:transfer', { sourceId, targetId });

    if (selectedCategory !== 'all' && selectedCategory !== targetCat) {
      setSelectedCategory('all');
    }
    if (selectedStatusFilter === 'free' || (selectedStatusFilter === 'busy' && isPaused)) {
      setSelectedStatusFilter('all');
    }
    setTransferNotice(
      isFa
        ? `بازی با موفقیت از «${currentSource.name}» به «${currentTarget.name}» منتقل شد.`
        : `Session transferred from ${currentSource.name} to ${currentTarget.name}.`
    );

    setActiveTransferStation(null);
  };

  // 7. Open Checkout & Freezing Timer
  // Instantly halts the timer when checkout is clicked. Routes to EndMatchModal if versus match, or InvoiceModal.
  const handleOpenCheckout = (station: Station) => {
    const now = getSyncedNow();
    let updatedStation = station;
    if (station.status === 'busy') {
      updatedStation = {
        ...station,
        status: 'paused' as const,
        pausedAt: now,
      };
      setStations((prev) =>
        prev.map((s) => (s.id === station.id ? updatedStation : s))
      );
      dispatchSyncAction('station:upsert', { station: updatedStation });
    }

    if (updatedStation.matchInfo) {
      setActiveEndMatchStation(updatedStation);
    } else {
      setActiveInvoiceStation(updatedStation);
    }
  };

  // 8. Versus Match: Conclude Final Round & Settle Debtor / Loser
  const handleConfirmEndMatch = (
    stationId: string,
    outcome: 'player1_loss' | 'player2_loss' | 'skip'
  ) => {
    const station = stations.find((s) => s.id === stationId);
    if (!station || !station.matchInfo) {
      setActiveEndMatchStation(null);
      return;
    }

    const now = getSyncedNow();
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

    setStations((prev) =>
      prev.map((s) => (s.id === stationId ? finalizedStation : s))
    );
    dispatchSyncAction('station:upsert', { station: finalizedStation });
    setActiveEndMatchStation(null);
    setActiveInvoiceStation(finalizedStation);
  };

  // 9. Checkout & Settlement
  const handleConfirmCheckout = (paymentData: {
    stationId: string;
    discount: number;
    paymentMethod: 'pos' | 'cash' | 'debt';
    customerId?: string;
    customerName?: string;
    note?: string;
    stationCost?: number;
    overtimeCost?: number;
    overtimeIncluded?: boolean;
  }) => {
    const station = stations.find((s) => s.id === paymentData.stationId);
    if (!station) return;

    const now = getSyncedNow();
    const bill = calculateCurrentStationBill(station, now);
    const effectiveStationCost =
      typeof paymentData.stationCost === 'number'
        ? Math.max(0, paymentData.stationCost)
        : bill.totalStationCost;
    const finalAmount = Math.max(0, effectiveStationCost + bill.totalBuffetCost - paymentData.discount);
    const finalCustomer = paymentData.customerName || station.customerName || (isFa ? 'مشتری آزاد' : 'Guest');

    const matchSummaryText = station.matchInfo
      ? `${station.matchInfo.player1} (${station.matchInfo.score1 || 0}) - (${station.matchInfo.score2 || 0}) ${station.matchInfo.player2}`
      : undefined;

    let matchDetailsData: SessionReceipt['matchDetails'] = undefined;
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

    let customerUpdate:
      | {
          customerId: string;
          tx: {
            id: string;
            date: string;
            amount: number;
            description: string;
            type: 'debt';
          };
        }
      | undefined;

    // If Debt payment, add to customer ledger
    if (paymentData.paymentMethod === 'debt' && paymentData.customerId) {
      const tx = {
        id: `tx-${now}-${Math.random().toString(36).slice(2, 5)}`,
        date: formatPersianDateTime(now),
        amount: finalAmount,
        description: `فاکتور بازی ${station.name} (${Math.round(bill.elapsedSeconds / 60)} دقیقه)`,
        type: 'debt' as const,
      };
      customerUpdate = { customerId: paymentData.customerId, tx };

      setCustomers((prev) =>
        prev.map((c) => {
          if (c.id === paymentData.customerId) {
            return {
              ...c,
              balance: c.balance + finalAmount,
              history: [tx, ...c.history],
            };
          }
          return c;
        })
      );
    }

    // Create receipt
    const receipt: SessionReceipt = {
      id: `rec-${now}-${Math.random().toString(36).slice(2, 5)}`,
      receiptNumber: String(Math.floor(100000 + Math.random() * 900000)),
      stationId: station.id,
      stationName: station.name,
      category: station.category,
      customerName: finalCustomer,
      customerPhone: station.customerPhone,
      startTime: station.realStartTime || station.startTime,
      endTime: now,
      durationMinutes: Math.round(bill.elapsedSeconds / 60),
      durationSeconds: bill.elapsedSeconds,
      controllersCount: station.controllersCount || 1,
      gamepadBreakdown: bill.roundsBreakdown.map((r) => ({
        pads: r.pads,
        minutes: Math.round(r.durationSec / 60),
        durationSec: r.durationSec,
        cost: r.cost,
      })),
      stationCost: effectiveStationCost,
      overtimeCost: paymentData.overtimeCost,
      overtimeIncluded: paymentData.overtimeIncluded,
      buffetOrders: station.sessionBuffetOrders || [],
      buffetCost: bill.totalBuffetCost,
      discount: paymentData.discount,
      finalAmount,
      paymentMethod: paymentData.paymentMethod,
      customerId: paymentData.paymentMethod === 'debt' ? paymentData.customerId : undefined,
      debtTxId: customerUpdate?.tx.id,
      date: formatPersianDateTime(now),
      note: paymentData.note,
      matchSummary: matchSummaryText,
      matchDetails: matchDetailsData,
    };

    setReceipts((prev) => [receipt, ...prev]);

    // Free station
    setStations((prev) =>
      prev.map((s) => {
        if (s.id === station.id) {
          return {
            ...s,
            status: 'free' as const,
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
        return s;
      })
    );

    dispatchSyncAction('station:checkout', {
      stationId: station.id,
      receipt,
      customerUpdate,
    });

    setActiveInvoiceStation(null);
  };

  // 9b. Prepaid Top-Up (automatically deducts any accumulated overtime from added prepaid credit)
  const handleConfirmExtendPrepaid = (
    stationId: string,
    addedAmount: number,
    addedMinutes: number
  ) => {
    const current = stations.find((s) => s.id === stationId);
    if (!current || current.mode !== 'prepaid' || current.status === 'free' || addedAmount <= 0) {
      setActiveExtendPrepaidStation(null);
      return;
    }

    const now = getSyncedNow();
    const bill = calculateCurrentStationBill(current, now);
    const hourlyRate = getStationHourlyRate(current, current.controllersCount || 1);
    const newPrepaidAmount = bill.initialPrepaidAmount + addedAmount;
    const newRemainingBalance = Math.max(0, newPrepaidAmount - bill.totalStationCost);
    const newIsExpired = newRemainingBalance <= 0;
    const newTargetMinutes =
      hourlyRate > 0
        ? Math.max(1, Math.round((newPrepaidAmount / hourlyRate) * 60))
        : (current.targetMinutes || 0) + addedMinutes;

    const updatedStation: Station = {
      ...current,
      prepaidAmount: newPrepaidAmount,
      targetMinutes: newTargetMinutes,
      isExpired: newIsExpired,
    };

    if (!newIsExpired) {
      expiredAlarmsTriggered.current.delete(stationId);
    }

    setStations((prev) => prev.map((s) => (s.id === stationId ? updatedStation : s)));
    dispatchSyncAction('station:upsert', { station: updatedStation });
    setActiveExtendPrepaidStation(null);
  };

  // 8. Reset shift
  const handleResetShift = () => {
    setStations((prev) =>
      prev.map((s) => ({
        ...s,
        status: 'free' as const,
        startTime: 0,
        realStartTime: 0,
        pausedAt: 0,
        elapsedOnPause: 0,
        customerName: '',
        prepaidAmount: 0,
        targetMinutes: 0,
        controllersCount: 1,
        isExpired: false,
        gamepadRounds: [],
        sessionBuffetOrders: [],
        matchInfo: undefined,
      }))
    );
    expiredAlarmsTriggered.current.clear();
    dispatchSyncAction('stations:reset-shift');
  };

  // 9. Delete Individual Receipt (with optional debt ledger reversal & LAN sync)
  const handleDeleteReceipt = (receiptId: string, revertCustomerDebt: boolean) => {
    const target = receipts.find((r) => r.id === receiptId);
    if (!target) return;

    setReceipts((prev) => prev.filter((r) => r.id !== receiptId));

    if (revertCustomerDebt && target.paymentMethod === 'debt' && target.finalAmount > 0) {
      setCustomers((prev) =>
        prev.map((c) => {
          const matchById = target.customerId && c.id === target.customerId;
          const matchByName =
            !target.customerId &&
            target.customerName &&
            c.name.trim().toLowerCase() === target.customerName.trim().toLowerCase();
          if (!matchById && !matchByName) return c;

          const history = Array.isArray(c.history) ? c.history : [];
          let nextHistory = history;
          let delta = target.finalAmount;
          if (target.debtTxId) {
            const foundTx = history.find((h) => h.id === target.debtTxId);
            if (foundTx) {
              delta = foundTx.amount || target.finalAmount;
              nextHistory = history.filter((h) => h.id !== target.debtTxId);
            }
          }
          return {
            ...c,
            balance: c.balance - delta,
            history: nextHistory,
          };
        })
      );
    }

    dispatchSyncAction('receipt:delete', { receiptId, revertCustomerDebt });
  };

  // 9c. Delete Full Day Receipts (with optional debt ledger reversal & LAN sync)
  const handleDeleteDayReceipts = (receiptIds: string[], revertCustomerDebt: boolean) => {
    if (!receiptIds || receiptIds.length === 0) return;
    const idSet = new Set(receiptIds);
    const targets = receipts.filter((r) => idSet.has(r.id));
    if (targets.length === 0) return;

    setReceipts((prev) => prev.filter((r) => !idSet.has(r.id)));

    if (revertCustomerDebt) {
      const debtTargets = targets.filter(
        (t) => t.paymentMethod === 'debt' && Number(t.finalAmount || 0) > 0
      );
      if (debtTargets.length > 0) {
        setCustomers((prev) =>
          prev.map((c) => {
            let nextBalance = c.balance;
            let nextHistory = Array.isArray(c.history) ? [...c.history] : [];
            let modified = false;

            for (const target of debtTargets) {
              const matchById = target.customerId && c.id === target.customerId;
              const matchByName =
                !target.customerId &&
                target.customerName &&
                c.name.trim().toLowerCase() === target.customerName.trim().toLowerCase();
              if (!matchById && !matchByName) continue;

              modified = true;
              let delta = target.finalAmount;
              if (target.debtTxId) {
                const foundTx = nextHistory.find((h) => h.id === target.debtTxId);
                if (foundTx) {
                  delta = foundTx.amount || target.finalAmount;
                  nextHistory = nextHistory.filter((h) => h.id !== target.debtTxId);
                }
              }
              nextBalance -= delta;
            }

            return modified ? { ...c, balance: nextBalance, history: nextHistory } : c;
          })
        );
      }
    }

    dispatchSyncAction('receipts:delete-day', { receiptIds, revertCustomerDebt });
  };

  // 9d. Buffet Direct POS Checkout (Cash / POS / Customer Debt Ledger)
  const handleConfirmBuffetCheckout = ({
    receipt,
    customerId,
  }: {
    receipt: SessionReceipt;
    customerId?: string;
  }) => {
    let finalReceipt = receipt;
    let customerUpdate:
      | {
          customerId: string;
          tx: {
            id: string;
            date: string;
            amount: number;
            description: string;
            type: 'debt';
          };
        }
      | undefined;

    if (receipt.paymentMethod === 'debt' && customerId && receipt.finalAmount > 0) {
      const tx = {
        id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        date: receipt.date,
        amount: receipt.finalAmount,
        description: `خرید بوفه (فاکتور #${receipt.receiptNumber})`,
        type: 'debt' as const,
      };
      customerUpdate = { customerId, tx };
      finalReceipt = { ...receipt, customerId, debtTxId: tx.id };

      setCustomers((prev) =>
        prev.map((c) =>
          c.id === customerId
            ? {
                ...c,
                balance: c.balance + receipt.finalAmount,
                history: [tx, ...c.history],
              }
            : c
        )
      );
    }

    setReceipts((prev) => [finalReceipt, ...prev]);
    dispatchSyncAction('buffet:checkout', { receipt: finalReceipt, customerUpdate });
  };

  // 10. Full Backup & Restore
  const handleBackupAll = () => {
    const fullBackup = {
      version: '4.1',
      exportDate: new Date().toISOString(),
      shopName,
      stations,
      receipts,
      customers,
      buffetItems,
      alarmSound,
      alarmVolume,
    };
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(fullBackup, null, 2));
    const a = document.createElement('a');
    a.href = dataStr;
    a.download = `gamenet_backup_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handleRestoreAll = (jsonStr: string) => {
    try {
      const data = JSON.parse(jsonStr);
      if (data.stations) setStations(data.stations);
      if (data.receipts) setReceipts(data.receipts);
      if (data.customers) setCustomers(data.customers);
      if (data.buffetItems) setBuffetItems(data.buffetItems);
      if (typeof data.shopName === 'string' && data.shopName.trim()) {
        handleUpdateShopName(data.shopName);
      }
      if (data.alarmSound) setAlarmSound(data.alarmSound);
      if (data.alarmVolume !== undefined) setAlarmVolume(data.alarmVolume);
      dispatchSyncAction('db:restore', {
        stations: data.stations,
        receipts: data.receipts,
        customers: data.customers,
        buffetItems: data.buffetItems,
        shopName: typeof data.shopName === 'string' ? data.shopName.trim() : undefined,
      });
      alert(isFa ? 'اطلاعات با موفقیت بازیابی شد!' : 'Data restored successfully!');
    } catch {
      alert(isFa ? 'فایل نامعتبر است!' : 'Invalid backup JSON file.');
    }
  };

  // Filtered Stations for main grid
  const filteredStations = stations.filter((station) => {
    const isStationConsole = station.category === 'console' || station.category === 'ps5';
    const matchesCategory =
      selectedCategory === 'all'
        ? true
        : selectedCategory === 'console'
        ? isStationConsole
        : station.category === selectedCategory;

    const matchesStatus =
      selectedStatusFilter === 'all'
        ? true
        : selectedStatusFilter === 'busy'
        ? station.status === 'busy'
        : selectedStatusFilter === 'free'
        ? station.status === 'free'
        : selectedStatusFilter === 'expired'
        ? station.isExpired || calculateCurrentStationBill(station, currentTime).isExpired
        : true;

    const matchesSearch =
      station.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (station.customerName || '').toLowerCase().includes(searchQuery.toLowerCase());

    return matchesCategory && matchesStatus && matchesSearch;
  });

  const activeStationsList = stations.filter((s) => s.status !== 'free');
  const activeCount = activeStationsList.length;
  const freeCount = stations.length - activeCount;
  const expiredStationsCount = stations.filter(
    (s) => s.status !== 'free' && (s.isExpired || calculateCurrentStationBill(s, currentTime).isExpired)
  ).length;
  const liveRunningRevenue = activeStationsList.reduce(
    (sum, s) => sum + calculateCurrentStationBill(s, currentTime).grandTotal,
    0
  );
  const livePlayersOrPads = activeStationsList.reduce((sum, s) => sum + (s.controllersCount || 1), 0);

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-[var(--app-bg)] text-slate-900 dark:text-slate-100 flex font-sans antialiased selection:bg-indigo-600 selection:text-white transition-colors duration-200">
      {showSplash && (
        <SplashScreen
          shopName={shopName}
          lang={lang}
          onFinish={handleFinishSplash}
        />
      )}
      {/* Navigation Sidebar */}
      <Sidebar
        currentTab={currentTab}
        onTabChange={setCurrentTab}
        lang={lang}
        onToggleLang={() => setLang(lang === 'fa' ? 'en' : 'fa')}
        activeStationsCount={activeCount}
        totalStationsCount={stations.length}
        alarmSound={alarmSound}
        alarmVolume={alarmVolume}
        isCollapsed={isSidebarCollapsed}
        onToggleCollapse={() => setIsSidebarCollapsed((prev) => !prev)}
        isMobileOpen={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
        shopName={shopName}
        clientLocked={isClientRestricted}
      />

      {/* Main Content Area */}
      <main className="flex-1 min-w-0 h-screen overflow-y-auto flex flex-col">
        {/* Top Header Bar */}
        <header className="sticky top-0 z-20 bg-white/90 dark:bg-[var(--app-header)] backdrop-blur-md border-b border-slate-200 dark:border-slate-800/80 px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setIsMobileSidebarOpen(true)}
              className="lg:hidden p-2 rounded-xl bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700/60"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white truncate">
              {currentTab === 'stations' && (isFa ? 'میزها و کنسول‌های بازی' : 'Gaming Stations Desk')}
              {currentTab === 'dashboard' && (isFa ? 'داشبورد جامع و آمار لحظه‌ای' : 'Management Dashboard')}
              {currentTab === 'buffet' && (isFa ? 'صندوق فروش مستقیم بوفه' : 'Buffet & Cafe POS')}
              {currentTab === 'customers' && (isFa ? 'دفتر حساب دفتری و نسیه مشتریان' : 'Customer Ledger & Debt')}
              {currentTab === 'tournaments' && (isFa ? 'مسابقات و باخت‌حساب راند به راند' : 'Tournaments & Versus Matches')}
              {currentTab === 'reports' && (isFa ? 'سوابق فاکتورها و گزارشات مالی' : 'Invoices & Reports')}
              {currentTab === 'settings' &&
                (isClientRestricted
                  ? isFa
                    ? 'شبکه و اتصال به سرور فعال‌شده'
                    : 'Network & Activated Server Connection'
                  : isFa
                  ? 'تنظیمات ظاهر، آلارم و سیستم'
                  : 'System & Appearance Settings')}
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* LAN Sync Role / Status Quick Button */}
            {lanConfig && (
              <button
                type="button"
                onClick={() => setCurrentTab('settings')}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium flex items-center gap-1.5 transition-colors border tabular-nums ${
                  lanConfig.role === 'standalone'
                    ? 'bg-slate-100 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-800'
                    : lanConnectionState === 'connected'
                    ? lanConfig.role === 'client' && !serverLicense?.activated
                      ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-700/50'
                      : 'bg-emerald-50 dark:bg-emerald-950/35 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-700/40'
                    : lanConnectionState === 'auth_error'
                    ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-700/50'
                    : 'bg-amber-50 dark:bg-amber-950/35 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-700/45'
                }`}
                title={isFa ? 'تنظیمات اتصال شبکه داخلی (سرور و کلاینت)' : 'LAN Server/Client Sync Settings'}
              >
                {lanConfig.role === 'standalone' ? (
                  <Network className="w-3.5 h-3.5" />
                ) : lanConnectionState === 'connected' ? (
                  <Wifi className="w-3.5 h-3.5" />
                ) : (
                  <WifiOff className="w-3.5 h-3.5" />
                )}
                <span className="hidden lg:inline">
                  {lanConfig.role === 'standalone'
                    ? isFa
                      ? 'شبکه (تک‌سیستمه)'
                      : 'Standalone'
                    : lanConfig.role === 'server'
                    ? isFa
                      ? `سرور شبکه (${toPersianDigits(lanClients.filter((c) => !c.isHost).length)} کلاینت)`
                      : `Server (${lanClients.filter((c) => !c.isHost).length} clients)`
                    : lanConnectionState === 'connected'
                    ? serverLicense?.activated
                      ? isFa
                        ? 'کلاینت متصل (سرور فعال)'
                        : 'Client Connected'
                      : isFa
                      ? 'سرور فعال نشده'
                      : 'Server Unactivated'
                    : lanConnectionState === 'auth_error'
                    ? isFa
                      ? 'خطای پین شبکه'
                      : 'Invalid LAN PIN'
                    : isFa
                    ? 'در حال اتصال...'
                    : 'Reconnecting...'}
                </span>
              </button>
            )}

            {/* License / Trial Status Button */}
            {licenseStatus && (
              <button
                type="button"
                onClick={() => setShowActivationModal(true)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium flex items-center gap-1.5 transition-colors border tabular-nums ${
                  isClientMode
                    ? isClientServerAuthorized
                      ? 'bg-emerald-50 dark:bg-emerald-950/35 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-700/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/45'
                      : lanConnectionState === 'connected'
                      ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-700/50 hover:bg-rose-100 dark:hover:bg-rose-900/50'
                      : 'bg-cyan-50 dark:bg-cyan-950/35 text-cyan-700 dark:text-cyan-300 border-cyan-200 dark:border-cyan-700/45 hover:bg-cyan-100 dark:hover:bg-cyan-900/45'
                    : licenseStatus.activated
                    ? 'bg-emerald-50 dark:bg-emerald-950/35 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-700/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/45'
                    : licenseStatus.daysRemaining <= 2
                    ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-700/50 hover:bg-rose-100 dark:hover:bg-rose-900/50'
                    : 'bg-amber-50 dark:bg-amber-950/35 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-700/45 hover:bg-amber-100 dark:hover:bg-amber-900/45'
                }`}
                title={isFa ? 'وضعیت فعال‌سازی و کد دستگاه' : 'License & Activation'}
              >
                {licenseStatus.activated || isClientServerAuthorized ? (
                  <ShieldCheck className="w-3.5 h-3.5" />
                ) : (
                  <KeyRound className="w-3.5 h-3.5" />
                )}
                <span className="hidden md:inline">
                  {isClientMode
                    ? isClientServerAuthorized
                      ? isFa
                        ? 'کلاینت (سرور فعال‌شده)'
                        : 'Client (Server Licensed)'
                      : lanConnectionState === 'connected'
                      ? isFa
                        ? 'سرور فعال نشده است'
                        : 'Server Not Activated'
                      : isFa
                      ? 'حالت کلاینت (بدون نیاز به لایسنس)'
                      : 'Client Mode'
                    : licenseStatus.activated
                    ? isFa
                      ? 'نسخه فعال‌شده'
                      : 'Activated'
                    : isFa
                    ? `نسخه آزمایشی (${toPersianDigits(licenseStatus.daysRemaining)} روز) • فعال‌سازی`
                    : `Trial (${licenseStatus.daysRemaining}d left)`}
                </span>
              </button>
            )}

            {/* Desktop Notification Status / Test Button */}
            <button
              onClick={handleToggleOrTestNotification}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium flex items-center gap-1.5 transition-colors border ${
                notificationStatus === 'granted'
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-700/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/50'
                  : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-700/50 hover:bg-amber-100 dark:hover:bg-amber-900/50'
              }`}
              title={
                notificationStatus === 'granted'
                  ? (isFa ? 'اعلان هنگام مینیمایز بودن فعال است (کلیک برای تست)' : 'Alerts active when minimized (click to test)')
                  : (isFa ? 'کلیک کنید تا اعلان ویندوز/دسکتاپ هنگام مینیمایز فعال شود' : 'Click to enable desktop alerts when minimized')
              }
            >
              <Bell className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {notificationStatus === 'granted'
                  ? (isFa ? 'اعلان پس‌زمینه فعال' : 'Alerts Active')
                  : (isFa ? 'فعال‌سازی اعلان مینیمایز' : 'Enable Alerts')}
              </span>
            </button>

            {currentTab === 'stations' && !isClientRestricted && (
              <button
                onClick={() => setShowAddStationModal(true)}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white shadow-md shadow-indigo-900/20 dark:shadow-indigo-900/40 flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>{isFa ? 'افزودن کنسول / میز' : 'Add Station'}</span>
              </button>
            )}
          </div>
        </header>

        {/* Client Disconnect / PIN / Unactivated Server Warning Banner */}
        {isClientRestricted && (
          <div className={`mx-4 sm:mx-6 mt-4 p-3 rounded-xl border text-xs font-semibold flex flex-wrap items-center justify-between gap-2 ${
            lanConnectionState === 'auth_error' || (lanConnectionState === 'connected' && !serverLicense?.activated)
              ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-300 dark:border-rose-700/60 text-rose-800 dark:text-rose-200'
              : 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-700/60 text-amber-800 dark:text-amber-200'
          }`}>
            <div className="flex items-center gap-2">
              {lanConnectionState === 'connected' ? (
                <AlertCircle className="w-4 h-4 shrink-0" />
              ) : (
                <WifiOff className="w-4 h-4 shrink-0" />
              )}
              <span>
                {lanConnectionState === 'connected' && !serverLicense?.activated
                  ? isFa
                    ? 'اتصال به سرور برقرار است، اما سرور اصلی فعال‌سازی نشده است. سایر تب‌ها تا زمان فعال‌سازی سرور قفل می‌مانند.'
                    : 'Connected to server, but the main server is not activated yet. Other tabs remain locked until the server is activated.'
                  : lanConnectionState === 'auth_error'
                  ? isFa
                    ? 'کد پین اتصال به سیستم سرور اشتباه است. لطفاً کد پین صحیح را در تنظیمات شبکه وارد کنید.'
                    : 'Invalid pairing PIN. Please check the server PIN in Network Settings.'
                  : isFa
                  ? 'در حالت کلاینت تا زمان اتصال به یک سرور فعال‌شده، فقط تب شبکه در دسترس است.'
                  : 'In Client Mode, only the Network tab is available until connected to an activated server.'}
              </span>
            </div>
            {currentTab !== 'settings' && (
              <button
                type="button"
                onClick={() => setCurrentTab('settings')}
                className="px-3 py-1 rounded-lg bg-white dark:bg-slate-900 border border-current/25 text-xs font-bold hover:opacity-90 transition-opacity"
              >
                {isFa ? 'تنظیمات شبکه' : 'Network Settings'}
              </button>
            )}
          </div>
        )}

        {/* Tab Content Body */}
        <div className="p-4 sm:p-6 flex-1">
          {/* TAB 1: STATIONS DESK */}
          {!isClientRestricted && currentTab === 'stations' && (
            <div className="space-y-4">
              {/* Category Summary Header */}
              <CategorySummaries
                stations={stations}
                selectedCategory={selectedCategory}
                onSelectCategory={setSelectedCategory}
                lang={lang}
              />

              {/* Live Shift Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="px-4 py-3 rounded-2xl bg-white dark:bg-[var(--app-surface)] border border-slate-200 dark:border-slate-800/80 flex items-center justify-between gap-3 shadow-xs dark:shadow-none">
                  <div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                      {isFa ? 'مبلغ جاری ایستگاه‌های فعال' : 'Live Active Revenue'}
                    </div>
                    <div className="text-sm sm:text-base font-mono tabular-nums font-black text-emerald-600 dark:text-emerald-400 mt-0.5">
                      {formatCurrency(liveRunningRevenue, lang)}
                    </div>
                  </div>
                  <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <Wallet className="w-4 h-4" />
                  </div>
                </div>

                <div className="px-4 py-3 rounded-2xl bg-white dark:bg-[var(--app-surface)] border border-slate-200 dark:border-slate-800/80 flex items-center justify-between gap-3 shadow-xs dark:shadow-none">
                  <div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                      {isFa ? 'وضعیت میزها (مشغول / آزاد)' : 'Stations (Busy / Free)'}
                    </div>
                    <div className="text-sm sm:text-base font-mono tabular-nums font-black text-slate-900 dark:text-white mt-0.5">
                      <span className="text-indigo-600 dark:text-indigo-400">{toPersianDigits(activeCount)}</span>
                      <span className="text-slate-400 mx-1">/</span>
                      <span className="text-emerald-600 dark:text-emerald-400">{toPersianDigits(freeCount)}</span>
                    </div>
                  </div>
                  <div className="w-9 h-9 rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                    <Activity className="w-4 h-4" />
                  </div>
                </div>

                <div className="px-4 py-3 rounded-2xl bg-white dark:bg-[var(--app-surface)] border border-slate-200 dark:border-slate-800/80 flex items-center justify-between gap-3 shadow-xs dark:shadow-none">
                  <div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                      {isFa ? 'دسته‌ها / بازیکنان فعال' : 'Active Pads / Players'}
                    </div>
                    <div className="text-sm sm:text-base font-mono tabular-nums font-black text-purple-600 dark:text-purple-400 mt-0.5">
                      {isFa ? `${toPersianDigits(livePlayersOrPads)} عدد` : `${livePlayersOrPads} Active`}
                    </div>
                  </div>
                  <div className="w-9 h-9 rounded-xl bg-purple-500/15 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
                    <Gamepad2 className="w-4 h-4" />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedStatusFilter(expiredStationsCount > 0 ? 'expired' : 'all')}
                  className={`px-4 py-3 rounded-2xl border flex items-center justify-between gap-3 text-start transition-colors shadow-xs dark:shadow-none ${
                    expiredStationsCount > 0
                      ? 'bg-rose-50 dark:bg-rose-950/30 border-rose-300 dark:border-rose-500/50 hover:bg-rose-100 dark:hover:bg-rose-950/50'
                      : 'bg-white dark:bg-[var(--app-surface)] border-slate-200 dark:border-slate-800/80'
                  }`}
                >
                  <div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                      {isFa ? 'هشدار پایان شارژ' : 'Expired Alerts'}
                    </div>
                    <div
                      className={`text-sm sm:text-base font-mono tabular-nums font-black mt-0.5 ${
                        expiredStationsCount > 0
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {isFa
                        ? expiredStationsCount > 0
                          ? `${toPersianDigits(expiredStationsCount)} مورد فوری`
                          : 'بدون هشدار'
                        : expiredStationsCount > 0
                        ? `${expiredStationsCount} Expired`
                        : 'All Clear'}
                    </div>
                  </div>
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      expiredStationsCount > 0
                        ? 'bg-rose-500/20 text-rose-600 dark:text-rose-400 animate-pulse'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                    }`}
                  >
                    <AlertCircle className="w-4 h-4" />
                  </div>
                </button>
              </div>

              {/* Search, Status Filters & View Mode Switcher */}
              <div className="flex flex-col md:flex-row items-center justify-between gap-3 p-3 rounded-2xl bg-white dark:bg-[var(--app-surface)] border border-slate-200 dark:border-slate-800/80 shadow-xs dark:shadow-none">
                <div className="relative w-full md:w-72">
                  <Search className="w-4 h-4 text-slate-400 absolute right-3 top-2.5" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={isFa ? 'جستجوی شماره میز یا نام بازیکن...' : 'Search station or player...'}
                    className="w-full pr-9 pl-3 py-1.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between md:justify-end gap-2 w-full md:w-auto">
                  <div className="flex items-center gap-1.5 overflow-x-auto">
                    <span className="text-xs text-slate-500 dark:text-slate-400 font-medium ml-1 hidden xl:inline">
                      {isFa ? 'فیلتر وضعیت:' : 'Status:'}
                    </span>
                    {[
                      { id: 'all', labelFa: 'همه', labelEn: 'All' },
                      { id: 'busy', labelFa: 'مشغول', labelEn: 'Active' },
                      { id: 'free', labelFa: 'آماده', labelEn: 'Available' },
                      { id: 'expired', labelFa: 'پایان شارژ/زمان', labelEn: 'Expired' },
                    ].map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setSelectedStatusFilter(f.id as typeof selectedStatusFilter)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap transition-colors ${
                          selectedStatusFilter === f.id
                            ? 'bg-indigo-600 text-white font-bold shadow-xs'
                            : 'bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {isFa ? f.labelFa : f.labelEn}
                      </button>
                    ))}
                  </div>

                  {/* View Mode Toggle: Cards vs Compact Table */}
                  <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shrink-0">
                    <button
                      type="button"
                      onClick={() => setViewMode('cards')}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                        viewMode === 'cards'
                          ? 'bg-white dark:bg-indigo-600 text-indigo-700 dark:text-white shadow-xs'
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <LayoutGrid className="w-3.5 h-3.5" />
                      <span>{isFa ? 'نمای کارتی' : 'Cards'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('compact')}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                        viewMode === 'compact'
                          ? 'bg-white dark:bg-indigo-600 text-indigo-700 dark:text-white shadow-xs'
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <List className="w-3.5 h-3.5" />
                      <span>{isFa ? 'نمای فشرده' : 'Compact'}</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Transfer Confirmation Banner */}
              {transferNotice && (
                <div className="p-3 rounded-xl bg-cyan-50 dark:bg-cyan-950/60 border border-cyan-300 dark:border-cyan-500/50 text-cyan-800 dark:text-cyan-200 text-xs font-semibold flex items-center justify-between animate-in fade-in">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
                    <span>{transferNotice}</span>
                  </div>
                  <button
                    onClick={() => setTransferNotice(null)}
                    className="text-cyan-600 dark:text-cyan-400 hover:text-cyan-900 dark:hover:text-white text-xs px-2"
                  >
                    ✕
                  </button>
                </div>
              )}

              {/* Stations Grid or Compact Table */}
              {filteredStations.length === 0 ? (
                <div className="py-12 px-4 text-center rounded-2xl bg-white dark:bg-[var(--app-surface)] border border-dashed border-slate-300 dark:border-slate-800">
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                    {isFa ? 'هیچ ایستگاهی مطابق جستجو یا فیلتر انتخاب‌شده یافت نشد.' : 'No stations match the active filters.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCategory('all');
                      setSelectedStatusFilter('all');
                      setSearchQuery('');
                    }}
                    className="mt-3 px-4 py-1.5 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white transition-colors"
                  >
                    {isFa ? 'پاک کردن فیلترها' : 'Reset Filters'}
                  </button>
                </div>
              ) : viewMode === 'compact' ? (
                <CompactStationsTable
                  stations={filteredStations}
                  onStart={(s) => setActiveStartModalStation(s)}
                  onPauseResume={handlePauseResume}
                  onCheckout={handleOpenCheckout}
                  onOpenBuffetOrder={(s) => setActiveBuffetStation(s)}
                  onTransfer={(s) => setActiveTransferStation(s)}
                  onEdit={(s) => setActiveEditStation(s)}
                  onControllerChange={handleControllerChange}
                  onNextRound={(s) => setActiveNextRoundStation(s)}
                  onExtendPrepaid={(s) => setActiveExtendPrepaidStation(s)}
                  currentTime={currentTime}
                  lang={lang}
                />
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                  {filteredStations.map((station) => (
                    <StationCard
                      key={station.id}
                      station={station}
                      onStart={(s) => setActiveStartModalStation(s)}
                      onPauseResume={handlePauseResume}
                      onCheckout={handleOpenCheckout}
                      onOpenBuffetOrder={(s) => setActiveBuffetStation(s)}
                      onTransfer={(s) => setActiveTransferStation(s)}
                      onEdit={(s) => setActiveEditStation(s)}
                      onControllerChange={handleControllerChange}
                      onNextRound={(s) => setActiveNextRoundStation(s)}
                      onExtendPrepaid={(s) => setActiveExtendPrepaidStation(s)}
                      currentTime={currentTime}
                      lang={lang}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: DASHBOARD & ANALYTICS */}
          {!isClientRestricted && currentTab === 'dashboard' && (
            <DashboardView
              stations={stations}
              receipts={receipts}
              customers={customers}
              currentTime={currentTime}
              onNavigateToTab={setCurrentTab}
              lang={lang}
            />
          )}

          {/* TAB 3: POS & BUFFET */}
          {!isClientRestricted && currentTab === 'buffet' && (
            <BuffetModal
              buffetItems={buffetItems}
              customers={customers}
              onUpdateBuffetItems={(items) => {
                setBuffetItems(items);
                dispatchSyncAction('buffet:set', { buffetItems: items });
              }}
              onConfirmBuffetCheckout={handleConfirmBuffetCheckout}
              lang={lang}
            />
          )}

          {/* TAB 4: CUSTOMER LEDGER */}
          {!isClientRestricted && currentTab === 'customers' && (
            <LedgerModal
              customers={customers}
              onUpdateCustomers={(nextCustomers) => {
                setCustomers(nextCustomers);
                dispatchSyncAction('customers:set', { customers: nextCustomers });
              }}
              lang={lang}
            />
          )}

          {/* TAB 5: TOURNAMENTS & MATCHES */}
          {!isClientRestricted && currentTab === 'tournaments' && (
            <TournamentModal stations={stations} lang={lang} />
          )}

          {/* TAB 6: REPORTS & INVOICES */}
          {!isClientRestricted && currentTab === 'reports' && (
            <ReportsModal
              receipts={receipts}
              shopName={shopName}
              onDeleteReceipt={handleDeleteReceipt}
              onDeleteDayReceipts={handleDeleteDayReceipts}
              onClearReceipts={() => {
                setReceipts([]);
                dispatchSyncAction('receipts:clear');
              }}
              lang={lang}
            />
          )}

          {/* TAB 7: SETTINGS */}
          {(currentTab === 'settings' || isClientRestricted) && (
            <SettingsModal
              theme={theme}
              onChangeTheme={setTheme}
              alarmSound={alarmSound}
              onChangeAlarmSound={setAlarmSound}
              alarmVolume={alarmVolume}
              onChangeAlarmVolume={setAlarmVolume}
              onResetShift={handleResetShift}
              onBackupAll={handleBackupAll}
              onRestoreAll={handleRestoreAll}
              lanConfig={lanConfig}
              lanConnectionState={lanConnectionState}
              lanClients={lanClients}
              serverLicense={serverLicense}
              clientRestricted={isClientRestricted}
              onLanConfigUpdated={(nextCfg) => setLanConfig(nextCfg)}
              shopName={shopName}
              onChangeShopName={handleUpdateShopName}
              lang={lang}
            />
          )}
        </div>
      </main>

      {/* --- ALL OVERLAY MODALS --- */}

      {/* Start Session Modal */}
      {activeStartModalStation && (
        <StartSessionModal
          station={activeStartModalStation}
          customers={customers}
          onClose={() => setActiveStartModalStation(null)}
          onConfirmStart={handleConfirmStart}
          lang={lang}
        />
      )}

      {/* Invoice & Checkout Modal */}
      {activeInvoiceStation && (
        <InvoiceModal
          station={stations.find((s) => s.id === activeInvoiceStation.id) || activeInvoiceStation}
          customers={customers}
          currentTime={currentTime}
          onClose={() => setActiveInvoiceStation(null)}
          onConfirmCheckout={handleConfirmCheckout}
          shopName={shopName}
          lang={lang}
        />
      )}

      {/* Prepaid Top-Up / Extend Time Modal */}
      {activeExtendPrepaidStation && (
        <ExtendPrepaidModal
          station={stations.find((s) => s.id === activeExtendPrepaidStation.id) || activeExtendPrepaidStation}
          currentTime={currentTime}
          onClose={() => setActiveExtendPrepaidStation(null)}
          onConfirmExtend={handleConfirmExtendPrepaid}
          lang={lang}
        />
      )}

      {/* Versus Match: Next Round Modal */}
      {activeNextRoundStation && (
        <NextRoundModal
          station={stations.find((s) => s.id === activeNextRoundStation.id) || activeNextRoundStation}
          onClose={() => setActiveNextRoundStation(null)}
          onConfirmNextRound={handleConfirmNextRound}
          lang={lang}
        />
      )}

      {/* Versus Match: End Match & Determine Loser Modal */}
      {activeEndMatchStation && (
        <EndMatchModal
          station={stations.find((s) => s.id === activeEndMatchStation.id) || activeEndMatchStation}
          onClose={() => setActiveEndMatchStation(null)}
          onConfirmEndMatch={handleConfirmEndMatch}
          lang={lang}
        />
      )}

      {/* Station Transfer Modal */}
      {activeTransferStation && (
        <TransferModal
          sourceStation={stations.find((s) => s.id === activeTransferStation.id) || activeTransferStation}
          availableStations={stations}
          currentTime={currentTime}
          onClose={() => setActiveTransferStation(null)}
          onConfirmTransfer={handleConfirmTransfer}
          lang={lang}
        />
      )}

      {/* Session Buffet Add Modal */}
      {activeBuffetStation && (
        <SessionBuffetModal
          station={stations.find((s) => s.id === activeBuffetStation.id) || activeBuffetStation}
          buffetItems={buffetItems}
          onClose={() => setActiveBuffetStation(null)}
          onConfirmOrder={handleAddSessionBuffetOrders}
          lang={lang}
        />
      )}

      {/* Add Station Modal */}
      {showAddStationModal && (
        <AddStationModal
          onClose={() => setShowAddStationModal(false)}
          onAddStation={(newStation) => {
            setStations((prev) => [...prev, newStation]);
            dispatchSyncAction('station:upsert', { station: newStation });
            setShowAddStationModal(false);
          }}
          existingCount={stations.length}
          lang={lang}
        />
      )}

      {/* Edit Station Modal */}
      {activeEditStation && (
        <EditStationModal
          station={activeEditStation}
          onClose={() => setActiveEditStation(null)}
          onSave={(updated) => {
            setStations((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
            dispatchSyncAction('station:upsert', { station: updated });
            setActiveEditStation(null);
          }}
          onDelete={(id) => {
            setStations((prev) => prev.filter((s) => s.id !== id));
            dispatchSyncAction('station:delete', { stationId: id });
            setActiveEditStation(null);
          }}
          lang={lang}
        />
      )}

      {/* License Activation / Trial Lock Modal */}
      {licenseStatus && (isAppLocked || showActivationModal) && (
        <ActivationModal
          status={licenseStatus}
          isLocked={isAppLocked}
          onClose={() => setShowActivationModal(false)}
          onLicenseUpdated={(newStatus) => setLicenseStatus(newStatus)}
          onSwitchToClientMode={handleSwitchToClientMode}
          shopName={shopName}
          lang={lang}
        />
      )}

      {/* First-Run GameNet Name Setup Modal */}
      {showShopSetupModal && !isAppLocked && (
        <WelcomeSetupModal
          initialName={shopName}
          onSaveName={handleUpdateShopName}
          onSkip={handleSkipShopSetup}
          lang={lang}
        />
      )}
    </div>
  );
}
