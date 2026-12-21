import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  LogOut,
  MessageCircle,
  Pause,
  Play,
  QrCode,
  RefreshCw,
  RotateCcw,
  Send,
  Server,
  ShieldAlert,
  Square,
  Trash2,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type { Language, OrderRecord, RestaurantSettings } from '../types';
import {
  getWaServerUrl,
  setWaServerUrl,
  whatsappApi,
  type WaMessageLog,
  type WaRecipient,
  type WaStatusSnapshot,
} from '../lib/whatsappApi';

interface AdminWhatsAppTabProps {
  user: User;
  lang: Language;
  settings: RestaurantSettings;
  orders: OrderRecord[];
  currentDayOrders: OrderRecord[];
  onShowToast: (msg: string) => void;
  onShowError: (err: unknown) => void;
}

interface WaTemplatePreset {
  id: string;
  labelAr: string;
  labelEn: string;
  body: string;
}

const TEMPLATE_PRESETS: WaTemplatePreset[] = [
  {
    id: 'offer',
    labelAr: 'عرض خاص',
    labelEn: 'Special Offer',
    body: 'أهلاً {name} 🌟\nمن مطعم العتاولة! النهاردة عاملينلك خصم خاص على مشويات الفحم والأكل السوري 🔥\nاطلب دلوقتي واستمتع بأقوى طعم.',
  },
  {
    id: 'welcome',
    labelAr: 'ترحيب',
    labelEn: 'Welcome',
    body: 'أهلاً بك يا {name} في مطعم العتاولة ✨\nيسعدنا دائماً خدمتك بأجود المشويات على الفحم والأكل السوري الطازج.',
  },
  {
    id: 'confirmed',
    labelAr: 'تأكيد طلب',
    labelEn: 'Order Confirmed',
    body: 'أهلاً {name} ✅\nتم تأكيد طلبك رقم #{ref} بإجمالي {total} وجاري تجهيزه الآن في مطبخ العتاولة.',
  },
  {
    id: 'preparing',
    labelAr: 'جاري التحضير',
    labelEn: 'Preparing',
    body: 'أهلاً {name} 🔥\nطلبك رقم #{ref} بيتجهز على الفحم دلوقتي وساخن وطازج.',
  },
  {
    id: 'onway',
    labelAr: 'في الطريق',
    labelEn: 'On the Way',
    body: 'أهلاً {name} 🛵\nالمندوب خرج بالطلب رقم #{ref} وفي طريقه إليك الآن. بالهنا والشفا!',
  },
  {
    id: 'thanks',
    labelAr: 'شكر بعد التوصيل',
    labelEn: 'Thank You',
    body: 'شكراً لطلبك من مطعم العتاولة يا {name} 💛\nنتمنى الأكل يكون عجبك، ومستنيينك دايماً في طلبك القادم!',
  },
];

function normalizePhoneKey(raw: string): string {
  let digits = String(raw ?? '').replace(/[^\d]/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.startsWith('01') && digits.length === 11) {
    digits = `20${digits.slice(1)}`;
  } else if (digits.startsWith('1') && digits.length === 10) {
    digits = `20${digits}`;
  }
  return digits;
}

function dedupeRecipientsFromOrders(
  sourceOrders: OrderRecord[],
  currencyLabel: string
): WaRecipient[] {
  const seen = new Set<string>();
  const list: WaRecipient[] = [];
  for (const order of sourceOrders) {
    const key = normalizePhoneKey(order.customerPhone);
    if (!key || key.length < 10 || key.length > 15 || seen.has(key)) continue;
    seen.add(key);
    list.push({
      phone: key,
      name: order.customerName || undefined,
      ref: order.reference || undefined,
      total: `${order.total} ${currencyLabel}`,
    });
  }
  return list;
}

function parseCustomRecipients(raw: string): WaRecipient[] {
  const seen = new Set<string>();
  const list: WaRecipient[] = [];
  const lines = raw.split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const parts = trimmed.split(/[,،;\t]/);
    const phoneRaw = parts[0]?.trim() ?? '';
    const nameRaw = parts.slice(1).join(' ').trim();
    const key = normalizePhoneKey(phoneRaw);
    if (!key || key.length < 10 || key.length > 15 || seen.has(key)) continue;
    seen.add(key);
    list.push({ phone: key, name: nameRaw || undefined });
  }
  return list;
}

