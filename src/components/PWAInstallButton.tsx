import React, { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import type { Language } from '../types';
import { strings } from '../lib/i18n';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const handleInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return { isInstallable: !!deferredPrompt, isInstalled, isIOS, install };
}

export const PWAInstallButton: React.FC<{ lang: Language; variant?: 'hero' | 'compact' }> = ({
  lang,
  variant = 'hero',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIosGuide, setShowIosGuide] = useState(false);
  const t = strings[lang];

  if (isInstalled || (!isInstallable && !isIOS)) return null;

  const baseClass =
    variant === 'hero'
      ? 'inline-flex items-center gap-2 rounded-xl border gold-border bg-[#121212]/80 px-4 py-3 text-sm font-medium text-[#F2D675] hover:border-[#D4AF37]/60 hover:bg-[#191713] transition-colors whitespace-nowrap shrink-0 min-h-[44px]'
      : 'inline-flex items-center gap-1.5 rounded-lg border gold-border px-3 py-1.5 text-xs font-medium text-[#F2D675] hover:bg-[#D4AF37]/10 transition-colors whitespace-nowrap shrink-0 min-h-[40px]';

  return (
    <>
      <button
        type="button"
        onClick={() => (isInstallable ? void install() : setShowIosGuide(true))}
        className={baseClass}
      >
        <Download className="h-4 w-4 shrink-0" />
        <span>{t.installApp}</span>
      </button>

      {showIosGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-2xl border gold-border bg-[#121212] p-6 text-[#F5F2EA] shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <h3 className="text-lg font-bold text-[#F2D675]">{t.installIosTitle}</h3>
              <button
                type="button"
                onClick={() => setShowIosGuide(false)}
                aria-label={t.close}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-[#F5F2EA]/70 hover:bg-white/5 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <ol className="mt-4 space-y-3 text-sm leading-relaxed text-[#F5F2EA]/85">
              <li className="flex items-center gap-2.5">
                <Share className="h-4 w-4 text-[#D4AF37] shrink-0" />
                <span>{t.installIosStep1}</span>
              </li>
              <li className="ps-6">{t.installIosStep2}</li>
            </ol>
            <button
              type="button"
              onClick={() => setShowIosGuide(false)}
              className="mt-6 w-full rounded-xl gold-gradient-bg py-2.5 text-sm font-bold text-[#0A0A0A] min-h-[44px]"
            >
              {t.close}
            </button>
          </div>
        </div>
      )}
    </>
  );
};
