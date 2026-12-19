import React from 'react';
import type { Language, RestaurantSettings } from '../types';

interface BrandLogoProps {
  settings: RestaurantSettings;
  lang: Language;
  size?: 'sm' | 'md' | 'lg';
}

export const BrandCrown: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 36 28" fill="none" className={className} aria-hidden="true">
    <path
      d="M4 21L2 7L11 13L18 3L25 13L34 7L32 21H4Z"
      fill="url(#atawlaCrownGrad)"
    />
    <rect x="4" y="23.5" width="28" height="2.8" rx="1.4" fill="url(#atawlaCrownGrad)" />
    <defs>
      <linearGradient id="atawlaCrownGrad" x1="2" y1="3" x2="34" y2="26" gradientUnits="userSpaceOnUse">
        <stop stopColor="#F2D675" />
        <stop offset="0.55" stopColor="#D4AF37" />
        <stop offset="1" stopColor="#A8841F" />
      </linearGradient>
    </defs>
  </svg>
);

export const BrandLogo: React.FC<BrandLogoProps> = ({ settings, lang, size = 'sm' }) => {
  const name = lang === 'ar' ? settings.nameAr : settings.nameEn;

  if (settings.logoUrl) {
    const isOfficial = settings.logoUrl === '/assets/al-atawla-logo.png';
    const imgSize =
      size === 'lg'
        ? 'h-20 w-auto sm:h-24'
        : size === 'md'
        ? 'h-12 w-auto'
        : 'h-9 w-auto';
    return (
      <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
        <img
          src={settings.logoUrl}
          alt={name}
          referrerPolicy="no-referrer"
          className={
            isOfficial
              ? `${imgSize} object-contain`
              : `${size === 'lg' ? 'h-14 w-14' : size === 'md' ? 'h-10 w-10' : 'h-8 w-8'} rounded-lg object-cover border gold-border`
          }
        />
        {!isOfficial || size === 'sm' ? (
          <span
            className={`gold-gradient-text font-bold leading-none ${
              size === 'lg'
                ? 'text-3xl sm:text-4xl'
                : size === 'md'
                ? 'text-xl'
                : 'text-lg'
            } ${lang === 'en' ? 'font-display-en tracking-wide' : ''}`}
          >
            {name}
          </span>
        ) : null}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap shrink-0">
      <BrandCrown className={size === 'lg' ? 'w-9 h-7' : size === 'md' ? 'w-7 h-5' : 'w-6 h-5'} />
      <span
        className={`gold-gradient-text font-extrabold leading-none ${
          size === 'lg'
            ? 'text-3xl sm:text-4xl'
            : size === 'md'
            ? 'text-xl'
            : 'text-lg'
        } ${lang === 'en' ? 'font-display-en tracking-wide' : ''}`}
      >
        {name}
      </span>
    </span>
  );
};
