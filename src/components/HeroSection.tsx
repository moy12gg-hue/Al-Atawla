import React from 'react';
import { motion } from 'framer-motion';
import { ArrowDown, Phone, FileImage } from 'lucide-react';
import type { Language, RestaurantSettings } from '../types';
import { strings } from '../lib/i18n';
import { BrandCrown } from './BrandLogo';
import { PWAInstallButton } from './PWAInstallButton';

interface HeroSectionProps {
  settings: RestaurantSettings;
  lang: Language;
  totalItems: number;
  totalCategories: number;
  onBrowseMenu: () => void;
  onOpenPrintedMenu: () => void;
}

export const HeroSection: React.FC<HeroSectionProps> = ({
  settings,
  lang,
  totalItems,
  totalCategories,
  onBrowseMenu,
  onOpenPrintedMenu,
}) => {
  const t = strings[lang];
  const name = lang === 'ar' ? settings.nameAr : settings.nameEn;
  const tagline = lang === 'ar' ? settings.taglineAr : settings.taglineEn;

  return (
    <section className="relative overflow-hidden border-b border-[#D4AF37]/15 bg-[#0A0A0A]">
      <div className="absolute inset-0">
        <img
          src="/assets/aistudio/image_6f24be1f.png"
          alt={name}
          loading="eager"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover object-[center_55%] opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A0A] via-[#0A0A0A]/70 to-[#0A0A0A]/45" />
        <div
          className={`absolute inset-0 ${
            lang === 'ar'
              ? 'bg-gradient-to-l from-[#0A0A0A]/90 via-[#0A0A0A]/45 to-transparent'
              : 'bg-gradient-to-r from-[#0A0A0A]/90 via-[#0A0A0A]/45 to-transparent'
          }`}
        />
      </div>

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-14 sm:py-20 lg:py-28">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          className="max-w-2xl"
        >
          {settings.logoUrl && (
            <div className="mb-4">
              <img
                src={settings.logoUrl}
                alt={name}
                className="h-24 sm:h-28 w-auto object-contain"
              />
            </div>
          )}

          <div className="mb-4 flex items-center gap-3 text-xs sm:text-sm font-medium text-[#F2D675]/90">
            {!settings.logoUrl && <BrandCrown className="w-6 h-4 shrink-0" />}
            <span>{tagline}</span>
            <span aria-hidden="true" className="text-[#D4AF37]/40">·</span>
            <span className="text-[#F5F2EA]/75">{t.delivery24h}</span>
          </div>

          <h1
            className={`text-4xl sm:text-5xl lg:text-6xl font-extrabold leading-[1.12] gold-gradient-text [text-wrap:balance] ${
              lang === 'en' ? 'font-display-en tracking-tight' : ''
            }`}
          >
            {name}
          </h1>

          <p className="mt-4 max-w-xl text-base sm:text-lg leading-relaxed text-[#F5F2EA]/80">
            {lang === 'ar'
              ? 'مشويات على الفحم، ساندوتشات سوري، فتات، حواوشي، بيتزا وكريب — محضرة طازجة يومياً لتصلك ساخنة عبر طلب سريع على واتساب.'
              : 'Charcoal-grilled specialties, authentic Syrian wraps, fattah bowls, crispy hawawshi, stone-baked pizza & crepes — delivered fresh 24/7 via WhatsApp.'}
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onBrowseMenu}
              className="inline-flex items-center gap-2.5 rounded-xl gold-gradient-bg px-6 py-3 text-sm sm:text-base font-bold text-[#0A0A0A] hover:brightness-105 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer gold-glow min-h-[48px]"
            >
              <span>{t.browseMenu}</span>
              <ArrowDown className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onOpenPrintedMenu}
              className="inline-flex items-center gap-2 rounded-xl border border-[#D4AF37]/30 bg-[#121212]/75 px-4 py-3 text-sm font-medium text-[#F5F2EA]/90 hover:border-[#D4AF37]/60 hover:text-[#F2D675] transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[48px]"
            >
              <FileImage className="h-4 w-4 text-[#D4AF37]" />
              <span>{t.viewPrintedMenu}</span>
            </button>

            <PWAInstallButton lang={lang} variant="hero" />
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-white/10 pt-5 text-xs sm:text-sm text-[#F5F2EA]/70">
            <span className="tabular-nums">
              <strong className="font-semibold text-[#F2D675]">{totalItems}</strong> {t.menuCountLabel}
            </span>
            <span aria-hidden="true" className="text-white/20">·</span>
            <span className="tabular-nums">
              <strong className="font-semibold text-[#F2D675]">{totalCategories}</strong> {t.categoriesCountLabel}
            </span>
            <span aria-hidden="true" className="text-white/20">·</span>
            <a
              href={`tel:${settings.phone}`}
              dir="ltr"
              className="inline-flex items-center gap-1.5 text-[#F5F2EA]/85 hover:text-[#F2D675] transition-colors tabular-nums"
            >
              <Phone className="h-3.5 w-3.5 text-[#D4AF37]" />
              <span>{settings.phone}</span>
            </a>
          </div>
        </motion.div>
      </div>
    </section>
  );
};
