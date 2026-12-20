import React from 'react';
import { Clock, MapPin, MessageCircle, Phone, FileImage } from 'lucide-react';
import type { Language, RestaurantSettings } from '../types';
import { buildWhatsAppGreetingUrl, strings } from '../lib/i18n';
import { BrandLogo } from './BrandLogo';

interface InfoFooterProps {
  settings: RestaurantSettings;
  lang: Language;
  onOpenPrintedMenu: () => void;
  onOpenTracker: () => void;
}

export const InfoFooter: React.FC<InfoFooterProps> = ({
  settings,
  lang,
  onOpenPrintedMenu,
  onOpenTracker,
}) => {
  const t = strings[lang];
  const waUrl = buildWhatsAppGreetingUrl(lang, settings);

  return (
    <footer id="info" className="border-t border-[#D4AF37]/20 bg-[#0C0C0B] mt-16 pb-24 sm:pb-12">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        <div className="grid gap-10 lg:grid-cols-12 lg:items-start">
          <div className="lg:col-span-4 space-y-4">
            <BrandLogo settings={settings} lang={lang} size="md" />
            <p className="text-sm text-[#F2D675]/85 font-medium">
              {lang === 'ar' ? settings.taglineAr : settings.taglineEn}
            </p>
            <p className="max-w-sm text-sm leading-relaxed text-[#F5F2EA]/65">
              {lang === 'ar'
                ? 'مشويات طازجة على الفحم وأكلات سورية أصلية مع توصيل سريع على مدار الساعة.'
                : 'Authentic charcoal grills and Syrian specialties with fast 24-hour delivery.'}
            </p>
            <div className="flex flex-wrap gap-2.5 pt-2">
              <a
                href={`tel:${settings.phone}`}
                className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-[#151412] px-4 py-2.5 text-sm font-medium text-[#F5F2EA] hover:border-[#D4AF37]/50 hover:text-[#F2D675] transition-colors min-h-[44px]"
              >
                <Phone className="h-4 w-4 text-[#D4AF37]" />
                <span>{t.callNow}</span>
              </a>
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-xl bg-[#25D366] px-4 py-2.5 text-sm font-bold text-[#071A0E] hover:bg-[#20bd5a] transition-colors min-h-[44px]"
              >
                <MessageCircle className="h-4 w-4" />
                <span>WhatsApp</span>
              </a>
            </div>
          </div>

          <div className="lg:col-span-8 grid gap-6 sm:grid-cols-3 border-t lg:border-t-0 lg:border-s border-white/10 pt-8 lg:pt-0 lg:ps-10">
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#F2D675]">
                <Phone className="h-4 w-4" />
                <span>{t.phonesLabel}</span>
              </div>
              <a
                href={`tel:${settings.phone}`}
                dir="ltr"
                className="block text-base font-bold text-[#F5F2EA] hover:text-[#F2D675] tabular-nums"
              >
                {settings.phone}
              </a>
              {settings.secondaryPhone && (
                <a
                  href={`tel:${settings.secondaryPhone}`}
                  dir="ltr"
                  className="block text-base font-bold text-[#F5F2EA]/85 hover:text-[#F2D675] tabular-nums"
                >
                  {settings.secondaryPhone}
                </a>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#F2D675]">
                <Clock className="h-4 w-4" />
                <span>{t.hoursLabel}</span>
              </div>
              <p className="text-sm leading-relaxed text-[#F5F2EA]/80">
                {lang === 'ar' ? settings.hoursAr : settings.hoursEn}
              </p>
              <div className="flex flex-col items-start gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={onOpenPrintedMenu}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#D4AF37] hover:text-[#F2D675] cursor-pointer"
                >
                  <FileImage className="h-3.5 w-3.5" />
                  <span>{t.viewPrintedMenu}</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenTracker}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#F5F2EA]/75 hover:text-[#F2D675] cursor-pointer"
                >
                  <MapPin className="h-3.5 w-3.5 text-[#D4AF37]" />
                  <span>{t.trackOrder}</span>
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#F2D675]">
                <MapPin className="h-4 w-4" />
                <span>{t.addressLabel}</span>
              </div>
              <p className="text-sm leading-relaxed text-[#F5F2EA]/80">
                {lang === 'ar' ? settings.addressAr : settings.addressEn}
              </p>
              {settings.mapUrl && (
                <a
                  href={settings.mapUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#D4AF37] hover:text-[#F2D675] pt-1"
                >
                  <span>{t.openMap}</span>
                </a>
              )}
            </div>
          </div>
        </div>

        <div className="mt-10 flex items-center justify-center border-t border-white/10 pt-6 text-xs text-[#F5F2EA]/55 text-center">
          <span>
            © {new Date().getFullYear()} {lang === 'ar' ? settings.nameAr : settings.nameEn} —{' '}
            {lang === 'ar' ? 'جميع الحقوق محفوظة' : 'All Rights Reserved'}
          </span>
        </div>
      </div>
    </footer>
  );
};
