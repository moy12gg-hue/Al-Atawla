import React, { useEffect, useRef, useState } from 'react';
import { Check, Heart, Plus } from 'lucide-react';
import type { Language, MenuItem, RestaurantSettings } from '../types';
import { formatCurrency, strings } from '../lib/i18n';
import { FoodImage } from './FoodImage';

interface MenuCardProps {
  item: MenuItem;
  lang: Language;
  settings: RestaurantSettings;
  isFavorite: boolean;
  onToggleFavorite: (itemId: string) => void;
  onOpenDetail: (item: MenuItem) => void;
  onQuickAdd: (item: MenuItem) => void;
}

export const MenuCard: React.FC<MenuCardProps> = React.memo(({
  item,
  lang,
  settings,
  isFavorite,
  onToggleFavorite,
  onOpenDetail,
  onQuickAdd,
}) => {
  const t = strings[lang];
  const [justAdded, setJustAdded] = useState(false);
  const addedTimerRef = useRef<number | null>(null);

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

  const handleAdd = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!item.available) return;
    if (hasVariants) {
      onOpenDetail(item);
      return;
    }
    onQuickAdd(item);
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
      className={`group flex items-center gap-3 sm:gap-3.5 rounded-2xl border p-2.5 sm:p-3 transition-colors duration-150 cursor-pointer text-start ${
        item.available
          ? 'border-white/[0.08] bg-[#121212] hover:border-[#D4AF37]/45 hover:bg-[#161512]'
          : 'border-white/[0.05] bg-[#101010] opacity-65'
      }`}
    >
      <div className="relative h-[68px] w-[68px] sm:h-[76px] sm:w-[76px] shrink-0 overflow-hidden rounded-xl border border-white/[0.08] bg-[#181612]">
        <FoodImage
          src={item.imageUrl}
          alt={primaryName}
          aspectClass="h-full w-full"
        />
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

        <button
          type="button"
          disabled={!item.available}
          aria-label={item.available ? t.addToCart : t.unavailable}
          title={item.available ? t.addToCart : t.unavailable}
          onClick={handleAdd}
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors ${
            !item.available
              ? 'bg-white/10 text-[#F5F2EA]/35 cursor-not-allowed'
              : justAdded
              ? 'bg-emerald-600 text-white'
              : 'gold-gradient-bg text-[#0A0A0A] hover:brightness-105 active:scale-95 cursor-pointer'
          }`}
        >
          {justAdded ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4 stroke-[2.5]" />}
        </button>
      </div>
    </article>
  );
});
