import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { Language, RestaurantSettings } from '../types';
import { BrandLogo } from './BrandLogo';

interface SplashScreenProps {
  settings: RestaurantSettings;
  lang: Language;
}

const SESSION_KEY = 'al_atawla_splash_seen';

export const SplashScreen: React.FC<SplashScreenProps> = ({ settings, lang }) => {
  const [visible, setVisible] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.sessionStorage.getItem(SESSION_KEY) !== '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (!visible) return;
    try {
      window.sessionStorage.setItem(SESSION_KEY, '1');
    } catch {
      // ignore storage restrictions
    }
    const timer = window.setTimeout(() => setVisible(false), 780);
    return () => window.clearTimeout(timer);
  }, [visible]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="atawla-splash"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.35, ease: [0.16, 1, 0.3, 1] } }}
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#0A0A0A] px-6 text-center select-none pointer-events-none"
          aria-hidden="true"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col items-center gap-4"
          >
            <BrandLogo settings={settings} lang={lang} size="lg" />
            <div className="h-[2px] w-32 overflow-hidden rounded-full bg-white/10">
              <motion.div
                initial={{ x: lang === 'ar' ? '100%' : '-100%' }}
                animate={{ x: '0%' }}
                transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
                className="h-full w-full gold-gradient-bg"
              />
            </div>
            <p className="text-xs font-medium tracking-wide text-[#F2D675]/75">
              {lang === 'ar' ? settings.taglineAr : settings.taglineEn}
            </p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
