import React from 'react';
import { Globe, Info, MapPin, ShoppingBag, Tag } from 'lucide-react';
import type { Language, RestaurantSettings } from '../types';
import { strings } from '../lib/i18n';
import { BrandLogo } from './BrandLogo';

interface HeaderProps {
  settings: RestaurantSettings;
  lang: Language;
  cartCount: number;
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

          <button
            type="button"
            onClick={onOpenCart}
            className="inline-flex items-center gap-2 rounded-xl gold-gradient-bg px-3.5 sm:px-4 h-9 md:h-10 text-xs sm:text-sm font-bold text-[#0A0A0A] hover:brightness-105 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer gold-glow"
          >
            <ShoppingBag className="h-4 w-4 shrink-0" />
            <span className="hidden sm:inline">{t.viewCart}</span>
            {cartCount > 0 && (
              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-md bg-[#0A0A0A]/90 px-1 text-[11px] font-bold text-[#F2D675] tabular-nums">
                {cartCount}
              </span>
            )}
          </button>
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
