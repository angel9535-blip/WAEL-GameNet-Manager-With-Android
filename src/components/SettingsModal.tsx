import React, { useState, useEffect } from 'react';
import {
  Settings,
  Volume2,
  Download,
  Upload,
  RefreshCw,
  Check,
  AlertTriangle,
  Play,
  Bell,
  BellRing,
  Trash2,
  Palette,
  Sparkles,
  Moon,
  Sun,
  Network,
  Server,
  Monitor,
  Wifi,
  WifiOff,
  Copy,
  KeyRound,
  Radar,
  Store,
} from 'lucide-react';
import { AppTheme } from '../types';
import { playSynthesizedAlarm, AlarmSoundType } from '../utils/audio';
import { requestNotificationPermission, getNotificationPermissionStatus, showStationExpiredNotification } from '../utils/notifications';
import {
  LanConfig,
  LanRole,
  LanConnectionState,
  LanClientPresence,
  DiscoveredLanServer,
  ServerLicenseInfo,
  saveLanConfig,
  regenerateLanPin,
  discoverLanServers,
  testLanServerReachable,
  isElectronLanSupported,
} from '../utils/lanSync';
import { toPersianDigits } from '../utils/formatters';

interface SettingsModalProps {
  theme: AppTheme;
  onChangeTheme: (theme: AppTheme) => void;
  alarmSound: AlarmSoundType;
  onChangeAlarmSound: (sound: AlarmSoundType) => void;
  alarmVolume: number;
  onChangeAlarmVolume: (volume: number) => void;
  onResetShift: () => void;
  onBackupAll: () => void;
  onRestoreAll: (jsonStr: string) => void;
  lanConfig: LanConfig | null;
  lanConnectionState: LanConnectionState;
  lanClients: LanClientPresence[];
  serverLicense?: ServerLicenseInfo | null;
  clientRestricted?: boolean;
  onLanConfigUpdated: (config: LanConfig) => void;
  shopName: string;
  onChangeShopName: (nextName: string) => void;
  lang: 'fa' | 'en';
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  theme,
  onChangeTheme,
  alarmSound,
  onChangeAlarmSound,
  alarmVolume,
  onChangeAlarmVolume,
  onResetShift,
  onBackupAll,
  onRestoreAll,
  lanConfig,
  lanConnectionState,
  lanClients,
  serverLicense,
  clientRestricted = false,
  onLanConfigUpdated,
  shopName,
  onChangeShopName,
  lang,
}) => {
  const isFa = lang === 'fa';
  const [shopNameInput, setShopNameInput] = useState<string>(shopName || '');
  const [shopNameSaved, setShopNameSaved] = useState(false);
  const [customAudioName, setCustomAudioName] = useState<string>(() => {
    return localStorage.getItem('gamenet_custom_sound_name') || '';
  });
  const [customAudioError, setCustomAudioError] = useState<string>('');
  const [showConfirmReset, setShowConfirmReset] = useState(false);
  const [notificationStatus, setNotificationStatus] = useState<string>('default');

  // LAN Network form state
  const [lanRole, setLanRole] = useState<LanRole>(lanConfig?.role || 'standalone');
  const [lanPort, setLanPort] = useState<number>(lanConfig?.port || 4545);
  const [lanPin, setLanPin] = useState<string>(lanConfig?.pin || '');
  const [serverHost, setServerHost] = useState<string>(lanConfig?.serverHost || '');
  const [serverPort, setServerPort] = useState<number>(lanConfig?.serverPort || 4545);
  const [clientPin, setClientPin] = useState<string>(lanConfig?.clientPin || '');
  const [clientName, setClientName] = useState<string>(lanConfig?.clientName || 'سیستم مدیریت');
  const [lanBusy, setLanBusy] = useState(false);
  const [lanFeedback, setLanFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [discoveredServers, setDiscoveredServers] = useState<DiscoveredLanServer[]>([]);
  const [discovering, setDiscovering] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  useEffect(() => {
    if (!lanConfig) return;
    setLanRole(lanConfig.role);
    setLanPort(lanConfig.port || 4545);
    setLanPin(lanConfig.pin || '');
    setServerHost(lanConfig.serverHost || '');
    setServerPort(lanConfig.serverPort || 4545);
    setClientPin(lanConfig.clientPin || '');
    setClientName(lanConfig.clientName || 'سیستم مدیریت');
  }, [lanConfig]);

  useEffect(() => {
    setNotificationStatus(getNotificationPermissionStatus());
  }, []);

  useEffect(() => {
    setShopNameInput(shopName || '');
  }, [shopName]);

  const handleSaveShopName = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = shopNameInput.trim().slice(0, 64);
    if (!cleaned) return;
    onChangeShopName(cleaned);
    setShopNameSaved(true);
    window.setTimeout(() => setShopNameSaved(false), 2000);
  };

  const handleCopyText = (key: string, val: string) => {
    navigator.clipboard?.writeText(val).catch(() => {});
    setCopiedField(key);
    window.setTimeout(() => setCopiedField(null), 1500);
  };

  const handleSaveLanSettings = async (targetRole: LanRole = lanRole) => {
    setLanBusy(true);
    setLanFeedback(null);
    try {
      const nextPin =
        targetRole === 'server' && !lanPin.trim()
          ? String(Math.floor(100000 + Math.random() * 900000))
          : lanPin.trim();

      const res = await saveLanConfig({
        role: targetRole,
        port: Number(lanPort) || 4545,
        pin: nextPin,
        serverHost: serverHost.trim(),
        serverPort: Number(serverPort) || 4545,
        clientPin: clientPin.trim(),
        clientName: clientName.trim() || 'سیستم مدیریت',
      });

      setLanPin(res.config.pin || nextPin);
      onLanConfigUpdated(res.config);
      setLanFeedback({
        type: 'ok',
        text:
          targetRole === 'server'
            ? isFa
              ? 'حالت سرور شبکه فعال شد و آماده اتصال سیستم دوم است.'
              : 'LAN Server mode enabled.'
            : targetRole === 'client'
            ? isFa
              ? 'تنظیمات کلاینت ذخیره شد و اتصال به سرور آغاز گردید.'
              : 'Client settings saved; connecting to server.'
            : isFa
            ? 'حالت تک‌سیستمه (آفلاین) فعال شد.'
            : 'Standalone mode enabled.',
      });
    } catch {
      setLanFeedback({
        type: 'err',
        text: isFa ? 'خطا در ذخیره تنظیمات شبکه.' : 'Failed to save LAN settings.',
      });
    } finally {
      setLanBusy(false);
    }
  };

  const handleRegeneratePin = async () => {
    setLanBusy(true);
    try {
      const res = await regenerateLanPin();
      setLanPin(res.pin);
      onLanConfigUpdated(res.config);
      setLanFeedback({
        type: 'ok',
        text: isFa ? 'کد پین جدید تولید و ذخیره شد.' : 'New pairing PIN generated.',
      });
    } finally {
      setLanBusy(false);
    }
  };

  const handleDiscoverServers = async () => {
    setDiscovering(true);
    setLanFeedback(null);
    try {
      const found = await discoverLanServers();
      setDiscoveredServers(found);
      if (found.length === 0) {
        setLanFeedback({
          type: 'err',
          text: isFa
            ? 'سروری به‌صورت خودکار پیدا نشد. لطفاً IP سیستم سرور را به‌صورت دستی وارد کنید.'
            : 'No server discovered automatically. Enter server IP manually.',
        });
      }
    } finally {
      setDiscovering(false);
    }
  };

  const handleTestServer = async () => {
    setLanBusy(true);
    setLanFeedback(null);
    try {
      const probe = await testLanServerReachable(serverHost, Number(serverPort) || 4545);
      if (probe.reachable) {
        setLanFeedback({
          type: 'ok',
          text: isFa
            ? `سرور «${probe.serverName || serverHost}» در دسترس است!`
            : `Server ${probe.serverName || serverHost} is reachable!`,
        });
      } else {
        setLanFeedback({
          type: 'err',
          text: isFa
            ? 'پاسخی از سرور دریافت نشد. IP، پورت و فایروال ویندوز سیستم سرور را بررسی کنید.'
            : 'Server unreachable. Verify IP, port, and Windows Firewall.',
        });
      }
    } finally {
      setLanBusy(false);
    }
  };

  const handleEnableNotification = async () => {
    const granted = await requestNotificationPermission();
    setNotificationStatus(getNotificationPermissionStatus());
    if (granted) {
      showStationExpiredNotification('تست سیستم اعلان گیم‌نت', 'مدیر سیستم');
    }
  };

  const themesList: Array<{
    id: AppTheme;
    titleFa: string;
    titleEn: string;
    descFa: string;
    descEn: string;
    icon: React.ComponentType<{ className?: string }>;
    previewClass: string;
    accentClass: string;
  }> = [
    {
      id: 'neon',
      titleFa: 'نئونی گیمینگ (پیش‌فرض)',
      titleEn: 'Neon Gaming Dark',
      descFa: 'فضای تاریک سرمه‌ای با هایلایت نئونی و کنتراست بالا برای گیم‌نت',
      descEn: 'Deep navy dark canvas with vibrant gaming accents',
      icon: Sparkles,
      previewClass: 'bg-[#0c101d] border-indigo-500/40',
      accentClass: 'text-indigo-400',
    },
    {
      id: 'minimal',
      titleFa: 'تاریک مینیمال (چشم‌نواز)',
      titleEn: 'Minimal Charcoal Dark',
      descFa: 'تم خنثی زغالی و آرام برای کار طولانی‌مدت در شیفت شب',
      descEn: 'Neutral charcoal dark surface for low-glare night shifts',
      icon: Moon,
      previewClass: 'bg-zinc-900 border-zinc-700',
      accentClass: 'text-zinc-300',
    },
    {
      id: 'light',
      titleFa: 'روشن روز (Daylight)',
      titleEn: 'Clean Daylight',
      descFa: 'ظاهر روشن، تمیز و پرکنتراست مناسب محیط‌های پرنور و روز',
      descEn: 'Crisp high-contrast daylight workspace',
      icon: Sun,
      previewClass: 'bg-slate-100 border-slate-300',
      accentClass: 'text-amber-500',
    },
  ];

  const soundsList: Array<{ id: AlarmSoundType; labelFa: string; labelEn: string }> = [
    { id: 'classic', labelFa: 'کلاسیک ملایم (Soft Chime)', labelEn: 'Classic Chime' },
    { id: 'retro', labelFa: 'آرکید ۸ بیتی (Retro 8-Bit)', labelEn: 'Retro Arcade' },
    { id: 'siren', labelFa: 'آژیر هشدار اضطراری (Warning Siren)', labelEn: 'Warning Siren' },
    { id: 'digital', labelFa: 'بیپ دیجیتال فرکانسی (Digital Double Beep)', labelEn: 'Digital Beeps' },
    { id: 'cosmic', labelFa: 'کازمیک کیهانی (Cosmic Spatial Chord)', labelEn: 'Cosmic Chord' },
  ];

  const handleCustomAudioUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setCustomAudioError('');
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        if (event.target?.result) {
          try {
            localStorage.setItem('gamenet_custom_sound', event.target.result as string);
            localStorage.setItem('gamenet_custom_sound_name', file.name);
            setCustomAudioName(file.name);
            onChangeAlarmSound('custom');
            playSynthesizedAlarm('custom', alarmVolume);
          } catch {
            setCustomAudioError(
              isFa
                ? 'حجم فایل صوتی برای ذخیره آفلاین زیاد است. لطفاً فایل کوچک‌تری انتخاب کنید.'
                : 'File too large to save offline in localStorage.'
            );
          }
        }
      };
      reader.readAsDataURL(file);
      e.target.value = '';
    }
  };

  const handleRemoveCustomAudio = () => {
    localStorage.removeItem('gamenet_custom_sound');
    localStorage.removeItem('gamenet_custom_sound_name');
    setCustomAudioName('');
    setCustomAudioError('');
    if (alarmSound === 'custom') {
      onChangeAlarmSound('classic');
    }
  };

  const handleRestoreFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        if (typeof event.target?.result === 'string') {
          onRestoreAll(event.target.result);
        }
      };
      reader.readAsText(file);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Header */}
      <div className="p-4 rounded-2xl bg-white dark:bg-[var(--app-surface)] border border-slate-200 dark:border-slate-800/80 flex items-center gap-3 shadow-sm dark:shadow-none">
        <div className="w-10 h-10 rounded-xl bg-indigo-500/15 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
          <Settings className="w-5 h-5" />
        </div>
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            {isFa ? 'تنظیمات شبکه داخلی، ظاهر، آلارم و پشتیبان‌گیری' : 'Network, Appearance, Audio & System Settings'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isFa
              ? 'اتصال هم‌زمان دو سیستم روی شبکه داخلی، انتخاب تم، پیکربندی آلارم و خروجی پشتیبان'
              : 'LAN Server/Client sync, theme presets, audio alarms and data backups'}
          </p>
        </div>
      </div>

      {/* Shop / GameNet Name Branding */}
      {!clientRestricted && (
      <form
        onSubmit={handleSaveShopName}
        className="p-5 rounded-2xl bg-white dark:bg-[var(--app-surface)] border border-slate-200 dark:border-slate-800/80 space-y-3 shadow-sm dark:shadow-none"
      >
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
            <Store className="w-4 h-4 text-indigo-500 dark:text-indigo-400" />
            <span>{isFa ? 'نام گیم‌نت و عنوان برند مجموعه' : 'GameNet Name & Branding'}</span>
          </div>
          {shopNameSaved && (
            <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
              <Check className="w-3.5 h-3.5" />
              <span>{isFa ? 'ذخیره شد' : 'Saved'}</span>
            </span>
          )}
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          {isFa
            ? 'نام دلخواه گیم‌نت که در منوی کناری، عنوان پنجره و بالای فاکتورهای چاپ‌شده نمایش داده می‌شود (در شبکه داخلی برای کلاینت هم همگام می‌شود).'
            : 'Custom GameNet name shown in the sidebar, window title, and printed receipts (also synced over LAN).'}
        </p>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            maxLength={64}
            value={shopNameInput}
            onChange={(e) => {
              setShopNameInput(e.target.value);
              if (shopNameSaved) setShopNameSaved(false);
            }}
            placeholder={isFa ? 'مثلاً: گیم‌نت آلفا' : 'e.g. Alpha GameNet'}
            className="flex-1 px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
          />
          <button
            type="submit"
            disabled={!shopNameInput.trim() || shopNameInput.trim() === shopName.trim()}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white transition-colors whitespace-nowrap"
          >
            {isFa ? 'ذخیره نام مجموعه' : 'Save Name'}
          </button>
        </div>
      </form>
      )}

      {/* LAN Server-Client Multi-PC Sync */}
      <div className="p-5 rounded-2xl bg-white dark:bg-[var(--app-surface)] border border-slate-200 dark:border-slate-800/80 space-y-4 shadow-sm dark:shadow-none">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
            <Network className="w-4 h-4 text-emerald-500 dark:text-emerald-400" />
            <span>{isFa ? 'اتصال شبکه داخلی دو سیستم (سرور و کلاینت)' : 'Local Network Sync (Server / Client)'}</span>
          </div>

          {lanConfig && lanConfig.role !== 'standalone' && (
            <span
              className={`text-[11px] font-bold px-2.5 py-1 rounded-lg border flex items-center gap-1.5 ${
                lanConnectionState === 'connected'
                  ? lanConfig.role === 'client' && !serverLicense?.activated
                    ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30'
                    : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                  : lanConnectionState === 'auth_error'
                  ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30'
                  : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30'
              }`}
            >
              {lanConnectionState === 'connected' ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
              <span>
                {lanConnectionState === 'connected'
                  ? lanConfig.role === 'client'
                    ? serverLicense?.activated
                      ? isFa ? 'متصل به سرور فعال‌شده' : 'Activated Server'
                      : isFa ? 'سرور فعال نشده' : 'Server Unactivated'
                    : isFa ? 'متصل و همگام' : 'Synced'
                  : lanConnectionState === 'auth_error'
                  ? isFa ? 'خطای کد پین' : 'PIN Error'
                  : isFa ? 'در حال اتصال...' : 'Connecting...'}
              </span>
            </span>
          )}
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          {isFa
            ? 'برای نمایش یک حساب مشترک و لحظه‌ای روی دو کامپیوتر در شبکه داخلی گیم‌نت (بدون نیاز به اینترنت)، سیستم اول را روی «سرور» و سیستم دوم را روی «کلاینت» تنظیم کنید.'
            : 'Set PC 1 to Server and PC 2 to Client on your local Wi-Fi or LAN to share tables, timers, ledger, and invoices live.'}
        </p>

        {/* Role Selector */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {[
            {
              id: 'standalone' as LanRole,
              titleFa: 'تک‌سیستمه (مستقل)',
              titleEn: 'Standalone (Single PC)',
              descFa: 'ذخیره‌سازی فقط روی همین کامپیوتر بدون شبکه',
              descEn: 'Local storage only on this PC',
              icon: Monitor,
            },
            {
              id: 'server' as LanRole,
              titleFa: 'سیستم سرور (اصلی)',
              titleEn: 'LAN Server (Main Host)',
              descFa: 'میزبان دیتابیس مشترک برای اتصال سیستم دوم',
              descEn: 'Hosts shared database for LAN clients',
              icon: Server,
            },
            {
              id: 'client' as LanRole,
              titleFa: 'سیستم کلاینت (دوم)',
              titleEn: 'LAN Client (Secondary PC)',
              descFa: 'متصل به سیستم سرور اصلی در شبکه داخلی',
              descEn: 'Connects live to the main Server PC',
              icon: Wifi,
            },
          ].map((opt) => {
            const Icon = opt.icon;
            const active = lanRole === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setLanRole(opt.id);
                  setLanFeedback(null);
                }}
                className={`p-3.5 rounded-xl border text-start transition-all flex flex-col gap-2 ${
                  active
                    ? 'bg-emerald-50 dark:bg-emerald-600/15 border-emerald-500 ring-1 ring-emerald-500/40'
                    : 'bg-slate-50 dark:bg-slate-900/70 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                    active ? 'bg-emerald-500 text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  {active && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                      {isFa ? 'انتخاب‌شده' : 'Selected'}
                    </span>
                  )}
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white">
                    {isFa ? opt.titleFa : opt.titleEn}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                    {isFa ? opt.descFa : opt.descEn}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Standalone save button if changed from active role */}
        {lanRole === 'standalone' && (
          <div className="flex items-center justify-between pt-2">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {lanConfig?.role === 'standalone'
                ? isFa ? 'برنامه هم‌اکنون در حالت تک‌سیستمه است.' : 'Currently in standalone mode.'
                : isFa ? 'برای قطع اتصال شبکه و بازگشت به حالت تک‌سیستمه ذخیره کنید.' : 'Save to switch back to standalone.'}
            </span>
            {lanConfig?.role !== 'standalone' && (
              <button
                type="button"
                disabled={lanBusy}
                onClick={() => handleSaveLanSettings('standalone')}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 dark:bg-indigo-600 dark:hover:bg-indigo-500 text-white transition-colors"
              >
                {isFa ? 'تغییر به حالت تک‌سیستمه' : 'Switch to Standalone'}
              </button>
            )}
          </div>
        )}

        {/* SERVER MODE CONFIGURATION */}
        {lanRole === 'server' && (
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/75 border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                  {isFa ? 'نام این سیستم سرور:' : 'Server Display Name:'}
                </label>
                <input
                  type="text"
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                  {isFa ? 'پورت شبکه سرور:' : 'Server Port:'}
                </label>
                <input
                  type="number"
                  min={1024}
                  max={65535}
                  value={lanPort}
                  disabled={!isElectronLanSupported()}
                  onChange={(e) => setLanPort(Number(e.target.value) || 4545)}
                  className="w-full px-3 py-2 rounded-xl text-xs font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500 disabled:opacity-60"
                />
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                  {isFa ? 'کد پین اتصال کلاینت (PIN):' : 'Pairing PIN:'}
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={lanPin}
                    onChange={(e) => setLanPin(e.target.value)}
                    placeholder="6-digit PIN"
                    className="flex-1 min-w-0 px-3 py-2 rounded-xl text-xs font-mono tabular-nums font-bold tracking-wider bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-emerald-700 dark:text-emerald-300 focus:outline-none focus:border-emerald-500"
                  />
                  {lanPin && (
                    <button
                      type="button"
                      onClick={() => handleCopyText('pin', lanPin)}
                      className="p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-emerald-600"
                      title={isFa ? 'کپی پین' : 'Copy PIN'}
                    >
                      {copiedField === 'pin' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleRegeneratePin}
                    className="p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-indigo-500"
                    title={isFa ? 'ساخت کد پین جدید' : 'Regenerate PIN'}
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Server IP Addresses & Connected Clients */}
            {lanConfig?.localIps && lanConfig.localIps.length > 0 && (
              <div className="p-3 rounded-xl bg-white dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                  {isFa ? 'آدرس‌های IP این سیستم سرور (برای وارد کردن در سیستم دوم):' : 'Server LAN IP Addresses:'}
                </div>
                <div className="flex flex-wrap gap-2">
                  {lanConfig.localIps.map((ip) => (
                    <button
                      key={ip}
                      type="button"
                      onClick={() => handleCopyText(`ip-${ip}`, ip)}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-700/40 text-xs font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 transition-colors"
                    >
                      <span dir="ltr">{ip}:{lanPort}</span>
                      {copiedField === `ip-${ip}` ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {isFa
                    ? 'نکته: اگر ویندوز پنجره فایروال نمایش داد، گزینه Allow access را تایید کنید. حتی می‌توانید از سیستم دوم این آدرس را در مرورگر نیز باز کنید.'
                    : 'Allow Windows Firewall access if prompted. Secondary PCs can also open this address in a browser.'}
                </p>
              </div>
            )}

            {/* Connected Clients Presence */}
            {lanConfig?.role === 'server' && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                  {isFa
                    ? `سیستم‌های متصل هم‌اکنون (${toPersianDigits(lanClients.length)}):`
                    : `Connected Devices (${lanClients.length}):`}
                </div>
                {lanClients.length === 0 ? (
                  <div className="text-[11px] text-slate-500">
                    {isFa ? 'هنوز کلاینتی متصل نشده است.' : 'No clients connected yet.'}
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {lanClients.map((cl) => (
                      <div
                        key={cl.id}
                        className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-[11px] flex items-center gap-1.5"
                      >
                        <span className="w-2 h-2 rounded-full bg-emerald-500" />
                        <span className="font-semibold text-slate-800 dark:text-slate-200">{cl.name}</span>
                        <span className="font-mono text-slate-400" dir="ltr">({cl.ip})</span>
                        {cl.isHost && (
                          <span className="px-1.5 py-0.2 rounded bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 text-[10px]">
                            {isFa ? 'سرور' : 'Host'}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                disabled={lanBusy}
                onClick={() => handleSaveLanSettings('server')}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow-md shadow-emerald-950/20 flex items-center gap-2 transition-colors disabled:opacity-60"
              >
                <Server className="w-3.5 h-3.5" />
                <span>{isFa ? 'ذخیره و راه‌اندازی سرور شبکه' : 'Save & Start LAN Server'}</span>
              </button>
            </div>
          </div>
        )}

        {/* CLIENT MODE CONFIGURATION */}
        {lanRole === 'client' && (
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/75 border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                {isFa ? 'مشخصات اتصال به سیستم سرور:' : 'Server Connection Details:'}
              </span>
              <button
                type="button"
                disabled={discovering}
                onClick={handleDiscoverServers}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-indigo-50 dark:bg-indigo-600/20 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-500/40 hover:bg-indigo-100 dark:hover:bg-indigo-600/30 flex items-center gap-1.5 transition-colors disabled:opacity-60"
              >
                <Radar className={`w-3.5 h-3.5 ${discovering ? 'animate-spin' : ''}`} />
                <span>{discovering ? (isFa ? 'در حال جستجو...' : 'Scanning...') : (isFa ? 'جستجوی خودکار سرور در شبکه' : 'Auto-Discover Server')}</span>
              </button>
            </div>

            {discoveredServers.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {discoveredServers.map((srv) => (
                  <button
                    key={`${srv.ip}:${srv.port}`}
                    type="button"
                    onClick={() => {
                      setServerHost(srv.ip);
                      setServerPort(srv.port);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-600/40 text-xs font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-2 hover:bg-emerald-100 transition-colors"
                  >
                    <Server className="w-3.5 h-3.5" />
                    <span>{srv.serverName}</span>
                    <span className="font-mono text-[11px]" dir="ltr">{srv.ip}:{srv.port}</span>
                  </button>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                  {isFa ? 'آدرس IP سیستم سرور:' : 'Server IP Address:'}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={serverHost}
                  onChange={(e) => setServerHost(e.target.value)}
                  placeholder="192.168.1.10"
                  className="w-full px-3 py-2 rounded-xl text-xs font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                  {isFa ? 'پورت سرور:' : 'Server Port:'}
                </label>
                <input
                  type="number"
                  dir="ltr"
                  value={serverPort}
                  onChange={(e) => setServerPort(Number(e.target.value) || 4545)}
                  className="w-full px-3 py-2 rounded-xl text-xs font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                  {isFa ? 'کد پین سرور (PIN):' : 'Server PIN:'}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={clientPin}
                  onChange={(e) => setClientPin(e.target.value)}
                  placeholder="123456"
                  className="w-full px-3 py-2 rounded-xl text-xs font-mono tabular-nums font-bold bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                  {isFa ? 'نام این سیستم کلاینت:' : 'Client Name:'}
                </label>
                <input
                  type="text"
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder={isFa ? 'مثلاً سیستم پذیرش' : 'Desk 2'}
                  className="w-full px-3 py-2 rounded-xl text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                disabled={lanBusy || !serverHost.trim()}
                onClick={handleTestServer}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors disabled:opacity-50"
              >
                {isFa ? 'تست ارتباط با سرور' : 'Test Server'}
              </button>

              <button
                type="button"
                disabled={lanBusy || !serverHost.trim() || !clientPin.trim()}
                onClick={() => handleSaveLanSettings('client')}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white shadow-md shadow-indigo-950/20 flex items-center gap-2 transition-colors disabled:opacity-50"
              >
                <Wifi className="w-3.5 h-3.5" />
                <span>{isFa ? 'ذخیره و اتصال به سرور' : 'Save & Connect'}</span>
              </button>
            </div>
          </div>
        )}

        {lanFeedback && (
          <div
            className={`p-3 rounded-xl text-xs font-semibold border ${
              lanFeedback.type === 'ok'
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700/50 text-emerald-700 dark:text-emerald-300'
                : 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-700/50 text-rose-700 dark:text-rose-300'
            }`}
          >
            {lanFeedback.text}
          </div>
        )}
      </div>

      {/* Appearance / Theme Switcher */}
      {!clientRestricted && (
      <>
      <div className="p-5 rounded-2xl bg-white dark:bg-[var(--app-surface)] border border-slate-200 dark:border-slate-800/80 space-y-4 shadow-sm dark:shadow-none">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white border-b border-slate-200 dark:border-slate-800 pb-3">
          <Palette className="w-4 h-4 text-indigo-500 dark:text-indigo-400" />
          <span>{isFa ? 'تم و ظاهر برنامه (Theme)' : 'Interface Theme'}</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {themesList.map((item) => {
            const Icon = item.icon;
            const isSelected = theme === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeTheme(item.id)}
                className={`p-3.5 rounded-xl border text-start transition-all flex flex-col justify-between gap-2.5 ${
                  isSelected
                    ? 'bg-indigo-50 dark:bg-indigo-600/15 border-indigo-500 ring-1 ring-indigo-500/40 shadow-sm'
                    : 'bg-slate-50 dark:bg-slate-900/70 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <div className={`w-9 h-9 rounded-lg border flex items-center justify-center ${item.previewClass}`}>
                    <Icon className={`w-4 h-4 ${item.accentClass}`} />
                  </div>
                  {isSelected && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-600 dark:text-indigo-300 bg-indigo-500/10 px-2 py-0.5 rounded-md">
                      <Check className="w-3 h-3" />
                      <span>{isFa ? 'فعال' : 'Active'}</span>
                    </span>
                  )}
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white">
                    {isFa ? item.titleFa : item.titleEn}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                    {isFa ? item.descFa : item.descEn}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Desktop Notifications Settings */}
      <div className="p-5 rounded-2xl bg-white dark:bg-[var(--app-surface)] border border-slate-200 dark:border-slate-800/80 space-y-3 shadow-sm dark:shadow-none">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
            <BellRing className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
            <span>{isFa ? 'اعلان‌های سیستمی و دسکتاپ (Notifications)' : 'Desktop Notifications'}</span>
          </div>
          <span
            className={`text-xs px-2.5 py-0.5 rounded-md font-medium ${
              notificationStatus === 'granted'
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30'
            }`}
          >
            {notificationStatus === 'granted'
              ? isFa ? 'فعال و مجاز' : 'Enabled'
              : isFa ? 'نیاز به اجازه در مرورگر' : 'Permission needed'}
          </span>
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          {isFa
            ? 'هنگامی که زمان یا مبلغ شارژ اعتباری یک میز یا کنسول تمام شود، حتی در صورت مینیمایز بودن مرورگر یا قرار داشتن در برنامه‌ای دیگر، یک نوتیفیکیشن روی ویندوز/سیستم‌عامل شما نمایش داده می‌شود.'
            : 'Alerts you via desktop notification when session expires, even if browser is minimized or tab is in background.'}
        </p>

        <button
          onClick={handleEnableNotification}
          className="px-4 py-2 rounded-xl text-xs font-semibold bg-cyan-600 hover:bg-cyan-500 text-white flex items-center gap-2 transition-colors shadow-md shadow-cyan-950/20"
        >
          <Bell className="w-3.5 h-3.5" />
          <span>{isFa ? 'تست و فعال‌سازی نوتیفیکیشن دسکتاپ' : 'Enable & Test Notification'}</span>
        </button>
      </div>

      {/* Audio & Alert Settings */}
      <div className="p-5 rounded-2xl bg-white dark:bg-[var(--app-surface)] border border-slate-200 dark:border-slate-800/80 space-y-4 shadow-sm dark:shadow-none">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white border-b border-slate-200 dark:border-slate-800 pb-3">
          <Volume2 className="w-4 h-4 text-amber-500 dark:text-amber-400" />
          <span>{isFa ? 'تنظیمات صدای آلارم پایان زمان (Web Audio)' : 'Alarm Audio Generator'}</span>
        </div>

        <div className="space-y-3">
          <label className="text-xs text-slate-700 dark:text-slate-300 block font-medium">
            {isFa ? 'انتخاب ملودی و تن صدای هشدار:' : 'Select synthesized alarm melody:'}
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
            {soundsList.map((snd) => {
              const isSelected = alarmSound === snd.id;
              return (
                <button
                  key={snd.id}
                  onClick={() => {
                    onChangeAlarmSound(snd.id);
                    playSynthesizedAlarm(snd.id, alarmVolume);
                  }}
                  className={`p-3 rounded-xl text-start border transition-all flex items-center justify-between ${
                    isSelected
                      ? 'bg-indigo-50 dark:bg-indigo-600/20 border-indigo-500 text-indigo-900 dark:text-white shadow-sm ring-1 ring-indigo-500/40'
                      : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <span className="text-xs font-medium">{isFa ? snd.labelFa : snd.labelEn}</span>
                  <Play className={`w-3.5 h-3.5 ${isSelected ? 'text-indigo-500 dark:text-indigo-400' : 'text-slate-400 dark:text-slate-600'}`} />
                </button>
              );
            })}
          </div>

          {/* Volume Slider */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800/60">
            <div className="flex items-center justify-between text-xs text-slate-700 dark:text-slate-300 mb-1.5">
              <span>{isFa ? 'میزان بلندی صدا (Volume):' : 'Alarm Volume:'}</span>
              <span className="font-mono tabular-nums text-indigo-600 dark:text-indigo-400">{Math.round(alarmVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min="0.1"
              max="1.0"
              step="0.05"
              value={alarmVolume}
              onChange={(e) => onChangeAlarmVolume(Number(e.target.value))}
              className="w-full h-2 bg-slate-200 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer accent-indigo-500"
            />
          </div>

          {/* Custom audio file upload */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800/60 space-y-2.5">
            <label className="text-xs text-slate-700 dark:text-slate-300 block font-medium">
              {isFa ? 'یا آپلود فایل صوتی اختصاصی خودتان (MP3/WAV آفلاین):' : 'Or upload custom offline audio file:'}
            </label>
            <div className="flex flex-wrap items-center gap-2.5">
              <label className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 cursor-pointer flex items-center gap-2 transition-colors">
                <Upload className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
                <span>{isFa ? 'انتخاب فایل صوتی...' : 'Choose Audio File...'}</span>
                <input
                  type="file"
                  accept="audio/*"
                  onChange={handleCustomAudioUpload}
                  className="hidden"
                />
              </label>

              {customAudioName && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onChangeAlarmSound('custom');
                      playSynthesizedAlarm('custom', alarmVolume);
                    }}
                    className={`px-3 py-2 rounded-xl text-xs font-medium border flex items-center gap-2 transition-all ${
                      alarmSound === 'custom'
                        ? 'bg-emerald-50 dark:bg-emerald-600/20 border-emerald-500 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500/40'
                        : 'bg-slate-50 dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                    title={isFa ? 'انتخاب و پخش صدای سفارشی' : 'Use & play custom audio'}
                  >
                    <Play className={`w-3.5 h-3.5 ${alarmSound === 'custom' ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'}`} />
                    <span className="max-w-[180px] truncate">
                      {isFa ? `صدای سفارشی: ${customAudioName}` : customAudioName}
                    </span>
                    {alarmSound === 'custom' && <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />}
                  </button>

                  <button
                    type="button"
                    onClick={handleRemoveCustomAudio}
                    className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/80 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 border border-slate-300 dark:border-slate-700 hover:border-rose-400 dark:hover:border-rose-500/40 transition-colors"
                    title={isFa ? 'حذف فایل صوتی سفارشی' : 'Remove custom audio'}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            {customAudioError && (
              <p className="text-xs text-rose-600 dark:text-rose-400">{customAudioError}</p>
            )}
          </div>
        </div>
      </div>

      {/* Backup & Restore Data */}
      <div className="p-5 rounded-2xl bg-white dark:bg-[var(--app-surface)] border border-slate-200 dark:border-slate-800/80 space-y-4 shadow-sm dark:shadow-none">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white border-b border-slate-200 dark:border-slate-800 pb-3">
          <Download className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
          <span>{isFa ? 'پشتیبان‌گیری و بازیابی اطلاعات سیستم (Backup & Restore)' : 'Database Backup & Restore'}</span>
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          {isFa
            ? 'تمام ایستگاه‌ها، تعرفه‌ها، فاکتورها، حساب دفتری مشتریان و اقلام بوفه به صورت آفلاین روی سیستم شما ذخیره هستند. جهت جلوگیری از پاک شدن کش یا انتقال اطلاعات به سیستم دیگر، پشتیبان‌گیری منظم توصیه می‌شود.'
            : 'All data is stored offline. You can download a complete JSON backup and restore it anytime.'}
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
          <button
            onClick={onBackupAll}
            className="p-3 rounded-xl bg-cyan-50 dark:bg-slate-900 border border-cyan-300 dark:border-cyan-500/40 hover:bg-cyan-100 dark:hover:bg-cyan-950/20 text-cyan-800 dark:text-cyan-300 text-xs font-bold flex items-center justify-center gap-2 transition-all"
          >
            <Download className="w-4 h-4" />
            <span>{isFa ? 'دانلود فایل پشتیبان کامل (.json)' : 'Download Full Backup (.json)'}</span>
          </button>

          <label className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors">
            <Upload className="w-4 h-4 text-purple-600 dark:text-purple-400" />
            <span>{isFa ? 'بازیابی اطلاعات از فایل پشتیبان' : 'Restore from Backup File'}</span>
            <input type="file" accept=".json" onChange={handleRestoreFile} className="hidden" />
          </label>
        </div>
      </div>

      {/* Danger Zone / Reset Shift */}
      <div className="p-5 rounded-2xl bg-rose-50/70 dark:bg-[#1b0e14] border border-rose-200 dark:border-rose-900/40 space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold text-rose-700 dark:text-rose-400">
          <AlertTriangle className="w-4 h-4" />
          <span>{isFa ? 'بستن شیفت و ریست موقت ایستگاه‌ها' : 'Reset Shift & Stations'}</span>
        </div>

        <p className="text-xs text-rose-900/75 dark:text-slate-400">
          {isFa
            ? 'با ریست شیفت، تمام ایستگاه‌های در حال بازی به وضعیت آزاد بازمی‌گردند. (دفتر مشتریان و سوابق فاکتورها حفظ خواهند شد).'
            : 'Frees all active stations and resets timers. Customer ledger and past invoices remain intact.'}
        </p>

        {showConfirmReset ? (
          <div className="p-3 rounded-xl bg-white dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-rose-700 dark:text-rose-300 font-medium">
              {isFa ? 'آیا از بستن شیفت و آزادسازی تمام ایستگاه‌ها اطمینان دارید؟' : 'Are you sure you want to reset all stations?'}
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowConfirmReset(false)}
                className="px-3 py-1.5 rounded-lg text-xs bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
              >
                {isFa ? 'انصراف' : 'Cancel'}
              </button>
              <button
                onClick={() => {
                  onResetShift();
                  setShowConfirmReset(false);
                }}
                className="px-3 py-1.5 rounded-lg text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white"
              >
                {isFa ? 'بله، ریست شود' : 'Yes, Reset'}
              </button>
            </div>
          </div>
        ) : (
          <button
            onClick={() => setShowConfirmReset(true)}
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-rose-600/10 dark:bg-rose-900/30 hover:bg-rose-600/20 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-800/50 flex items-center gap-2 transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{isFa ? 'آزادسازی و ریست شیفت ایستگاه‌ها' : 'Reset Shift Stations'}</span>
          </button>
        )}
      </div>
      </>
      )}
    </div>
  );
};
