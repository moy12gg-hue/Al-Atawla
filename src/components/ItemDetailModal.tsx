import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Heart, Minus, Plus, Star, Trash2, X } from 'lucide-react';
import type {
  ItemAddon,
  ItemVariant,
  Language,
  MenuItem,
  RestaurantSettings,
  Review,
} from '../types';
import { formatCurrency, strings } from '../lib/i18n';
import { LIMITS } from '../lib/firebase';

interface ItemDetailModalProps {
  item: MenuItem | null;
  lang: Language;
  settings: RestaurantSettings;
  isFavorite: boolean;
  isAdmin: boolean;
  reviews: Review[];
  focusReviews: boolean;
  canNavigate: boolean;
  currentIndex: number;
  totalCount: number;
  onPrev: () => void;
  onNext: () => void;
  onToggleFavorite: (itemId: string) => void;
  onClose: () => void;
  onAddToCart: (
    item: MenuItem,
    variant: ItemVariant | undefined,
    quantity: number,
    notes: string,
    sourceRect?: DOMRect,
    selectedAddons?: ItemAddon[]
  ) => void;
  onSubmitReview: (input: { itemId: string; authorName: string; rating: number; comment: string }) => Promise<void>;
  onDeleteReview: (reviewId: string) => Promise<void>;
}

