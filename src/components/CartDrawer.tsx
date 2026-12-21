import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import type {
  CartItem,
  ItemVariant,
  Language,
  MenuItem,
  RestaurantSettings,
} from '../types';
import { formatCurrency, strings } from '../lib/i18n';
import { FoodImage } from './FoodImage';

interface CartDrawerProps {
  isOpen: boolean;
  items: CartItem[];
  menuItems: MenuItem[];
  lang: Language;
  settings: RestaurantSettings;
  onClose: () => void;
  onUpdateQty: (cartKey: string, delta: number) => void;
  onChangeItemVariant: (cartKey: string, variant: ItemVariant) => void;
  onRemoveItem: (cartKey: string) => void;
  onQuickAddItem: (item: MenuItem) => void;
  onProceedCheckout: () => void;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  isOpen,
  items,
  menuItems,
  lang,
  settings,
  onClose,
  onUpdateQty,
  onChangeItemVariant,
  onRemoveItem,
  onQuickAddItem,
  onProceedCheckout,
}) => {
  const t = strings[lang];
  const subtotal = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  const deliveryFee = items.length > 0 ? settings.deliveryFee : 0;
  const total = subtotal + deliveryFee;
  const isStoreClosed = settings.isOpen === false;

  const cartItemIds = new Set(items.map((i) => i.itemId));
  const upsellCandidates = menuItems.filter((m) => {
    if (!m.available || cartItemIds.has(m.id)) return false;
    const cat = m.categoryId.toLowerCase();
    const label = `${m.nameAr} ${m.nameEn}`.toLowerCase();
    return (
      cat.includes('appetizer') ||
      cat.includes('side') ||
      cat.includes('drink') ||
      /طحينة|ثومية|بطاطس|سلطة|عيش|أرز|ارز|كولا|بيبسي|مياه|fries|tahini|toumeya|salad|rice|bread|cola/.test(
        label
      )
    );
  });
  const upsellItems = (
    upsellCandidates.length > 0
      ? upsellCandidates
      : menuItems.filter((m) => m.available && !cartItemIds.has(m.id) && !(m.variants && m.variants.length > 0))
  ).slice(0, 6);

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/80 backdrop-blur-sm"
          />

          <motion.aside
            initial={{ x: lang === 'ar' ? '-100%' : '100%' }}
            animate={{ x: 0 }}
            exit={{ x: lang === 'ar' ? '-100%' : '100%' }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 flex h-full w-full max-w-md flex-col border-s gold-border bg-[#0F0F0E] text-[#F5F2EA] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <ShoppingBag className="h-5 w-5 text-[#D4AF37]" />
                <h2 className="text-lg font-bold">{t.cartTitle}</h2>
                {items.length > 0 && (
                  <span className="text-xs text-[#F2D675]/80 tabular-nums">
                    ({items.reduce((acc, i) => acc + i.quantity, 0)})
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={t.close}
                className="flex h-10 w-10 items-center justify-center rounded-xl text-[#F5F2EA]/75 hover:bg-white/5 hover:text-[#F2D675] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {items.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
                <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border gold-border bg-[#161512]">
                  <ShoppingBag className="h-7 w-7 text-[#D4AF37]/80" strokeWidth={1.5} />
                </div>
                <h3 className="text-lg font-bold text-[#F5F2EA]">{t.cartEmpty}</h3>
                <p className="mt-2 max-w-xs text-sm leading-relaxed text-[#F5F2EA]/60">
                  {t.cartEmptyDesc}
                </p>
                <button
                  type="button"
                  onClick={onClose}
                  className="mt-6 rounded-xl gold-gradient-bg px-6 py-3 text-sm font-bold text-[#0A0A0A] cursor-pointer min-h-[44px]"
                >
                  {t.backToMenu}
                </button>
              </div>
            ) : (
              <>
                <div className="flex-1 overflow-y-auto divide-y divide-white/[0.07] px-5">
                  {items.map((item) => {
                    const lineTotal = item.unitPrice * item.quantity;
                    const menuItem = menuItems.find((m) => m.id === item.itemId);
                    const availableVariants =
                      menuItem?.variants && menuItem.variants.length > 1
                        ? menuItem.variants
                        : null;
                    return (
                      <div key={item.cartKey} className="flex gap-3.5 py-4">
                        <FoodImage
                          src={item.imageUrl}
                          alt={lang === 'ar' ? item.nameAr : item.nameEn}
                          aspectClass="aspect-square"
                          className="h-20 w-20 shrink-0 rounded-xl border border-white/10"
                        />
                        <div className="flex flex-1 flex-col min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <h3 className="text-sm font-bold text-[#F5F2EA] truncate">
                                {lang === 'ar' ? item.nameAr : item.nameEn}
                              </h3>
                              {item.variantLabelAr && !availableVariants && (
                                <p className="text-xs text-[#D4AF37]/85 mt-0.5">
                                  {lang === 'ar' ? item.variantLabelAr : item.variantLabelEn}
                                </p>
                              )}
                              {item.addons && item.addons.length > 0 && (
                                <p className="text-[11px] text-[#F2D675]/75 mt-0.5 leading-snug">
                                  +{' '}
                                  {item.addons
                                    .map((a) => (lang === 'ar' ? a.labelAr : a.labelEn))
                                    .filter(Boolean)
                                    .join(lang === 'ar' ? '، ' : ', ')}
                                </p>
                              )}
                              {item.notes && (
                                <p className="mt-1 text-xs text-[#F5F2EA]/55 line-clamp-2">
                                  {item.notes}
                                </p>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => onRemoveItem(item.cartKey)}
                              aria-label={t.delete}
                              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#F5F2EA]/40 hover:bg-red-500/10 hover:text-red-400 cursor-pointer"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>

                          {availableVariants && (
                            <div
                              className="mt-2 flex flex-wrap items-center gap-1.5"
                              role="group"
                              aria-label={t.chooseSize}
                            >
                              {availableVariants.map((variant) => {
                                const isActive =
                                  item.variantId === variant.id ||
                                  (!item.variantId &&
                                    item.variantLabelAr === variant.labelAr);
                                return (
                                  <button
                                    key={variant.id}
                                    type="button"
                                    aria-pressed={isActive}
                                    onClick={() => onChangeItemVariant(item.cartKey, variant)}
                                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer min-h-[30px] tabular-nums ${
                                      isActive
                                        ? 'border-[#D4AF37] bg-[#D4AF37]/20 text-[#F2D675]'
                                        : 'border-white/12 bg-[#171614] text-[#F5F2EA]/70 hover:border-[#D4AF37]/45 hover:text-[#F5F2EA]'
                                    }`}
                                  >
                                    {lang === 'ar' ? variant.labelAr : variant.labelEn} ·{' '}
                                    {variant.price}
                                  </button>
                                );
                              })}
                            </div>
                          )}

                          <div className="mt-auto flex items-center justify-between pt-2.5">
                            <div className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-[#171614] p-0.5">
                              <button
                                type="button"
                                onClick={() => onUpdateQty(item.cartKey, -1)}
                                aria-label="-"
                                className="flex h-8 w-8 items-center justify-center rounded-md text-[#F5F2EA] hover:bg-white/10 cursor-pointer"
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <span className="min-w-5 text-center text-sm font-bold tabular-nums">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() => onUpdateQty(item.cartKey, 1)}
                                aria-label="+"
                                className="flex h-8 w-8 items-center justify-center rounded-md text-[#F2D675] hover:bg-[#D4AF37]/15 cursor-pointer"
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>
                            <span className="text-sm font-bold text-[#F2D675] tabular-nums">
                              {formatCurrency(lineTotal, lang, settings)}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="border-t border-white/10 bg-[#121210] p-5 pb-safe space-y-4">
                  {upsellItems.length > 0 && (
                    <div className="space-y-2 border-b border-white/[0.08] pb-3.5">
                      <p className="text-xs font-bold text-[#F2D675]">{t.completeMealTitle}</p>
                      <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
                        {upsellItems.map((extra) => {
                          const extraPrice =
                            extra.variants && extra.variants.length > 0
                              ? Math.min(...extra.variants.map((v) => v.price))
                              : extra.price;
                          return (
                            <button
                              key={extra.id}
                              type="button"
                              onClick={() => onQuickAddItem(extra)}
                              className="group flex shrink-0 items-center gap-2 rounded-xl border border-white/10 bg-[#181715] p-1.5 pe-2.5 text-start transition-colors hover:border-[#D4AF37]/50 cursor-pointer"
                            >
                              <FoodImage
                                src={extra.imageUrl}
                                alt={lang === 'ar' ? extra.nameAr : extra.nameEn}
                                aspectClass="aspect-square"
                                className="h-9 w-9 rounded-lg shrink-0"
                              />
                              <div className="min-w-0 max-w-[100px]">
                                <p className="truncate text-[11px] font-semibold text-[#F5F2EA]">
                                  {lang === 'ar' ? extra.nameAr : extra.nameEn}
                                </p>
                                <p className="text-[10px] font-bold text-[#F2D675] tabular-nums">
                                  +{formatCurrency(extraPrice, lang, settings)}
                                </p>
                              </div>
                              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#D4AF37]/15 text-[#F2D675] group-hover:bg-[#D4AF37] group-hover:text-[#0A0A0A] transition-colors">
                                <Plus className="h-3.5 w-3.5" />
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between text-[#F5F2EA]/75">
                      <span>{t.subtotal}</span>
                      <span className="tabular-nums">{formatCurrency(subtotal, lang, settings)}</span>
                    </div>
                    <div className="flex justify-between text-[#F5F2EA]/75">
                      <span>{t.deliveryFee}</span>
                      <span className="tabular-nums">
                        {formatCurrency(deliveryFee, lang, settings)}
                      </span>
                    </div>
                    <div className="flex justify-between border-t border-white/10 pt-2.5 text-base font-bold text-[#F2D675]">
                      <span>{t.total}</span>
                      <span className="tabular-nums">{formatCurrency(total, lang, settings)}</span>
                    </div>
                  </div>

                  {isStoreClosed && (
                    <p className="rounded-xl border border-amber-400/35 bg-amber-500/10 px-3 py-2 text-center text-xs font-medium text-amber-200 leading-relaxed">
                      {(lang === 'ar' ? settings.closedMessageAr : settings.closedMessageEn) ||
                        t.closedDefaultBanner}
                    </p>
                  )}

                  <button
                    type="button"
                    disabled={isStoreClosed}
                    onClick={onProceedCheckout}
                    className={`w-full rounded-xl py-3.5 text-sm sm:text-base font-bold transition-colors min-h-[50px] ${
                      isStoreClosed
                        ? 'bg-white/10 text-[#F5F2EA]/40 cursor-not-allowed'
                        : 'bg-[#25D366] hover:bg-[#20bd5a] text-[#071A0E] cursor-pointer'
                    }`}
                  >
                    {isStoreClosed ? t.restaurantClosed : t.checkout}
                  </button>
                </div>
              </>
            )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
};
