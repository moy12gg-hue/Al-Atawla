import React from 'react';
import { motion } from 'framer-motion';
import { Globe, Info, MapPin, ShoppingCart, Tag } from 'lucide-react';
import type { Language, RestaurantSettings } from '../types';
import { strings } from '../lib/i18n';
import { BrandLogo } from './BrandLogo';

interface HeaderProps {
  settings: RestaurantSettings;
  lang: Language;
  cartCount: number;
  cartBounceKey: number;
  hasTrackedOrder: boolean;
  onToggleLang: () => void;
  onOpenCart: () => void;
  onOpenTracker: () => void;
  onScrollTo: (sectionId: string) => void;
}

export const Header: React.FC<HeaderProps> = ({
  settings,
  lang,
  cartCount,
  cartBounceKey,
  hasTrackedOrder,
  onToggleLang,
  onOpenCart,
  onOpenTracker,
  onScrollTo,
}) => {
  const t = strings[lang];

  return (
    <header className="sticky top-0 z-40 border-b border-[#D4AF37]/15 bg-[#0A0A0A]">
      <div className="mx-auto flex h-14 md:h-16 max-w-7xl items-center justify-between gap-4 sm:gap-8 px-4 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className="cursor-pointer whitespace-nowrap shrink-0 focus-visible:rounded-lg"
          aria-label={lang === 'ar' ? settings.nameAr : settings.nameEn}
        >
          <BrandLogo settings={settings} lang={lang} size="sm" />
        </button>

        <nav
          aria-label={lang === 'ar' ? 'التنقل الرئيسي' : 'Main navigation'}
          className="hidden md:flex items-center gap-7 text-sm font-medium text-[#F5F2EA]/75"
        >
          <button
            type="button"
            onClick={() => onScrollTo('menu')}
            className="hover:text-[#F2D675] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t.navMenu}
          </button>
          <button
            type="button"
            onClick={() => onScrollTo('cat-meals')}
            className="hover:text-[#F2D675] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t.navOffers}
          </button>
          <button
            type="button"
            onClick={onOpenTracker}
            className={`hover:text-[#F2D675] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              hasTrackedOrder ? 'text-[#F2D675] font-semibold' : ''
            }`}
          >
            {t.trackOrder}
          </button>
          <button
            type="button"
            onClick={() => onScrollTo('info')}
            className="hover:text-[#F2D675] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t.navInfo}
          </button>
          <button
            type="button"
            onClick={onToggleLang}
            className="inline-flex items-center gap-1.5 hover:text-[#F2D675] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            aria-label={lang === 'ar' ? 'Switch to English' : 'التبديل للعربية'}
          >
            <Globe className="h-3.5 w-3.5" />
            <span>{lang === 'ar' ? 'English' : 'العربية'}</span>
          </button>
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleLang}
            className="md:hidden inline-flex items-center justify-center gap-1 rounded-lg border border-white/10 px-2.5 h-9 text-xs font-semibold text-[#F5F2EA]/85 hover:border-[#D4AF37]/40 hover:text-[#F2D675] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            aria-label={lang === 'ar' ? 'Switch to English' : 'التبديل للعربية'}
          >
            <Globe className="h-3.5 w-3.5" />
            <span>{lang === 'ar' ? 'EN' : 'ع'}</span>
          </button>

          <div className="relative shrink-0">
            {cartBounceKey > 0 && (
              <motion.span
                key={`hdr-ring-${cartBounceKey}`}
                initial={{ scale: 0.9, opacity: 0.85 }}
                animate={{ scale: 1.8, opacity: 0 }}
                transition={{ duration: 0.5, ease: 'easeOut' }}
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-full border-2 border-[#F2D675]"
              />
            )}
            <motion.button
              key={`hdr-cart-${cartBounceKey}`}
              type="button"
              data-cart-target="header"
              onClick={onOpenCart}
              aria-label={t.viewCart}
              title={t.viewCart}
              initial={cartBounceKey > 0 ? { scale: 1 } : false}
              animate={
                cartBounceKey > 0
                  ? { scale: [1, 1.3, 0.9, 1.06, 1], rotate: [0, -10, 8, -3, 0] }
                  : { scale: 1, rotate: 0 }
              }
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              className="relative inline-flex h-9 w-9 md:h-10 md:w-10 items-center justify-center rounded-full gold-gradient-bg text-[#0A0A0A] hover:brightness-105 active:scale-95 transition-all shrink-0 cursor-pointer gold-glow"
            >
              <ShoppingCart className="h-[18px] w-[18px] stroke-[2.2] shrink-0" />
              {cartCount > 0 && (
                <span className="absolute -top-1 -end-1 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full border border-[#F2D675]/60 bg-[#0A0A0A] px-1 text-[10px] font-bold text-[#F2D675] tabular-nums shadow">
                  {cartCount}
                </span>
              )}
            </motion.button>
          </div>
        </div>
      </div>

      {/* Slim mobile quick navigation bar */}
      <nav
        aria-label={lang === 'ar' ? 'روابط سريعة' : 'Quick links'}
        className="md:hidden flex h-9 items-center justify-between gap-1 border-t border-white/[0.06] bg-[#0D0C0A] px-3"
      >
        <button
          type="button"
          onClick={() => onScrollTo('cat-meals')}
          className="inline-flex flex-1 items-center justify-center gap-1.5 h-full text-xs font-semibold text-[#F2D675] hover:bg-white/[0.04] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Tag className="h-3.5 w-3.5 shrink-0" />
          <span>{t.navOffers}</span>
        </button>
        <span className="h-3.5 w-px bg-white/10 shrink-0" aria-hidden="true" />
        <button
          type="button"
          onClick={() => onScrollTo('info')}
          className="inline-flex flex-1 items-center justify-center gap-1.5 h-full text-xs font-medium text-[#F5F2EA]/85 hover:text-[#F2D675] hover:bg-white/[0.04] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Info className="h-3.5 w-3.5 text-[#D4AF37]/80 shrink-0" />
          <span>{t.navInfo}</span>
        </button>
        <span className="h-3.5 w-px bg-white/10 shrink-0" aria-hidden="true" />
        <button
          type="button"
          onClick={onOpenTracker}
          className={`inline-flex flex-1 items-center justify-center gap-1.5 h-full text-xs font-medium hover:bg-white/[0.04] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            hasTrackedOrder ? 'text-[#F2D675]' : 'text-[#F5F2EA]/80 hover:text-[#F2D675]'
          }`}
        >
          <MapPin className="h-3.5 w-3.5 text-[#D4AF37]/80 shrink-0" />
          <span>{t.trackOrder}</span>
        </button>
      </nav>
    </header>
  );
};
