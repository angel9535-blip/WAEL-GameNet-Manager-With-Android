import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';

interface SplashScreenProps {
  shopName: string;
  lang: 'fa' | 'en';
  onFinish: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({
  shopName,
  lang,
  onFinish,
}) => {
  const isFa = lang === 'fa';
  const [exiting, setExiting] = useState(false);
  const onFinishRef = React.useRef(onFinish);
  onFinishRef.current = onFinish;

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const fadeDelay = prefersReduced ? 800 : 2650;
    const finishDelay = prefersReduced ? 1100 : 3000;
    let dismissed = false;

    const finishOnce = () => {
      if (dismissed) return;
      dismissed = true;
      onFinishRef.current();
    };

    const t1 = window.setTimeout(() => setExiting(true), fadeDelay);
    const t2 = window.setTimeout(finishOnce, finishDelay);

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        setExiting(true);
        window.setTimeout(finishOnce, 220);
      }
    };
    window.addEventListener('keydown', handleKey);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.removeEventListener('keydown', handleKey);
    };
  }, []);

  const handleDismiss = () => {
    if (exiting) return;
    setExiting(true);
    window.setTimeout(() => onFinishRef.current(), 240);
  };

  const titleText =
    shopName.trim() || (isFa ? 'مدیریت و صندوق گیم‌نت' : 'GameNet Manager');

  return (
    <AnimatePresence>
      {!exiting && (
        <motion.div
          key="wael-splash"
          initial={{ opacity: 1 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 1.03 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          onClick={handleDismiss}
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#060913] text-white select-none cursor-pointer overflow-hidden"
          role="dialog"
          aria-label={titleText}
        >
          {/* Ambient radial glow matching the WAEL badge */}
          <motion.div
            initial={{ opacity: 0, scale: 0.7 }}
            animate={{ opacity: [0.35, 0.65, 0.45], scale: [0.95, 1.08, 1] }}
            transition={{ duration: 1.8, ease: 'easeInOut' }}
            className="absolute w-[420px] h-[420px] rounded-full bg-gradient-to-tr from-cyan-500/25 via-indigo-600/20 to-fuchsia-500/25 blur-3xl pointer-events-none"
          />

          <div className="relative z-10 flex flex-col items-center text-center px-6 max-w-md">
            {/* Animated Logo Emblem */}
            <motion.div
              initial={{ opacity: 0, scale: 0.72, y: 18 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{
                type: 'spring',
                stiffness: 220,
                damping: 20,
                mass: 0.9,
              }}
              className="relative mb-6"
            >
              <motion.div
                animate={{
                  boxShadow: [
                    '0 0 28px rgba(34, 211, 238, 0.25), 0 0 56px rgba(217, 70, 239, 0.18)',
                    '0 0 44px rgba(34, 211, 238, 0.42), 0 0 76px rgba(217, 70, 239, 0.30)',
                    '0 0 28px rgba(34, 211, 238, 0.25), 0 0 56px rgba(217, 70, 239, 0.18)',
                  ],
                }}
                transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
                className="w-40 h-40 sm:w-48 sm:h-48 rounded-full flex items-center justify-center p-2 bg-slate-950/60 border border-white/10"
              >
                <img
                  src="./icon.png"
                  alt={titleText}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain drop-shadow-[0_10px_25px_rgba(0,0,0,0.65)]"
                />
              </motion.div>
            </motion.div>

            {/* Brand Title & Subtitle */}
            <motion.h1
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.22, duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              className="text-xl sm:text-2xl font-black tracking-tight text-white mb-1.5"
              style={{ textWrap: 'balance' }}
            >
              {titleText}
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.36, duration: 0.4 }}
              className="text-xs sm:text-sm text-slate-300 font-medium mb-6"
            >
              {isFa
                ? 'در حال آماده‌سازی میزها، تایمرها و شبکه صندوق...'
                : 'Preparing gaming stations, timers & billing desk...'}
            </motion.p>

            {/* Smooth Progress Sweep */}
            <div className="w-56 h-1.5 rounded-full bg-slate-800/90 overflow-hidden border border-slate-700/60">
              <motion.div
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: 2.55, ease: [0.22, 1, 0.36, 1] }}
                style={{ transformOrigin: isFa ? '100% 50%' : '0% 50%' }}
                className="w-full h-full bg-gradient-to-r from-cyan-400 via-indigo-500 to-fuchsia-500"
              />
            </div>

            <motion.span
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.7 }}
              transition={{ delay: 0.7, duration: 0.4 }}
              className="mt-4 text-[11px] text-slate-400"
            >
              {isFa ? 'برای ورود سریع کلیک کنید' : 'Click anywhere to continue'}
            </motion.span>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