export const AdminWhatsAppTab: React.FC<AdminWhatsAppTabProps> = ({
  user,
  lang,
  settings,
  orders,
  currentDayOrders,
  onShowToast,
  onShowError,
}) => {
  const isAr = lang === 'ar';
  const currencyLabel = isAr ? settings.currencyAr : settings.currencyEn;

  const [status, setStatus] = useState<WaStatusSnapshot | null>(null);
  const [logs, setLogs] = useState<WaMessageLog[]>([]);
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [connBusy, setConnBusy] = useState(false);
  const [campaignBusy, setCampaignBusy] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [confirmClearLogs, setConfirmClearLogs] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [showServerConfig, setShowServerConfig] = useState(false);
  const [serverUrlInput, setServerUrlInput] = useState(() => getWaServerUrl());
  const [savedServerUrl, setSavedServerUrl] = useState(() => getWaServerUrl());

  // Bulk sender form
  const [recipientSource, setRecipientSource] = useState<'all_orders' | 'today_orders' | 'custom'>(
    'all_orders'
  );
  const [customNumbersText, setCustomNumbersText] = useState('');
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(TEMPLATE_PRESETS[0].id);
  const [messageTemplate, setMessageTemplate] = useState<string>(TEMPLATE_PRESETS[0].body);
  const [delayMs, setDelayMs] = useState<number>(3500);

  // Single quick send form
  const [singlePhone, setSinglePhone] = useState('');
  const [singleText, setSingleText] = useState('');
  const [singleBusy, setSingleBusy] = useState(false);

  // Log filter
  const [logFilter, setLogFilter] = useState<'all' | 'sent' | 'failed'>('all');

  const lastLogSigRef = useRef<string>('');

  const fetchLogs = useCallback(async () => {
    try {
      const res = await whatsappApi.getLogs(user, 150);
      if (Array.isArray(res?.logs)) {
        setLogs(res.logs);
      }
    } catch {
      // handled silently during background poll
    }
  }, [user]);

  const fetchStatus = useCallback(async () => {
    try {
      const next = await whatsappApi.getStatus(user);
      if (!next || typeof next !== 'object' || typeof next.logCount !== 'number') {
        throw new Error(
          isAr
            ? 'السيرفر لم يُرجِع بيانات خدمة الواتساب بشكل صحيح. تأكد من تشغيل سيرفر Node.js أو أضف رابط السيرفر.'
            : 'Invalid WhatsApp server response. Check your Node.js server URL.'
        );
      }
      setStatus(next);
      setApiError(null);

      const sig = `${next.logCount}:${next.failedCount ?? 0}:${next.campaign?.processed ?? 0}`;
      if (sig !== lastLogSigRef.current) {
        lastLogSigRef.current = sig;
        void fetchLogs();
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : isAr
          ? 'تعذر الاتصال بسيرفر الواتساب.'
          : 'Server unavailable.';
      setApiError(msg);
    } finally {
      setLoadingInitial(false);
    }
  }, [user, fetchLogs, isAr]);

  const handleSaveServerUrl = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const normalized = setWaServerUrl(serverUrlInput);
      setServerUrlInput(normalized);
      setSavedServerUrl(normalized);
      setApiError(null);
      setShowServerConfig(false);
      lastLogSigRef.current = '';
      void fetchStatus();
      void fetchLogs();
      onShowToast(
        normalized
          ? isAr
            ? 'تم حفظ رابط سيرفر الواتساب وجاري الاتصال...'
            : 'Server URL saved — connecting...'
          : isAr
          ? 'تم الرجوع للرابط الافتراضي'
          : 'Reset to default same-origin URL'
      );
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : isAr ? 'رابط غير صحيح' : 'Invalid URL');
    }
  };

  useEffect(() => {
    void fetchStatus();
    void fetchLogs();
  }, [fetchStatus, fetchLogs]);

  // Adaptive live polling while the tab is open
  useEffect(() => {
    const fast =
      status?.state === 'qr' ||
      status?.state === 'connecting' ||
      status?.campaign.status === 'running';
    const intervalMs = fast ? 1500 : 3000;
    const timer = window.setInterval(() => {
      void fetchStatus();
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [status?.state, status?.campaign.status, fetchStatus]);

  const allOrderRecipients = useMemo(
    () => dedupeRecipientsFromOrders(orders, currencyLabel),
    [orders, currencyLabel]
  );

  const todayOrderRecipients = useMemo(
    () => dedupeRecipientsFromOrders(currentDayOrders, currencyLabel),
    [currentDayOrders, currencyLabel]
  );

  const customRecipients = useMemo(
    () => parseCustomRecipients(customNumbersText),
    [customNumbersText]
  );

  const activeRecipients =
    recipientSource === 'all_orders'
      ? allOrderRecipients
      : recipientSource === 'today_orders'
      ? todayOrderRecipients
      : customRecipients;

  const filteredLogs = useMemo(
    () => (logFilter === 'all' ? logs : logs.filter((l) => l.status === logFilter)),
    [logs, logFilter]
  );

  const handleConnect = async (resetSession = false) => {
    setConnBusy(true);
    setConfirmReset(false);
    try {
      const next = await whatsappApi.connect(user, resetSession);
      setStatus(next);
      setApiError(null);
      onShowToast(
        resetSession
          ? isAr
            ? 'تم مسح الجلسة وجاري تجهيز كود QR جديد'
            : 'Session reset — generating new QR'
          : isAr
          ? 'جاري بدء اتصال واتساب...'
          : 'Starting WhatsApp connection...'
      );
    } catch (err) {
      onShowError(err);
      setApiError(err instanceof Error ? err.message : null);
    } finally {
      setConnBusy(false);
    }
  };

  const handleDisconnect = async (logout = false) => {
    setConnBusy(true);
    setConfirmLogout(false);
    try {
      const next = await whatsappApi.disconnect(user, logout);
      setStatus(next);
      onShowToast(
        logout
          ? isAr
            ? 'تم تسجيل الخروج ومسح الجلسة'
            : 'Logged out and cleared session'
          : isAr
          ? 'تم قطع الاتصال مؤقتاً'
          : 'Disconnected'
      );
    } catch (err) {
      onShowError(err);
    } finally {
      setConnBusy(false);
    }
  };

  const handleStartCampaign = async () => {
    if (activeRecipients.length === 0) {
      onShowError(new Error(isAr ? 'لا توجد أرقام صحيحة.' : 'No valid phone numbers.'));
      return;
    }
    if (!messageTemplate.trim()) {
      onShowError(new Error(isAr ? 'اكتب نص الرسالة أولاً.' : 'Write a message first.'));
      return;
    }
    setCampaignBusy(true);
    try {
      const preset = TEMPLATE_PRESETS.find((t) => t.id === selectedTemplateId);
      const { campaign } = await whatsappApi.startCampaign(user, {
        recipients: activeRecipients,
        messageTemplate: messageTemplate.trim(),
        templateName: preset ? (isAr ? preset.labelAr : preset.labelEn) : isAr ? 'مخصصة' : 'Custom',
        delayMs,
      });
      setStatus((prev) => (prev ? { ...prev, campaign } : prev));
      onShowToast(isAr ? 'بدأ الإرسال الجماعي' : 'Bulk campaign started');
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : isAr ? 'تعذر بدء الحملة' : 'Campaign failed');
    } finally {
      setCampaignBusy(false);
    }
  };

  const handleCampaignAction = async (action: 'pause' | 'resume' | 'cancel' | 'retry') => {
    setCampaignBusy(true);
    try {
      const res =
        action === 'pause'
          ? await whatsappApi.pauseCampaign(user)
          : action === 'resume'
          ? await whatsappApi.resumeCampaign(user)
          : action === 'cancel'
          ? await whatsappApi.cancelCampaign(user)
          : await whatsappApi.retryFailed(user, delayMs);

      setStatus((prev) => (prev ? { ...prev, campaign: res.campaign } : prev));
      void fetchLogs();

      if (action === 'retry') {
        onShowToast(isAr ? 'جاري إعادة إرسال الرسائل الفاشلة' : 'Retrying failed messages');
      } else if (action === 'cancel') {
        onShowToast(isAr ? 'تم إلغاء الحملة' : 'Campaign cancelled');
      }
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : isAr ? 'تعذر تنفيذ الأمر' : 'Action failed');
    } finally {
      setCampaignBusy(false);
    }
  };

  const handleQuickSingleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!singlePhone.trim() || !singleText.trim() || singleBusy) return;
    setSingleBusy(true);
    try {
      const res = await whatsappApi.sendSingle(user, {
        phone: singlePhone.trim(),
        text: singleText.trim(),
        source: 'single',
      });
      onShowToast(res.message);
      setSingleText('');
      void fetchLogs();
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : isAr ? 'فشل الإرسال' : 'Send failed');
      void fetchLogs();
    } finally {
      setSingleBusy(false);
    }
  };

  const handleClearLogs = async () => {
    setConfirmClearLogs(false);
    try {
      await whatsappApi.clearLogs(user);
      setLogs([]);
      void fetchStatus();
      onShowToast(isAr ? 'تم مسح سجل الرسائل' : 'Logs cleared');
    } catch (err) {
      onShowError(err);
    }
  };

  const state = status?.state ?? 'disconnected';
  const campaign = status?.campaign;
  const progressPct =
    campaign && campaign.total > 0
      ? Math.min(100, Math.round((campaign.processed / campaign.total) * 100))
      : 0;

  const badgeMeta = (() => {
    if (state === 'connected') {
      return {
        label: isAr ? 'متصل وجاهز' : 'Connected',
        cls: 'border-emerald-400/45 bg-emerald-500/15 text-emerald-300',
        icon: <Wifi className="h-3.5 w-3.5" />,
      };
    }
    if (state === 'qr') {
      return {
        label: isAr ? 'في انتظار مسح QR' : 'Waiting for QR',
        cls: 'border-[#D4AF37]/50 bg-[#D4AF37]/15 text-[#F2D675]',
        icon: <QrCode className="h-3.5 w-3.5" />,
      };
    }
    if (state === 'connecting') {
      return {
        label: isAr ? 'جاري الاتصال...' : 'Connecting...',
        cls: 'border-sky-400/45 bg-sky-500/15 text-sky-300',
        icon: <Loader2 className="h-3.5 w-3.5 animate-spin" />,
      };
    }
    if (state === 'stopped_error') {
      return {
        label: isAr ? 'متوقف بسبب خطأ' : 'Stopped (Error)',
        cls: 'border-red-400/50 bg-red-500/15 text-red-300',
        icon: <ShieldAlert className="h-3.5 w-3.5" />,
      };
    }
    return {
      label: isAr ? 'غير متصل' : 'Disconnected',
      cls: 'border-white/15 bg-white/5 text-[#F5F2EA]/70',
      icon: <WifiOff className="h-3.5 w-3.5" />,
    };
  })();

  if (loadingInitial) {
    return (
      <div className="rounded-2xl border border-white/10 bg-[#121212] p-8 flex items-center justify-center gap-2 text-sm text-[#F2D675]">
        <Loader2 className="h-4 w-4 animate-spin" />
        <span>{isAr ? 'جاري تحميل حالة واتساب...' : 'Loading WhatsApp status...'}</span>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Server connection error & optional remote Node.js URL setup */}
      {(apiError || showServerConfig) && (
        <div className="rounded-2xl border border-amber-400/45 bg-amber-500/10 p-4 sm:p-5 space-y-3.5 text-xs sm:text-sm text-amber-100 leading-relaxed">
          {apiError && (
            <div className="flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 text-amber-300 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-bold text-amber-200">
                  {isAr ? 'تعذر التواصل مع خدمة الواتساب التلقائي' : 'Automated WhatsApp API unreachable'}
                </p>
                <p className="text-amber-100/90">{apiError}</p>
              </div>
            </div>
          )}

          <form
            onSubmit={handleSaveServerUrl}
            className="rounded-xl border border-white/10 bg-[#121212]/90 p-3.5 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <label className="inline-flex items-center gap-1.5 text-xs font-bold text-[#F2D675]">
                <Server className="h-3.5 w-3.5" />
                <span>
                  {isAr
                    ? 'رابط سيرفر الواتساب (اختياري — للاستضافة الثابتة)'
                    : 'WhatsApp Node Server URL (optional)'}
                </span>
              </label>
              {savedServerUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setWaServerUrl('');
                    setServerUrlInput('');
                    setSavedServerUrl('');
                    setApiError(null);
                    lastLogSigRef.current = '';
                    void fetchStatus();
                  }}
                  className="text-[11px] text-amber-200/80 hover:text-amber-100 underline cursor-pointer"
                >
                  {isAr ? 'الرجوع للافتراضي' : 'Reset'}
                </button>
              )}
            </div>
            <p className="text-[11px] text-[#F5F2EA]/65">
              {isAr
                ? 'لو فاتح الموقع من استضافة ثابتة زي Cloudflare Pages، شغّل ملف السيرفر (server.ts) على جهازك أو VPS وحط رابط السيرفر هنا. ولو فاتح من نفس السيرفر سيبه فاضي.'
                : 'If opening from static hosting (like Cloudflare Pages), run server.ts on your PC or VPS and paste its URL here. Leave blank for same-origin.'}
            </p>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="url"
                dir="ltr"
                value={serverUrlInput}
                onChange={(e) => setServerUrlInput(e.target.value)}
                placeholder="https://your-node-server.example.com"
                className="flex-1 rounded-xl border border-white/15 bg-[#181715] px-3 py-2 text-xs sm:text-sm text-[#F5F2EA] text-start placeholder:text-[#F5F2EA]/35 focus:border-[#D4AF37]/60 focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-xl gold-gradient-bg px-4 py-2 text-xs font-bold text-[#0A0A0A] cursor-pointer shrink-0 min-h-[38px]"
              >
                {isAr ? 'حفظ واتصال' : 'Save & Connect'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 1. Connection & QR Pairing Card */}
      <section className="rounded-2xl border gold-border bg-[#121212] p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <MessageCircle className="h-5 w-5 text-[#F2D675]" />
              <h2 className="text-base sm:text-lg font-bold text-[#F2D675]">
                {isAr ? 'ربط واتساب التلقائي (Baileys)' : 'Automated WhatsApp (Baileys)'}
              </h2>
              <span
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold ${badgeMeta.cls}`}
              >
                {badgeMeta.icon}
                <span>{badgeMeta.label}</span>
              </span>
            </div>
            <p className="text-xs text-[#F5F2EA]/65 leading-relaxed">
              {isAr
                ? 'اربط رقم المطعم عبر QR ليتم حفظ الجلسة وإعادة الاتصال تلقائياً بعد كل تشغيل للسيرفر، مع حماية من حلقات إعادة الاتصال.'
                : 'Pair the restaurant number via QR to persist the session and auto-reconnect on server restart with loop protection.'}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowServerConfig((prev) => !prev)}
              title={isAr ? 'إعداد رابط السيرفر' : 'Server URL'}
              aria-label={isAr ? 'إعداد رابط السيرفر' : 'Server URL'}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs cursor-pointer min-h-[38px] ${
                savedServerUrl || showServerConfig
                  ? 'border-[#D4AF37]/50 bg-[#D4AF37]/10 text-[#F2D675]'
                  : 'border-white/15 bg-[#181715] text-[#F5F2EA]/75 hover:border-[#D4AF37]/45 hover:text-[#F2D675]'
              }`}
            >
              <Server className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{isAr ? 'السيرفر' : 'Server'}</span>
            </button>
            <button
              type="button"
              onClick={() => void fetchStatus()}
              title={isAr ? 'تحديث الحالة' : 'Refresh'}
              aria-label={isAr ? 'تحديث الحالة' : 'Refresh'}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#181715] px-3 py-2 text-xs text-[#F5F2EA]/80 hover:border-[#D4AF37]/45 hover:text-[#F2D675] cursor-pointer min-h-[38px]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{isAr ? 'تحديث' : 'Refresh'}</span>
            </button>
          </div>
        </div>

        {/* Status Info Row */}
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-white/10 bg-[#181715] p-3.5 space-y-1">
            <p className="text-[11px] text-[#F5F2EA]/55">
              {isAr ? 'رقم السيستم المحفوظ' : 'Saved System Number'}
            </p>
            <p className="text-sm font-bold text-[#F2D675] tabular-nums" dir="ltr">
              {status?.systemPhone ? `+${status.systemPhone}` : isAr ? 'غير محفوظ بعد' : 'Not paired yet'}
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#181715] p-3.5 space-y-1">
            <p className="text-[11px] text-[#F5F2EA]/55">
              {isAr ? 'حماية إعادة الاتصال' : 'Reconnect Loop Guard'}
            </p>
            <p className="text-sm font-bold text-[#F5F2EA] tabular-nums">
              {status?.reconnectAttempts ?? 0} / {status?.maxReconnectAttempts ?? 4}{' '}
              <span className="text-xs font-normal text-[#F5F2EA]/60">
                {isAr ? 'محاولات' : 'attempts'}
              </span>
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#181715] p-3.5 space-y-1">
            <p className="text-[11px] text-[#F5F2EA]/55">
              {isAr ? 'حالة الجلسة المحفوظة' : 'Saved Session'}
            </p>
            <p className="text-sm font-bold text-[#F5F2EA]">
              {status?.hasSavedSession
                ? isAr
                  ? 'محفوظة (اتصال تلقائي عند التشغيل)'
                  : 'Saved (Auto-reconnect enabled)'
                : isAr
                ? 'لا توجد جلسة محفوظة'
                : 'No saved session'}
            </p>
          </div>
        </div>

        {/* Clear Arabic Error / Backoff Message */}
        {status?.errorMessageAr && (
          <div
            role="alert"
            className={`rounded-xl border p-4 text-xs sm:text-sm leading-relaxed flex items-start gap-3 ${
              state === 'stopped_error'
                ? 'border-red-400/45 bg-red-500/12 text-red-100'
                : 'border-sky-400/40 bg-sky-500/10 text-sky-100'
            }`}
          >
            {state === 'stopped_error' ? (
              <ShieldAlert className="h-5 w-5 text-red-300 shrink-0 mt-0.5" />
            ) : (
              <Clock className="h-5 w-5 text-sky-300 shrink-0 mt-0.5" />
            )}
            <div className="space-y-1">
              <p className="font-bold">{status.errorMessageAr}</p>
              {status.errorReason === 'connectionReplaced' && (
                <p className="text-[11px] text-red-200/80">
                  {isAr
                    ? 'أغلق واتساب ويب المفتوح في المتصفح الآخر أولاً ثم اضغط «إعادة الاتصال».'
                    : 'Close the other WhatsApp Web browser tab first, then reconnect.'}
                </p>
              )}
              {status.errorReason === 'certificateExpired' && (
                <p className="text-[11px] text-red-200/80">
                  {isAr
                    ? 'اضبط التاريخ والوقت التلقائي (Windows / السيرفر) ثم أعد المحاولة.'
                    : 'Fix system date/time synchronization and try again.'}
                </p>
              )}
            </div>
          </div>
        )}

        {/* Scannable QR Code */}
        {state === 'qr' && status?.qrDataUrl && (
          <div className="flex flex-col items-center justify-center rounded-2xl border gold-border-strong bg-[#0A0A0A] p-6 space-y-3">
            <div className="rounded-2xl bg-white p-3 shadow-xl">
              <img
                src={status.qrDataUrl}
                alt="WhatsApp QR Code"
                className="h-56 w-56 sm:h-64 sm:w-64 object-contain"
              />
            </div>
            <p className="text-sm font-bold text-[#F2D675] text-center">
              {isAr ? 'امسح الكود من تطبيق واتساب على موبايل المطعم' : 'Scan from WhatsApp on your phone'}
            </p>
            <p className="text-xs text-[#F5F2EA]/65 text-center max-w-sm">
              {isAr
                ? 'واتساب → الأجهزة المرتبطة → ربط جهاز → وجّه الكاميرا على الكود'
                : 'WhatsApp → Linked Devices → Link a Device → Point camera here'}
            </p>
          </div>
        )}

        {/* Connection Action Buttons */}
        <div className="flex flex-wrap items-center gap-2.5">
          {state !== 'connected' && (
            <button
              type="button"
              disabled={connBusy}
              onClick={() => void handleConnect(false)}
              className="inline-flex items-center gap-2 rounded-xl gold-gradient-bg px-4 py-2.5 text-xs sm:text-sm font-bold text-[#0A0A0A] hover:brightness-105 disabled:opacity-60 cursor-pointer min-h-[42px]"
            >
              {connBusy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <QrCode className="h-4 w-4" />
              )}
              <span>
                {state === 'qr'
                  ? isAr
                    ? 'تجديد كود QR'
                    : 'Refresh QR'
                  : status?.hasSavedSession
                  ? isAr
                    ? 'إعادة الاتصال'
                    : 'Reconnect'
                  : isAr
                  ? 'ربط / عرض QR'
                  : 'Connect / Show QR'}
              </span>
            </button>
          )}

          {state === 'connected' && (
            <button
              type="button"
              disabled={connBusy}
              onClick={() => void handleDisconnect(false)}
              className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-[#181715] px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#F5F2EA] hover:border-[#D4AF37]/45 disabled:opacity-60 cursor-pointer min-h-[42px]"
            >
              <WifiOff className="h-4 w-4" />
              <span>{isAr ? 'قطع الاتصال مؤقتاً' : 'Disconnect'}</span>
            </button>
          )}

          {!confirmReset ? (
            <button
              type="button"
              disabled={connBusy}
              onClick={() => {
                setConfirmLogout(false);
                setConfirmReset(true);
              }}
              className="inline-flex items-center gap-2 rounded-xl border border-amber-400/35 bg-amber-500/10 px-4 py-2.5 text-xs sm:text-sm font-semibold text-amber-200 hover:bg-amber-500/20 disabled:opacity-60 cursor-pointer min-h-[42px]"
            >
              <RotateCcw className="h-4 w-4" />
              <span>{isAr ? 'مسح الجلسة وإعادة الربط' : 'Reset Session & Re-pair'}</span>
            </button>
          ) : (
            <div className="inline-flex flex-wrap items-center gap-2 rounded-xl border border-amber-400/45 bg-amber-500/10 px-3 py-1.5">
              <span className="text-xs text-amber-100">
                {isAr ? 'مسح الجلسة الحالية؟' : 'Reset current session?'}
              </span>
              <button
                type="button"
                disabled={connBusy}
                onClick={() => void handleConnect(true)}
                className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-[#0A0A0A] cursor-pointer"
              >
                {isAr ? 'تأكيد' : 'Confirm'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="rounded-lg border border-white/15 px-2.5 py-1.5 text-xs text-[#F5F2EA]/80 cursor-pointer"
              >
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
            </div>
          )}

          {status?.hasSavedSession &&
            (!confirmLogout ? (
              <button
                type="button"
                disabled={connBusy}
                onClick={() => {
                  setConfirmReset(false);
                  setConfirmLogout(true);
                }}
                className="inline-flex items-center gap-2 rounded-xl border border-red-400/35 bg-red-500/10 px-4 py-2.5 text-xs sm:text-sm font-semibold text-red-300 hover:bg-red-500/20 disabled:opacity-60 cursor-pointer min-h-[42px]"
              >
                <LogOut className="h-4 w-4" />
                <span>{isAr ? 'تسجيل الخروج' : 'Logout'}</span>
              </button>
            ) : (
              <div className="inline-flex flex-wrap items-center gap-2 rounded-xl border border-red-400/45 bg-red-500/10 px-3 py-1.5">
                <span className="text-xs text-red-100">
                  {isAr ? 'تأكيد تسجيل الخروج؟' : 'Confirm logout?'}
                </span>
                <button
                  type="button"
                  disabled={connBusy}
                  onClick={() => void handleDisconnect(true)}
                  className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                >
                  {isAr ? 'خروج' : 'Logout'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmLogout(false)}
                  className="rounded-lg border border-white/15 px-2.5 py-1.5 text-xs text-[#F5F2EA]/80 cursor-pointer"
                >
                  {isAr ? 'إلغاء' : 'Cancel'}
                </button>
              </div>
            ))}
        </div>
      </section>

      {/* 2. Bulk Campaign Sender + Progress Bar */}
      <section className="rounded-2xl border border-white/10 bg-[#121212] p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-[#F2D675]" />
            <h3 className="text-base font-bold text-[#F2D675]">
              {isAr ? 'الإرسال الجماعي بقوالب جاهزة' : 'Bulk Messaging with Templates'}
            </h3>
          </div>
          <span className="text-xs text-[#F5F2EA]/65 tabular-nums">
            {isAr ? 'عدد الأرقام المستهدفة:' : 'Target numbers:'}{' '}
            <strong className="text-[#F2D675]">{activeRecipients.length}</strong>
          </span>
        </div>

        {/* Live Progress Bar */}
        {campaign && campaign.status !== 'idle' && (
          <div className="rounded-xl border gold-border bg-[#181715] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 font-bold text-[#F2D675]">
                {campaign.status === 'running' && <Loader2 className="h-4 w-4 animate-spin" />}
                {campaign.status === 'completed' && (
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                )}
                <span>
                  {campaign.status === 'running'
                    ? isAr
                      ? 'جاري الإرسال...'
                      : 'Sending...'
                    : campaign.status === 'paused'
                    ? isAr
                      ? 'الحملة متوقفة مؤقتاً'
                      : 'Campaign paused'
                    : campaign.status === 'completed'
                    ? isAr
                      ? 'اكتملت الحملة'
                      : 'Campaign completed'
                    : isAr
                    ? 'تم إلغاء الحملة'
                    : 'Campaign cancelled'}
                </span>
                <span className="text-[#F5F2EA]/60 font-normal">({campaign.templateName})</span>
              </div>
              <span className="font-mono font-bold text-[#F2D675] tabular-nums">
                {campaign.processed} / {campaign.total} ({progressPct}%)
              </span>
            </div>

            <div className="h-3 w-full overflow-hidden rounded-full bg-black/50 border border-white/10">
              <div
                className="h-full gold-gradient-bg transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-3 tabular-nums">
                <span className="text-emerald-300 font-semibold">
                  {isAr ? 'تم الإرسال:' : 'Sent:'} {campaign.sent}
                </span>
                <span className="text-red-300 font-semibold">
                  {isAr ? 'فشل:' : 'Failed:'} {campaign.failed}
                </span>
                {campaign.currentPhone && campaign.status === 'running' && (
                  <span className="text-[#F5F2EA]/70" dir="ltr">
                    {campaign.currentPhone}
                    {campaign.currentName ? ` (${campaign.currentName})` : ''}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                {campaign.status === 'running' && (
                  <button
                    type="button"
                    disabled={campaignBusy}
                    onClick={() => void handleCampaignAction('pause')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/15 px-3 py-1.5 text-xs font-bold text-amber-200 cursor-pointer"
                  >
                    <Pause className="h-3.5 w-3.5" />
                    <span>{isAr ? 'إيقاف مؤقت' : 'Pause'}</span>
                  </button>
                )}
                {campaign.status === 'paused' && (
                  <button
                    type="button"
                    disabled={campaignBusy}
                    onClick={() => void handleCampaignAction('resume')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-200 cursor-pointer"
                  >
                    <Play className="h-3.5 w-3.5" />
                    <span>{isAr ? 'استئناف' : 'Resume'}</span>
                  </button>
                )}
                {(campaign.status === 'running' || campaign.status === 'paused') && (
                  <button
                    type="button"
                    disabled={campaignBusy}
                    onClick={() => void handleCampaignAction('cancel')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-400/40 bg-red-500/15 px-3 py-1.5 text-xs font-bold text-red-200 cursor-pointer"
                  >
                    <Square className="h-3.5 w-3.5" />
                    <span>{isAr ? 'إلغاء' : 'Cancel'}</span>
                  </button>
                )}
              </div>
            </div>

            {campaign.lastError && (
              <p className="text-[11px] text-amber-200/85">{campaign.lastError}</p>
            )}
          </div>
        )}

        {/* Recipient Sources */}
        <div className="space-y-2.5">
          <p className="text-xs font-semibold text-[#F5F2EA]/80">
            {isAr ? 'اختر المستلمين' : 'Select Recipients'}
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setRecipientSource('all_orders')}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer min-h-[38px] ${
                recipientSource === 'all_orders'
                  ? 'gold-gradient-bg text-[#0A0A0A] font-bold'
                  : 'border border-white/10 bg-[#181715] text-[#F5F2EA]/80 hover:text-[#F2D675]'
              }`}
            >
              {isAr ? 'كل عملاء الطلبات' : 'All Order Customers'} ({allOrderRecipients.length})
            </button>
            <button
              type="button"
              onClick={() => setRecipientSource('today_orders')}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer min-h-[38px] ${
                recipientSource === 'today_orders'
                  ? 'gold-gradient-bg text-[#0A0A0A] font-bold'
                  : 'border border-white/10 bg-[#181715] text-[#F5F2EA]/80 hover:text-[#F2D675]'
              }`}
            >
              {isAr ? 'عملاء اليوم الحالي' : "Today's Customers"} ({todayOrderRecipients.length})
            </button>
            <button
              type="button"
              onClick={() => setRecipientSource('custom')}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer min-h-[38px] ${
                recipientSource === 'custom'
                  ? 'gold-gradient-bg text-[#0A0A0A] font-bold'
                  : 'border border-white/10 bg-[#181715] text-[#F5F2EA]/80 hover:text-[#F2D675]'
              }`}
            >
              {isAr ? 'لصق أرقام مخصصة' : 'Paste Custom Numbers'} ({customRecipients.length})
            </button>
          </div>

          {recipientSource === 'custom' && (
            <textarea
              rows={4}
              value={customNumbersText}
              onChange={(e) => setCustomNumbersText(e.target.value)}
              placeholder={
                isAr
                  ? 'رقم في كل سطر (مثال):\n01012345678,أحمد\n01198765432,محمد'
                  : 'One number per line:\n01012345678,Ahmed\n01198765432,Mohamed'
              }
              dir="ltr"
              className="w-full rounded-xl border border-white/10 bg-[#181715] px-3.5 py-2.5 text-xs sm:text-sm text-[#F5F2EA] text-start placeholder:text-[#F5F2EA]/35 focus:border-[#D4AF37]/60 focus:outline-none"
            />
          )}
        </div>

        {/* Ready-Made Templates */}
        <div className="space-y-2.5">
          <p className="text-xs font-semibold text-[#F5F2EA]/80">
            {isAr ? 'قوالب جاهزة' : 'Ready Templates'}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {TEMPLATE_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setSelectedTemplateId(preset.id);
                  setMessageTemplate(preset.body);
                }}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                  selectedTemplateId === preset.id
                    ? 'border-[#D4AF37]/60 bg-[#D4AF37]/15 text-[#F2D675]'
                    : 'border-white/10 bg-[#181715] text-[#F5F2EA]/75 hover:text-[#F2D675]'
                }`}
              >
                {isAr ? preset.labelAr : preset.labelEn}
              </button>
            ))}
          </div>

          <textarea
            rows={4}
            maxLength={2000}
            value={messageTemplate}
            onChange={(e) => setMessageTemplate(e.target.value)}
            className="w-full rounded-xl border border-white/10 bg-[#181715] px-3.5 py-3 text-sm text-[#F5F2EA] leading-relaxed focus:border-[#D4AF37]/60 focus:outline-none"
          />
          <p className="text-[11px] text-[#F5F2EA]/50">
            {isAr
              ? 'المتغيرات المتاحة: {name} اسم العميل · {ref} رقم الطلب · {total} الإجمالي'
              : 'Variables: {name} customer name · {ref} order ref · {total} total'}
          </p>
        </div>

        {/* Delay & Start Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <label className="inline-flex items-center gap-2 text-xs text-[#F5F2EA]/75">
            <span>{isAr ? 'الفاصل الزمني بين الرسائل:' : 'Delay between messages:'}</span>
            <select
              value={delayMs}
              onChange={(e) => setDelayMs(Number(e.target.value))}
              className="rounded-lg border border-white/15 bg-[#181715] px-2.5 py-1.5 text-xs text-[#F5F2EA]"
            >
              <option value={2500}>{isAr ? '2.5 ثانية' : '2.5s'}</option>
              <option value={3500}>{isAr ? '3.5 ثانية (موصى به)' : '3.5s (Recommended)'}</option>
              <option value={5000}>{isAr ? '5 ثوانٍ (أمان أعلى)' : '5s (Safer)'}</option>
              <option value={8000}>{isAr ? '8 ثوانٍ' : '8s'}</option>
            </select>
          </label>

          <button
            type="button"
            disabled={
              campaignBusy ||
              state !== 'connected' ||
              activeRecipients.length === 0 ||
              campaign?.status === 'running'
            }
            onClick={() => void handleStartCampaign()}
            className="inline-flex items-center gap-2 rounded-xl gold-gradient-bg px-5 py-2.5 text-sm font-bold text-[#0A0A0A] disabled:opacity-45 cursor-pointer min-h-[44px]"
          >
            <Send className="h-4 w-4" />
            <span>
              {isAr
                ? `بدء الإرسال (${activeRecipients.length})`
                : `Start Sending (${activeRecipients.length})`}
            </span>
          </button>
        </div>
      </section>

      {/* 3. Quick Single Test Send */}
      <form
        onSubmit={(e) => void handleQuickSingleSend(e)}
        className="rounded-2xl border border-white/10 bg-[#121212] p-5 space-y-3"
      >
        <h3 className="text-sm font-bold text-[#F2D675]">
          {isAr ? 'إرسال رسالة فردية سريعة (اختبار)' : 'Quick Single Message (Test)'}
        </h3>
        <div className="grid gap-3 sm:grid-cols-3">
          <input
            type="text"
            dir="ltr"
            required
            value={singlePhone}
            onChange={(e) => setSinglePhone(e.target.value)}
            placeholder="01012345678"
            className="rounded-xl border border-white/10 bg-[#181715] px-3.5 py-2.5 text-sm text-[#F5F2EA] text-start placeholder:text-[#F5F2EA]/35"
          />
          <input
            type="text"
            required
            maxLength={2000}
            value={singleText}
            onChange={(e) => setSingleText(e.target.value)}
            placeholder={isAr ? 'نص الرسالة...' : 'Message text...'}
            className="rounded-xl border border-white/10 bg-[#181715] px-3.5 py-2.5 text-sm text-[#F5F2EA] placeholder:text-[#F5F2EA]/35 sm:col-span-2"
          />
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={singleBusy || state !== 'connected'}
            className="inline-flex items-center gap-1.5 rounded-xl border gold-border bg-[#D4AF37]/15 px-4 py-2 text-xs font-bold text-[#F2D675] hover:bg-[#D4AF37]/25 disabled:opacity-45 cursor-pointer"
          >
            {singleBusy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Send className="h-3.5 w-3.5" />
            )}
            <span>{isAr ? 'إرسال الآن' : 'Send Now'}</span>
          </button>
        </div>
      </form>

      {/* 4. Full Message Log & Retry Failed */}
      <section className="rounded-2xl border border-white/10 bg-[#121212] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-bold text-[#F2D675]">
              {isAr ? 'سجل الرسائل الكامل' : 'Message Log'}
            </h3>
            <span className="text-xs text-[#F5F2EA]/55 tabular-nums">({logs.length})</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(status?.failedCount ?? 0) > 0 && (
              <button
                type="button"
                disabled={campaignBusy || state !== 'connected' || campaign?.status === 'running'}
                onClick={() => void handleCampaignAction('retry')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/45 bg-amber-500/15 px-3.5 py-2 text-xs font-bold text-amber-200 hover:bg-amber-500/25 disabled:opacity-45 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>
                  {isAr
                    ? `إعادة إرسال الفاشلة (${status?.failedCount ?? 0})`
                    : `Retry Failed (${status?.failedCount ?? 0})`}
                </span>
              </button>
            )}

            {logs.length > 0 &&
              (!confirmClearLogs ? (
                <button
                  type="button"
                  onClick={() => setConfirmClearLogs(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-red-400/30 px-3 py-2 text-xs text-red-300 hover:bg-red-500/10 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{isAr ? 'مسح السجل' : 'Clear Log'}</span>
                </button>
              ) : (
                <div className="inline-flex items-center gap-1.5 rounded-xl border border-red-400/40 bg-red-500/10 px-2.5 py-1">
                  <button
                    type="button"
                    onClick={() => void handleClearLogs()}
                    className="rounded-md bg-red-600 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                  >
                    {isAr ? 'تأكيد المسح' : 'Confirm'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearLogs(false)}
                    className="px-2 py-1 text-[11px] text-[#F5F2EA]/75 cursor-pointer"
                  >
                    {isAr ? 'إلغاء' : 'Cancel'}
                  </button>
                </div>
              ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'all', label: isAr ? 'الكل' : 'All' },
              { id: 'sent', label: isAr ? 'مرسل' : 'Sent' },
              { id: 'failed', label: isAr ? 'فاشل' : 'Failed' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setLogFilter(f.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${
                logFilter === f.id
                  ? 'gold-gradient-bg text-[#0A0A0A] font-bold'
                  : 'border border-white/10 bg-[#181715] text-[#F5F2EA]/75 hover:text-[#F2D675]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {filteredLogs.length === 0 ? (
          <div className="rounded-xl border border-white/10 bg-[#181715] p-6 text-center text-xs text-[#F5F2EA]/55">
            {isAr ? 'لا توجد رسائل في السجل حتى الآن.' : 'No messages logged yet.'}
          </div>
        ) : (
          <div className="max-h-[420px] overflow-y-auto divide-y divide-white/[0.06] rounded-xl border border-white/10 bg-[#181715]">
            {filteredLogs.map((entry) => (
              <div key={entry.id} className="p-3.5 space-y-1.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${
                        entry.status === 'sent'
                          ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                          : 'border-red-400/40 bg-red-500/15 text-red-300'
                      }`}
                    >
                      {entry.status === 'sent'
                        ? isAr
                          ? 'مرسل'
                          : 'Sent'
                        : isAr
                        ? 'فاشل'
                        : 'Failed'}
                    </span>
                    <span className="font-mono font-semibold text-[#F2D675]" dir="ltr">
                      +{entry.phone}
                    </span>
                    {entry.name && <span className="text-[#F5F2EA]/80">{entry.name}</span>}
                    {entry.templateName && (
                      <span className="text-[10px] text-[#F5F2EA]/45">({entry.templateName})</span>
                    )}
                  </div>
                  <span className="text-[10px] text-[#F5F2EA]/45 tabular-nums">
                    {new Date(entry.timestamp).toLocaleString(isAr ? 'ar-EG' : 'en-GB')}
                  </span>
                </div>
                <p className="text-[#F5F2EA]/75 line-clamp-2 whitespace-pre-line">{entry.text}</p>
                {entry.error && <p className="text-[11px] text-red-300/90">{entry.error}</p>}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
