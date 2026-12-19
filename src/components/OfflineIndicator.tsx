import React, { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';
import type { Language } from '../types';
import { strings } from '../lib/i18n';

export const OfflineIndicator: React.FC<{ lang: Language }> = ({ lang }) => {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed top-16 inset-x-0 z-50 flex justify-center px-4 pointer-events-none"
    >
      <div className="flex items-center gap-2 rounded-xl border border-amber-500/40 bg-[#1A160B]/95 px-4 py-2 text-xs font-medium text-amber-200 shadow-lg backdrop-blur-md">
        <WifiOff className="h-3.5 w-3.5 shrink-0" />
        <span>{strings[lang].offlineBanner}</span>
      </div>
    </div>
  );
};
