import React, { useState } from 'react';
import {
  ShieldCheck,
  KeyRound,
  Copy,
  Check,
  Lock,
  Clock,
  AlertTriangle,
  X,
  Wifi,
} from 'lucide-react';
import { LicenseStatus, submitLicenseActivation } from '../utils/license';
import { toPersianDigits } from '../utils/formatters';

interface ActivationModalProps {
  status: LicenseStatus;
  isLocked: boolean;
  onClose: () => void;
  onLicenseUpdated: (newStatus: LicenseStatus) => void;
  onSwitchToClientMode?: () => void;
  shopName?: string;
  lang: 'fa' | 'en';
}

export const ActivationModal: React.FC<ActivationModalProps> = ({
  status,
  isLocked,
  onClose,
  onLicenseUpdated,
  onSwitchToClientMode,
  shopName,
  lang,
}) => {
  const isFa = lang === 'fa';
  const [licenseKey, setLicenseKey] = useState('');
  const [copied, setCopied] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [justActivated, setJustActivated] = useState(false);

  const handleCopyDeviceId = async () => {
    try {
      await navigator.clipboard.writeText(status.deviceId);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback ignored
    }
  };

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!licenseKey.trim()) return;
    setErrorMsg('');
    setSubmitting(true);
    try {
      const res = await submitLicenseActivation(licenseKey);
      onLicenseUpdated(res.status);
      if (res.success) {
        setJustActivated(true);
        setLicenseKey('');
      } else {
        setErrorMsg(
          isFa
            ? 'کد فعال‌سازی وارد شده برای این دستگاه معتبر نیست. لطفاً کد صحیح را وارد کنید.'
            : 'Invalid activation key for this device.'
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/75 dark:bg-black/90 backdrop-blur-md animate-in fade-in"
      onClick={() => {
        if (!isLocked) onClose();
      }}
    >
      <div
        className="bg-white dark:bg-[var(--app-surface)] border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 border-b border-slate-200 dark:border-slate-800/80 flex items-center justify-between bg-slate-50 dark:bg-[var(--app-sidebar)]">
          <div className="flex items-center gap-2.5">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                status.activated
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  : isLocked
                  ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                  : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
              }`}
            >
              {status.activated ? (
                <ShieldCheck className="w-5 h-5" />
              ) : isLocked ? (
                <Lock className="w-5 h-5" />
              ) : (
                <KeyRound className="w-5 h-5" />
              )}
            </div>
            <div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                {status.activated
                  ? isFa
                    ? 'وضعیت لایسنس و فعال‌سازی برنامه'
                    : 'Software License Status'
                  : isLocked
                  ? isFa
                    ? 'پایان دوره آزمایشی ۷ روزه'
                    : '7-Day Free Trial Expired'
                  : shopName && shopName.trim()
                  ? isFa
                    ? `فعال‌سازی ${shopName.trim()}`
                    : `Activate ${shopName.trim()}`
                  : isFa
                  ? 'فعال‌سازی نرم‌افزار مدیریت گیم‌نت'
                  : 'Activate GameNet Manager'}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                {status.activated
                  ? isFa
                    ? 'نسخه دائمی و کامل روی این سیستم فعال است'
                    : 'Full lifetime license active'
                  : isLocked
                  ? isFa
                    ? 'برای ادامه استفاده، کد فعال‌سازی را وارد کنید'
                    : 'Enter an activation key to unlock'
                  : isFa
                  ? `${toPersianDigits(status.daysRemaining)} روز از مهلت استفاده رایگان باقی مانده`
                  : `${status.daysRemaining} days left in free trial`}
              </p>
            </div>
          </div>

          {!isLocked && (
            <button
              type="button"
              onClick={onClose}
              className="text-slate-400 hover:text-slate-700 dark:hover:text-white p-1 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {/* Trial / Status Banner */}
          {!status.activated && (
            <div
              className={`p-3.5 rounded-xl border text-xs leading-relaxed flex items-start gap-2.5 ${
                isLocked
                  ? 'bg-rose-50 dark:bg-rose-950/35 border-rose-200 dark:border-rose-500/40 text-rose-800 dark:text-rose-200'
                  : 'bg-amber-50 dark:bg-amber-950/25 border-amber-200 dark:border-amber-500/35 text-amber-900 dark:text-amber-200'
              }`}
            >
              <Clock
                className={`w-4 h-4 shrink-0 mt-0.5 ${
                  isLocked ? 'text-rose-600 dark:text-rose-400' : 'text-amber-600 dark:text-amber-400'
                }`}
              />
              <div>
                {isLocked ? (
                  <span>
                    {isFa
                      ? 'مهلت ۷ روزه استفاده رایگان شما به پایان رسیده است. تمام اطلاعات ایستگاه‌ها، فاکتورها و دفتر مشتریان شما محفوظ است. جهت فعال سازی با شماره 09337925135 تماس بگیرید.'
                      : 'Your 7-day free trial has ended. All your data is safe. Call 09337925135 for activation.'}
                  </span>
                ) : (
                  <span>
                    {isFa
                      ? `شما در دوره ۷ روزه رایگان هستید (${toPersianDigits(status.daysRemaining)} روز از ${toPersianDigits(status.daysTotal)} روز باقی‌مانده). جهت فعال سازی با شماره 09337925135 تماس بگیرید`
                      : `You have ${status.daysRemaining} of ${status.daysTotal} trial days remaining. Call 09337925135 for activation.`}
                  </span>
                )}
              </div>
            </div>
          )}

          {status.clockTampered && !status.activated && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/40 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-500 dark:text-rose-400" />
              <span>
                {isFa
                  ? 'تغییر ساعت سیستم به عقب شناسایی شد؛ محاسبه دوره رایگان بر اساس آخرین زمان معتبر سیستم انجام می‌شود.'
                  : 'System clock rollback detected; trial remains anchored to last verified timestamp.'}
              </span>
            </div>
          )}

          {/* Device ID Box */}
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-600 dark:text-slate-400 font-medium">
                {isFa ? 'کد اختصاصی این سیستم (Device ID):' : 'Device ID:'}
              </span>
              <button
                type="button"
                onClick={handleCopyDeviceId}
                className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-indigo-600 dark:text-indigo-300 text-[11px] font-semibold flex items-center gap-1 transition-colors"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-500 dark:text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? (isFa ? 'کپی شد' : 'Copied') : isFa ? 'کپی کد' : 'Copy'}</span>
              </button>
            </div>
            <div className="p-2.5 rounded-lg bg-white dark:bg-[#090d18] border border-slate-200 dark:border-slate-800 text-center font-mono font-bold text-sm tracking-widest text-indigo-700 dark:text-cyan-300 select-all" dir="ltr">
              {status.deviceId}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {isFa
                ? 'این کد را برای دریافت کد فعال‌سازی دائمی همین سیستم ارسال کنید.'
                : 'Share this Device ID to receive your machine-bound activation key.'}
            </p>
          </div>

          {/* Activated State or Activation Form */}
          {status.activated ? (
            <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-500/40 text-center space-y-2">
              <ShieldCheck className="w-8 h-8 text-emerald-600 dark:text-emerald-400 mx-auto" />
              <div className="text-sm font-bold text-emerald-700 dark:text-emerald-300">
                {justActivated
                  ? isFa
                    ? 'برنامه با موفقیت فعال‌سازی شد!'
                    : 'Software Activated Successfully!'
                  : isFa
                  ? 'لایسنس دائمی این سیستم فعال است'
                  : 'Lifetime License Active'}
              </div>
              {!isLocked && (
                <button
                  type="button"
                  onClick={onClose}
                  className="mt-2 px-5 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors"
                >
                  {isFa ? 'ورود به برنامه' : 'Continue'}
                </button>
              )}
            </div>
          ) : (
            <form onSubmit={handleActivate} className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                  {isFa ? 'کد فعال‌سازی (Activation Key):' : 'Activation Key:'}
                </label>
                <input
                  type="text"
                  required
                  dir="ltr"
                  value={licenseKey}
                  onChange={(e) => {
                    setLicenseKey(e.target.value.toUpperCase());
                    if (errorMsg) setErrorMsg('');
                  }}
                  placeholder="XXXX-XXXX-XXXX-XXXX"
                  className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-[#090d18] border border-slate-300 dark:border-slate-700 focus:border-indigo-500 rounded-xl text-sm font-mono font-bold text-center tracking-widest text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-600 focus:outline-none"
                />
              </div>

              {errorMsg && (
                <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/40 text-xs text-rose-700 dark:text-rose-300 text-center">
                  {errorMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || !licenseKey.trim()}
                className="w-full py-2.5 rounded-xl font-bold text-xs bg-gradient-to-r from-indigo-600 to-cyan-600 hover:from-indigo-500 hover:to-cyan-500 disabled:opacity-50 text-white shadow-lg shadow-indigo-950/20 flex items-center justify-center gap-2 transition-all"
              >
                <KeyRound className="w-4 h-4" />
                <span>
                  {submitting
                    ? isFa
                      ? 'در حال بررسی...'
                      : 'Verifying...'
                    : isFa
                    ? 'فعال‌سازی و باز کردن قفل دائمی'
                    : 'Activate License'}
                </span>
              </button>

              {isLocked && onSwitchToClientMode && (
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                  <button
                    type="button"
                    onClick={onSwitchToClientMode}
                    className="w-full py-2.5 px-3 rounded-xl font-bold text-xs border border-cyan-500/50 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-700 dark:text-cyan-300 flex items-center justify-center gap-2 transition-colors"
                  >
                    <Wifi className="w-4 h-4" />
                    <span>
                      {isFa
                        ? 'رفتن به حالت کلاینت (اتصال به سرور شبکه)'
                        : 'Switch to Client Mode (Connect to Server)'}
                    </span>
                  </button>
                  <p className="text-[11px] text-center text-slate-500 dark:text-slate-400 leading-relaxed">
                    {isFa
                      ? 'حالت کلاینت نیاز به فعال‌سازی جداگانه ندارد و با اتصال به سرور فعال‌شده کار می‌کند.'
                      : 'Client mode does not require activation and works when connected to an activated server.'}
                  </p>
                </div>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
