import React, { useState } from 'react';
import {
  Wifi,
  WifiOff,
  Download,
  Sun,
  Moon,
  Languages,
  Server,
  Smartphone,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Share2,
  Bell,
  Volume2,
  Vibrate,
  Music,
  ShieldCheck,
} from 'lucide-react';
import {
  LanClientPresence,
  LanConnectionState,
  ServerLicenseInfo,
  testLanServerReachable,
} from '../../utils/lanSync';
import { toPersianDigits } from '../../utils/formatters';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import { AlertPermissionState, MobileAlertPreferences } from '../utils/mobileAlerts';
import { BottomSheet } from './BottomSheet';

export interface MobileLanSettings {
  enabled: boolean;
  host: string;
  port: number;
  pin: string;
  deviceName: string;
}

interface MobileConnectTabProps {
  lanSettings: MobileLanSettings;
  connectionState: LanConnectionState;
  serverLicense: ServerLicenseInfo | null;
  connectedClients: LanClientPresence[];
  theme: 'dark' | 'light';
  lang: 'fa' | 'en';
  shopName: string;
  alertPrefs: MobileAlertPreferences;
  alertPermission: AlertPermissionState;
  batteryExempt: boolean;
  onRequestBatteryExempt: () => void;
  onChangeAlertPrefs: (next: MobileAlertPreferences) => void;
  onRequestAlertPermission: () => void;
  onPickAlertSound: () => void;
  onResetAlertSound: () => void;
  onTestAlert: () => void;
  onSaveAndConnect: (next: MobileLanSettings) => void;
  onDisconnect: () => void;
  onToggleTheme: () => void;
  onToggleLang: () => void;
}

function toAsciiDigits(raw: string): string {
  return String(raw || '')
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
}

