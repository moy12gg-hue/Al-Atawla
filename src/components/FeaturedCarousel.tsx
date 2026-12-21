import React, { useRef } from 'react';
import { motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import type { Language, MenuItem, RestaurantSettings } from '../types';
import { formatCurrency, strings } from '../lib/i18n';
import { FoodImage } from './FoodImage';

interface FeaturedCarouselProps {
  items: MenuItem[];
  lang: Language;
  settings: RestaurantSettings;
  onOpenDetail: (item: MenuItem) => void;
  onQuickAdd: (item: MenuItem, sourceRect?: DOMRect) => void;
}

export const FeaturedCarousel: React.FC<FeaturedCarouselProps> = ({
  items,
  lang,
  settings,
  onOpenDetail,
  onQuickAdd,
}) => {
  const t = strings[lang];
  const scrollerRef = useRef<HTMLDivElement | null>(null);

  if (items.length === 0) return null;

  const scrollByDir = (dir: -1 | 1) => {
    const el = scrollerRef.current;
    if (!el) return;
    const step = Math.round(el.clientWidth * 0.72);
    const delta = lang === 'ar' ? -dir * step : dir * step;
    el.scrollBy({ left: delta, behavior: 'smooth' });
  };

  return (
    <motion.section
      initial={{ opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.1 }}
      transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
      className="space-y-4"
      aria-label={t.featuredHeading}
    >
      <div className="flex items-end justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <h2
            className={`text-xl sm:text-2xl font-bold gold-gradient-text leading-tight ${
              lang === 'en' ? 'font-display-en tracking-tight' : 'font-display-ar'
            }`}
          >
            {t.featuredHeading}
          </h2>
          <p className="text-xs sm:text-sm text-[#F5F2EA]/60">{t.featuredSubtitle}</p>
        </div>

        <div className="hidden sm:flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => scrollByDir(-1)}
            aria-label={lang === 'ar' ? 'السابق' : 'Previous'}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/12 bg-[#141311] text-[#F5F2EA]/80 hover:border-[#D4AF37]/55 hover:text-[#F2D675] cursor-pointer transition-colors"
          >
            {lang === 'ar' ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => scrollByDir(1)}
            aria-label={lang === 'ar' ? 'التالي' : 'Next'}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/12 bg-[#141311] text-[#F5F2EA]/80 hover:border-[#D4AF37]/55 hover:text-[#F2D675] cursor-pointer transition-colors"
          >
            {lang === 'ar' ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
          </button>
        </div>
      </div>

      <div
        ref={scrollerRef}
        className="flex gap-3 sm:gap-4 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-1 -mx-4 px-4 sm:mx-0 sm:px-0"
      >
        {items.map((item) => {
          const hasVariants = Boolean(item.variants && item.variants.length > 0);
          const displayPrice = hasVariants
            ? Math.min(...(item.variants ?? []).map((v) => v.price))
            : item.price;
          const kicker = item.badges?.[0] === 'new'
            ? t.newBadge
            : item.badges?.[0] === 'spicy'
            ? t.spicyBadge
            : t.bestSeller;

          return (
            <article
              key={item.id}
              onClick={() => onOpenDetail(item)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onOpenDetail(item);
                }
              }}
              role="button"
              tabIndex={0}
              className="group relative flex w-[235px] sm:w-[260px] shrink-0 snap-start flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#121212] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#D4AF37]/55 hover:shadow-[0_14px_30px_-14px_rgba(212,175,55,0.3)] cursor-pointer focus-visible:outline-none focus-visible:border-[#D4AF37]"
            >
              <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#181612]">
                <FoodImage
                  src={item.imageUrl}
                  alt={lang === 'ar' ? item.nameAr : item.nameEn}
                  aspectClass="h-full w-full"
                  className="transition-transform duration-300 group-hover:scale-105"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                <span className="absolute bottom-2 start-3 text-[11px] font-semibold text-[#F2D675]">
                  {kicker}
                </span>
              </div>

              <div className="flex flex-1 items-end justify-between gap-2 p-3.5">
                <div className="min-w-0 space-y-1">
                  <h3 className="text-sm font-bold text-[#F5F2EA] line-clamp-1">
                    {lang === 'ar' ? item.nameAr : item.nameEn}
                  </h3>
                  <p className="text-xs font-bold text-[#F2D675] tabular-nums whitespace-nowrap">
                    {hasVariants ? `${lang === 'ar' ? 'من ' : 'From '}` : ''}
                    {formatCurrency(displayPrice, lang, settings)}
                  </p>
                </div>

                <button
                  type="button"
                  aria-label={t.addToCart}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (hasVariants) {
                      onOpenDetail(item);
                      return;
                    }
                    const rect = e.currentTarget.closest('article')?.getBoundingClientRect();
                    onQuickAdd(item, rect);
                  }}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full gold-gradient-bg text-[#0A0A0A] hover:brightness-105 active:scale-95 transition-transform cursor-pointer"
                >
                  <Plus className="h-4 w-4 stroke-[2.5]" />
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </motion.section>
  );
};