export const ItemDetailModal: React.FC<ItemDetailModalProps> = ({
  item,
  lang,
  settings,
  isFavorite,
  isAdmin,
  reviews,
  focusReviews,
  canNavigate,
  currentIndex,
  totalCount,
  onPrev,
  onNext,
  onToggleFavorite,
  onClose,
  onAddToCart,
  onSubmitReview,
  onDeleteReview,
}) => {
  const t = strings[lang];
  const [selectedVariantId, setSelectedVariantId] = useState<string>('');
  const [selectedAddonIds, setSelectedAddonIds] = useState<string[]>([]);
  const [quantity, setQuantity] = useState(1);
  const [notes, setNotes] = useState('');
  const [reviewFormOpen, setReviewFormOpen] = useState(false);
  const [reviewerName, setReviewerName] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewError, setReviewError] = useState('');
  const [reviewSuccess, setReviewSuccess] = useState(false);
  const [submittingReview, setSubmittingReview] = useState(false);
  const [deletingReviewId, setDeletingReviewId] = useState<string | null>(null);
  const touchStartX = useRef<number | null>(null);
  const reviewsSectionRef = useRef<HTMLDivElement | null>(null);
  const heroImgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    if (item) {
      setSelectedVariantId(item.variants?.[0]?.id ?? '');
      setSelectedAddonIds([]);
      setQuantity(1);
      setNotes('');
      setReviewError('');
      setReviewSuccess(false);
      setReviewComment('');
      setReviewRating(5);
      setReviewFormOpen(focusReviews && reviews.length === 0);
    }
  }, [item, focusReviews]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!item || !focusReviews) return;
    const timer = window.setTimeout(() => {
      reviewsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [item, focusReviews]);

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
  const selectedAddons = (item.addons ?? []).filter((a) => selectedAddonIds.includes(a.id));
  const addonsTotal = selectedAddons.reduce((sum, a) => sum + (Number(a.price) || 0), 0);
  const unitPrice = (selectedVariant ? selectedVariant.price : item.price) + addonsTotal;
  const lineTotal = unitPrice * quantity;

  const toggleAddon = (addonId: string) => {
    setSelectedAddonIds((prev) =>
      prev.includes(addonId) ? prev.filter((id) => id !== addonId) : [...prev, addonId]
    );
  };

  const handleConfirm = () => {
    if (!item.available) return;
    onAddToCart(
      item,
      selectedVariant,
      quantity,
      notes.trim(),
      heroImgRef.current?.getBoundingClientRect(),
      selectedAddons.length > 0 ? selectedAddons : undefined
    );
    onClose();
  };

  const averageRating =
    reviews.length > 0
      ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length
      : 0;

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setReviewError('');
    setReviewSuccess(false);

    const trimmedName = reviewerName.trim();
    if (trimmedName.length < LIMITS.reviewAuthorMin) {
      setReviewError(t.errReviewName);
      return;
    }
    if (reviewRating < 1 || reviewRating > 5) {
      setReviewError(t.errReviewRating);
      return;
    }

    setSubmittingReview(true);
    try {
      await onSubmitReview({
        itemId: item.id,
        authorName: trimmedName,
        rating: reviewRating,
        comment: reviewComment.trim(),
      });
      setReviewComment('');
      setReviewRating(5);
      setReviewSuccess(true);
      setReviewFormOpen(false);
    } catch {
      setReviewError(t.errReviewSubmit);
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleDeleteReview = async (reviewId: string) => {
    setDeletingReviewId(reviewId);
    try {
      await onDeleteReview(reviewId);
    } finally {
      setDeletingReviewId(null);
    }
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
              ref={heroImgRef}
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

            {item.addons && item.addons.length > 0 && (
              <div className="space-y-2.5">
                <span className="block text-sm font-semibold text-[#F2D675]">
                  {t.addonsTitle}
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {item.addons.map((addon) => {
                    const checked = selectedAddonIds.includes(addon.id);
                    return (
                      <button
                        key={addon.id}
                        type="button"
                        aria-pressed={checked}
                        onClick={() => toggleAddon(addon.id)}
                        className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm transition-colors cursor-pointer min-h-[44px] ${
                          checked
                            ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#F2D675] font-semibold'
                            : 'border-white/10 bg-[#181715] text-[#F5F2EA]/80 hover:border-white/25'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <span
                            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                              checked
                                ? 'border-[#D4AF37] bg-[#D4AF37] text-[#0A0A0A]'
                                : 'border-white/30'
                            }`}
                          >
                            {checked && <Check className="h-3 w-3" strokeWidth={3} />}
                          </span>
                          <span className="truncate">
                            {lang === 'ar' ? addon.labelAr : addon.labelEn}
                          </span>
                        </span>
                        <span className="tabular-nums font-bold shrink-0 text-[#F2D675]/90">
                          {addon.price > 0
                            ? `+${formatCurrency(addon.price, lang, settings)}`
                            : t.addonsFree}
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

            <div
              ref={reviewsSectionRef}
              id="item-reviews-section"
              className="border-t border-white/10 pt-5 space-y-4 scroll-mt-4"
            >
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-[#F2D675]">
                    {t.reviewsTitle}
                  </h3>
                  {reviews.length > 0 && (
                    <div className="mt-1 flex items-center gap-2 text-xs text-[#F5F2EA]/70">
                      <span className="inline-flex items-center gap-1 font-bold text-[#F2D675] tabular-nums">
                        <Star className="h-3.5 w-3.5 fill-[#D4AF37] text-[#D4AF37]" />
                        {averageRating.toFixed(1)}
                      </span>
                      <span className="tabular-nums">
                        ({reviews.length}{' '}
                        {reviews.length === 1 ? t.reviewsCountSingle : t.reviewsCountPlural})
                      </span>
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setReviewFormOpen((open) => !open);
                    setReviewError('');
                    setReviewSuccess(false);
                  }}
                  className="shrink-0 rounded-xl border border-[#D4AF37]/45 bg-[#D4AF37]/10 px-3 py-2 text-xs font-semibold text-[#F2D675] hover:bg-[#D4AF37]/20 transition-colors cursor-pointer"
                >
                  {reviewFormOpen ? t.cancelReview : t.writeReview}
                </button>
              </div>

              {reviewSuccess && (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-medium text-emerald-300">
                  <Check className="h-4 w-4 shrink-0" />
                  <span>{t.reviewSubmitted}</span>
                </div>
              )}

              {reviewFormOpen && (
                <form
                  onSubmit={handleReviewSubmit}
                  className="rounded-2xl border border-[#D4AF37]/25 bg-[#181715] p-3.5 sm:p-4 space-y-3"
                >
                  <div className="space-y-1.5">
                    <span className="block text-xs font-semibold text-[#F5F2EA]/85">
                      {t.yourRating}
                    </span>
                    <div className="flex items-center gap-1" role="radiogroup" aria-label={t.yourRating}>
                      {[1, 2, 3, 4, 5].map((star) => {
                        const active = star <= reviewRating;
                        return (
                          <button
                            key={star}
                            type="button"
                            role="radio"
                            aria-checked={reviewRating === star}
                            aria-label={`${star} ${t.starOutOfFive}`}
                            onClick={() => setReviewRating(star)}
                            className="flex h-10 w-10 items-center justify-center rounded-lg hover:bg-white/5 transition-colors cursor-pointer"
                          >
                            <Star
                              className={`h-6 w-6 transition-colors ${
                                active
                                  ? 'fill-[#D4AF37] text-[#D4AF37]'
                                  : 'text-[#F5F2EA]/30 hover:text-[#D4AF37]/70'
                              }`}
                            />
                          </button>
                        );
                      })}
                      <span className="ms-2 text-xs font-bold text-[#F2D675] tabular-nums">
                        {reviewRating} / 5
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="reviewer-name-input"
                      className="block text-xs font-semibold text-[#F5F2EA]/85"
                    >
                      {t.reviewerName}
                    </label>
                    <input
                      id="reviewer-name-input"
                      type="text"
                      value={reviewerName}
                      onChange={(e) => setReviewerName(e.target.value)}
                      maxLength={LIMITS.reviewAuthorMax}
                      placeholder={t.reviewerNamePlaceholder}
                      className="w-full rounded-xl border border-white/10 bg-[#121212] px-3 py-2.5 text-sm text-[#F5F2EA] placeholder:text-[#F5F2EA]/35 focus:border-[#D4AF37]/60 focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="review-comment-input"
                        className="block text-xs font-semibold text-[#F5F2EA]/85"
                      >
                        {t.reviewComment}
                      </label>
                      {reviewComment.length > 0 && (
                        <span className="text-[10px] text-[#F5F2EA]/40 tabular-nums">
                          {reviewComment.length}/{LIMITS.reviewCommentMax}
                        </span>
                      )}
                    </div>
                    <textarea
                      id="review-comment-input"
                      rows={2}
                      value={reviewComment}
                      onChange={(e) => setReviewComment(e.target.value)}
                      maxLength={LIMITS.reviewCommentMax}
                      placeholder={t.reviewCommentPlaceholder}
                      className="w-full rounded-xl border border-white/10 bg-[#121212] px-3 py-2.5 text-sm text-[#F5F2EA] placeholder:text-[#F5F2EA]/35 focus:border-[#D4AF37]/60 focus:outline-none resize-none"
                    />
                  </div>

                  {reviewError && (
                    <p className="text-xs font-medium text-red-300" role="alert">
                      {reviewError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={submittingReview}
                    className="w-full rounded-xl gold-gradient-bg px-4 py-2.5 text-xs sm:text-sm font-bold text-[#0A0A0A] hover:brightness-105 disabled:opacity-60 cursor-pointer transition-opacity"
                  >
                    {submittingReview ? t.submittingReview : t.submitReview}
                  </button>
                </form>
              )}

              {reviews.length === 0 ? (
                <p className="rounded-2xl border border-white/[0.06] bg-[#161513] px-4 py-5 text-center text-xs text-[#F5F2EA]/55 leading-relaxed">
                  {t.noReviewsYet}
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {reviews.map((rev) => {
                    const initial = rev.authorName.trim().charAt(0).toUpperCase() || '★';
                    const dateLabel = new Date(rev.createdAt).toLocaleDateString(
                      lang === 'ar' ? 'ar-EG' : 'en-GB',
                      { year: 'numeric', month: 'short', day: 'numeric' }
                    );
                    return (
                      <li
                        key={rev.id}
                        className="rounded-2xl border border-white/[0.07] bg-[#161513] p-3 sm:p-3.5 space-y-1.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#D4AF37]/35 bg-[#D4AF37]/10 text-xs font-bold text-[#F2D675]">
                              {initial}
                            </span>
                            <div className="min-w-0">
                              <p className="text-xs sm:text-sm font-bold text-[#F5F2EA] truncate">
                                {rev.authorName}
                              </p>
                              <div className="flex items-center gap-2">
                                <span
                                  className="inline-flex items-center gap-0.5"
                                  aria-label={`${rev.rating} ${t.starOutOfFive}`}
                                >
                                  {[1, 2, 3, 4, 5].map((s) => (
                                    <Star
                                      key={s}
                                      className={`h-3 w-3 ${
                                        s <= rev.rating
                                          ? 'fill-[#D4AF37] text-[#D4AF37]'
                                          : 'text-[#F5F2EA]/20'
                                      }`}
                                    />
                                  ))}
                                </span>
                                <span className="text-[10px] text-[#F5F2EA]/40 tabular-nums">
                                  {dateLabel}
                                </span>
                              </div>
                            </div>
                          </div>

                          {isAdmin && (
                            <button
                              type="button"
                              disabled={deletingReviewId === rev.id}
                              onClick={() => handleDeleteReview(rev.id)}
                              aria-label={t.deleteReview}
                              title={t.deleteReview}
                              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-red-500/25 text-red-300 hover:bg-red-500/15 disabled:opacity-50 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                        {rev.comment && (
                          <p className="text-xs sm:text-[13px] leading-relaxed text-[#F5F2EA]/75 break-words">
                            {rev.comment}
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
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