function normalizeServerInput(rawHost: string, rawPort: string): { host: string; port: number } {
  let cleanedHost = toAsciiDigits(rawHost).trim();
  cleanedHost = cleanedHost.replace(/^(https?|wss?):\/\//i, '');
  cleanedHost = cleanedHost.split('/')[0].split('?')[0].trim();

  let parsedPort = Number(toAsciiDigits(rawPort).replace(/[^\d]/g, '')) || 4545;

  const colonIdx = cleanedHost.lastIndexOf(':');
  if (colonIdx > 0 && cleanedHost.indexOf(':') === colonIdx) {
    const maybePort = Number(cleanedHost.slice(colonIdx + 1));
    if (Number.isInteger(maybePort) && maybePort > 0 && maybePort <= 65535) {
      parsedPort = maybePort;
      cleanedHost = cleanedHost.slice(0, colonIdx).trim();
    }
  }

  return { host: cleanedHost, port: parsedPort };
}

function normalizePinInput(rawPin: string): string {
  return toAsciiDigits(rawPin).replace(/[^a-zA-Z0-9]/g, '').slice(0, 16);
}

export const MobileConnectTab: React.FC<MobileConnectTabProps> = ({
  lanSettings,
  connectionState,
  serverLicense,
  connectedClients,
  theme,
  lang,
  shopName,
  alertPrefs,
  alertPermission,
  batteryExempt,
  onRequestBatteryExempt,
  onChangeAlertPrefs,
  onRequestAlertPermission,
  onPickAlertSound,
  onResetAlertSound,
  onTestAlert,
  onSaveAndConnect,
  onDisconnect,
  onToggleTheme,
  onToggleLang,
}) => {
  const initialHost =
    !lanSettings.enabled && (lanSettings.host === 'localhost' || lanSettings.host === '127.0.0.1')
      ? ''
      : lanSettings.host;

  const [host, setHost] = useState(initialHost);
  const [port, setPort] = useState(String(lanSettings.port || 4545));
  const [pin, setPin] = useState(lanSettings.pin || '');
  const [deviceName, setDeviceName] = useState(lanSettings.deviceName || 'موبایل مدیر');
  const [testing, setTesting] = useState(false);
  const [probeMsg, setProbeMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const isOnline = useOnlineStatus();
  const { canPrompt, isInstalled, isIOS, showIOSGuide, setShowIOSGuide, triggerInstall } = usePWAInstall();

  const normalized = normalizeServerInput(host, port);
  const cleanPin = normalizePinInput(pin);
  const isLocalHostEntered =
    normalized.host === 'localhost' || normalized.host === '127.0.0.1' || normalized.host === '0.0.0.0';

  const handleTest = async () => {
    if (!normalized.host) {
      setProbeMsg({
        ok: false,
        text: lang === 'fa' ? 'لطفاً آدرس IP کامپیوتر سرور را وارد کنید.' : 'Please enter the server IP.',
      });
      return;
    }
    if (isLocalHostEntered) {
      setProbeMsg({
        ok: false,
        text:
          lang === 'fa'
            ? 'آدرس localhost به خود گوشی اشاره می‌کند؛ IP شبکه کامپیوتر (مثلاً 192.168.1.10) را وارد کنید.'
            : 'localhost points to this phone; enter the desktop PC LAN IP (e.g. 192.168.1.10).',
      });
      return;
    }
    setHost(normalized.host);
    setPort(String(normalized.port));
    setTesting(true);
    setProbeMsg(null);
    const res = await testLanServerReachable(normalized.host, normalized.port);
    setTesting(false);
    if (res.reachable) {
      const licensedNote = res.serverLicense
        ? res.serverLicense.activated
          ? lang === 'fa'
            ? ' • لایسنس سرور فعال است'
            : ' • Server licensed'
          : lang === 'fa'
            ? ' • هشدار: سرور فعال‌سازی نشده است'
            : ' • Warning: Server not activated'
        : '';
      setProbeMsg({
        ok: res.serverLicense ? Boolean(res.serverLicense.activated) : true,
        text:
          lang === 'fa'
            ? `سرور در دسترس است (${res.serverName || normalized.host})${licensedNote}`
            : `Server reachable (${res.serverName || normalized.host})${licensedNote}`,
      });
    } else {
      setProbeMsg({
        ok: false,
        text:
          lang === 'fa'
            ? `پاسخی از ${normalized.host}:${normalized.port} دریافت نشد. مطمئن شوید هر دو به یک Wi-Fi وصل هستند، کامپیوتر روی حالت «سرور» است و فایروال پورت را نبسته.`
            : `No response from ${normalized.host}:${normalized.port}. Check Wi-Fi, Server mode on PC, and firewall.`,
      });
    }
  };

  const handleConnect = () => {
    if (!normalized.host) {
      setProbeMsg({
        ok: false,
        text: lang === 'fa' ? 'ابتدا آدرس IP سرور را وارد کنید.' : 'Enter server IP first.',
      });
      return;
    }
    if (isLocalHostEntered) {
      setProbeMsg({
        ok: false,
        text:
          lang === 'fa'
            ? 'به‌جای localhost باید IP کامپیوتر سرور (مثلاً 192.168.1.10) را وارد کنید.'
            : 'Enter the desktop PC LAN IP instead of localhost.',
      });
      return;
    }
    setHost(normalized.host);
    setPort(String(normalized.port));
    setPin(cleanPin);
    setProbeMsg(null);
    onSaveAndConnect({
      enabled: true,
      host: normalized.host,
      port: normalized.port,
      pin: cleanPin,
      deviceName: deviceName.trim() || (lang === 'fa' ? 'موبایل مدیر' : 'Manager Mobile'),
    });
  };

  const isServerLicensed = connectionState === 'connected' && Boolean(serverLicense?.activated);

  const statusText =
    connectionState === 'connected'
      ? serverLicense?.activated
        ? lang === 'fa'
          ? 'متصل به سرور فعال‌شده'
          : 'Connected (Licensed Server)'
        : lang === 'fa'
          ? 'متصل — سرور فعال‌سازی نشده است'
          : 'Connected — Server Not Activated'
      : connectionState === 'connecting' || connectionState === 'reconnecting'
        ? lang === 'fa'
          ? `در حال اتصال به ${lanSettings.host}:${lanSettings.port}...`
          : `Connecting to ${lanSettings.host}:${lanSettings.port}...`
        : connectionState === 'auth_error'
          ? lang === 'fa'
            ? 'رمز PIN اشتباه است'
            : 'Wrong PIN'
          : lang === 'fa'
            ? 'حالت کلاینت — نیازمند سرور فعال‌شده'
            : 'Client Mode — Requires Licensed Server';

  return (
    <div className="space-y-4">
      {/* Header Status Card */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0f1424] p-4 space-y-3">
        <div className="flex items-center gap-3">
          <img
            src="./pwa-192x192.png"
            alt="Wael GameNet"
            className="h-12 w-12 rounded-2xl border border-slate-200 dark:border-slate-700 object-cover"
          />
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-base font-extrabold text-slate-900 dark:text-white">
              {shopName || (lang === 'fa' ? 'مدیریت موبایل گیم‌نت' : 'GameNet Mobile')}
            </h2>
            <div className="mt-0.5 flex items-center gap-1.5 text-xs">
              {isServerLicensed ? (
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
              ) : connectionState === 'connected' ? (
                <AlertCircle className="h-3.5 w-3.5 text-rose-500 shrink-0" />
              ) : (
                <WifiOff className="h-3.5 w-3.5 text-slate-400 shrink-0" />
              )}
              <span
                className={`truncate ${
                  isServerLicensed
                    ? 'font-semibold text-emerald-600 dark:text-emerald-400'
                    : connectionState === 'connected' || connectionState === 'auth_error'
                      ? 'font-semibold text-rose-500'
                      : connectionState === 'connecting' || connectionState === 'reconnecting'
                        ? 'font-semibold text-amber-500'
                        : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {statusText}
              </span>
              {!isOnline && (
                <span className="text-amber-500 font-semibold shrink-0">· {lang === 'fa' ? 'آفلاین' : 'Offline'}</span>
              )}
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/8 px-3 py-2 text-[11px] font-semibold text-cyan-700 dark:text-cyan-300">
          {lang === 'fa'
            ? 'این اپلیکیشن فقط در حالت کلاینت کار می‌کند. تا زمان اتصال به یک سرور فعال‌شده، سایر تب‌ها قفل هستند.'
            : 'This app runs in Client Mode only. Other tabs unlock once connected to an activated server.'}
        </div>
      </section>

      {/* Install PWA Card */}
      {!isInstalled && (canPrompt || isIOS) && (
        <section className="rounded-2xl border border-indigo-500/35 bg-indigo-500/8 p-4">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-sm font-bold text-slate-900 dark:text-white">
                {lang === 'fa' ? 'نصب اپلیکیشن روی گوشی' : 'Install Mobile App'}
              </div>
              <div className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                {lang === 'fa'
                  ? 'برای اجرای تمام‌صفحه و سریع مانند یک اپلیکیشن واقعی نصب کنید.'
                  : 'Install to your home screen for quick full-screen access.'}
              </div>
            </div>
            <button
              type="button"
              onClick={triggerInstall}
              className="flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-4 text-xs font-bold text-white"
            >
              <Download className="h-4 w-4" />
              <span>{lang === 'fa' ? 'نصب' : 'Install'}</span>
            </button>
          </div>
        </section>
      )}

      {/* LAN Client Connection Form */}
      <section className="space-y-3 rounded-2xl border border-cyan-500/40 bg-white dark:bg-[#0f1424] p-4">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
          <Server className="h-4 w-4 text-cyan-500" />
          <span>{lang === 'fa' ? 'تنظیمات اتصال به سرور کامپیوتر' : 'Desktop Server Settings'}</span>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
          {lang === 'fa'
            ? 'در برنامه اصلی دسکتاپ، بخش شبکه محلی (LAN) را روی «سرور» بگذارید، سپس آدرس IP (بدون http://)، پورت و رمز PIN را اینجا وارد کنید و دکمه «اتصال همگام» را بزنید.'
            : 'Set the desktop app LAN mode to Server, enter its IP (no http://), port, and PIN, then tap Connect.'}
        </p>

        {/* Live state alert */}
        {lanSettings.enabled && connectionState === 'auth_error' && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-500">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              {lang === 'fa'
                ? 'سرور پیدا شد اما رمز PIN اشتباه است. رمز عددی نمایش‌داده‌شده در برنامه کامپیوتر را دقیق وارد کنید.'
                : 'Server found, but PIN is incorrect. Check the PIN shown on desktop.'}
            </span>
          </div>
        )}

        {lanSettings.enabled && (connectionState === 'connecting' || connectionState === 'reconnecting') && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-300">
            <RefreshCw className="h-4 w-4 shrink-0 mt-0.5 animate-spin" />
            <span>
              {lang === 'fa'
                ? `در حال تلاش برای اتصال به ${lanSettings.host}:${lanSettings.port}... اگر وصل نمی‌شود، اتصال Wi-Fi مشترک، حالت «سرور» در دسکتاپ و فایروال ویندوز را بررسی کنید.`
                : `Connecting to ${lanSettings.host}:${lanSettings.port}... Check shared Wi-Fi, Server mode on PC, and Windows Firewall.`}
            </span>
          </div>
        )}

        {lanSettings.enabled && connectionState === 'connected' && serverLicense?.activated && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>
              {lang === 'fa'
                ? `اتصال زنده به سرور فعال‌شده (${lanSettings.host}:${lanSettings.port}) برقرار است.`
                : `Live sync active with licensed server (${lanSettings.host}:${lanSettings.port}).`}
            </span>
          </div>
        )}

        {lanSettings.enabled && connectionState === 'connected' && !serverLicense?.activated && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs font-semibold text-rose-600 dark:text-rose-300 leading-relaxed">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              {lang === 'fa'
                ? 'سرور متصل است اما فعال‌سازی نشده است — لطفاً ابتدا نرم‌افزار سرور اصلی ویندوز را فعال‌سازی کنید تا سایر تب‌های موبایل باز شوند.'
                : 'Connected to server, but the server is not activated yet. Activate the desktop server first to unlock mobile tabs.'}
            </span>
          </div>
        )}

          <div className="grid grid-cols-3 gap-2.5">
            <div className="col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-400">
                {lang === 'fa' ? 'آدرس IP سرور' : 'Server IP'}
              </label>
              <input
                type="text"
                dir="ltr"
                autoCapitalize="none"
                autoCorrect="off"
                value={host}
                onChange={(e) => setHost(e.target.value)}
                placeholder="192.168.1.10"
                className="h-11 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090d18] px-3 text-sm font-mono text-slate-900 dark:text-white focus:border-cyan-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-400">
                {lang === 'fa' ? 'پورت' : 'Port'}
              </label>
              <input
                type="text"
                inputMode="numeric"
                dir="ltr"
                value={port}
                onChange={(e) => setPort(e.target.value)}
                placeholder="4545"
                className="h-11 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090d18] px-3 text-sm font-mono text-slate-900 dark:text-white focus:border-cyan-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-400">
                {lang === 'fa' ? 'رمز PIN شبکه' : 'LAN PIN'}
              </label>
              <input
                type="text"
                inputMode="numeric"
                dir="ltr"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="123456"
                className="h-11 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090d18] px-3 text-sm font-mono text-slate-900 dark:text-white focus:border-cyan-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-400">
                {lang === 'fa' ? 'نام این گوشی' : 'Device Name'}
              </label>
              <input
                type="text"
                value={deviceName}
                onChange={(e) => setDeviceName(e.target.value)}
                placeholder={lang === 'fa' ? 'موبایل مدیر' : 'Manager Phone'}
                className="h-11 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090d18] px-3 text-sm text-slate-900 dark:text-white focus:border-cyan-500 focus:outline-none"
              />
            </div>
          </div>

          {probeMsg && (
            <div
              className={`flex items-start gap-2 rounded-xl p-2.5 text-xs ${
                probeMsg.ok
                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                  : 'bg-rose-500/10 text-rose-500'
              }`}
            >
              {probeMsg.ok ? <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" /> : <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />}
              <span>{probeMsg.text}</span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={handleTest}
              disabled={testing || !host.trim()}
              className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 disabled:opacity-40"
            >
              <RefreshCw className={`h-4 w-4 ${testing ? 'animate-spin' : ''}`} />
              <span>{lang === 'fa' ? 'تست اتصال' : 'Test Server'}</span>
            </button>

            <button
              type="button"
              onClick={handleConnect}
              disabled={!host.trim()}
              className="h-11 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-40 text-xs font-bold text-white"
            >
              {lanSettings.enabled
                ? lang === 'fa'
                  ? 'ذخیره و اتصال مجدد'
                  : 'Reconnect'
                : lang === 'fa'
                  ? 'اتصال همگام'
                  : 'Connect Live'}
            </button>
          </div>

          {lanSettings.enabled && (
            <div className="space-y-2 pt-1">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090d18] p-2.5 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                {lang === 'fa'
                  ? 'سرویس همگام‌سازی زنده در پس‌زمینه فعال است؛ حتی وقتی صفحه گوشی قفل باشد، تغییرات سرور و زمان پایان ایستگاه‌ها دریافت و روی قفل صفحه هشدار داده می‌شود.'
                  : 'Background live sync service stays connected while the screen is locked.'}
              </div>

              {!batteryExempt && (
                <button
                  type="button"
                  onClick={onRequestBatteryExempt}
                  className="h-10 w-full rounded-xl border border-amber-500/50 bg-amber-500/10 text-xs font-bold text-amber-700 dark:text-amber-300"
                >
                  {lang === 'fa'
                    ? 'رفع محدودیت باتری گوشی (برای قطع نشدن در حالت قفل)'
                    : 'Allow Uninterrupted Background Sync'}
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setProbeMsg(null);
                  onDisconnect();
                }}
                className="h-10 w-full rounded-xl border border-rose-500/40 text-xs font-bold text-rose-500 hover:bg-rose-500/10"
              >
                {lang === 'fa' ? 'قطع اتصال از سرور' : 'Disconnect from Server'}
              </button>
            </div>
          )}

          {connectedClients.length > 0 && (
            <div className="mt-3 border-t border-slate-200 dark:border-slate-800 pt-3 space-y-1.5">
              <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                {lang === 'fa'
                  ? `دستگاه‌های متصل (${toPersianDigits(connectedClients.length)})`
                  : `Connected Devices (${connectedClients.length})`}
              </div>
              {connectedClients.map((client) => (
                <div key={client.id} className="flex items-center justify-between text-xs text-slate-700 dark:text-slate-300">
                  <span className="flex items-center gap-1.5 truncate">
                    <Smartphone className="h-3.5 w-3.5 text-emerald-500" />
                    <span className="truncate">{client.name}</span>
                  </span>
                  <span dir="ltr" className="font-mono text-[10px] text-slate-400">
                    {client.ip}
                  </span>
                </div>
              ))}
            </div>
          )}
      </section>

      {/* Alerts & Vibration (even when locked) */}
      <section className="space-y-3 rounded-2xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0f1424] p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
            <Bell className="h-4 w-4 text-rose-500" />
            <span>{lang === 'fa' ? 'هشدار و ویبره پایان زمان' : 'Expiry Alerts & Vibration'}</span>
          </div>
          <span
            className={`text-[11px] font-bold ${
              alertPermission === 'granted'
                ? 'text-emerald-600 dark:text-emerald-400'
                : alertPermission === 'denied'
                  ? 'text-rose-500'
                  : 'text-amber-500'
            }`}
          >
            {alertPermission === 'granted'
              ? lang === 'fa'
                ? 'مجوز فعال'
                : 'Allowed'
              : alertPermission === 'denied'
                ? lang === 'fa'
                  ? 'مسدود در تنظیمات'
                  : 'Blocked'
                : lang === 'fa'
                  ? 'نیاز به اجازه'
                  : 'Needs permission'}
          </span>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
          {lang === 'fa'
            ? 'هنگام پایان زمان پیش‌پرداخت هر ایستگاه، حتی زمانی که صفحه گوشی قفل است، صدای انتخابی شما پخش شده و گوشی ۳ ثانیه ویبره می‌زند.'
            : 'Plays your chosen device sound and vibrates for 3 seconds when any prepaid station expires, even while locked.'}
        </p>

        {/* Chosen Sound Picker */}
        <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090d18] p-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <Music className="h-4 w-4 shrink-0 text-indigo-500" />
            <div className="min-w-0">
              <div className="text-[10px] text-slate-500 dark:text-slate-400">
                {lang === 'fa' ? 'صدای هشدار انتخابی:' : 'Selected Alert Sound:'}
              </div>
              <div className="truncate text-xs font-bold text-slate-900 dark:text-white">
                {alertPrefs.soundTitle || (lang === 'fa' ? 'صدای پیش‌فرض گوشی' : 'Default Phone Sound')}
              </div>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {alertPrefs.soundUri && (
              <button
                type="button"
                onClick={onResetAlertSound}
                className="flex h-9 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 text-[11px] font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white"
              >
                {lang === 'fa' ? 'پیش‌فرض' : 'Default'}
              </button>
            )}
            <button
              type="button"
              onClick={onPickAlertSound}
              className="flex h-9 items-center justify-center rounded-lg bg-indigo-600 hover:bg-indigo-500 px-3 text-[11px] font-bold text-white"
            >
              {lang === 'fa' ? 'انتخاب از گوشی' : 'Choose'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => onChangeAlertPrefs({ ...alertPrefs, enabled: !alertPrefs.enabled })}
            className={`flex h-11 flex-col items-center justify-center rounded-xl border text-[11px] font-bold transition-colors ${
              alertPrefs.enabled
                ? 'border-rose-500/60 bg-rose-500/12 text-rose-600 dark:text-rose-300'
                : 'border-slate-200 dark:border-slate-800 text-slate-500'
            }`}
          >
            <Bell className="h-3.5 w-3.5 mb-0.5" />
            <span>{alertPrefs.enabled ? (lang === 'fa' ? 'هشدار روشن' : 'On') : lang === 'fa' ? 'خاموش' : 'Off'}</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeAlertPrefs({ ...alertPrefs, sound: !alertPrefs.sound })}
            className={`flex h-11 flex-col items-center justify-center rounded-xl border text-[11px] font-bold transition-colors ${
              alertPrefs.sound
                ? 'border-indigo-500/60 bg-indigo-500/12 text-indigo-600 dark:text-indigo-300'
                : 'border-slate-200 dark:border-slate-800 text-slate-500'
            }`}
          >
            <Volume2 className="h-3.5 w-3.5 mb-0.5" />
            <span>{alertPrefs.sound ? (lang === 'fa' ? 'صدا روشن' : 'Sound On') : lang === 'fa' ? 'بی‌صدا' : 'Muted'}</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeAlertPrefs({ ...alertPrefs, vibrate: !alertPrefs.vibrate })}
            className={`flex h-11 flex-col items-center justify-center rounded-xl border text-[11px] font-bold transition-colors ${
              alertPrefs.vibrate
                ? 'border-cyan-500/60 bg-cyan-500/12 text-cyan-600 dark:text-cyan-300'
                : 'border-slate-200 dark:border-slate-800 text-slate-500'
            }`}
          >
            <Vibrate className="h-3.5 w-3.5 mb-0.5" />
            <span>{alertPrefs.vibrate ? (lang === 'fa' ? 'ویبره ۳ ثانیه' : '3s Vibrate') : lang === 'fa' ? 'خاموش' : 'Off'}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {alertPermission !== 'granted' && (
            <button
              type="button"
              onClick={onRequestAlertPermission}
              className="h-11 rounded-xl bg-amber-500 hover:bg-amber-400 text-xs font-extrabold text-slate-950"
            >
              {lang === 'fa' ? 'فعال‌سازی مجوز اعلان' : 'Enable Alerts'}
            </button>
          )}
          <button
            type="button"
            onClick={onTestAlert}
            className={`h-11 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-bold text-white ${
              alertPermission === 'granted' ? 'col-span-2' : ''
            }`}
          >
            {lang === 'fa' ? 'تست صدای انتخابی و ویبره ۳ ثانیه‌ای' : 'Test Sound & 3s Vibration'}
          </button>
        </div>
      </section>

      {/* Appearance & Language */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0f1424] divide-y divide-slate-200/80 dark:divide-slate-800/80">
        <button
          type="button"
          onClick={onToggleTheme}
          className="flex min-h-[54px] w-full items-center justify-between px-4 text-sm"
        >
          <span className="flex items-center gap-2.5 font-semibold text-slate-900 dark:text-white">
            {theme === 'dark' ? <Moon className="h-4 w-4 text-indigo-400" /> : <Sun className="h-4 w-4 text-amber-500" />}
            {lang === 'fa' ? 'تم ظاهری' : 'Appearance'}
          </span>
          <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
            {theme === 'dark' ? (lang === 'fa' ? 'تاریک' : 'Dark') : lang === 'fa' ? 'روشن' : 'Light'}
          </span>
        </button>

        <button
          type="button"
          onClick={onToggleLang}
          className="flex min-h-[54px] w-full items-center justify-between px-4 text-sm"
        >
          <span className="flex items-center gap-2.5 font-semibold text-slate-900 dark:text-white">
            <Languages className="h-4 w-4 text-cyan-500" />
            {lang === 'fa' ? 'زبان رابط' : 'Language'}
          </span>
          <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
            {lang === 'fa' ? 'فارسی' : 'English'}
          </span>
        </button>
      </section>

      {/* iOS Safari Install Guide Sheet */}
      <BottomSheet
        open={showIOSGuide}
        onClose={() => setShowIOSGuide(false)}
        title={lang === 'fa' ? 'راهنمای نصب در آیفون (Safari)' : 'Install on iOS Safari'}
      >
        <div className="space-y-3 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
          <div className="flex items-start gap-2.5">
            <Share2 className="h-5 w-5 shrink-0 text-indigo-500 mt-0.5" />
            <p>
              {lang === 'fa'
                ? '۱. در مرورگر Safari روی دکمه اشتراک‌گذاری (Share) پایین صفحه بزنید.'
                : '1. Tap the Share button at the bottom of Safari.'}
            </p>
          </div>
          <p>
            {lang === 'fa'
              ? '۲. گزینه «Add to Home Screen» (افزودن به صفحه اصلی) را انتخاب کنید و روی Add بزنید.'
              : '2. Scroll down and select "Add to Home Screen", then tap Add.'}
          </p>
        </div>
      </BottomSheet>
    </div>
  );
};
