import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, Clock, MapPin, MessageCircle, Tag, X } from 'lucide-react';
import type {
  CartItem,
  Coupon,
  Language,
  OrderRecord,
  OrderType,
  RestaurantSettings,
} from '../types';
import {
  buildWhatsAppOrderUrl,
  formatCurrency,
  strings,
  validateEgyptianPhone,
} from '../lib/i18n';
import { lookupCouponByCode, normalizeCouponCode } from '../lib/firebaseDb';

interface CheckoutModalProps {
  isOpen: boolean;
  items: CartItem[];
  lang: Language;
  settings: RestaurantSettings;
  onClose: () => void;
  onOrderComplete: (order: OrderRecord) => Promise<void> | void;
  onTrackOrder: (reference: string) => void;
}

export const CheckoutModal: React.FC<CheckoutModalProps> = ({
  isOpen,
  items,
  lang,
  settings,
  onClose,
  onOrderComplete,
  onTrackOrder,
}) => {
  const t = strings[lang];
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [orderType, setOrderType] = useState<OrderType>('delivery');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(null);
  const [couponChecking, setCouponChecking] = useState(false);
  const [couponError, setCouponError] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState<{
    order: OrderRecord;
    whatsappUrl: string;
  } | null>(null);

  const zones = settings.deliveryZones ?? [];
  const [selectedZoneId, setSelectedZoneId] = useState<string>(() => zones[0]?.id ?? '');

  useEffect(() => {
    if (zones.length === 0) {
      if (selectedZoneId) setSelectedZoneId('');
    } else if (!zones.some((z) => z.id === selectedZoneId)) {
      setSelectedZoneId(zones[0].id);
    }
  }, [zones, selectedZoneId]);

  const selectedZone = zones.find((z) => z.id === selectedZoneId) ?? null;
  const isStoreClosed = settings.isOpen === false;
  const subtotal = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  const minOrderAmount = Number(settings.minOrderAmount ?? 0);
  const belowMinOrder = orderType === 'delivery' && minOrderAmount > 0 && subtotal < minOrderAmount;
  const remainingForMinOrder = Math.max(0, Math.round((minOrderAmount - subtotal) * 100) / 100);
  const estimatedDeliveryText =
    (lang === 'ar' ? settings.estimatedDeliveryAr : settings.estimatedDeliveryEn)?.trim() || '';
  const couponEligible = appliedCoupon !== null && subtotal >= appliedCoupon.minOrder;
  const discount = couponEligible && appliedCoupon
    ? appliedCoupon.type === 'percent'
      ? Math.min(subtotal, Math.round(((subtotal * appliedCoupon.value) / 100) * 100) / 100)
      : Math.min(subtotal, Math.round(appliedCoupon.value * 100) / 100)
    : 0;
  const deliveryFee =
    orderType === 'delivery' ? (selectedZone ? selectedZone.fee : settings.deliveryFee) : 0;
  const total = Math.max(0, Math.round((subtotal - discount + deliveryFee) * 100) / 100);

  const handleApplyCoupon = async () => {
    const code = normalizeCouponCode(couponInput);
    if (!code) return;
    setCouponChecking(true);
    setCouponError('');
    try {
      const found = await lookupCouponByCode(code);
      if (!found) {
        setAppliedCoupon(null);
        setCouponError(t.couponInvalid);
        return;
      }
      if (!found.active) {
        setAppliedCoupon(null);
        setCouponError(t.couponInactive);
        return;
      }
      if (subtotal < found.minOrder) {
        setAppliedCoupon(null);
        setCouponError(`${t.couponMinOrder} ${formatCurrency(found.minOrder, lang, settings)}`);
        return;
      }
      setAppliedCoupon(found);
      setCouponInput(found.code);
    } finally {
      setCouponChecking(false);
    }
  };

  const handleClose = () => {
    setConfirmedOrder(null);
    setErrors({});
    setSubmitError('');
    setCouponError('');
    setSubmitting(false);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || isStoreClosed || belowMinOrder) return;
    const nextErrors: Record<string, string> = {};
    if (customerName.trim().length < 2) nextErrors.name = t.errName;
    if (!validateEgyptianPhone(customerPhone)) nextErrors.phone = t.errPhone;
    if (orderType === 'delivery' && address.trim().length < 5) nextErrors.address = t.errAddress;

    setErrors(nextErrors);
    setSubmitError('');
    if (Object.keys(nextErrors).length > 0) return;

    const now = new Date();
    const ref = `AT-${String(now.getMonth() + 1).padStart(2, '0')}${String(
      now.getDate()
    ).padStart(2, '0')}-${String(Math.floor(1000 + Math.random() * 9000))}`;

    const order: OrderRecord = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      reference: ref,
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      orderType,
      deliveryZone:
        orderType === 'delivery' && selectedZone
          ? lang === 'ar'
            ? selectedZone.nameAr
            : selectedZone.nameEn
          : undefined,
      address: orderType === 'delivery' ? address.trim() : undefined,
      notes: notes.trim() || undefined,
      items: [...items],
      subtotal,
      couponCode: discount > 0 && appliedCoupon ? appliedCoupon.code : undefined,
      discount: discount > 0 ? discount : undefined,
      deliveryFee,
      total,
      language: lang,
      status: 'new',
      createdAt: now.toISOString(),
    };

    const whatsappUrl = buildWhatsAppOrderUrl(order, settings);
    setSubmitting(true);
    try {
      await onOrderComplete(order);
    } catch {
      setSubmitError(
        lang === 'ar'
          ? 'تعذر حفظ الطلب في قاعدة البيانات، يمكنك المتابعة مباشرة عبر واتساب.'
          : 'Could not save the order to the database, you can still continue on WhatsApp.'
      );
    } finally {
      setSubmitting(false);
    }
    setConfirmedOrder({ order, whatsappUrl });
    setAppliedCoupon(null);
    setCouponInput('');

    // Open WhatsApp link in a safe anchor navigation / new tab without window.alert
    const anchor = document.createElement('a');
    anchor.href = whatsappUrl;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={handleClose}
            className="absolute inset-0 bg-black/80 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, y: 28 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 28 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl border gold-border bg-[#121212] text-[#F5F2EA] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
              <h2 className="text-lg font-bold text-[#F2D675]">
                {confirmedOrder ? t.orderConfirmedTitle : t.checkoutTitle}
              </h2>
              <button
                type="button"
                onClick={handleClose}
                aria-label={t.close}
                className="flex h-10 w-10 items-center justify-center rounded-xl text-[#F5F2EA]/70 hover:bg-white/5 hover:text-[#F2D675] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {confirmedOrder ? (
              <div className="p-6 text-center space-y-5 overflow-y-auto">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/15 border border-emerald-400/30">
                  <CheckCircle2 className="h-8 w-8 text-emerald-400" />
                </div>
                <div>
                  <h3 className="text-xl font-bold text-[#F5F2EA]">{t.orderConfirmedTitle}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#F5F2EA]/70">
                    {t.orderConfirmedDesc}
                  </p>
                </div>
                <div className="rounded-2xl border gold-border bg-[#171614] p-4 space-y-1.5 text-sm">
                  <div className="flex justify-between">
                    <span className="text-[#F5F2EA]/65">{t.orderReference}</span>
                    <span className="font-mono font-bold text-[#F2D675]">
                      #{confirmedOrder.order.reference}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#F5F2EA]/65">{t.total}</span>
                    <span className="font-bold tabular-nums text-[#F2D675]">
                      {formatCurrency(confirmedOrder.order.total, lang, settings)}
                    </span>
                  </div>
                </div>
                <div className="flex flex-col gap-2.5 pt-1 pb-safe">
                  <button
                    type="button"
                    onClick={() => {
                      const ref = confirmedOrder.order.reference;
                      handleClose();
                      onTrackOrder(ref);
                    }}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl gold-gradient-bg py-3.5 text-sm font-bold text-[#0A0A0A] hover:brightness-105 cursor-pointer min-h-[48px]"
                  >
                    <MapPin className="h-5 w-5" />
                    <span>{t.trackOrderLive}</span>
                  </button>
                  <a
                    href={confirmedOrder.whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#25D366] hover:bg-[#20bd5a] py-3.5 text-sm font-bold text-[#071A0E] min-h-[48px]"
                  >
                    <MessageCircle className="h-5 w-5" />
                    <span>{t.openWhatsAppAgain}</span>
                  </a>
                  <button
                    type="button"
                    onClick={handleClose}
                    className="w-full rounded-xl border border-white/10 py-3 text-sm font-medium text-[#F5F2EA]/85 hover:bg-white/5 cursor-pointer min-h-[44px]"
                  >
                    {t.closeDone}
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
                <div className="flex-1 overflow-y-auto p-5 space-y-4">
                  <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#191815] border border-white/5">
                    <button
                      type="button"
                      onClick={() => setOrderType('delivery')}
                      className={`rounded-lg py-2.5 text-sm font-semibold transition-all cursor-pointer min-h-[42px] ${
                        orderType === 'delivery'
                          ? 'gold-gradient-bg text-[#0A0A0A]'
                          : 'text-[#F5F2EA]/75 hover:text-white'
                      }`}
                    >
                      {t.delivery}
                    </button>
                    <button
                      type="button"
                      onClick={() => setOrderType('pickup')}
                      className={`rounded-lg py-2.5 text-sm font-semibold transition-all cursor-pointer min-h-[42px] ${
                        orderType === 'pickup'
                          ? 'gold-gradient-bg text-[#0A0A0A]'
                          : 'text-[#F5F2EA]/75 hover:text-white'
                      }`}
                    >
                      {t.pickup}
                    </button>
                  </div>

                  <div>
                    <label htmlFor="checkout-name" className="block text-sm font-medium mb-1.5">
                      {t.customerName}
                    </label>
                    <input
                      id="checkout-name"
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder={t.customerNamePlaceholder}
                      className="w-full rounded-xl border border-white/10 bg-[#181715] px-3.5 py-2.5 text-sm text-[#F5F2EA] placeholder:text-[#F5F2EA]/35 focus:border-[#D4AF37]/60 focus:outline-none min-h-[44px]"
                    />
                    {errors.name && <p className="mt-1 text-xs text-red-400">{errors.name}</p>}
                  </div>

                  <div>
                    <label htmlFor="checkout-phone" className="block text-sm font-medium mb-1.5">
                      {t.customerPhone}
                    </label>
                    <input
                      id="checkout-phone"
                      type="tel"
                      dir="ltr"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder={t.customerPhonePlaceholder}
                      className="w-full rounded-xl border border-white/10 bg-[#181715] px-3.5 py-2.5 text-sm text-[#F5F2EA] placeholder:text-[#F5F2EA]/35 focus:border-[#D4AF37]/60 focus:outline-none min-h-[44px] text-start"
                    />
                    {errors.phone && <p className="mt-1 text-xs text-red-400">{errors.phone}</p>}
                  </div>

                  {orderType === 'delivery' && (
                    <div className="space-y-3">
                      {estimatedDeliveryText && (
                        <div className="flex items-center gap-2 rounded-xl border border-[#D4AF37]/30 bg-[#D4AF37]/10 px-3.5 py-2.5 text-xs font-medium text-[#F2D675]">
                          <Clock className="h-4 w-4 shrink-0" />
                          <span>
                            {t.estimatedDeliveryLabel}: <strong>{estimatedDeliveryText}</strong>
                          </span>
                        </div>
                      )}
                      {zones.length > 0 && (
                        <div>
                          <label htmlFor="checkout-zone" className="block text-sm font-medium mb-1.5">
                            {t.deliveryZoneLabel}
                          </label>
                          <select
                            id="checkout-zone"
                            value={selectedZoneId}
                            onChange={(e) => setSelectedZoneId(e.target.value)}
                            className="w-full rounded-xl border border-white/10 bg-[#181715] px-3.5 py-2.5 text-sm text-[#F5F2EA] focus:border-[#D4AF37]/60 focus:outline-none min-h-[44px]"
                          >
                            {zones.map((z) => (
                              <option key={z.id} value={z.id}>
                                {lang === 'ar' ? z.nameAr : z.nameEn} —{' '}
                                {formatCurrency(z.fee, lang, settings)}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                      <div>
                        <label htmlFor="checkout-address" className="block text-sm font-medium mb-1.5">
                          {t.address}
                        </label>
                        <textarea
                          id="checkout-address"
                          rows={2}
                          value={address}
                          onChange={(e) => setAddress(e.target.value)}
                          placeholder={t.addressPlaceholder}
                          className="w-full rounded-xl border border-white/10 bg-[#181715] px-3.5 py-2.5 text-sm text-[#F5F2EA] placeholder:text-[#F5F2EA]/35 focus:border-[#D4AF37]/60 focus:outline-none resize-none"
                        />
                        {errors.address && (
                          <p className="mt-1 text-xs text-red-400">{errors.address}</p>
                        )}
                      </div>
                    </div>
                  )}

                  <div>
                    <label htmlFor="checkout-notes" className="block text-sm font-medium mb-1.5">
                      {t.orderNotes}
                    </label>
                    <textarea
                      id="checkout-notes"
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder={t.orderNotesPlaceholder}
                      className="w-full rounded-xl border border-white/10 bg-[#181715] px-3.5 py-2.5 text-sm text-[#F5F2EA] placeholder:text-[#F5F2EA]/35 focus:border-[#D4AF37]/60 focus:outline-none resize-none"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="checkout-coupon" className="block text-sm font-medium">
                      {t.couponCodeLabel}
                    </label>
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <Tag className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#D4AF37]/70" />
                        <input
                          id="checkout-coupon"
                          type="text"
                          dir="ltr"
                          value={couponInput}
                          disabled={Boolean(appliedCoupon)}
                          onChange={(e) => {
                            setCouponInput(e.target.value.toUpperCase());
                            setCouponError('');
                          }}
                          placeholder={t.couponPlaceholder}
                          className="w-full rounded-xl border border-white/10 bg-[#181715] ps-9 pe-3 py-2.5 text-sm font-mono text-[#F5F2EA] placeholder:text-[#F5F2EA]/35 focus:border-[#D4AF37]/60 focus:outline-none disabled:opacity-70 min-h-[44px] text-start"
                        />
                      </div>
                      {appliedCoupon ? (
                        <button
                          type="button"
                          onClick={() => {
                            setAppliedCoupon(null);
                            setCouponInput('');
                            setCouponError('');
                          }}
                          className="rounded-xl border border-red-400/40 bg-red-500/10 px-4 text-xs font-bold text-red-300 hover:bg-red-500/20 cursor-pointer shrink-0 min-h-[44px]"
                        >
                          {t.removeCoupon}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={couponChecking || !couponInput.trim()}
                          onClick={handleApplyCoupon}
                          className="rounded-xl border border-[#D4AF37]/50 bg-[#D4AF37]/15 px-4 text-xs font-bold text-[#F2D675] hover:bg-[#D4AF37]/25 disabled:opacity-50 cursor-pointer shrink-0 min-h-[44px]"
                        >
                          {couponChecking ? '...' : t.applyCoupon}
                        </button>
                      )}
                    </div>
                    {couponError && (
                      <p className="text-xs text-red-400">{couponError}</p>
                    )}
                    {appliedCoupon && couponEligible && (
                      <p className="text-xs font-semibold text-emerald-300">
                        {t.couponApplied}: {appliedCoupon.code} (
                        {appliedCoupon.type === 'percent'
                          ? `${appliedCoupon.value}%`
                          : formatCurrency(appliedCoupon.value, lang, settings)}
                        )
                      </p>
                    )}
                  </div>

                  <div className="rounded-2xl border border-white/10 bg-[#161513] p-4 space-y-1.5 text-sm">
                    <div className="flex justify-between text-[#F5F2EA]/75">
                      <span>{t.subtotal}</span>
                      <span className="tabular-nums">{formatCurrency(subtotal, lang, settings)}</span>
                    </div>
                    {discount > 0 && (
                      <div className="flex justify-between text-emerald-300 font-medium">
                        <span>
                          {t.discountLabel}
                          {appliedCoupon ? ` (${appliedCoupon.code})` : ''}
                        </span>
                        <span className="tabular-nums">
                          -{formatCurrency(discount, lang, settings)}
                        </span>
                      </div>
                    )}
                    {orderType === 'delivery' && (
                      <div className="flex justify-between text-[#F5F2EA]/75">
                        <span>{t.deliveryFee}</span>
                        <span className="tabular-nums">
                          {formatCurrency(deliveryFee, lang, settings)}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between border-t border-white/10 pt-2 text-base font-bold text-[#F2D675]">
                      <span>{t.total}</span>
                      <span className="tabular-nums">{formatCurrency(total, lang, settings)}</span>
                    </div>
                  </div>
                </div>

                <div className="border-t border-white/10 bg-[#0E0E0C] p-4 pb-safe space-y-2">
                  {isStoreClosed && (
                    <p className="text-center text-xs text-amber-200">
                      {(lang === 'ar' ? settings.closedMessageAr : settings.closedMessageEn) ||
                        t.closedDefaultBanner}
                    </p>
                  )}
                  {!isStoreClosed && belowMinOrder && (
                    <p className="text-center text-xs font-medium text-amber-200">
                      {t.minOrderWarning} {formatCurrency(minOrderAmount, lang, settings)} (
                      {t.minOrderRemaining} {formatCurrency(remainingForMinOrder, lang, settings)})
                    </p>
                  )}
                  {submitError && (
                    <p className="text-center text-xs text-amber-300">{submitError}</p>
                  )}
                  <button
                    type="submit"
                    disabled={submitting || isStoreClosed || belowMinOrder}
                    className={`inline-flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-sm sm:text-base font-bold transition-colors min-h-[50px] ${
                      isStoreClosed || belowMinOrder
                        ? 'bg-white/10 text-[#F5F2EA]/40 cursor-not-allowed'
                        : 'bg-[#25D366] hover:bg-[#20bd5a] disabled:opacity-65 text-[#071A0E] cursor-pointer'
                    }`}
                  >
                    <MessageCircle className="h-5 w-5" />
                    <span>
                      {isStoreClosed
                        ? t.restaurantClosed
                        : belowMinOrder
                        ? `${t.minOrderWarning} ${formatCurrency(minOrderAmount, lang, settings)}`
                        : submitting
                        ? lang === 'ar'
                          ? 'جاري حفظ الطلب...'
                          : 'Saving order...'
                        : t.confirmWhatsApp}
                    </span>
                  </button>
                </div>
              </form>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
