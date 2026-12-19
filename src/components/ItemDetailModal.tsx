import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Heart, Minus, Plus, X } from 'lucide-react';
import type { ItemVariant, Language, MenuItem, RestaurantSettings } from '../types';
import { formatCurrency, strings } from '../lib/i18n';

interface ItemDetailModalProps {
  item: MenuItem | null;
  lang: Language;
  settings: RestaurantSettings;
  isFavorite: boolean;
  canNavigate: boolean;
  currentIndex: number;
  totalCount: number;
  onPrev: () => void;
  onNext: () => void;
  onToggleFavorite: (itemId: string) => void;
  onClose: () => void;
  onAddToCart: (item: MenuItem, variant: ItemVariant | undefined, quantity: number, notes: string) => void;
}

export const ItemDetailModal: React.FC<ItemDetailModalProps> = ({
  item,
  lang,
  settings,
  isFavorite,
  canNavigate,
  currentIndex,
  totalCount,
  onPrev,
  onNext,
  onToggleFavorite,
  onClose,
  onAddToCart,
}) => {
  const t = strings[lang];
  const [selectedVariantId, setSelectedVariantId] = useState<string>('');
  const [quantity, setQuantity] = useState(1);
  const [notes, setNotes] = useState('');
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    if (item) {
      setSelectedVariantId(item.variants?.[0]?.id ?? '');
      setQuantity(1);
      setNotes('');
    }
  }, [item]);

  useEffect(() => {
    if (!item) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (canNavigate && e.key === 'ArrowRight') {
        if (lang === 'ar') onPrev();
        else onNext();
      } else if (canNavigate && e.key === 'ArrowLeft') {
        if (lang === 'ar') onNext();
        else onPrev();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [item, canNavigate, lang, onClose, onPrev, onNext]);

  if (!item) return null;

  const selectedVariant = item.variants?.find((v) => v.id === selectedVariantId);
  const unitPrice = selectedVariant ? selectedVariant.price : item.price;
  const lineTotal = unitPrice * quantity;

  const handleConfirm = () => {
    if (!item.available) return;
    onAddToCart(item, selectedVariant, quantity, notes.trim());
    onClose();
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!canNavigate || touchStartX.current === null) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const dx = endX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(dx) < 45) return;
    if (dx > 0) {
      if (lang === 'ar') onNext();
      else onPrev();
    } else {
      if (lang === 'ar') onPrev();
      else onNext();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="item-detail-title"
    >
      <div className="absolute inset-0 bg-black/82" onClick={onClose} />

      <div
        className="relative z-10 flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl border gold-border bg-[#121212] text-[#F5F2EA] shadow-2xl"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <div className="sm:hidden flex justify-center pt-2.5 pb-1 bg-[#121212]">
          <div className="h-1.5 w-10 rounded-full bg-white/20" />
        </div>

        <div className="absolute top-3 end-3 z-20 flex items-center gap-2">
          <button
            type="button"
            aria-pressed={isFavorite}
            aria-label={isFavorite ? t.removeFromFavorites : t.addToFavorites}
            onClick={() => onToggleFavorite(item.id)}
            className={`flex h-10 w-10 items-center justify-center rounded-full border cursor-pointer ${
              isFavorite
                ? 'border-[#D4AF37]/70 bg-[#0A0A0A]/85 text-[#F2D675]'
                : 'border-white/15 bg-[#0A0A0A]/75 text-[#F5F2EA] hover:border-[#D4AF37]/50 hover:text-[#F2D675]'
            }`}
          >
            <Heart className={`h-4 w-4 ${isFavorite ? 'fill-[#D4AF37]' : ''}`} />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-[#0A0A0A]/75 text-[#F5F2EA] border border-white/15 hover:border-[#D4AF37]/50 hover:text-[#F2D675] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {canNavigate && (
          <div className="absolute top-3 start-3 z-20 rounded-lg bg-[#0A0A0A]/75 border border-white/10 px-2.5 py-1 text-xs font-medium text-[#F2D675] tabular-nums">
            {currentIndex + 1} / {totalCount}
          </div>
        )}

        <div className="overflow-y-auto flex-1">
          <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#141310]">
            <img
              src={item.imageUrl}
              alt={lang === 'ar' ? item.nameAr : item.nameEn}
              loading="eager"
              decoding="sync"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
            {canNavigate && (
              <>
                <button
                  type="button"
                  onClick={onPrev}
                  aria-label={lang === 'ar' ? 'الصنف السابق' : 'Previous item'}
                  className="absolute start-3 top-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-[#0A0A0A]/75 text-[#F2D675] hover:border-[#D4AF37]/60 cursor-pointer"
                >
                  {lang === 'ar' ? (
                    <ChevronRight className="h-5 w-5" />
                  ) : (
                    <ChevronLeft className="h-5 w-5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={onNext}
                  aria-label={lang === 'ar' ? 'الصنف التالي' : 'Next item'}
                  className="absolute end-3 top-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-[#0A0A0A]/75 text-[#F2D675] hover:border-[#D4AF37]/60 cursor-pointer"
                >
                  {lang === 'ar' ? (
                    <ChevronLeft className="h-5 w-5" />
                  ) : (
                    <ChevronRight className="h-5 w-5" />
                  )}
                </button>
              </>
            )}
          </div>

          <div className="p-5 sm:p-6 space-y-5">
            <div>
              <h2
                id="item-detail-title"
                className="text-xl sm:text-2xl font-bold text-[#F5F2EA]"
              >
                {lang === 'ar' ? item.nameAr : item.nameEn}
              </h2>
              <p className="mt-0.5 text-sm text-[#D4AF37]/80">
                {lang === 'ar' ? item.nameEn : item.nameAr}
              </p>
              <p className="mt-3 text-sm leading-relaxed text-[#F5F2EA]/75">
                {lang === 'ar' ? item.descriptionAr : item.descriptionEn}
              </p>
            </div>

            {item.variants && item.variants.length > 0 && (
              <div className="space-y-2.5">
                <span className="block text-sm font-semibold text-[#F2D675]">
                  {t.chooseSize}
                </span>
                <div className="grid grid-cols-2 gap-2.5">
                  {item.variants.map((variant) => {
                    const active = variant.id === selectedVariantId;
                    return (
                      <button
                        key={variant.id}
                        type="button"
                        onClick={() => setSelectedVariantId(variant.id)}
                        className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-3 text-sm transition-colors duration-100 cursor-pointer min-h-[48px] ${
                          active
                            ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#F2D675] font-semibold'
                            : 'border-white/10 bg-[#181715] text-[#F5F2EA]/80 hover:border-white/25'
                        }`}
                      >
                        <span>{lang === 'ar' ? variant.labelAr : variant.labelEn}</span>
                        <span className="tabular-nums font-bold">
                          {formatCurrency(variant.price, lang, settings)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="space-y-2">
              <label htmlFor="item-notes-input" className="block text-sm font-semibold text-[#F5F2EA]/90">
                {t.itemNotes}
              </label>
              <textarea
                id="item-notes-input"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={t.itemNotesPlaceholder}
                className="w-full rounded-xl border border-white/10 bg-[#181715] px-3.5 py-2.5 text-sm text-[#F5F2EA] placeholder:text-[#F5F2EA]/35 focus:border-[#D4AF37]/60 focus:outline-none resize-none"
              />
            </div>

            <div className="flex items-center justify-between border-t border-white/10 pt-4">
              <span className="text-sm font-medium text-[#F5F2EA]/80">{t.quantity}</span>
              <div className="inline-flex items-center gap-3 rounded-xl border border-white/10 bg-[#181715] p-1">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  aria-label="-"
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-[#F5F2EA] hover:bg-white/10 cursor-pointer"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="min-w-6 text-center text-base font-bold tabular-nums">
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.min(50, q + 1))}
                  aria-label="+"
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-[#F2D675] hover:bg-[#D4AF37]/15 cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="border-t border-white/10 bg-[#0E0E0C] p-4 pb-safe">
          <button
            type="button"
            disabled={!item.available}
            onClick={handleConfirm}
            className={`flex w-full items-center justify-between rounded-xl px-5 py-3.5 text-sm sm:text-base font-bold transition-colors duration-100 min-h-[50px] ${
              item.available
                ? 'gold-gradient-bg text-[#0A0A0A] hover:brightness-105 active:scale-[0.99] cursor-pointer'
                : 'bg-white/10 text-[#F5F2EA]/40 cursor-not-allowed'
            }`}
          >
            <span>{item.available ? t.addToCart : t.unavailable}</span>
            {item.available && (
              <span className="tabular-nums">
                {formatCurrency(lineTotal, lang, settings)}
              </span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
