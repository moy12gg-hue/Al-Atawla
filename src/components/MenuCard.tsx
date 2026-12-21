import React, { useEffect, useRef, useState } from 'react';
import { Check, Heart, Minus, Plus, Star } from 'lucide-react';
import type { ItemRatingSummary, Language, MenuItem, RestaurantSettings } from '../types';
import { formatCurrency, strings } from '../lib/i18n';
import { FoodImage } from './FoodImage';

interface MenuCardProps {
  item: MenuItem;
  lang: Language;
  settings: RestaurantSettings;
  isFavorite: boolean;
  cartQty: number;
  ratingSummary?: ItemRatingSummary;
  onToggleFavorite: (itemId: string) => void;
  onOpenDetail: (item: MenuItem) => void;
  onOpenReviews: (item: MenuItem) => void;
  onQuickAdd: (item: MenuItem, sourceRect?: DOMRect) => void;
  onUpdateItemQty: (itemId: string, delta: number) => void;
}

export const MenuCard: React.FC<MenuCardProps> = React.memo(({
  item,
  lang,
  settings,
  isFavorite,
  cartQty,
  ratingSummary,
  onToggleFavorite,
  onOpenDetail,
  onOpenReviews,
  onQuickAdd,
  onUpdateItemQty,
}) => {
  const t = strings[lang];
  const [justAdded, setJustAdded] = useState(false);
  const addedTimerRef = useRef<number | null>(null);
  const imgWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return () => {
      if (addedTimerRef.current !== null) {
        window.clearTimeout(addedTimerRef.current);
      }
    };
  }, []);

  const primaryName = lang === 'ar' ? item.nameAr : item.nameEn;
  const secondaryName = lang === 'ar' ? item.nameEn : item.nameAr;
  const hasVariants = Boolean(item.variants && item.variants.length > 0);
  const displayPrice = hasVariants
    ? Math.min(...(item.variants ?? []).map((v) => v.price))
    : item.price;

  const badgeLabel = item.badges?.[0]
    ? item.badges[0] === 'best_seller'
      ? t.bestSeller
      : item.badges[0] === 'new'
      ? t.newBadge
      : t.spicyBadge
    : null;

  const hasReviews = Boolean(ratingSummary && ratingSummary.count > 0);

  const handleAdd = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!item.available) return;
    if (hasVariants) {
      onOpenDetail(item);
      return;
    }
    onQuickAdd(item, imgWrapRef.current?.getBoundingClientRect());
    setJustAdded(true);
    if (addedTimerRef.current !== null) {
      window.clearTimeout(addedTimerRef.current);
    }
    addedTimerRef.current = window.setTimeout(() => {
      setJustAdded(false);
      addedTimerRef.current = null;
    }, 1000);
  };

  return (
    <article
      onClick={() => onOpenDetail(item)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpenDetail(item);
        }
      }}
      role="button"
      tabIndex={0}
      className={`group flex flex-col rounded-2xl border p-2.5 sm:p-3 text-start cursor-pointer transition-all duration-200 ease-out will-change-transform focus-visible:outline-none focus-visible:border-[#D4AF37]/80 focus-visible:shadow-[0_0_24px_-4px_rgba(212,175,55,0.38)] ${
        item.available
          ? cartQty > 0
            ? 'border-[#D4AF37]/45 bg-[#151410] hover:-translate-y-[2px] hover:border-[#D4AF37]/75 hover:shadow-[0_12px_28px_-12px_rgba(212,175,55,0.32)]'
            : 'border-white/[0.08] bg-[#121212] hover:-translate-y-[2px] hover:border-[#D4AF37]/65 hover:bg-[#161512] hover:shadow-[0_12px_28px_-12px_rgba(0,0,0,0.75),0_0_20px_-6px_rgba(212,175,55,0.28)]'
          : 'border-white/[0.05] bg-[#101010] opacity-65'
      }`}
    >
      <div className="flex items-center gap-3 sm:gap-3.5">
        <div
          ref={imgWrapRef}
          className={`relative h-[68px] w-[68px] sm:h-[76px] sm:w-[76px] shrink-0 overflow-hidden rounded-xl border bg-[#181612] transition-all duration-300 ease-out ${
          item.available
            ? 'border-white/[0.08] group-hover:border-[#D4AF37]/50 group-hover:shadow-[0_0_14px_-4px_rgba(212,175,55,0.4)]'
            : 'border-white/[0.08]'
        }`}>
          <div className={`h-full w-full transition-transform duration-300 ease-out ${item.available ? 'group-hover:scale-105' : ''}`}>
            <FoodImage
              src={item.imageUrl}
              alt={primaryName}
              aspectClass="h-full w-full"
            />
          </div>
          {!item.available && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/75 px-1 text-center">
              <span className="text-[9px] font-bold text-red-300 leading-tight">
                {t.unavailable}
              </span>
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-0.5">
          {badgeLabel && (
            <span className="block text-[10px] font-semibold text-[#F2D675]/90 leading-tight">
              {badgeLabel}
            </span>
          )}
          <h3 className="text-sm sm:text-[15px] font-bold leading-snug text-[#F5F2EA] line-clamp-1">
            {primaryName}
          </h3>
          <p className="text-[11px] text-[#F5F2EA]/45 line-clamp-1">{secondaryName}</p>
        </div>

        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          <div className="text-end min-w-[56px]">
            {hasVariants && (
              <span className="block text-[10px] leading-none text-[#F5F2EA]/50 mb-0.5">
                {lang === 'ar' ? 'من' : 'from'}
              </span>
            )}
            <span className="text-sm sm:text-[15px] font-bold text-[#F2D675] tabular-nums whitespace-nowrap">
              {formatCurrency(displayPrice, lang, settings)}
            </span>
          </div>

          <button
            type="button"
            aria-pressed={isFavorite}
            aria-label={isFavorite ? t.removeFromFavorites : t.addToFavorites}
            title={isFavorite ? t.removeFromFavorites : t.addToFavorites}
            onClick={(e) => {
              e.stopPropagation();
              onToggleFavorite(item.id);
            }}
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-colors duration-150 cursor-pointer ${
              isFavorite
                ? 'border-[#D4AF37]/70 bg-[#0A0A0A]/85 text-[#F2D675]'
                : 'border-white/10 bg-[#0A0A0A]/45 text-[#F5F2EA]/65 hover:border-[#D4AF37]/50 hover:text-[#F2D675]'
            }`}
          >
            <Heart className={`h-3.5 w-3.5 ${isFavorite ? 'fill-[#D4AF37] text-[#F2D675]' : ''}`} />
          </button>

          {!hasVariants && item.available && cartQty > 0 ? (
            <div
              onClick={(e) => e.stopPropagation()}
              className="inline-flex h-9 items-center gap-0.5 rounded-full border border-[#D4AF37]/60 bg-[#1B1810] p-0.5 shrink-0"
            >
              <button
                type="button"
                aria-label="-"
                onClick={(e) => {
                  e.stopPropagation();
                  onUpdateItemQty(item.id, -1);
                }}
                className="flex h-8 w-7 items-center justify-center rounded-full text-[#F5F2EA] hover:bg-white/10 active:scale-95 cursor-pointer"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="min-w-4 text-center text-xs font-bold text-[#F2D675] tabular-nums">
                {cartQty}
              </span>
              <button
                type="button"
                aria-label="+"
                onClick={(e) => {
                  e.stopPropagation();
                  onUpdateItemQty(item.id, 1);
                }}
                className="flex h-8 w-7 items-center justify-center rounded-full gold-gradient-bg text-[#0A0A0A] hover:brightness-105 active:scale-95 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={!item.available}
              aria-label={item.available ? t.addToCart : t.unavailable}
              title={item.available ? t.addToCart : t.unavailable}
              onClick={handleAdd}
              className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors ${
                !item.available
                  ? 'bg-white/10 text-[#F5F2EA]/35 cursor-not-allowed'
                  : justAdded
                  ? 'bg-emerald-600 text-white'
                  : 'gold-gradient-bg text-[#0A0A0A] hover:brightness-105 active:scale-95 cursor-pointer'
              }`}
            >
              {justAdded ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4 stroke-[2.5]" />}
              {cartQty > 0 && hasVariants && (
                <span className="absolute -top-1 -end-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#0A0A0A] px-1 text-[10px] font-bold text-[#F2D675] border border-[#D4AF37]/80 tabular-nums">
                  {cartQty}
                </span>
              )}
            </button>
          )}
        </div>
      </div>

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onOpenReviews(item);
        }}
        className="mt-2 flex w-full items-center gap-2 border-t border-white/[0.06] pt-2 text-start text-[11px] transition-colors hover:text-[#F2D675] cursor-pointer min-w-0"
      >
        {hasReviews && ratingSummary ? (
          <>
            <span className="inline-flex items-center gap-1 shrink-0 font-bold text-[#F2D675] tabular-nums">
              <Star className="h-3.5 w-3.5 fill-[#D4AF37] text-[#D4AF37]" />
              {ratingSummary.average.toFixed(1)}
            </span>
            <span className="shrink-0 text-[#F5F2EA]/50 tabular-nums">
              ({ratingSummary.count}{' '}
              {ratingSummary.count === 1 ? t.reviewsCountSingle : t.reviewsCountPlural})
            </span>
            {ratingSummary.latestComment && (
              <span className="min-w-0 flex-1 truncate text-[#F5F2EA]/65">
                <span className="text-white/25 me-1.5">|</span>
                &ldquo;{ratingSummary.latestComment}&rdquo;
                {ratingSummary.latestAuthor ? (
                  <span className="text-[#D4AF37]/80 ms-1">— {ratingSummary.latestAuthor}</span>
                ) : null}
              </span>
            )}
          </>
        ) : (
          <span className="inline-flex items-center gap-1 text-[#F5F2EA]/45 hover:text-[#F2D675]">
            <Star className="h-3 w-3 text-[#D4AF37]/65" />
            <span>{t.rateThisDish}</span>
          </span>
        )}
      </button>
    </article>
  );
});
