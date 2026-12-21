import React from 'react';
import {
  Gamepad2,
  LayoutDashboard,
  Coffee,
  Users,
  Trophy,
  Receipt,
  Settings,
  Volume2,
  Languages,
  ShieldCheck,
  CircleDot,
  ChevronRight,
  ChevronLeft,
  X,
  Lock,
} from 'lucide-react';
import { playSynthesizedAlarm, AlarmSoundType } from '../utils/audio';
import { toPersianDigits } from '../utils/formatters';

interface SidebarProps {
  currentTab: string;
  onTabChange: (tab: string) => void;
  lang: 'fa' | 'en';
  onToggleLang: () => void;
  activeStationsCount: number;
  totalStationsCount: number;
  alarmSound: AlarmSoundType;
  alarmVolume: number;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
  shopName: string;
  clientLocked?: boolean;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentTab,
  onTabChange,
  lang,
  onToggleLang,
  activeStationsCount,
  totalStationsCount,
  alarmSound,
  alarmVolume,
  isCollapsed,
  onToggleCollapse,
  isMobileOpen,
  onCloseMobile,
  shopName,
  clientLocked = false,
}) => {
  const isFa = lang === 'fa';

  const menuItems = [
    {
      id: 'stations',
      label: isFa ? 'ایستگاه‌های بازی' : 'Gaming Stations',
      icon: Gamepad2,
      badge: isFa
        ? `${toPersianDigits(activeStationsCount)}/${toPersianDigits(totalStationsCount)}`
        : `${activeStationsCount}/${totalStationsCount}`,
      badgeColor:
        activeStationsCount > 0
          ? 'bg-indigo-500/15 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-400 border border-indigo-500/30'
          : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700/60',
    },
    {
      id: 'dashboard',
      label: isFa ? 'داشبورد و آمار' : 'Dashboard',
      icon: LayoutDashboard,
    },
    {
      id: 'buffet',
      label: isFa ? 'صندوق و بوفه' : 'POS & Buffet',
      icon: Coffee,
    },
    {
      id: 'customers',
      label: isFa ? 'دفتر مشتریان و نسیه' : 'Customer Ledger',
      icon: Users,
    },
    {
      id: 'tournaments',
      label: isFa ? 'مسابقات و باخت‌حساب' : 'Tournaments',
      icon: Trophy,
    },
    {
      id: 'reports',
      label: isFa ? 'گزارشات و فاکتورها' : 'Reports & Invoices',
      icon: Receipt,
    },
    {
      id: 'settings',
      label: clientLocked
        ? isFa
          ? 'شبکه و اتصال به سرور'
          : 'Network & Server'
        : isFa
        ? 'تنظیمات و ظاهر'
        : 'Settings',
      icon: Settings,
    },
  ];

  const handleSelectTab = (id: string) => {
    if (clientLocked && id !== 'settings') return;
    onTabChange(id);
    onCloseMobile();
  };

  const renderSidebarBody = (mobileMode: boolean) => {
    const collapsed = !mobileMode && isCollapsed;
    const CollapseIcon = isFa
      ? collapsed
        ? ChevronLeft
        : ChevronRight
      : collapsed
      ? ChevronRight
      : ChevronLeft;

    return (
      <div className="flex flex-col h-full">
        {/* Brand Header */}
        <div
          className={`p-3.5 border-b border-slate-200 dark:border-slate-800/80 flex items-center ${
            collapsed ? 'justify-center flex-col gap-2' : 'justify-between'
          }`}
        >
          <div className={`flex items-center ${collapsed ? 'justify-center' : 'gap-2.5 min-w-0'}`}>
            <div className="w-10 h-10 shrink-0 rounded-xl bg-gradient-to-tr from-indigo-600 via-indigo-500 to-cyan-400 p-[1.5px] shadow-md shadow-indigo-600/20">
              <div className="w-full h-full bg-white dark:bg-[#0d1222] rounded-[10px] flex items-center justify-center">
                <Gamepad2 className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
              </div>
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <h1 className="font-black text-base tracking-wide text-slate-900 dark:text-white leading-tight truncate">
                  {shopName.trim() || (isFa ? 'مدیریت گیم‌نت' : 'GameNet Manager')}
                </h1>
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                  {isFa ? 'مدیریت و کنترل لحظه‌ای' : 'Arena Control Desk'}
                </p>
              </div>
            )}
          </div>

          {mobileMode ? (
            <button
              type="button"
              onClick={onCloseMobile}
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              aria-label="Close navigation"
            >
              <X className="w-5 h-5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggleCollapse}
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 border border-transparent hover:border-slate-200 dark:hover:border-slate-700 transition-colors"
              title={
                collapsed
                  ? isFa
                    ? 'باز کردن منو'
                    : 'Expand Sidebar'
                  : isFa
                  ? 'جمع کردن منو'
                  : 'Collapse Sidebar'
              }
            >
              <CollapseIcon className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Navigation List */}
        <nav className="flex-1 p-2.5 space-y-1.5 overflow-y-auto">
          {menuItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentTab === item.id;
            const isLockedTab = clientLocked && item.id !== 'settings';
            return (
              <button
                key={item.id}
                type="button"
                disabled={isLockedTab}
                onClick={() => handleSelectTab(item.id)}
                title={
                  isLockedTab
                    ? isFa
                      ? 'ابتدا به سرور فعال‌شده متصل شوید'
                      : 'Connect to an activated server first'
                    : collapsed
                    ? item.label
                    : undefined
                }
                className={`w-full flex items-center ${
                  collapsed ? 'justify-center px-2' : 'justify-between px-3'
                } py-2.5 rounded-xl font-medium text-sm transition-all duration-150 relative ${
                  isLockedTab
                    ? 'opacity-45 cursor-not-allowed text-slate-400 dark:text-slate-600'
                    : isActive
                    ? 'bg-gradient-to-r from-indigo-600 to-indigo-700 text-white shadow-md shadow-indigo-900/20 dark:shadow-indigo-900/40 font-semibold'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60'
                }`}
              >
                <div className={`flex items-center ${collapsed ? 'justify-center' : 'gap-3 min-w-0'}`}>
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isActive && !isLockedTab ? 'text-white' : 'text-slate-500 dark:text-slate-400'
                    }`}
                  />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </div>
                {!collapsed && isLockedTab && (
                  <Lock className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-slate-500" />
                )}
                {!collapsed && !isLockedTab && item.badge && (
                  <span
                    className={`text-[11px] font-mono tabular-nums px-2 py-0.5 rounded-md ${
                      isActive
                        ? 'bg-white/20 text-white border border-white/20'
                        : item.badgeColor
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
                {collapsed && !isLockedTab && item.id === 'stations' && activeStationsCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-emerald-400" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Quick Status & Utility Footer */}
        <div className="p-2.5 border-t border-slate-200 dark:border-slate-800/80 space-y-2 bg-slate-50 dark:bg-[var(--app-inset)]">
          {/* Audio Test button */}
          <button
            type="button"
            onClick={() => playSynthesizedAlarm(alarmSound, alarmVolume)}
            className={`w-full flex items-center ${
              collapsed ? 'justify-center px-2' : 'justify-between px-3'
            } py-2 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-800/50 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors border border-slate-200 dark:border-slate-700/50`}
            title={isFa ? 'تست پخش صدای آلارم پایان وقت' : 'Test Alarm Sound'}
          >
            <span className="flex items-center gap-2">
              <Volume2 className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400 shrink-0" />
              {!collapsed && <span>{isFa ? 'تست صدای آلارم' : 'Test Sound'}</span>}
            </span>
            {!collapsed && (
              <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono capitalize">
                {alarmSound}
              </span>
            )}
          </button>

          {/* Language switch */}
          <button
            type="button"
            onClick={onToggleLang}
            className={`w-full flex items-center ${
              collapsed ? 'justify-center px-2' : 'justify-between px-3'
            } py-2 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-800/50 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors border border-slate-200 dark:border-slate-700/50`}
            title={isFa ? 'تغییر زبان برنامه' : 'Switch Language'}
          >
            <span className="flex items-center gap-2">
              <Languages className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
              {!collapsed && <span>{isFa ? 'زبان برنامه' : 'Language'}</span>}
            </span>
            {!collapsed && (
              <span className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 uppercase">
                {lang}
              </span>
            )}
          </button>

          {/* Offline indicator */}
          {!collapsed && (
            <div className="px-3 py-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/40 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CircleDot className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                  {isFa ? 'آفلاین و امن' : 'Offline Ready'}
                </span>
              </div>
              <div className="flex items-center gap-1 text-[10px] text-slate-500 dark:text-slate-400">
                <ShieldCheck className="w-3 h-3 text-slate-500 dark:text-slate-400" />
                <span>{isFa ? 'مدیر' : 'Admin'}</span>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden lg:flex flex-col flex-shrink-0 h-screen sticky top-0 select-none z-30 transition-all duration-200 bg-white dark:bg-[var(--app-sidebar)] border-e border-slate-200 dark:border-slate-800/80 ${
          isCollapsed ? 'w-20' : 'w-64'
        }`}
      >
        {renderSidebarBody(false)}
      </aside>

      {/* Mobile / Tablet Slide-over Drawer */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex bg-black/60 backdrop-blur-xs animate-in fade-in"
          onClick={onCloseMobile}
        >
          <aside
            className="w-72 max-w-[82vw] h-full bg-white dark:bg-[var(--app-sidebar)] border-e border-slate-200 dark:border-slate-800 shadow-2xl select-none"
            onClick={(e) => e.stopPropagation()}
          >
            {renderSidebarBody(true)}
          </aside>
        </div>
      )}
    </>
  );
};
