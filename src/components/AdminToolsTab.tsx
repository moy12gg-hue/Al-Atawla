import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Download, Printer, QrCode, Tag, Trash2 } from 'lucide-react';
import type { Coupon, CouponType, Language, RestaurantSettings } from '../types';
import { formatCurrency, strings } from '../lib/i18n';
import { normalizeCouponCode } from '../lib/firebaseDb';
import { printQrCard } from '../lib/printReceipt';

interface AdminToolsTabProps {
  lang: Language;
  settings: RestaurantSettings;
  coupons: Coupon[];
  onUpsertCoupon: (coupon: Coupon) => Promise<void>;
  onDeleteCoupon: (code: string) => Promise<void>;
  onShowToast: (msg: string) => void;
  onShowError: (err: unknown) => void;
}

export const AdminToolsTab: React.FC<AdminToolsTabProps> = ({
  lang,
  settings,
  coupons,
  onUpsertCoupon,
  onDeleteCoupon,
  onShowToast,
  onShowError,
}) => {
  const t = strings[lang];

  // Coupons form state
  const [codeInput, setCodeInput] = useState('');
  const [couponType, setCouponType] = useState<CouponType>('percent');
  const [valueInput, setValueInput] = useState('10');
  const [minOrderInput, setMinOrderInput] = useState('0');
  const [activeInput, setActiveInput] = useState(true);
  const [savingCoupon, setSavingCoupon] = useState(false);

  // QR generator state
  const [qrUrl, setQrUrl] = useState(() =>
    typeof window !== 'undefined' ? window.location.origin : 'https://al-atawla.pages.dev'
  );
  const [qrDataUrl, setQrDataUrl] = useState('');

  useEffect(() => {
    const cleanUrl = qrUrl.trim();
    if (!cleanUrl) {
      setQrDataUrl('');
      return;
    }
    let alive = true;
    QRCode.toDataURL(cleanUrl, {
      width: 512,
      margin: 2,
      color: { dark: '#0A0A0A', light: '#FFFFFF' },
    })
      .then((url) => {
        if (alive) setQrDataUrl(url);
      })
      .catch(() => {
        if (alive) setQrDataUrl('');
      });
    return () => {
      alive = false;
    };
  }, [qrUrl]);

  const handleSaveCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = normalizeCouponCode(codeInput);
    const val = Math.max(1, Number.parseFloat(valueInput) || 0);
    const minOrder = Math.max(0, Number.parseFloat(minOrderInput) || 0);
    if (!code || val <= 0) return;

    setSavingCoupon(true);
    try {
      await onUpsertCoupon({
        code,
        type: couponType,
        value: couponType === 'percent' ? Math.min(100, val) : Math.min(50000, val),
        minOrder: Math.min(50000, minOrder),
        active: activeInput,
      });
      setCodeInput('');
      setValueInput('10');
      setMinOrderInput('0');
      setActiveInput(true);
      onShowToast(t.savedSuccess);
    } catch (err) {
      onShowError(err);
    } finally {
      setSavingCoupon(false);
    }
  };

  const handleDownloadQrPng = () => {
    if (!qrDataUrl) return;
    const a = document.createElement('a');
    a.href = qrDataUrl;
    a.download = `al-atawla-menu-qr.png`;
    a.click();
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {/* Coupons CRUD */}
      <section className="rounded-2xl border gold-border bg-[#121212] p-5 space-y-5">
        <div className="flex items-center gap-2.5 text-[#F2D675]">
          <Tag className="h-5 w-5" />
          <h2 className="text-base font-bold">{t.couponsSectionTitle}</h2>
        </div>

        <form onSubmit={(e) => void handleSaveCoupon(e)} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs text-[#F5F2EA]/75">
              <span>{t.couponCodeLabel}</span>
              <input
                type="text"
                dir="ltr"
                required
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                placeholder="WELCOME10"
                className="w-full rounded-xl border border-white/10 bg-[#181715] px-3 py-2.5 text-sm font-mono text-[#F5F2EA] focus:border-[#D4AF37]/60 focus:outline-none text-start"
              />
            </label>

            <label className="space-y-1 text-xs text-[#F5F2EA]/75">
              <span>{lang === 'ar' ? 'نوع الخصم' : 'Discount Type'}</span>
              <select
                value={couponType}
                onChange={(e) => setCouponType(e.target.value as CouponType)}
                className="w-full rounded-xl border border-white/10 bg-[#181715] px-3 py-2.5 text-sm text-[#F5F2EA] focus:border-[#D4AF37]/60 focus:outline-none"
              >
                <option value="percent">{t.couponTypePercent}</option>
                <option value="fixed">{t.couponTypeFixed}</option>
              </select>
            </label>

            <label className="space-y-1 text-xs text-[#F5F2EA]/75">
              <span>
                {t.couponValueLabel} ({couponType === 'percent' ? '%' : settings.currencyAr})
              </span>
              <input
                type="number"
                min={1}
                max={couponType === 'percent' ? 100 : 50000}
                step="any"
                required
                dir="ltr"
                value={valueInput}
                onChange={(e) => setValueInput(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-[#181715] px-3 py-2.5 text-sm text-[#F5F2EA] focus:border-[#D4AF37]/60 focus:outline-none tabular-nums text-start"
              />
            </label>

            <label className="space-y-1 text-xs text-[#F5F2EA]/75">
              <span>{t.couponMinOrderLabel}</span>
              <input
                type="number"
                min={0}
                max={50000}
                step="any"
                dir="ltr"
                value={minOrderInput}
                onChange={(e) => setMinOrderInput(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-[#181715] px-3 py-2.5 text-sm text-[#F5F2EA] focus:border-[#D4AF37]/60 focus:outline-none tabular-nums text-start"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2 text-xs text-[#F5F2EA]/85 cursor-pointer">
              <input
                type="checkbox"
                checked={activeInput}
                onChange={(e) => setActiveInput(e.target.checked)}
                className="accent-[#D4AF37] h-4 w-4"
              />
              <span>{t.activeLabel}</span>
            </label>

            <button
              type="submit"
              disabled={savingCoupon}
              className="rounded-xl gold-gradient-bg px-5 py-2.5 text-xs sm:text-sm font-bold text-[#0A0A0A] hover:brightness-105 disabled:opacity-60 cursor-pointer"
            >
              {savingCoupon ? '...' : t.saveCoupon}
            </button>
          </div>
        </form>

        <div className="border-t border-white/10 pt-4 space-y-2.5">
          {coupons.length === 0 ? (
            <p className="text-xs text-[#F5F2EA]/55 text-center py-4">{t.noCouponsYet}</p>
          ) : (
            coupons.map((coupon) => (
              <div
                key={coupon.code}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#181715] px-3.5 py-3"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-bold text-[#F2D675]" dir="ltr">
                      {coupon.code}
                    </span>
                    <span className="text-xs font-semibold text-emerald-300 tabular-nums">
                      {coupon.type === 'percent'
                        ? `-${coupon.value}%`
                        : `-${formatCurrency(coupon.value, lang, settings)}`}
                    </span>
                  </div>
                  {coupon.minOrder > 0 && (
                    <p className="text-[11px] text-[#F5F2EA]/55 tabular-nums">
                      {t.couponMinOrderLabel}: {formatCurrency(coupon.minOrder, lang, settings)}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await onUpsertCoupon({ ...coupon, active: !coupon.active });
                        onShowToast(t.savedSuccess);
                      } catch (err) {
                        onShowError(err);
                      }
                    }}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                      coupon.active
                        ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-300'
                        : 'border-white/15 bg-white/5 text-[#F5F2EA]/55'
                    }`}
                  >
                    {coupon.active ? t.activeLabel : t.pausedLabel}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await onDeleteCoupon(coupon.code);
                        onShowToast(t.savedSuccess);
                      } catch (err) {
                        onShowError(err);
                      }
                    }}
                    aria-label={t.delete}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-red-400/30 text-red-300 hover:bg-red-500/15 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Printable Branded QR Generator */}
      <section className="rounded-2xl border gold-border bg-[#121212] p-5 space-y-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5 text-[#F2D675]">
            <QrCode className="h-5 w-5" />
            <h2 className="text-base font-bold">{t.qrSectionTitle}</h2>
          </div>
          <p className="text-xs text-[#F5F2EA]/65 leading-relaxed">{t.qrSubtitle}</p>
        </div>

        <label className="block space-y-1.5 text-xs text-[#F5F2EA]/75">
          <span>{t.qrTargetUrl}</span>
          <input
            type="url"
            dir="ltr"
            value={qrUrl}
            onChange={(e) => setQrUrl(e.target.value)}
            placeholder="https://al-atawla.pages.dev"
            className="w-full rounded-xl border border-white/10 bg-[#181715] px-3.5 py-2.5 text-sm text-[#F5F2EA] focus:border-[#D4AF37]/60 focus:outline-none text-start"
          />
        </label>

        {qrDataUrl && (
          <div className="flex flex-col items-center gap-4 rounded-2xl border gold-border bg-[#0A0A0A] p-6 text-center">
            <p className="text-lg font-bold gold-gradient-text">
              {lang === 'ar' ? settings.nameAr : settings.nameEn}
            </p>
            <div className="rounded-xl border-2 border-[#D4AF37] bg-white p-3">
              <img src={qrDataUrl} alt="Menu QR Code" className="h-44 w-44" />
            </div>
            <p className="text-xs text-[#F2D675] font-semibold">
              {lang === 'ar' ? 'امسح الكود لتصفح المنيو والطلب' : 'Scan to browse menu & order'}
            </p>
            <p className="text-[11px] text-[#F5F2EA]/50 break-all" dir="ltr">
              {qrUrl}
            </p>
          </div>
        )}

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            disabled={!qrDataUrl}
            onClick={handleDownloadQrPng}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border gold-border bg-[#D4AF37]/15 px-4 py-2.5 text-xs sm:text-sm font-bold text-[#F2D675] hover:bg-[#D4AF37]/25 disabled:opacity-50 cursor-pointer min-h-[44px]"
          >
            <Download className="h-4 w-4" />
            <span>{t.downloadQrPng}</span>
          </button>
          <button
            type="button"
            disabled={!qrDataUrl}
            onClick={() => printQrCard(qrDataUrl, qrUrl, settings, lang)}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl gold-gradient-bg px-4 py-2.5 text-xs sm:text-sm font-bold text-[#0A0A0A] hover:brightness-105 disabled:opacity-50 cursor-pointer min-h-[44px]"
          >
            <Printer className="h-4 w-4" />
            <span>{t.printQrTent}</span>
          </button>
        </div>
      </section>
    </div>
  );
};
