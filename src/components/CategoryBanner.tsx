import React from 'react';
import type { Category, Language } from '../types';
import { FoodImage } from './FoodImage';

interface CategoryBannerProps {
  category: Category;
  itemCount: number;
  fallbackImage?: string;
  lang: Language;
}

export const CategoryBanner: React.FC<CategoryBannerProps> = ({
  category,
  itemCount,
  fallbackImage,
  lang,
}) => {
  const bannerImg = category.imageUrl || fallbackImage;
  const note = lang === 'ar' ? category.noteAr : category.noteEn;
  const countText =
    lang === 'ar'
      ? `${itemCount} ${itemCount === 1 ? 'صنف' : itemCount <= 10 ? 'أصناف' : 'صنف'}`
      : `${itemCount} ${itemCount === 1 ? 'item' : 'items'}`;

  return (
    <div className="relative flex min-h-[104px] sm:min-h-[124px] w-full items-end overflow-hidden rounded-2xl border gold-border bg-[#141311]">
      {bannerImg ? (
        <div className="pointer-events-none absolute inset-0">
          <FoodImage
            src={bannerImg}
            alt={lang === 'ar' ? category.nameAr : category.nameEn}
            aspectClass="h-full w-full"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A0A]/92 via-[#0A0A0A]/58 to-[#0A0A0A]/25" />
          <div
            className={`absolute inset-0 ${
              lang === 'ar'
                ? 'bg-gradient-to-l from-[#0A0A0A]/80 via-[#0A0A0A]/35 to-transparent'
                : 'bg-gradient-to-r from-[#0A0A0A]/80 via-[#0A0A0A]/35 to-transparent'
            }`}
          />
        </div>
      ) : (
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#1A160D] via-[#121212] to-[#0E0D0B]"
          aria-hidden="true"
        />
      )}

      <div className="relative z-10 flex w-full flex-col gap-1 px-4 py-4 sm:px-6 sm:py-5">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2
            className={`text-2xl sm:text-[32px] font-bold gold-gradient-text leading-tight ${
              lang === 'en' ? 'font-display-en tracking-tight' : 'font-display-ar'
            }`}
          >
            {lang === 'ar' ? category.nameAr : category.nameEn}
          </h2>
          <span className="text-xs sm:text-sm font-medium text-[#F5F2EA]/75 tabular-nums whitespace-nowrap">
            {countText}
          </span>
        </div>
        {note && (
          <p className="max-w-2xl text-xs sm:text-sm text-[#F5F2EA]/75 leading-relaxed line-clamp-2">
            {note}
          </p>
        )}
      </div>
    </div>
  );
};
