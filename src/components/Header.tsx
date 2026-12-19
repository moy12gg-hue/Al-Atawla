import React from 'react';
import { Globe, ShoppingBag } from 'lucide-react';
import type { Language, RestaurantSettings } from '../types';
import { strings } from '../lib/i18n';
import { BrandLogo } from './BrandLogo';

interface HeaderProps {
  settings: RestaurantSettings;
  lang: Language;
  cartCount: number;
  onToggleLang: () => void;
  onOpenCart: () => void;
  onOpenAdmin: () => void;
  onScrollTo: (sectionId: string) => void;
}

export const Header: React.FC<HeaderProps> = ({
  settings,
  lang,
  cartCount,
  onToggleLang,
  onOpenCart,
  onOpenAdmin,
  onScrollTo,
}) => {
  const t = strings[lang];

  return (
    <header className="sticky top-0 z-40 h-14 sm:h-16 border-b border-[#D4AF37]/15 bg-[#0A0A0A]">
      <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-4 sm:gap-8 px-4 sm:px-6 lg:px-8">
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
          <button
            type="button"
            onClick={onOpenAdmin}
            className="hover:text-[#F2D675] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t.navAdmin}
          </button>
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleLang}
            className="md:hidden inline-flex items-center justify-center gap-1 rounded-lg border border-white/10 px-2.5 h-10 text-xs font-semibold text-[#F5F2EA]/85 hover:border-[#D4AF37]/40 hover:text-[#F2D675] transition-colors whitespace-nowrap shrink-0"
            aria-label={lang === 'ar' ? 'Switch to English' : 'التبديل للعربية'}
          >
            <Globe className="h-3.5 w-3.5" />
            <span>{lang === 'ar' ? 'EN' : 'ع'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenCart}
            className="inline-flex items-center gap-2 rounded-xl gold-gradient-bg px-3.5 sm:px-4 h-10 text-xs sm:text-sm font-bold text-[#0A0A0A] hover:brightness-105 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer gold-glow"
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
    </header>
  );
};
