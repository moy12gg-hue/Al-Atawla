import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Bike,
  Check,
  CheckCircle2,
  ChefHat,
  ClipboardCheck,
  Copy,
  MessageCircle,
  RefreshCw,
  RotateCcw,
  Search,
  Store,
  X,
  XCircle,
} from 'lucide-react';
import type { Language, OrderRecord, OrderStatusTracker, RestaurantSettings } from '../types';
import {
  buildWhatsAppOrderInquiryUrl,
  formatCurrency,
  strings,
} from '../lib/i18n';
import { subscribeOrderStatus } from '../lib/firebaseDb';
import { LIMITS } from '../lib/firebase';

interface OrderTrackerModalProps {
  isOpen: boolean;
  initialReference: string | null;
  recentRefs: string[];
  recentOrders: OrderRecord[];
  lang: Language;
  settings: RestaurantSettings;
  onSelectRef: (ref: string) => void;
  onReorder: (order: OrderRecord) => void;
  onClose: () => void;
}

export const OrderTrackerModal: React.FC<OrderTrackerModalProps> = ({
  isOpen,
  initialReference,
  recentRefs,
  recentOrders,
  lang,
  settings,
  onSelectRef,
  onReorder,
  onClose,
}) => {
  const t = strings[lang];
  const [inputRef, setInputRef] = useState(initialReference ?? '');
  const [activeRef, setActiveRef] = useState<string | null>(initialReference);
  const [tracker, setTracker] = useState<OrderStatusTracker | null>(null);
  const [loading, setLoading] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [copied, setCopied] = useState(false);
  const [refreshNonce, setRefreshNonce] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const wasOpenRef = React.useRef(false);
  const retryTimerRef = React.useRef<number | null>(null);

  useEffect(() => {
    const justOpened = isOpen && !wasOpenRef.current;
    wasOpenRef.current = isOpen;

    if (!isOpen) {
      if (retryTimerRef.current !== null) {
        window.clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
      return;
    }

    const cleanInitial = initialReference
      ? initialReference.trim().toUpperCase().replace(/^#/, '')
      : '';
    const latestRecent = recentRefs[0]
      ? recentRefs[0].trim().toUpperCase().replace(/^#/, '')
      : '';
    const targetRef = cleanInitial || latestRecent;

    if (justOpened || (cleanInitial && cleanInitial !== activeRef)) {
      if (targetRef) {
        setInputRef(targetRef);
        setActiveRef(targetRef);
        setTracker(null);
        setNotFound(false);
        setRefreshNonce((n) => n + 1);
      } else {
        setInputRef('');
        setActiveRef(null);
        setTracker(null);
        setNotFound(false);
      }
    }
  }, [isOpen, initialReference, recentRefs, activeRef]);

  useEffect(() => {
    if (!isOpen || !activeRef) return;
    const clean = activeRef.trim().toUpperCase().replace(/^#/, '');
    if (!clean || !LIMITS.idPattern.test(clean)) {
      setTracker(null);
      setNotFound(true);
      setLoading(false);
      setRefreshing(false);
      return;
    }

    let cancelled = false;
    let didRetry = false;
    setLoading(true);
    setNotFound(false);

    const unsub = subscribeOrderStatus(
      clean,
      (data) => {
        if (cancelled) return;
        if (!data) {
          // Give newly created orders one brief retry window before declaring not found
          const matchingRecent = recentOrders.find(
            (o) => o.reference.toUpperCase() === clean
          );
          const isVeryFresh =
            matchingRecent &&
            Date.now() - new Date(matchingRecent.createdAt).getTime() < 20000;
          if (isVeryFresh && !didRetry) {
            didRetry = true;
            if (retryTimerRef.current !== null) window.clearTimeout(retryTimerRef.current);
            retryTimerRef.current = window.setTimeout(() => {
              if (!cancelled) setRefreshNonce((n) => n + 1);
            }, 1500);
            return;
          }
          setLoading(false);
          setRefreshing(false);
          setTracker(null);
          setNotFound(true);
          return;
        }
        setLoading(false);
        setRefreshing(false);
        setTracker(data);
        setNotFound(false);
      },
      () => {
        if (cancelled) return;
        setLoading(false);
        setRefreshing(false);
        setTracker(null);
        setNotFound(true);
      }
    );

    return () => {
      cancelled = true;
      unsub();
    };
  }, [isOpen, activeRef, refreshNonce, recentOrders]);

  const handleManualRefresh = () => {
    if (!activeRef) return;
    setRefreshing(true);
    setRefreshNonce((n) => n + 1);
  };

  const handleLookup = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = inputRef.trim().toUpperCase().replace(/^#/, '');
    if (!clean) return;
    setTracker(null);
    setNotFound(false);
    setActiveRef(clean);
    setRefreshNonce((n) => n + 1);
    onSelectRef(clean);
  };

  const handleCopy = () => {
    if (!tracker) return;
    navigator.clipboard?.writeText(tracker.reference).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  const currentStep =
    tracker?.status === 'new'
      ? 0
      : tracker?.status === 'confirmed'
      ? 1
      : tracker?.status === 'completed'
      ? 2
      : -1;

  const steps = [
    {
      id: 'new',
      icon: ClipboardCheck,
      title: t.stepNewTitle,
      desc: t.stepNewDesc,
    },
    {
      id: 'confirmed',
      icon: ChefHat,
      title: t.stepConfirmedTitle,
      desc: t.stepConfirmedDesc,
    },
    {
      id: 'completed',
      icon: CheckCircle2,
      title:
        tracker?.orderType === 'pickup'
          ? t.stepCompletedPickupTitle
          : t.stepCompletedDeliveryTitle,
      desc:
        tracker?.orderType === 'pickup'
          ? t.stepCompletedPickupDesc
          : t.stepCompletedDeliveryDesc,
    },
  ];

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={t.trackOrderTitle}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/80 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl border gold-border bg-[#121212] text-[#F5F2EA] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
              <div>
                <h2 className="text-lg font-bold text-[#F2D675]">{t.trackOrderTitle}</h2>
                <p className="text-xs text-[#F5F2EA]/55">{t.trackOrderSubtitle}</p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={t.close}
                className="flex h-10 w-10 items-center justify-center rounded-xl text-[#F5F2EA]/70 hover:bg-white/5 hover:text-[#F2D675] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5 pb-safe">
              <form onSubmit={handleLookup} className="flex gap-2">
                <div className="relative flex-1">
                  <Search
                    className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#D4AF37]/70"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    dir="ltr"
                    value={inputRef}
                    onChange={(e) => setInputRef(e.target.value)}
                    placeholder={t.trackOrderPlaceholder}
                    className="w-full rounded-xl border border-white/10 bg-[#181715] py-2.5 ps-9 pe-3 text-sm font-mono text-[#F5F2EA] placeholder:text-[#F5F2EA]/35 focus:border-[#D4AF37]/60 focus:outline-none min-h-[44px] text-start"
                  />
                </div>
                <button
                  type="submit"
                  className="rounded-xl gold-gradient-bg px-5 py-2.5 text-sm font-bold text-[#0A0A0A] hover:brightness-105 cursor-pointer min-h-[44px] shrink-0"
                >
                  {t.trackButton}
                </button>
              </form>

              {recentRefs.length > 0 && (
                <div className="space-y-2">
                  <span className="text-xs text-[#F5F2EA]/50">{t.recentOrders}</span>
                  <div className="flex flex-wrap gap-2">
                    {recentRefs.map((ref) => {
                      const active = activeRef === ref;
                      return (
                        <button
                          key={ref}
                          type="button"
                          dir="ltr"
                          onClick={() => {
                            setInputRef(ref);
                            setTracker(null);
                            setNotFound(false);
                            setActiveRef(ref);
                            setRefreshNonce((n) => n + 1);
                          }}
                          className={`rounded-lg border px-2.5 py-1.5 text-xs font-mono cursor-pointer transition-colors ${
                            active
                              ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#F2D675] font-bold'
                              : 'border-white/10 bg-[#181715] text-[#F5F2EA]/75 hover:border-[#D4AF37]/40'
                          }`}
                        >
                          #{ref}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {loading && (
                <div className="rounded-2xl border border-white/10 bg-[#161513] p-8 text-center text-sm text-[#F2D675]/80">
                  {lang === 'ar' ? 'جاري تحميل حالة الطلب...' : 'Loading order status...'}
                </div>
              )}

              {!loading && notFound && activeRef && (
                <div className="rounded-2xl border border-white/10 bg-[#161513] p-6 text-center space-y-2">
                  <p className="text-sm font-medium text-[#F5F2EA]/80">{t.orderNotFound}</p>
                  <p className="font-mono text-xs text-[#F2D675]" dir="ltr">
                    #{activeRef}
                  </p>
                </div>
              )}

              {!loading && tracker && (
                <div className="space-y-5">
                  <div className="rounded-2xl border gold-border bg-[#161513] p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-base font-bold text-[#F2D675]" dir="ltr">
                          #{tracker.reference}
                        </span>
                        <button
                          type="button"
                          onClick={handleCopy}
                          aria-label={copied ? t.copiedRef : t.copyRef}
                          className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2 py-1 text-[11px] text-[#F5F2EA]/75 hover:text-[#F2D675] cursor-pointer"
                        >
                          {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                          <span>{copied ? t.copiedRef : t.copyRef}</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleManualRefresh}
                          disabled={refreshing}
                          aria-label={t.refreshStatus}
                          title={t.refreshStatus}
                          className="inline-flex items-center justify-center rounded-lg border border-white/10 p-1 text-[#F5F2EA]/75 hover:text-[#F2D675] cursor-pointer disabled:opacity-50"
                        >
                          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                        </button>
                      </div>
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#F5F2EA]/80">
                        {tracker.orderType === 'delivery' ? (
                          <>
                            <Bike className="h-3.5 w-3.5 text-[#D4AF37]" />
                            <span>{t.delivery}</span>
                          </>
                        ) : (
                          <>
                            <Store className="h-3.5 w-3.5 text-[#D4AF37]" />
                            <span>{t.pickup}</span>
                          </>
                        )}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2.5 text-xs text-[#F5F2EA]/70">
                      <span className="tabular-nums">
                        {tracker.itemCount} {t.menuCountLabel}
                      </span>
                      <span className="text-sm font-bold text-[#F2D675] tabular-nums">
                        {formatCurrency(tracker.total, lang, settings)}
                      </span>
                    </div>
                  </div>

                  {tracker.status === 'cancelled' ? (
                    <div className="rounded-2xl border border-red-400/35 bg-red-500/10 p-5 flex items-start gap-3">
                      <XCircle className="h-6 w-6 text-red-400 shrink-0 mt-0.5" />
                      <div className="space-y-1">
                        <h3 className="text-sm font-bold text-red-200">{t.stepCancelledTitle}</h3>
                        <p className="text-xs leading-relaxed text-red-200/80">
                          {t.stepCancelledDesc}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <ol className="space-y-4">
                      {steps.map((step, idx) => {
                        const Icon = step.icon;
                        const done = currentStep > idx;
                        const current = currentStep === idx;
                        const reached = done || current;
                        return (
                          <li key={step.id} className="flex items-start gap-3.5">
                            <div className="flex flex-col items-center">
                              <div
                                className={`flex h-10 w-10 items-center justify-center rounded-full border ${
                                  current
                                    ? 'border-[#D4AF37] bg-[#D4AF37]/20 text-[#F2D675]'
                                    : done
                                    ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-300'
                                    : 'border-white/10 bg-[#181715] text-[#F5F2EA]/35'
                                }`}
                              >
                                <Icon className="h-5 w-5" />
                              </div>
                              {idx < steps.length - 1 && (
                                <span
                                  className={`mt-1 h-7 w-0.5 rounded-full ${
                                    done ? 'bg-emerald-400/50' : 'bg-white/10'
                                  }`}
                                  aria-hidden="true"
                                />
                              )}
                            </div>
                            <div className="pt-1 space-y-0.5 min-w-0">
                              <p
                                className={`text-sm font-bold ${
                                  current
                                    ? 'text-[#F2D675]'
                                    : done
                                    ? 'text-emerald-300'
                                    : 'text-[#F5F2EA]/45'
                                }`}
                              >
                                {step.title}
                              </p>
                              <p
                                className={`text-xs leading-relaxed ${
                                  reached ? 'text-[#F5F2EA]/75' : 'text-[#F5F2EA]/35'
                                }`}
                              >
                                {step.desc}
                              </p>
                            </div>
                          </li>
                        );
                      })}
                    </ol>
                  )}

                  <div className="flex flex-col sm:flex-row items-center justify-between gap-2.5 border-t border-white/10 pt-4">
                    <span className="text-[11px] text-[#F5F2EA]/50 tabular-nums">
                      {t.lastUpdated}:{' '}
                      {new Date(tracker.updatedAt).toLocaleString(
                        lang === 'ar' ? 'ar-EG' : 'en-GB',
                        { timeStyle: 'short', dateStyle: 'short' }
                      )}
                    </span>
                    <div className="flex w-full sm:w-auto flex-col sm:flex-row gap-2">
                      {(() => {
                        const matched = recentOrders.find(
                          (o) =>
                            o.reference.toUpperCase() === tracker.reference.toUpperCase() &&
                            o.items.length > 0
                        );
                        if (!matched) return null;
                        return (
                          <button
                            type="button"
                            onClick={() => {
                              onReorder(matched);
                              onClose();
                            }}
                            className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl border border-[#D4AF37]/50 bg-[#D4AF37]/15 hover:bg-[#D4AF37]/25 px-4 py-2.5 text-xs font-bold text-[#F2D675] min-h-[42px] cursor-pointer"
                          >
                            <RotateCcw className="h-4 w-4" />
                            <span>{t.reorderBtn}</span>
                          </button>
                        );
                      })()}
                      <a
                        href={buildWhatsAppOrderInquiryUrl(tracker.reference, lang, settings)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#25D366] hover:bg-[#20bd5a] px-4 py-2.5 text-xs font-bold text-[#071A0E] min-h-[42px]"
                      >
                        <MessageCircle className="h-4 w-4" />
                        <span>{t.askOnWhatsApp}</span>
                      </a>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
