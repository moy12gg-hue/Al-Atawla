import React from 'react';
import { motion } from 'framer-motion';
import { Star } from 'lucide-react';
import type { Language, MenuItem, Review } from '../types';
import { strings } from '../lib/i18n';

interface ReviewsShowcaseProps {
  reviews: Review[];
  items: MenuItem[];
  lang: Language;
  onSelectDish: (item: MenuItem) => void;
}

export const ReviewsShowcase: React.FC<ReviewsShowcaseProps> = ({
  reviews,
  items,
  lang,
  onSelectDish,
}) => {
  const t = strings[lang];

  // Show only real customer reviews with comments (prioritizing 4-5 star reviews)
  const highlighted = reviews
    .filter((r) => r.comment.trim().length > 0)
    .sort((a, b) => b.rating - a.rating)
    .slice(0, 6);

  if (highlighted.length === 0) return null;

  return (
    <motion.section
      initial={{ opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.1 }}
      transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
      className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pb-12 sm:pb-16 space-y-5"
      aria-label={t.reviewsShowcaseTitle}
    >
      <div className="space-y-1">
        <h2
          className={`text-2xl sm:text-[30px] font-bold gold-gradient-text leading-tight ${
            lang === 'en' ? 'font-display-en tracking-tight' : 'font-display-ar'
          }`}
        >
          {t.reviewsShowcaseTitle}
        </h2>
        <p className="text-xs sm:text-sm text-[#F5F2EA]/60">{t.reviewsShowcaseSubtitle}</p>
      </div>

      <div className="grid gap-3 sm:gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {highlighted.map((rev) => {
          const dish = items.find((i) => i.id === rev.itemId);
          return (
            <article
              key={rev.id}
              className="flex flex-col justify-between gap-3 rounded-2xl border border-white/[0.08] bg-[#121212] p-5"
            >
              <div className="space-y-2.5">
                <div className="flex items-center gap-0.5 text-[#D4AF37]" aria-label={`${rev.rating} / 5`}>
                  {Array.from({ length: 5 }).map((_, idx) => (
                    <Star
                      key={idx}
                      className={`h-3.5 w-3.5 ${
                        idx < rev.rating
                          ? 'fill-[#D4AF37] text-[#D4AF37]'
                          : 'text-white/15'
                      }`}
                    />
                  ))}
                </div>
                <p className="text-sm leading-relaxed text-[#F5F2EA]/90 line-clamp-3">
                  &ldquo;{rev.comment}&rdquo;
                </p>
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-white/[0.06] pt-3 text-xs">
                <span className="font-semibold text-[#F5F2EA] truncate">{rev.authorName}</span>
                {dish && (
                  <button
                    type="button"
                    onClick={() => onSelectDish(dish)}
                    className="text-[#F2D675]/85 hover:text-[#F2D675] hover:underline truncate max-w-[55%] cursor-pointer"
                  >
                    {lang === 'ar' ? dish.nameAr : dish.nameEn}
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </motion.section>
  );
};
