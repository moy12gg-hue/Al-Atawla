import React, { useEffect, useRef } from 'react';
import { Heart, Search, X } from 'lucide-react';
import type { Category, Language } from '../types';
import { strings } from '../lib/i18n';

interface CategoryNavProps {
  categories: Category[];
  itemCounts: Record<string, number>;
  activeCategoryId: string;
  searchQuery: string;
  lang: Language;
  favoriteCount: number;
  showFavoritesOnly: boolean;
  onToggleFavoritesView: () => void;
  onSelectCategory: (id: string) => void;
  onSearchChange: (q: string) => void;
}

export const CategoryNav: React.FC<CategoryNavProps> = React.memo(({
  categories,
  itemCounts,
  activeCategoryId,
  searchQuery,
  lang,
  favoriteCount,
  showFavoritesOnly,
  onToggleFavoritesView,
  onSelectCategory,
  onSearchChange,
}) => {
  const t = strings[lang];
  const scrollRef = useRef<HTMLDivElement>(null);
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    const container = scrollRef.current;
    const activeBtn = btnRefs.current[activeCategoryId];
    if (!container || !activeBtn) return;

    const btnLeft = activeBtn.offsetLeft;
    const btnRight = btnLeft + activeBtn.offsetWidth;
    const viewLeft = container.scrollLeft;
    const viewRight = viewLeft + container.clientWidth;

    if (btnLeft < viewLeft || btnRight > viewRight) {
      container.scrollLeft = btnLeft - (container.clientWidth - activeBtn.offsetWidth) / 2;
    }
  }, [activeCategoryId]);

  return (
    <div
      id="menu"
      className="sticky top-[94px] md:top-[65px] z-30 border-b border-[#D4AF37]/20 bg-[#0A0A0A]"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-2.5">
        <div className="flex flex-col lg:flex-row lg:items-end gap-2 lg:gap-6">
          <div className="relative w-full lg:w-64 shrink-0 lg:pb-2.5">
            <Search
              className="pointer-events-none absolute start-3 top-1/2 lg:top-[calc(50%-5px)] h-4 w-4 -translate-y-1/2 text-[#D4AF37]/75"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={t.searchPlaceholder}
              aria-label={t.searchPlaceholder}
              className="w-full border-b border-white/15 bg-transparent py-2 ps-9 pe-8 text-sm text-[#F5F2EA] placeholder:text-[#F5F2EA]/40 focus:border-[#D4AF37] focus:outline-none min-h-[40px] transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label={t.clearSearch}
                className="absolute end-1 top-1/2 lg:top-[calc(50%-5px)] -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-full text-[#F5F2EA]/60 hover:text-[#F2D675] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div
            ref={scrollRef}
            className="flex items-center gap-5 sm:gap-6 overflow-x-auto no-scrollbar flex-1 -mb-px"
            role="tablist"
            aria-label={lang === 'ar' ? 'فئات المنيو' : 'Menu categories'}
          >
            <button
              type="button"
              role="tab"
              aria-selected={showFavoritesOnly}
              onClick={onToggleFavoritesView}
              className={`relative inline-flex items-center gap-1.5 border-b-2 px-0.5 py-2.5 text-sm whitespace-nowrap shrink-0 cursor-pointer min-h-[44px] transition-colors duration-150 ${
                showFavoritesOnly
                  ? 'border-[#D4AF37] text-[#F2D675] font-bold'
                  : 'border-transparent text-[#F5F2EA]/65 hover:text-[#F2D675] font-medium'
              }`}
            >
              <Heart
                className={`h-3.5 w-3.5 shrink-0 ${
                  showFavoritesOnly
                    ? 'fill-[#D4AF37] text-[#F2D675]'
                    : favoriteCount > 0
                    ? 'fill-[#D4AF37]/70 text-[#D4AF37]'
                    : ''
                }`}
              />
              <span>{t.favorites}</span>
              {favoriteCount > 0 && (
                <span className="tabular-nums text-[11px] text-[#F2D675]/80">
                  {favoriteCount}
                </span>
              )}
            </button>

            {categories.map((cat) => {
              const isActive = !showFavoritesOnly && activeCategoryId === cat.id;
              const count = itemCounts[cat.id] ?? 0;
              return (
                <button
                  key={cat.id}
                  ref={(el) => {
                    btnRefs.current[cat.id] = el;
                  }}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  data-cat-btn={cat.id}
                  onClick={() => onSelectCategory(cat.id)}
                  className={`relative inline-flex items-baseline gap-1.5 border-b-2 px-0.5 py-2.5 text-sm whitespace-nowrap shrink-0 cursor-pointer min-h-[44px] transition-colors duration-150 ${
                    isActive
                      ? 'border-[#D4AF37] text-[#F2D675] font-bold'
                      : 'border-transparent text-[#F5F2EA]/65 hover:text-[#F5F2EA] font-medium'
                  }`}
                >
                  <span>{lang === 'ar' ? cat.nameAr : cat.nameEn}</span>
                  {count > 0 && (
                    <span
                      className={`tabular-nums text-[11px] ${
                        isActive ? 'text-[#D4AF37]' : 'text-[#F5F2EA]/35'
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
});
