import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Bell,
  CalendarDays,
  CalendarPlus,
  Database,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  History,
  ImagePlus,
  LayoutDashboard,
  LogOut,
  MessageCircle,
  Package,
  Plus,
  Printer,
  RotateCcw,
  Settings,
  ShoppingBag,
  Tags,
  Trash2,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  CashierRecord,
  Category,
  Coupon,
  DayShift,
  DeliveryZone,
  ItemAddon,
  ItemBadge,
  ItemVariant,
  Language,
  MenuItem,
  OrderRecord,
  OrderStatus,
  RestaurantSettings,
  StaffRole,
} from '../types';
import { formatCurrency, strings } from '../lib/i18n';
import { IMG_GRILLS } from '../data/seedMenu';
import { compressImageFile, type CreateDayShiftInput } from '../lib/firebaseDb';
import { isQuotaExceededError, LIMITS } from '../lib/firebase';
import { storage } from '../lib/storage';
import { playNewOrderChime } from '../lib/soundAlert';
import { printDailyReport, printOrderReceipt } from '../lib/printReceipt';
import { exportOrdersCsv } from '../lib/exportReports';
import { BrandLogo } from './BrandLogo';
import { AdminToolsTab } from './AdminToolsTab';
import { AdminWhatsAppTab } from './AdminWhatsAppTab';
import { whatsappApi } from '../lib/whatsappApi';

interface AdminDashboardProps {
  lang: Language;
  authReady: boolean;
  user: User | null;
  staffRole: StaffRole | null;
  isDbEmpty: boolean;
  categories: Category[];
  items: MenuItem[];
  orders: OrderRecord[];
  dayShifts: DayShift[];
  coupons: Coupon[];
  cashiers: CashierRecord[];
  settings: RestaurantSettings;
  onGoogleLogin: () => Promise<void>;
  onEmailPasswordLogin: (email: string, password: string) => Promise<void>;
  onLogout: () => Promise<void>;
  onExit: () => void;
  onToggleLang: () => void;
  onSeedDatabase: () => Promise<void>;
  onUpsertCategory: (cat: Category) => Promise<void>;
  onDeleteCategory: (catId: string) => Promise<void>;
  onReorderCategories: (cats: Category[]) => Promise<void>;
  onUpsertItem: (item: MenuItem) => Promise<void>;
  onDeleteItem: (itemId: string) => Promise<void>;
  onToggleItemAvailable: (item: MenuItem, available: boolean) => Promise<void>;
  onSwapItemOrder: (a: MenuItem, b: MenuItem) => Promise<void>;
  onUpdateOrderStatus: (orderId: string, reference: string, status: OrderStatus) => Promise<void>;
  onDeleteOrder: (orderId: string, reference: string) => Promise<void>;
  onStartNewDay: (input: CreateDayShiftInput) => Promise<void>;
  onDeleteDayShift: (shiftId: string, ordersInShift: OrderRecord[]) => Promise<void>;
  onUpsertCoupon: (coupon: Coupon) => Promise<void>;
  onDeleteCoupon: (code: string) => Promise<void>;
  onUpsertCashier: (
    email: string,
    name: string,
    active: boolean,
    isExisting: boolean
  ) => Promise<void>;
  onDeleteCashier: (email: string) => Promise<void>;
  onSaveSettings: (settings: RestaurantSettings) => Promise<void>;
  onResetDefaults: () => Promise<void>;
}

type AdminTab = 'overview' | 'orders' | 'items' | 'categories' | 'whatsapp' | 'tools' | 'settings';

const ADDON_PRESETS: Array<{ id: string; labelAr: string; labelEn: string; price: number }> = [
  { id: 'addon-tahini', labelAr: 'طحينة', labelEn: 'Tahini', price: 15 },
  { id: 'addon-pickles', labelAr: 'مخلل', labelEn: 'Pickles', price: 10 },
  { id: 'addon-fries', labelAr: 'بطاطس', labelEn: 'Fries', price: 25 },
  { id: 'addon-bread', labelAr: 'عيش إضافي', labelEn: 'Extra Bread', price: 10 },
  { id: 'addon-cola', labelAr: 'كوكاكولا', labelEn: 'Coca-Cola', price: 25 },
  { id: 'addon-spicy-toumeya', labelAr: 'ثومية حارة', labelEn: 'Spicy Toumeya', price: 15 },
];

const STATUS_STYLES: Record<OrderStatus, string> = {
  new: 'text-[#F2D675] border-[#D4AF37]/40 bg-[#D4AF37]/10',
  confirmed: 'text-sky-300 border-sky-400/35 bg-sky-500/10',
  completed: 'text-emerald-300 border-emerald-400/35 bg-emerald-500/10',
  cancelled: 'text-red-300 border-red-400/35 bg-red-500/10',
};

function normalizeNumericInput(raw: string): string {
  const ascii = raw
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٫،,]/g, '.')
    .replace(/[^\d.]/g, '');
  const dotIdx = ascii.indexOf('.');
  if (dotIdx === -1) return ascii;
  return ascii.slice(0, dotIdx + 1) + ascii.slice(dotIdx + 1).replace(/\./g, '');
}

function parsePriceValue(raw: string, max = 50000): number {
  const cleaned = normalizeNumericInput(raw);
  const parsed = Number.parseFloat(cleaned);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return Math.min(max, Math.round(parsed * 100) / 100);
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  lang,
  authReady,
  user,
  staffRole,
  isDbEmpty,
  categories,
  items,
  orders,
  dayShifts,
  coupons,
  cashiers,
  settings,
  onGoogleLogin,
  onEmailPasswordLogin,
  onLogout,
  onExit,
  onToggleLang,
  onSeedDatabase,
  onUpsertCategory,
  onDeleteCategory,
  onReorderCategories,
  onUpsertItem,
  onDeleteItem,
  onToggleItemAvailable,
  onSwapItemOrder,
  onUpdateOrderStatus,
  onDeleteOrder,
  onStartNewDay,
  onDeleteDayShift,
  onUpsertCoupon,
  onDeleteCoupon,
  onUpsertCashier,
  onDeleteCashier,
  onSaveSettings,
  onResetDefaults,
}) => {
  const isOwnerAdmin = staffRole === 'admin';
  const hasStaffAccess = staffRole === 'admin' || staffRole === 'cashier';
  const t = strings[lang];
  const [signingIn, setSigningIn] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [busy, setBusy] = useState(false);

  const [tab, setTab] = useState<AdminTab>('overview');
  const [statusFilter, setStatusFilter] = useState<OrderStatus | 'all'>('all');
  const [ordersView, setOrdersView] = useState<'current' | 'saved' | 'all'>('current');
  const [selectedShiftId, setSelectedShiftId] = useState<string | null>(null);
  const [newDayModalOpen, setNewDayModalOpen] = useState(false);
  const [newDayLabel, setNewDayLabel] = useState('');
  const [confirmDeleteOrderId, setConfirmDeleteOrderId] = useState<string | null>(null);
  const [confirmDeleteShiftId, setConfirmDeleteShiftId] = useState<string | null>(null);
  const [deletingOrderId, setDeletingOrderId] = useState<string | null>(null);
  const [deletingShiftId, setDeletingShiftId] = useState<string | null>(null);
  const [archivingDay, setArchivingDay] = useState(false);
  const [itemSearch, setItemSearch] = useState('');
  const [itemCatFilter, setItemCatFilter] = useState<string>('all');
  const [toast, setToast] = useState('');
  const [errorToast, setErrorToast] = useState('');
  const [soundEnabled, setSoundEnabled] = useState(() => storage.getOrderSoundEnabled());
  const [newOrderAlertRef, setNewOrderAlertRef] = useState<string | null>(null);
  const [togglingStoreOpen, setTogglingStoreOpen] = useState(false);
  const [sendingWaOrderId, setSendingWaOrderId] = useState<string | null>(null);
  const seenOrderIdsRef = useRef<Set<string> | null>(null);

  // Editors
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [itemPriceInput, setItemPriceInput] = useState<string>('');
  const [variantPriceInputs, setVariantPriceInputs] = useState<Record<string, string>>({});
  const [addonPriceInputs, setAddonPriceInputs] = useState<Record<string, string>>({});
  const [editingCat, setEditingCat] = useState<Category | null>(null);
  const [draftSettings, setDraftSettings] = useState<RestaurantSettings>(settings);
  const [deliveryFeeInput, setDeliveryFeeInput] = useState<string>(() => String(settings.deliveryFee));
  const [minOrderInput, setMinOrderInput] = useState<string>(() =>
    String(settings.minOrderAmount ?? 0)
  );
  const [zoneFeeInputs, setZoneFeeInputs] = useState<Record<string, string>>({});
  const [togglingAutoWa, setTogglingAutoWa] = useState(false);

  useEffect(() => {
    if (staffRole === 'cashier' && tab !== 'orders') {
      setTab('orders');
    }
  }, [staffRole, tab]);

  useEffect(() => {
    if (!hasStaffAccess) {
      seenOrderIdsRef.current = null;
      return;
    }
    if (seenOrderIdsRef.current === null) {
      if (orders.length > 0) {
        seenOrderIdsRef.current = new Set(orders.map((o) => o.id));
      }
      return;
    }
    const brandNew = orders.filter(
      (o) => o.status === 'new' && !seenOrderIdsRef.current?.has(o.id)
    );
    seenOrderIdsRef.current = new Set(orders.map((o) => o.id));
    if (brandNew.length > 0) {
      setNewOrderAlertRef(brandNew[0].reference);
      if (soundEnabled) playNewOrderChime();
    }
  }, [orders, hasStaffAccess, soundEnabled]);

  const handleToggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    storage.setOrderSoundEnabled(next);
    if (next) playNewOrderChime();
  };

  const handleQuickToggleOpen = async () => {
    if (togglingStoreOpen) return;
    setTogglingStoreOpen(true);
    try {
      const nextOpen = settings.isOpen === false;
      await onSaveSettings({ ...settings, isOpen: nextOpen });
      showToast(nextOpen ? t.restaurantOpen : t.restaurantClosed);
    } catch (err) {
      showError(err);
    } finally {
      setTogglingStoreOpen(false);
    }
  };

  const showToast = (msg: string) => {
    setErrorToast('');
    setToast(msg);
    window.setTimeout(() => setToast(''), 2200);
  };

  const showError = (err: unknown) => {
    const msg = isQuotaExceededError(err)
      ? lang === 'ar'
        ? 'تم تجاوز الحصة اليومية لقاعدة البيانات مؤقتاً.'
        : 'Database daily quota exceeded. Try again tomorrow.'
      : lang === 'ar'
      ? 'حدث خطأ أثناء الحفظ في قاعدة البيانات.'
      : 'Failed to save changes to Firestore.';
    setToast('');
    setErrorToast(msg);
    window.setTimeout(() => setErrorToast(''), 3500);
  };

  const handleEmailPasswordSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = loginEmail.trim();
    if (!cleanEmail || !loginPassword) {
      setLoginError(
        lang === 'ar'
          ? 'يرجى إدخال اسم المستخدم (البريد الإلكتروني) وكلمة المرور.'
          : 'Please enter your email and password.'
      );
      return;
    }
    setSigningIn(true);
    setLoginError('');
    try {
      await onEmailPasswordLogin(cleanEmail, loginPassword);
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code ?? '')
          : '';
      if (code === 'auth/operation-not-allowed') {
        setLoginError(
          lang === 'ar'
            ? 'فعّل خيار Email/Password من Firebase Console → Authentication → Sign-in method أولاً.'
            : 'Enable Email/Password in Firebase Console → Authentication → Sign-in method first.'
        );
      } else if (code === 'auth/invalid-email') {
        setLoginError(
          lang === 'ar' ? 'صيغة البريد الإلكتروني غير صحيحة.' : 'Invalid email address format.'
        );
      } else if (code === 'auth/too-many-requests') {
        setLoginError(
          lang === 'ar'
            ? 'محاولات كثيرة خاطئة، انتظر قليلاً ثم حاول مرة أخرى.'
            : 'Too many failed attempts. Please wait and try again.'
        );
      } else {
        setLoginError(
          lang === 'ar'
            ? 'البريد الإلكتروني أو كلمة المرور غير صحيحة.'
            : 'Invalid email or password.'
        );
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    setLoginError('');
    try {
      await onGoogleLogin();
    } catch {
      setLoginError(t.invalidCredentials);
    } finally {
      setSigningIn(false);
    }
  };

  const latestClosedMs = useMemo(() => {
    let maxMs = 0;
    for (const shift of dayShifts) {
      const ms = new Date(shift.closedAt).getTime();
      if (Number.isFinite(ms) && ms > maxMs) maxMs = ms;
    }
    return maxMs;
  }, [dayShifts]);

  const currentDayOrders = useMemo(() => {
    if (latestClosedMs === 0) return orders;
    return orders.filter((o) => new Date(o.createdAt).getTime() > latestClosedMs);
  }, [orders, latestClosedMs]);

  const currentDayStats = useMemo(() => {
    let completedCount = 0;
    let cancelledCount = 0;
    let revenue = 0;
    let earliestOrderMs = Date.now();
    for (const o of currentDayOrders) {
      const ms = new Date(o.createdAt).getTime();
      if (Number.isFinite(ms) && ms < earliestOrderMs) earliestOrderMs = ms;
      if (o.status === 'completed') completedCount += 1;
      if (o.status === 'cancelled') cancelledCount += 1;
      else revenue += o.total;
    }
    return {
      count: currentDayOrders.length,
      completedCount,
      cancelledCount,
      revenue,
      earliestOrderMs,
    };
  }, [currentDayOrders]);

  const stats = useMemo(() => {
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startOfWeek = startOfDay - 6 * 24 * 60 * 60 * 1000;

    let week = 0;
    const itemTotals = new Map<string, { nameAr: string; nameEn: string; qty: number }>();

    for (const order of orders) {
      const ts = new Date(order.createdAt).getTime();
      if (order.status !== 'cancelled' && ts >= startOfWeek) {
        week += 1;
      }
      for (const line of order.items) {
        const prev = itemTotals.get(line.itemId) ?? {
          nameAr: line.nameAr,
          nameEn: line.nameEn,
          qty: 0,
        };
        prev.qty += line.quantity;
        itemTotals.set(line.itemId, prev);
      }
    }

    const topItems = Array.from(itemTotals.values())
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 6);

    return {
      today: currentDayStats.count,
      week,
      revenue: currentDayStats.revenue,
      topItems,
    };
  }, [orders, currentDayStats]);

  if (!authReady) {
    return (
      <div className="min-h-dvh bg-[#0A0A0A] text-[#F5F2EA] flex items-center justify-center p-4">
        <p className="text-sm text-[#F2D675]">{lang === 'ar' ? 'جاري التحقق...' : 'Loading...'}</p>
      </div>
    );
  }

  if (!user || !hasStaffAccess) {
    return (
      <div className="min-h-dvh bg-[#0A0A0A] text-[#F5F2EA] flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-md rounded-3xl border gold-border bg-[#121212] p-6 sm:p-8 shadow-2xl space-y-6">
          <div className="text-center space-y-3">
            <div className="flex justify-center">
              <BrandLogo settings={settings} lang={lang} size="md" />
            </div>
            <h1 className="text-xl font-bold text-[#F2D675]">{t.adminLoginTitle}</h1>
            <p className="text-sm text-[#F5F2EA]/65 leading-relaxed">{t.adminLoginSubtitle}</p>
          </div>

          {user && !hasStaffAccess ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-red-400/35 bg-red-500/10 p-4 text-sm text-red-200 leading-relaxed space-y-1">
                <p className="font-semibold" dir="ltr">{user.email}</p>
                <p className="text-xs text-red-200/85">{t.unauthorizedAdmin}</p>
              </div>
              <button
                type="button"
                onClick={() => void onLogout()}
                className="w-full rounded-xl border border-white/15 py-3 text-sm font-semibold text-[#F5F2EA] hover:bg-white/5 cursor-pointer min-h-[46px]"
              >
                {t.signOut}
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <form onSubmit={(e) => void handleEmailPasswordSignIn(e)} className="space-y-3.5">
                <label className="block space-y-1.5 text-xs font-medium text-[#F5F2EA]/80">
                  <span>{lang === 'ar' ? 'اسم المستخدم (البريد الإلكتروني)' : 'Email / Username'}</span>
                  <input
                    type="email"
                    dir="ltr"
                    required
                    autoComplete="username"
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="owner@example.com"
                    className="w-full rounded-xl border border-white/10 bg-[#181715] px-3.5 py-3 text-base sm:text-sm text-[#F5F2EA] text-start placeholder:text-[#F5F2EA]/35 focus:border-[#D4AF37]/60 focus:outline-none min-h-[46px]"
                  />
                </label>

                <label className="block space-y-1.5 text-xs font-medium text-[#F5F2EA]/80">
                  <span>{lang === 'ar' ? 'كلمة المرور' : 'Password'}</span>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      dir="ltr"
                      required
                      autoComplete="current-password"
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full rounded-xl border border-white/10 bg-[#181715] py-3 ps-3.5 pe-11 text-base sm:text-sm text-[#F5F2EA] text-start placeholder:text-[#F5F2EA]/35 focus:border-[#D4AF37]/60 focus:outline-none min-h-[46px]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute end-1.5 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-lg text-[#F5F2EA]/60 hover:text-[#F2D675] cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </label>

                {loginError && (
                  <p className="rounded-xl border border-red-400/30 bg-red-500/10 px-3 py-2 text-xs text-red-300 text-center leading-relaxed">
                    {loginError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={signingIn}
                  className="w-full rounded-xl gold-gradient-bg py-3.5 text-sm font-bold text-[#0A0A0A] hover:brightness-105 disabled:opacity-65 cursor-pointer min-h-[48px]"
                >
                  {signingIn ? t.signingIn : lang === 'ar' ? 'تسجيل الدخول' : 'Sign In'}
                </button>
              </form>

              <div className="flex items-center gap-3 text-[11px] text-[#F5F2EA]/40">
                <span className="h-px flex-1 bg-white/10" aria-hidden="true" />
                <span>{lang === 'ar' ? 'أو' : 'or'}</span>
                <span className="h-px flex-1 bg-white/10" aria-hidden="true" />
              </div>

              <button
                type="button"
                disabled={signingIn}
                onClick={() => void handleGoogleSignIn()}
                className="w-full rounded-xl border border-white/15 bg-[#181715] py-3 text-sm font-semibold text-[#F5F2EA] hover:border-[#D4AF37]/50 hover:text-[#F2D675] disabled:opacity-65 cursor-pointer min-h-[46px] transition-colors"
              >
                {t.signInWithGoogle}
              </button>
            </div>
          )}

          <div className="flex items-center justify-between text-xs text-[#F5F2EA]/65 pt-1">
            <button
              type="button"
              onClick={onExit}
              className="inline-flex items-center gap-1.5 hover:text-[#F2D675] cursor-pointer"
            >
              <ArrowLeft className={`h-4 w-4 ${lang === 'ar' ? 'rotate-180' : ''}`} />
              <span>{t.backToStore}</span>
            </button>
            <button
              type="button"
              onClick={onToggleLang}
              className="hover:text-[#F2D675] cursor-pointer"
            >
              {lang === 'ar' ? 'English' : 'العربية'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const getOrdersForShift = (shift: DayShift): OrderRecord[] => {
    const startMs = new Date(shift.startedAt).getTime();
    const endMs = new Date(shift.closedAt).getTime();
    return orders.filter((o) => {
      const ms = new Date(o.createdAt).getTime();
      return ms >= startMs && ms <= endMs;
    });
  };

  const selectedShift = selectedShiftId
    ? dayShifts.find((s) => s.id === selectedShiftId) ?? null
    : null;

  const baseOrdersForView =
    ordersView === 'current'
      ? currentDayOrders
      : ordersView === 'saved' && selectedShift
      ? getOrdersForShift(selectedShift)
      : orders;

  const filteredOrders =
    statusFilter === 'all'
      ? baseOrdersForView
      : baseOrdersForView.filter((o) => o.status === statusFilter);

  const filteredItems = items.filter((item) => {
    const matchCat = itemCatFilter === 'all' || item.categoryId === itemCatFilter;
    const q = itemSearch.trim().toLowerCase();
    const matchQ =
      !q ||
      item.nameAr.toLowerCase().includes(q) ||
      item.nameEn.toLowerCase().includes(q);
    return matchCat && matchQ;
  });

  const handleSaveItemForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem || busy) return;
    const cleanedVariants = (editingItem.variants ?? [])
      .filter((v) => v.labelAr.trim() || v.labelEn.trim())
      .map((v) => ({
        ...v,
        price: parsePriceValue(variantPriceInputs[v.id] ?? String(v.price)),
      }));
    const cleanedAddons = (editingItem.addons ?? [])
      .filter((a) => a.labelAr.trim() || a.labelEn.trim())
      .map((a) => ({
        ...a,
        price: parsePriceValue(addonPriceInputs[a.id] ?? String(a.price)),
      }));
    const nextItem: MenuItem = {
      ...editingItem,
      variants: cleanedVariants.length > 0 ? cleanedVariants : undefined,
      addons: cleanedAddons.length > 0 ? cleanedAddons : undefined,
      price: parsePriceValue(itemPriceInput),
    };

    setBusy(true);
    try {
      await onUpsertItem(nextItem);
      setEditingItem(null);
      showToast(t.savedSuccess);
    } catch (err) {
      showError(err);
    } finally {
      setBusy(false);
    }
  };

  const handleMoveItem = async (id: string, dir: -1 | 1) => {
    const sorted = [...items].sort((a, b) => a.sortOrder - b.sortOrder);
    const idx = sorted.findIndex((i) => i.id === id);
    const swapIdx = idx + dir;
    if (idx < 0 || swapIdx < 0 || swapIdx >= sorted.length) return;
    try {
      await onSwapItemOrder(sorted[idx], sorted[swapIdx]);
    } catch (err) {
      showError(err);
    }
  };

  const handleSaveCatForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCat || busy) return;
    setBusy(true);
    try {
      await onUpsertCategory(editingCat);
      setEditingCat(null);
      showToast(t.savedSuccess);
    } catch (err) {
      showError(err);
    } finally {
      setBusy(false);
    }
  };

  const handleMoveCat = async (id: string, dir: -1 | 1) => {
    const sorted = [...categories].sort((a, b) => a.sortOrder - b.sortOrder);
    const idx = sorted.findIndex((c) => c.id === id);
    const swapIdx = idx + dir;
    if (idx < 0 || swapIdx < 0 || swapIdx >= sorted.length) return;
    const copy = [...sorted];
    const [moved] = copy.splice(idx, 1);
    copy.splice(swapIdx, 0, moved);
    try {
      await onReorderCategories(copy.map((c, i) => ({ ...c, sortOrder: i + 1 })));
    } catch (err) {
      showError(err);
    }
  };

  const handleSeedClick = async () => {
    setSeeding(true);
    try {
      await onSeedDatabase();
      showToast(t.savedSuccess);
    } catch (err) {
      showError(err);
    } finally {
      setSeeding(false);
    }
  };

  const handleExportJson = () => {
    const payload = JSON.stringify(
      { settings, categories, items, orders, dayShifts, coupons },
      null,
      2
    );
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `al-atawla-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const openStartNewDayModal = () => {
    const formatted = new Date().toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
    setNewDayLabel(formatted);
    setNewDayModalOpen(true);
  };

  const handleConfirmStartNewDay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (archivingDay) return;
    setArchivingDay(true);
    try {
      const startedAtMs =
        latestClosedMs > 0 ? latestClosedMs + 1 : currentDayStats.earliestOrderMs;
      await onStartNewDay({
        label: newDayLabel.trim() || new Date().toISOString().slice(0, 10),
        startedAtMs,
        orderCount: currentDayStats.count,
        completedCount: currentDayStats.completedCount,
        cancelledCount: currentDayStats.cancelledCount,
        revenue: currentDayStats.revenue,
      });
      setNewDayModalOpen(false);
      setOrdersView('current');
      setSelectedShiftId(null);
      showToast(t.dayArchivedSuccess);
    } catch (err) {
      showError(err);
    } finally {
      setArchivingDay(false);
    }
  };

  const handleDeleteOrderClick = async (order: OrderRecord) => {
    setDeletingOrderId(order.id);
    try {
      await onDeleteOrder(order.id, order.reference);
      setConfirmDeleteOrderId(null);
      showToast(t.orderDeleted);
    } catch (err) {
      showError(err);
    } finally {
      setDeletingOrderId(null);
    }
  };

  const handleDeleteShiftClick = async (shift: DayShift) => {
    setDeletingShiftId(shift.id);
    try {
      const shiftOrders = getOrdersForShift(shift);
      await onDeleteDayShift(shift.id, shiftOrders);
      setConfirmDeleteShiftId(null);
      if (selectedShiftId === shift.id) setSelectedShiftId(null);
      showToast(t.dayDeletedSuccess);
    } catch (err) {
      showError(err);
    } finally {
      setDeletingShiftId(null);
    }
  };

  const allTabs: Array<{ id: AdminTab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: t.tabOverview, icon: <LayoutDashboard className="h-4 w-4" /> },
    { id: 'orders', label: t.tabOrders, icon: <ShoppingBag className="h-4 w-4" /> },
    { id: 'items', label: t.tabItems, icon: <Package className="h-4 w-4" /> },
    { id: 'categories', label: t.tabCategories, icon: <Tags className="h-4 w-4" /> },
    { id: 'whatsapp', label: t.tabWhatsapp, icon: <MessageCircle className="h-4 w-4" /> },
    { id: 'tools', label: t.tabTools, icon: <Wrench className="h-4 w-4" /> },
    { id: 'settings', label: t.tabSettings, icon: <Settings className="h-4 w-4" /> },
  ];
  const tabs = isOwnerAdmin ? allTabs : allTabs.filter((item) => item.id === 'orders');

  const handleToggleAutoWa = async () => {
    if (!isOwnerAdmin || togglingAutoWa) return;
    setTogglingAutoWa(true);
    try {
      const next = !settings.autoWhatsappOnStatus;
      await onSaveSettings({ ...settings, autoWhatsappOnStatus: next });
      showToast(t.savedSuccess);
    } catch (err) {
      showError(err);
    } finally {
      setTogglingAutoWa(false);
    }
  };

  const handleSendOrderWaUpdate = async (order: OrderRecord) => {
    if (!user || sendingWaOrderId) return;
    setSendingWaOrderId(order.id);
    const totalTxt = formatCurrency(order.total, lang, settings);
    const text =
      order.status === 'confirmed'
        ? `أهلاً ${order.customerName} ✅\nتم تأكيد طلبك رقم #${order.reference} بإجمالي ${totalTxt} وجاري تجهيزه الآن في مطعم العتاولة.`
        : order.status === 'completed'
        ? `شكراً لطلبك من مطعم العتاولة يا ${order.customerName} 💛\nتم إكمال طلبك رقم #${order.reference}. بالهنا والشفا!`
        : order.status === 'cancelled'
        ? `أهلاً ${order.customerName}\nنعتذر، تم إلغاء طلبك رقم #${order.reference}. لأي استفسار يسعدنا تواصلك معنا.`
        : `أهلاً ${order.customerName} 🔥\nاستلمنا طلبك رقم #${order.reference} بإجمالي ${totalTxt} وجاري مراجعته الآن في مطعم العتاولة.`;

    try {
      const res = await whatsappApi.sendSingle(user, {
        phone: order.customerPhone,
        name: order.customerName,
        text,
        templateName: 'تحديث حالة طلب',
        source: 'order_update',
      });
      showToast(res.message);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : lang === 'ar'
          ? 'تأكد من ربط واتساب من تبويب الواتساب أولاً.'
          : 'Make sure WhatsApp is paired first.';
      setToast('');
      setErrorToast(msg);
      window.setTimeout(() => setErrorToast(''), 3500);
    } finally {
      setSendingWaOrderId(null);
    }
  };

  const statusLabel = (s: OrderStatus) =>
    s === 'new'
      ? t.statusNew
      : s === 'confirmed'
      ? t.statusConfirmed
      : s === 'completed'
      ? t.statusCompleted
      : t.statusCancelled;

  return (
    <div className="min-h-dvh bg-[#0A0A0A] text-[#F5F2EA]">
      <header className="sticky top-0 z-30 border-b border-[#D4AF37]/20 bg-[#0F0F0D]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 py-3">
          <div className="flex items-center gap-3 min-w-0">
            <BrandLogo settings={settings} lang={lang} size="sm" />
            <span className="hidden sm:inline text-xs text-[#F5F2EA]/50 border-s border-white/15 ps-3">
              {t.adminLoginTitle} · {isOwnerAdmin ? t.adminRoleBadge : t.cashierRoleBadge}
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {isOwnerAdmin && (
              <button
                type="button"
                disabled={togglingStoreOpen}
                onClick={() => void handleQuickToggleOpen()}
                className={`rounded-lg border px-2.5 h-9 text-[11px] sm:text-xs font-bold cursor-pointer whitespace-nowrap disabled:opacity-60 ${
                  settings.isOpen === false
                    ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                    : 'border-emerald-400/40 bg-emerald-500/10 text-emerald-300'
                }`}
              >
                {settings.isOpen === false ? t.restaurantClosed : t.restaurantOpen}
              </button>
            )}
            <button
              type="button"
              onClick={handleToggleSound}
              title={soundEnabled ? t.soundAlertOn : t.soundAlertOff}
              aria-label={soundEnabled ? t.soundAlertOn : t.soundAlertOff}
              className={`flex h-9 w-9 items-center justify-center rounded-lg border cursor-pointer ${
                soundEnabled
                  ? 'border-[#D4AF37]/45 bg-[#D4AF37]/10 text-[#F2D675]'
                  : 'border-white/10 text-[#F5F2EA]/45'
              }`}
            >
              {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={onToggleLang}
              className="rounded-lg border border-white/10 px-2.5 sm:px-3 h-9 text-xs font-medium text-[#F5F2EA]/80 hover:text-[#F2D675] cursor-pointer"
            >
              {lang === 'ar' ? 'EN' : 'ع'}
            </button>
            <button
              type="button"
              onClick={onExit}
              className="hidden sm:inline-flex items-center rounded-lg border gold-border px-3 h-9 text-xs font-medium text-[#F2D675] hover:bg-[#D4AF37]/10 cursor-pointer whitespace-nowrap"
            >
              {t.backToStore}
            </button>
            <button
              type="button"
              onClick={onLogout}
              aria-label={t.signOut}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-[#F5F2EA]/70 hover:text-red-400 cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="mx-auto flex max-w-7xl gap-1 overflow-x-auto no-scrollbar px-4 sm:px-6 pb-2.5">
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
                if (item.id === 'settings') {
                  setDraftSettings(settings);
                  setDeliveryFeeInput(String(settings.deliveryFee));
                  setMinOrderInput(String(settings.minOrderAmount ?? 0));
                  const zMap: Record<string, string> = {};
                  for (const z of settings.deliveryZones ?? []) {
                    zMap[z.id] = String(z.fee);
                  }
                  setZoneFeeInputs(zMap);
                }
              }}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer min-h-[40px] ${
                tab === item.id
                  ? 'gold-gradient-bg text-[#0A0A0A] font-bold'
                  : 'text-[#F5F2EA]/75 hover:bg-white/5 hover:text-[#F2D675]'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      </header>

      {toast && (
        <div className="fixed top-20 end-4 z-50 rounded-xl border border-emerald-400/40 bg-[#102016] px-4 py-2.5 text-sm font-medium text-emerald-200 shadow-lg">
          {toast}
        </div>
      )}

      {errorToast && (
        <div className="fixed top-20 end-4 z-50 rounded-xl border border-red-400/40 bg-[#231212] px-4 py-2.5 text-sm font-medium text-red-200 shadow-lg">
          {errorToast}
        </div>
      )}

      {newOrderAlertRef && (
        <div
          role="alert"
          className="mx-auto mt-3 max-w-7xl px-4 sm:px-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border gold-border-strong bg-[#D4AF37]/15 px-4 py-3 shadow-lg">
            <div className="flex items-center gap-2.5 text-sm font-bold text-[#F2D675]">
              <Bell className="h-5 w-5 animate-bounce text-[#F2D675]" />
              <span>
                {t.newOrderBanner}{' '}
                <span className="font-mono" dir="ltr">
                  #{newOrderAlertRef}
                </span>
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setTab('orders');
                  setOrdersView('current');
                  setNewOrderAlertRef(null);
                }}
                className="rounded-lg gold-gradient-bg px-3 py-1.5 text-xs font-bold text-[#0A0A0A] cursor-pointer"
              >
                {t.viewDayOrders}
              </button>
              <button
                type="button"
                onClick={() => setNewOrderAlertRef(null)}
                aria-label={t.close}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-[#F5F2EA]/70 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      <main className="mx-auto max-w-7xl px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {isOwnerAdmin && isDbEmpty && (
          <div className="rounded-2xl border gold-border-strong bg-[#16140E] p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-[#F2D675] font-bold text-sm">
                <Database className="h-4 w-4" />
                <span>{t.dbNotSeededTitle}</span>
              </div>
              <p className="text-xs text-[#F5F2EA]/70">{t.dbNotSeededDesc}</p>
            </div>
            <button
              type="button"
              disabled={seeding}
              onClick={() => void handleSeedClick()}
              className="rounded-xl gold-gradient-bg px-5 py-2.5 text-sm font-bold text-[#0A0A0A] disabled:opacity-60 cursor-pointer shrink-0 min-h-[42px]"
            >
              {seeding ? t.seedingDb : t.seedDbButton}
            </button>
          </div>
        )}
        {tab === 'overview' && (
          <div className="space-y-8">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-white/10 bg-[#121212] p-5">
                <p className="text-xs text-[#F5F2EA]/60">{t.ordersToday}</p>
                <p className="mt-2 text-3xl font-bold text-[#F2D675] tabular-nums">{stats.today}</p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-[#121212] p-5">
                <p className="text-xs text-[#F5F2EA]/60">{t.ordersWeek}</p>
                <p className="mt-2 text-3xl font-bold text-[#F2D675] tabular-nums">{stats.week}</p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-[#121212] p-5">
                <p className="text-xs text-[#F5F2EA]/60">{t.totalRevenue}</p>
                <p className="mt-2 text-3xl font-bold text-[#F2D675] tabular-nums">
                  {formatCurrency(stats.revenue, lang, settings)}
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#121212] p-5">
              <h2 className="text-base font-bold text-[#F2D675] mb-4">{t.topItems}</h2>
              {stats.topItems.length === 0 ? (
                <p className="text-sm text-[#F5F2EA]/60">{t.noOrdersYet}</p>
              ) : (
                <div className="divide-y divide-white/[0.06]">
                  {stats.topItems.map((entry) => (
                    <div
                      key={entry.nameEn}
                      className="flex items-center justify-between py-3 text-sm"
                    >
                      <span>{lang === 'ar' ? entry.nameAr : entry.nameEn}</span>
                      <span className="font-bold text-[#F2D675] tabular-nums">× {entry.qty}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'orders' && (
          <div className="space-y-4">
            {/* Day switcher & manual rollover header */}
            <div className="rounded-2xl border gold-border bg-[#121212] p-4 sm:p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setOrdersView('current');
                      setSelectedShiftId(null);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer min-h-[40px] ${
                      ordersView === 'current'
                        ? 'gold-gradient-bg text-[#0A0A0A] font-bold'
                        : 'border border-white/10 bg-[#181715] text-[#F5F2EA]/80 hover:text-[#F2D675]'
                    }`}
                  >
                    <CalendarDays className="h-3.5 w-3.5" />
                    <span>{t.currentDay}</span>
                    <span className="tabular-nums opacity-80">({currentDayStats.count})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOrdersView('saved');
                      setSelectedShiftId(null);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer min-h-[40px] ${
                      ordersView === 'saved'
                        ? 'gold-gradient-bg text-[#0A0A0A] font-bold'
                        : 'border border-white/10 bg-[#181715] text-[#F5F2EA]/80 hover:text-[#F2D675]'
                    }`}
                  >
                    <History className="h-3.5 w-3.5" />
                    <span>{t.savedDays}</span>
                    <span className="tabular-nums opacity-80">({dayShifts.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOrdersView('all');
                      setSelectedShiftId(null);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer min-h-[40px] ${
                      ordersView === 'all'
                        ? 'gold-gradient-bg text-[#0A0A0A] font-bold'
                        : 'border border-white/10 bg-[#181715] text-[#F5F2EA]/80 hover:text-[#F2D675]'
                    }`}
                  >
                    <span>{t.allOrdersView}</span>
                    <span className="tabular-nums opacity-80">({orders.length})</span>
                  </button>
                </div>

                {isOwnerAdmin && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={togglingAutoWa}
                    onClick={() => void handleToggleAutoWa()}
                    title={t.autoWhatsappHint}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer min-h-[40px] disabled:opacity-50 ${
                      settings.autoWhatsappOnStatus
                        ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-300'
                        : 'border-white/15 bg-[#181715] text-[#F5F2EA]/75 hover:border-emerald-400/35'
                    }`}
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    <span>{t.autoWhatsappToggle}</span>
                  </button>
                  <button
                    type="button"
                    disabled={baseOrdersForView.length === 0}
                    onClick={() => {
                      const title =
                        ordersView === 'saved' && selectedShift
                          ? selectedShift.label
                          : ordersView === 'all'
                          ? t.allOrdersView
                          : t.currentDay;
                      exportOrdersCsv(
                        baseOrdersForView,
                        `al-atawla-orders-${new Date().toISOString().slice(0, 10)}.csv`,
                        lang,
                        settings
                      );
                      void title;
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#181715] px-3 py-2 text-xs font-semibold text-[#F5F2EA]/85 hover:border-[#D4AF37]/45 hover:text-[#F2D675] disabled:opacity-40 cursor-pointer min-h-[40px]"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5" />
                    <span>{t.exportCsv}</span>
                  </button>
                  <button
                    type="button"
                    disabled={baseOrdersForView.length === 0}
                    onClick={() => {
                      const title =
                        ordersView === 'saved' && selectedShift
                          ? selectedShift.label
                          : ordersView === 'all'
                          ? t.allOrdersView
                          : t.currentDay;
                      printDailyReport(title, baseOrdersForView, settings, lang);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#181715] px-3 py-2 text-xs font-semibold text-[#F5F2EA]/85 hover:border-[#D4AF37]/45 hover:text-[#F2D675] disabled:opacity-40 cursor-pointer min-h-[40px]"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    <span>{t.printReport}</span>
                  </button>
                  <button
                    type="button"
                    onClick={openStartNewDayModal}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border gold-border-strong bg-[#D4AF37]/15 px-4 py-2 text-xs sm:text-sm font-bold text-[#F2D675] hover:bg-[#D4AF37]/25 cursor-pointer min-h-[40px] shrink-0"
                  >
                    <CalendarPlus className="h-4 w-4" />
                    <span>{t.startNewDay}</span>
                  </button>
                </div>
                )}
              </div>

              {ordersView === 'current' && (
                <div className="flex flex-wrap items-center gap-4 border-t border-white/[0.06] pt-3 text-xs">
                  <span className="text-[#F5F2EA]/65">
                    {t.ordersToday}:{' '}
                    <strong className="text-[#F2D675] tabular-nums">{currentDayStats.count}</strong>
                  </span>
                  <span className="text-[#F5F2EA]/65">
                    {t.totalRevenue}:{' '}
                    <strong className="text-[#F2D675] tabular-nums">
                      {formatCurrency(currentDayStats.revenue, lang, settings)}
                    </strong>
                  </span>
                  <span className="text-emerald-300/90">
                    {t.completedShort}: <strong className="tabular-nums">{currentDayStats.completedCount}</strong>
                  </span>
                  <span className="text-red-300/90">
                    {t.cancelledShort}: <strong className="tabular-nums">{currentDayStats.cancelledCount}</strong>
                  </span>
                </div>
              )}

              {newDayModalOpen && (
                <form
                  onSubmit={(e) => void handleConfirmStartNewDay(e)}
                  className="rounded-xl border border-[#D4AF37]/40 bg-[#181715] p-4 space-y-3"
                >
                  <p className="text-xs sm:text-sm font-bold text-[#F2D675]">{t.closeAndSaveDay}</p>
                  <p className="text-xs text-[#F5F2EA]/70 leading-relaxed">{t.confirmStartNewDayDesc}</p>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-[#F5F2EA]/80">
                    <span className="tabular-nums">
                      {currentDayStats.count} {t.ordersLabel}
                    </span>
                    <span className="text-white/25">|</span>
                    <span className="font-bold text-[#F2D675] tabular-nums">
                      {formatCurrency(currentDayStats.revenue, lang, settings)}
                    </span>
                  </div>
                  <label className="block space-y-1 text-xs text-[#F5F2EA]/80">
                    <span>{t.dayLabelField}</span>
                    <input
                      type="text"
                      value={newDayLabel}
                      onChange={(e) => setNewDayLabel(e.target.value)}
                      maxLength={LIMITS.shiftLabelMax}
                      required
                      className="w-full rounded-xl border border-white/15 bg-[#121212] px-3 py-2.5 text-sm text-[#F5F2EA] focus:border-[#D4AF37]/60 focus:outline-none"
                    />
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="submit"
                      disabled={archivingDay}
                      className="rounded-xl gold-gradient-bg px-4 py-2 text-xs sm:text-sm font-bold text-[#0A0A0A] disabled:opacity-60 cursor-pointer"
                    >
                      {archivingDay ? '...' : t.closeAndSaveDay}
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewDayModalOpen(false)}
                      className="rounded-xl border border-white/15 px-4 py-2 text-xs sm:text-sm text-[#F5F2EA]/80 hover:bg-white/5 cursor-pointer"
                    >
                      {t.cancel}
                    </button>
                  </div>
                </form>
              )}
            </div>

            {/* Saved days list view */}
            {ordersView === 'saved' && !selectedShift && (
              dayShifts.length === 0 ? (
                <div className="rounded-2xl border border-white/10 bg-[#121212] p-8 text-center text-sm text-[#F5F2EA]/60 leading-relaxed">
                  {t.noSavedDaysYet}
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {dayShifts.map((shift) => {
                    const liveOrders = getOrdersForShift(shift);
                    const liveRev = liveOrders
                      .filter((o) => o.status !== 'cancelled')
                      .reduce((sum, o) => sum + o.total, 0);
                    const confirming = confirmDeleteShiftId === shift.id;
                    return (
                      <div
                        key={shift.id}
                        className="rounded-2xl border border-white/10 bg-[#121212] p-4 sm:p-5 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="text-sm sm:text-base font-bold text-[#F2D675] truncate">
                              {shift.label}
                            </h3>
                            <p className="text-[11px] text-[#F5F2EA]/50">
                              {t.closedAtLabel}:{' '}
                              {new Date(shift.closedAt).toLocaleString(
                                lang === 'ar' ? 'ar-EG' : 'en-GB'
                              )}
                            </p>
                          </div>
                          <span className="text-sm sm:text-base font-bold text-[#F5F2EA] tabular-nums shrink-0">
                            {formatCurrency(liveRev || shift.revenue, lang, settings)}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-3 text-xs text-[#F5F2EA]/75">
                          <span className="tabular-nums">
                            {liveOrders.length} {t.ordersLabel}
                          </span>
                          <span className="text-emerald-300/90 tabular-nums">
                            {t.completedShort}: {liveOrders.filter((o) => o.status === 'completed').length}
                          </span>
                          <span className="text-red-300/90 tabular-nums">
                            {t.cancelledShort}: {liveOrders.filter((o) => o.status === 'cancelled').length}
                          </span>
                        </div>

                        {confirming ? (
                          <div className="rounded-xl border border-red-400/35 bg-red-500/10 p-3 space-y-2">
                            <p className="text-xs text-red-200 leading-relaxed">
                              {t.confirmDeleteDay} ({liveOrders.length} {t.ordersLabel})
                            </p>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={deletingShiftId === shift.id}
                                onClick={() => void handleDeleteShiftClick(shift)}
                                className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-500 disabled:opacity-60 cursor-pointer"
                              >
                                {deletingShiftId === shift.id ? '...' : t.confirmDelete}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteShiftId(null)}
                                className="rounded-lg border border-white/15 px-3 py-1.5 text-xs text-[#F5F2EA]/80 cursor-pointer"
                              >
                                {t.cancel}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => setSelectedShiftId(shift.id)}
                              className="flex-1 rounded-xl border gold-border bg-[#D4AF37]/10 px-3 py-2 text-xs font-bold text-[#F2D675] hover:bg-[#D4AF37]/20 cursor-pointer"
                            >
                              {t.viewDayOrders}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                exportOrdersCsv(
                                  liveOrders,
                                  `al-atawla-${shift.id}.csv`,
                                  lang,
                                  settings
                                )
                              }
                              aria-label={t.exportCsv}
                              title={t.exportCsv}
                              className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 text-[#F5F2EA]/80 hover:border-[#D4AF37]/45 hover:text-[#F2D675] cursor-pointer shrink-0"
                            >
                              <FileSpreadsheet className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                printDailyReport(shift.label, liveOrders, settings, lang)
                              }
                              aria-label={t.printReport}
                              title={t.printReport}
                              className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 text-[#F5F2EA]/80 hover:border-[#D4AF37]/45 hover:text-[#F2D675] cursor-pointer shrink-0"
                            >
                              <Printer className="h-4 w-4" />
                            </button>
                            {isOwnerAdmin && (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteShiftId(shift.id)}
                                aria-label={t.deleteDayWithOrders}
                                title={t.deleteDayWithOrders}
                                className="flex h-9 w-9 items-center justify-center rounded-xl border border-red-400/30 text-red-300 hover:bg-red-500/15 cursor-pointer shrink-0"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )
            )}

            {/* Orders list (current day, selected saved day, or all orders) */}
            {(ordersView !== 'saved' || selectedShift) && (
              <>
                {selectedShift && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border gold-border bg-[#16140E] px-4 py-3">
                    <div className="space-y-0.5">
                      <p className="text-sm font-bold text-[#F2D675]">{selectedShift.label}</p>
                      <p className="text-[11px] text-[#F5F2EA]/60">
                        {t.closedAtLabel}:{' '}
                        {new Date(selectedShift.closedAt).toLocaleString(
                          lang === 'ar' ? 'ar-EG' : 'en-GB'
                        )}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedShiftId(null)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs text-[#F5F2EA]/85 hover:text-[#F2D675] cursor-pointer"
                    >
                      <ArrowLeft className={`h-3.5 w-3.5 ${lang === 'ar' ? 'rotate-180' : ''}`} />
                      <span>{t.savedDays}</span>
                    </button>
                  </div>
                )}

                <div className="flex flex-wrap gap-1.5">
                  {(['all', 'new', 'confirmed', 'completed', 'cancelled'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer min-h-[38px] ${
                        statusFilter === st
                          ? 'gold-gradient-bg text-[#0A0A0A] font-bold'
                          : 'border border-white/10 bg-[#141311] text-[#F5F2EA]/75 hover:text-[#F2D675]'
                      }`}
                    >
                      {st === 'all' ? t.allStatuses : statusLabel(st)}
                    </button>
                  ))}
                </div>

                {filteredOrders.length === 0 ? (
                  <div className="rounded-2xl border border-white/10 bg-[#121212] p-8 text-center text-sm text-[#F5F2EA]/60">
                    {t.noOrdersYet}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {filteredOrders.map((order) => {
                      const confirmingDelete = confirmDeleteOrderId === order.id;
                      return (
                        <div
                          key={order.id}
                          className="rounded-2xl border border-white/10 bg-[#121212] p-5 space-y-3"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <div className="flex items-center gap-2.5">
                                <span className="font-mono text-sm font-bold text-[#F2D675]">
                                  #{order.reference}
                                </span>
                                <span
                                  className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                                    STATUS_STYLES[order.status]
                                  }`}
                                >
                                  {statusLabel(order.status)}
                                </span>
                              </div>
                              <p className="mt-1 text-sm font-semibold">{order.customerName}</p>
                              <p className="text-xs text-[#F5F2EA]/65" dir="ltr">
                                {order.customerPhone}
                              </p>
                              {order.deliveryZone && (
                                <p className="mt-1 text-xs font-medium text-[#F2D675]/85">
                                  {order.deliveryZone}
                                </p>
                              )}
                              {order.address && (
                                <p className="mt-0.5 text-xs text-[#F5F2EA]/70">{order.address}</p>
                              )}
                            </div>

                            <div className="text-end space-y-2">
                              <p className="text-base font-bold text-[#F2D675] tabular-nums">
                                {formatCurrency(order.total, lang, settings)}
                              </p>
                              <p className="text-[11px] text-[#F5F2EA]/50">
                                {new Date(order.createdAt).toLocaleString(
                                  lang === 'ar' ? 'ar-EG' : 'en-GB'
                                )}
                              </p>
                              <div className="flex items-center justify-end gap-2">
                                <select
                                  aria-label={statusLabel(order.status)}
                                  value={order.status}
                                  onChange={async (e) => {
                                    const nextStatus = e.target.value as OrderStatus;
                                    try {
                                      await onUpdateOrderStatus(order.id, order.reference, nextStatus);
                                      showToast(t.savedSuccess);
                                      if (isOwnerAdmin && settings.autoWhatsappOnStatus) {
                                        void handleSendOrderWaUpdate({ ...order, status: nextStatus });
                                      }
                                    } catch (err) {
                                      showError(err);
                                    }
                                  }}
                                  className="rounded-lg border border-white/15 bg-[#181715] px-2.5 py-1.5 text-xs text-[#F5F2EA]"
                                >
                                  <option value="new">{t.statusNew}</option>
                                  <option value="confirmed">{t.statusConfirmed}</option>
                                  <option value="completed">{t.statusCompleted}</option>
                                  <option value="cancelled">{t.statusCancelled}</option>
                                </select>
                                {isOwnerAdmin && (
                                  <button
                                    type="button"
                                    disabled={sendingWaOrderId === order.id}
                                    onClick={() => void handleSendOrderWaUpdate(order)}
                                    aria-label={lang === 'ar' ? 'إرسال تحديث واتساب' : 'Send WhatsApp update'}
                                    title={lang === 'ar' ? 'إرسال تحديث واتساب تلقائي' : 'Send automated WhatsApp update'}
                                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-400/35 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-50 cursor-pointer shrink-0"
                                  >
                                    <MessageCircle className="h-3.5 w-3.5" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => printOrderReceipt(order, settings, lang)}
                                  aria-label={t.printReceipt}
                                  title={t.printReceipt}
                                  className="flex h-8 w-8 items-center justify-center rounded-lg border gold-border bg-[#D4AF37]/10 text-[#F2D675] hover:bg-[#D4AF37]/20 cursor-pointer shrink-0"
                                >
                                  <Printer className="h-3.5 w-3.5" />
                                </button>
                                {isOwnerAdmin && (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteOrderId(order.id)}
                                    aria-label={t.delete}
                                    title={t.delete}
                                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-red-400/30 text-red-300 hover:bg-red-500/15 cursor-pointer shrink-0"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>

                          {confirmingDelete && (
                            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-400/35 bg-red-500/10 px-3.5 py-2.5">
                              <span className="text-xs font-medium text-red-200">
                                {t.confirmDeleteOrder}
                              </span>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={deletingOrderId === order.id}
                                  onClick={() => void handleDeleteOrderClick(order)}
                                  className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-500 disabled:opacity-60 cursor-pointer"
                                >
                                  {deletingOrderId === order.id ? '...' : t.confirmDelete}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteOrderId(null)}
                                  className="rounded-lg border border-white/15 px-3 py-1.5 text-xs text-[#F5F2EA]/80 cursor-pointer"
                                >
                                  {t.cancel}
                                </button>
                              </div>
                            </div>
                          )}

                          <div className="border-t border-white/[0.06] pt-3 space-y-1 text-xs text-[#F5F2EA]/80">
                            {order.items.map((line) => (
                              <div key={line.cartKey} className="space-y-0.5">
                                <div className="flex justify-between gap-2">
                                  <span>
                                    {lang === 'ar' ? line.nameAr : line.nameEn}
                                    {line.variantLabelAr
                                      ? ` (${lang === 'ar' ? line.variantLabelAr : line.variantLabelEn})`
                                      : ''}{' '}
                                    × {line.quantity}
                                    {line.notes ? ` — ${line.notes}` : ''}
                                  </span>
                                  <span className="tabular-nums shrink-0">
                                    {formatCurrency(line.unitPrice * line.quantity, lang, settings)}
                                  </span>
                                </div>
                                {line.addons && line.addons.length > 0 && (
                                  <p className="text-[11px] text-[#F2D675]/75 ps-2">
                                    +{' '}
                                    {line.addons
                                      .map((a) => (lang === 'ar' ? a.labelAr : a.labelEn))
                                      .filter(Boolean)
                                      .join(lang === 'ar' ? '، ' : ', ')}
                                  </p>
                                )}
                              </div>
                            ))}
                            {Number(order.discount ?? 0) > 0 && (
                              <div className="flex justify-between gap-2 pt-1.5 text-emerald-300 font-semibold">
                                <span>
                                  {t.discountLabel}
                                  {order.couponCode ? ` (${order.couponCode})` : ''}
                                </span>
                                <span className="tabular-nums">
                                  -{formatCurrency(Number(order.discount ?? 0), lang, settings)}
                                </span>
                              </div>
                            )}
                            {order.notes && (
                              <p className="pt-1.5 text-[#F2D675]/80">{order.notes}</p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {tab === 'items' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row gap-2.5 sm:items-center sm:justify-between">
              <div className="flex flex-1 flex-col sm:flex-row gap-2">
                <input
                  type="search"
                  value={itemSearch}
                  onChange={(e) => setItemSearch(e.target.value)}
                  placeholder={t.searchPlaceholder}
                  className="w-full sm:w-64 rounded-xl border border-white/10 bg-[#141311] px-3.5 py-2 text-sm text-[#F5F2EA] min-h-[42px]"
                />
                <select
                  value={itemCatFilter}
                  onChange={(e) => setItemCatFilter(e.target.value)}
                  className="rounded-xl border border-white/10 bg-[#141311] px-3 py-2 text-sm text-[#F5F2EA] min-h-[42px]"
                >
                  <option value="all">{t.allCategories}</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {lang === 'ar' ? c.nameAr : c.nameEn}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingItem({
                    id: `item-${Date.now()}`,
                    categoryId: categories[0]?.id ?? 'grills',
                    nameAr: '',
                    nameEn: '',
                    descriptionAr: '',
                    descriptionEn: '',
                    price: 0,
                    imageUrl: IMG_GRILLS,
                    available: true,
                    badges: [],
                    sortOrder: items.length + 1,
                  });
                  setItemPriceInput('');
                  setVariantPriceInputs({});
                  setAddonPriceInputs({});
                }}
                className="inline-flex items-center justify-center gap-2 rounded-xl gold-gradient-bg px-4 py-2.5 text-sm font-bold text-[#0A0A0A] cursor-pointer min-h-[42px] shrink-0"
              >
                <Plus className="h-4 w-4" />
                <span>{t.addItem}</span>
              </button>
            </div>

            <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#121212]">
              <div className="divide-y divide-white/[0.06]">
                {filteredItems.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 p-3.5 sm:p-4"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <img
                        src={item.imageUrl}
                        alt={item.nameAr}
                        className="h-12 w-12 rounded-lg object-cover border border-white/10 shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">
                          {lang === 'ar' ? item.nameAr : item.nameEn}
                        </p>
                        <p className="text-xs text-[#F2D675] tabular-nums">
                          {item.variants && item.variants.length > 0
                            ? item.variants
                                .map((v) => `${lang === 'ar' ? v.labelAr : v.labelEn}: ${v.price}`)
                                .join(' · ')
                            : formatCurrency(item.price, lang, settings)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await onToggleItemAvailable(item, !item.available);
                          } catch (err) {
                            showError(err);
                          }
                        }}
                        className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                          item.available
                            ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-300'
                            : 'border-red-400/35 bg-red-500/10 text-red-300'
                        }`}
                      >
                        {item.available ? t.available : t.unavailable}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveItem(item.id, -1)}
                        aria-label="Move up"
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 text-[#F5F2EA]/70 hover:text-[#F2D675] cursor-pointer"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveItem(item.id, 1)}
                        aria-label="Move down"
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 text-[#F5F2EA]/70 hover:text-[#F2D675] cursor-pointer"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const vars = item.variants ? [...item.variants] : [];
                          const priceMap: Record<string, string> = {};
                          for (const v of vars) {
                            priceMap[v.id] = String(v.price);
                          }
                          const adds = item.addons ? [...item.addons] : [];
                          const addonMap: Record<string, string> = {};
                          for (const a of adds) {
                            addonMap[a.id] = String(a.price);
                          }
                          setEditingItem({ ...item, variants: vars, addons: adds });
                          setItemPriceInput(String(item.price));
                          setVariantPriceInputs(priceMap);
                          setAddonPriceInputs(addonMap);
                        }}
                        className="rounded-lg border border-white/10 px-2.5 py-1.5 text-xs hover:border-[#D4AF37]/50 hover:text-[#F2D675] cursor-pointer"
                      >
                        {t.edit}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await onDeleteItem(item.id);
                            showToast(t.savedSuccess);
                          } catch (err) {
                            showError(err);
                          }
                        }}
                        aria-label={t.delete}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 text-red-400/80 hover:bg-red-500/10 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'categories' && (
          <div className="space-y-4">
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() =>
                  setEditingCat({
                    id: `cat-${Date.now()}`,
                    nameAr: '',
                    nameEn: '',
                    noteAr: '',
                    noteEn: '',
                    sortOrder: categories.length + 1,
                  })
                }
                className="inline-flex items-center gap-2 rounded-xl gold-gradient-bg px-4 py-2.5 text-sm font-bold text-[#0A0A0A] cursor-pointer min-h-[42px]"
              >
                <Plus className="h-4 w-4" />
                <span>{t.addCategory}</span>
              </button>
            </div>

            <div className="divide-y divide-white/[0.06] overflow-hidden rounded-2xl border border-white/10 bg-[#121212]">
              {[...categories]
                .sort((a, b) => a.sortOrder - b.sortOrder)
                .map((cat) => (
                  <div
                    key={cat.id}
                    className="flex flex-wrap items-center justify-between gap-3 p-4"
                  >
                    <div>
                      <p className="text-sm font-bold">{cat.nameAr}</p>
                      <p className="text-xs text-[#F5F2EA]/60">{cat.nameEn}</p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleMoveCat(cat.id, -1)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 hover:text-[#F2D675] cursor-pointer"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveCat(cat.id, 1)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 hover:text-[#F2D675] cursor-pointer"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingCat({ ...cat })}
                        className="rounded-lg border border-white/10 px-2.5 py-1.5 text-xs hover:text-[#F2D675] cursor-pointer"
                      >
                        {t.edit}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await onDeleteCategory(cat.id);
                            showToast(t.savedSuccess);
                          } catch (err) {
                            showError(err);
                          }
                        }}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 text-red-400 hover:bg-red-500/10 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        )}

        {tab === 'whatsapp' && (
          <AdminWhatsAppTab
            user={user}
            lang={lang}
            settings={settings}
            orders={orders}
            currentDayOrders={currentDayOrders}
            onShowToast={showToast}
            onShowError={showError}
          />
        )}

        {tab === 'tools' && isOwnerAdmin && (
          <AdminToolsTab
            lang={lang}
            settings={settings}
            coupons={coupons}
            cashiers={cashiers}
            onUpsertCoupon={onUpsertCoupon}
            onDeleteCoupon={onDeleteCoupon}
            onUpsertCashier={onUpsertCashier}
            onDeleteCashier={onDeleteCashier}
            onShowToast={showToast}
            onShowError={showError}
          />
        )}

        {tab === 'settings' && isOwnerAdmin && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                const cleanedZones: DeliveryZone[] = (draftSettings.deliveryZones ?? [])
                  .filter((z) => z.nameAr.trim() || z.nameEn.trim())
                  .map((z, idx) => ({
                    id: z.id || `zone-${Date.now()}-${idx}`,
                    nameAr: (z.nameAr || z.nameEn).trim().slice(0, LIMITS.zoneNameMax),
                    nameEn: (z.nameEn || z.nameAr).trim().slice(0, LIMITS.zoneNameMax),
                    fee: parsePriceValue(zoneFeeInputs[z.id] ?? String(z.fee), 1000),
                  }));
                await onSaveSettings({
                  ...draftSettings,
                  deliveryFee: parsePriceValue(deliveryFeeInput, 1000),
                  minOrderAmount: parsePriceValue(minOrderInput, LIMITS.minOrderAmountMax),
                  deliveryZones: cleanedZones,
                });
                showToast(t.savedSuccess);
              } catch (err) {
                showError(err);
              }
            }}
            className="max-w-2xl space-y-5 rounded-2xl border border-white/10 bg-[#121212] p-5 sm:p-6"
          >
            <div className="rounded-xl border gold-border bg-[#181715] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold text-[#F2D675]">{t.closedSettingsTitle}</p>
                  <p className="text-xs text-[#F5F2EA]/60">
                    {draftSettings.isOpen === false ? t.restaurantClosed : t.restaurantOpen}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setDraftSettings({
                      ...draftSettings,
                      isOpen: draftSettings.isOpen === false ? true : false,
                    })
                  }
                  className={`rounded-xl border px-4 py-2 text-xs font-bold cursor-pointer ${
                    draftSettings.isOpen === false
                      ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                      : 'border-emerald-400/45 bg-emerald-500/15 text-emerald-300'
                  }`}
                >
                  {draftSettings.isOpen === false ? t.restaurantClosed : t.restaurantOpen}
                </button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1 text-xs text-[#F5F2EA]/75">
                  <span>{t.closedMsgArLabel}</span>
                  <input
                    type="text"
                    maxLength={LIMITS.closedMsgMax}
                    value={draftSettings.closedMessageAr ?? ''}
                    onChange={(e) =>
                      setDraftSettings({ ...draftSettings, closedMessageAr: e.target.value })
                    }
                    placeholder={t.closedDefaultBanner}
                    className="w-full rounded-xl border border-white/10 bg-[#121212] px-3 py-2 text-xs"
                  />
                </label>
                <label className="space-y-1 text-xs text-[#F5F2EA]/75">
                  <span>{t.closedMsgEnLabel}</span>
                  <input
                    type="text"
                    maxLength={LIMITS.closedMsgMax}
                    value={draftSettings.closedMessageEn ?? ''}
                    onChange={(e) =>
                      setDraftSettings({ ...draftSettings, closedMessageEn: e.target.value })
                    }
                    placeholder="Temporarily closed..."
                    className="w-full rounded-xl border border-white/10 bg-[#121212] px-3 py-2 text-xs"
                  />
                </label>
              </div>
              <button
                type="button"
                onClick={playNewOrderChime}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs text-[#F2D675] hover:bg-white/5 cursor-pointer"
              >
                <Volume2 className="h-3.5 w-3.5" />
                <span>{t.testSound}</span>
              </button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="space-y-1.5 text-sm">
                <span>الاسم (عربي)</span>
                <input
                  type="text"
                  value={draftSettings.nameAr}
                  onChange={(e) => setDraftSettings({ ...draftSettings, nameAr: e.target.value })}
                  className="w-full rounded-xl border border-white/10 bg-[#181715] px-3.5 py-2.5 text-sm"
                />
              </label>
              <label className="space-y-1.5 text-sm">
                <span>Name (English)</span>
                <input
                  type="text"
                  value={draftSettings.nameEn}
                  onChange={(e) => setDraftSettings({ ...draftSettings, nameEn: e.target.value })}
                  className="w-full rounded-xl border border-white/10 bg-[#181715] px-3.5 py-2.5 text-sm"
                />
              </label>
              <label className="space-y-1.5 text-sm">
                <span>الشعار (عربي)</span>
                <input
                  type="text"
                  value={draftSettings.taglineAr}
                  onChange={(e) => setDraftSettings({ ...draftSettings, taglineAr: e.target.value })}
                  className="w-full rounded-xl border border-white/10 bg-[#181715] px-3.5 py-2.5 text-sm"
                />
              </label>
              <label className="space-y-1.5 text-sm">
                <span>Tagline (English)</span>
                <input
                  type="text"
                  value={draftSettings.taglineEn}
                  onChange={(e) => setDraftSettings({ ...draftSettings, taglineEn: e.target.value })}
                  className="w-full rounded-xl border border-white/10 bg-[#181715] px-3.5 py-2.5 text-sm"
                />
              </label>
              <label className="space-y-1.5 text-sm">
                <span>الهاتف الأساسي</span>
                <input
                  type="text"
                  dir="ltr"
                  value={draftSettings.phone}
                  onChange={(e) => setDraftSettings({ ...draftSettings, phone: e.target.value })}
                  className="w-full rounded-xl border border-white/10 bg-[#181715] px-3.5 py-2.5 text-sm text-start"
                />
              </label>
              <label className="space-y-1.5 text-sm">
                <span>الهاتف الإضافي</span>
                <input
                  type="text"
                  dir="ltr"
                  value={draftSettings.secondaryPhone}
                  onChange={(e) =>
                    setDraftSettings({ ...draftSettings, secondaryPhone: e.target.value })
                  }
                  className="w-full rounded-xl border border-white/10 bg-[#181715] px-3.5 py-2.5 text-sm text-start"
                />
              </label>
              <label className="space-y-1.5 text-sm">
                <span>رقم واتساب (بكود الدولة)</span>
                <input
                  type="text"
                  dir="ltr"
                  value={draftSettings.whatsappNumber}
                  onChange={(e) =>
                    setDraftSettings({ ...draftSettings, whatsappNumber: e.target.value })
                  }
                  className="w-full rounded-xl border border-white/10 bg-[#181715] px-3.5 py-2.5 text-sm text-start"
                />
              </label>
              <label className="space-y-1.5 text-sm">
                <span>رسوم التوصيل الافتراضية (ج.م)</span>
                <input
                  type="text"
                  inputMode="decimal"
                  dir="ltr"
                  placeholder="0"
                  value={deliveryFeeInput}
                  onChange={(e) => setDeliveryFeeInput(normalizeNumericInput(e.target.value))}
                  className="w-full rounded-xl border border-white/10 bg-[#181715] px-3.5 py-2.5 text-sm text-start tabular-nums"
                />
              </label>
              <label className="space-y-1.5 text-sm">
                <span>الحد الأدنى لطلبات التوصيل (ج.م)</span>
                <input
                  type="text"
                  inputMode="decimal"
                  dir="ltr"
                  placeholder="0"
                  value={minOrderInput}
                  onChange={(e) => setMinOrderInput(normalizeNumericInput(e.target.value))}
                  className="w-full rounded-xl border border-white/10 bg-[#181715] px-3.5 py-2.5 text-sm text-start tabular-nums"
                />
              </label>
              <label className="space-y-1.5 text-sm">
                <span>وقت التوصيل المتوقع (عربي)</span>
                <input
                  type="text"
                  maxLength={LIMITS.estimatedDeliveryMax}
                  placeholder="مثال: 35 - 45 دقيقة"
                  value={draftSettings.estimatedDeliveryAr ?? ''}
                  onChange={(e) =>
                    setDraftSettings({ ...draftSettings, estimatedDeliveryAr: e.target.value })
                  }
                  className="w-full rounded-xl border border-white/10 bg-[#181715] px-3.5 py-2.5 text-sm"
                />
              </label>
              <label className="space-y-1.5 text-sm">
                <span>Estimated Delivery (English)</span>
                <input
                  type="text"
                  maxLength={LIMITS.estimatedDeliveryMax}
                  placeholder="e.g. 35 - 45 mins"
                  value={draftSettings.estimatedDeliveryEn ?? ''}
                  onChange={(e) =>
                    setDraftSettings({ ...draftSettings, estimatedDeliveryEn: e.target.value })
                  }
                  className="w-full rounded-xl border border-white/10 bg-[#181715] px-3.5 py-2.5 text-sm"
                />
              </label>
              <div className="sm:col-span-2 rounded-xl border gold-border bg-[#181715] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-[#F2D675]">{t.autoWhatsappToggle}</p>
                    <p className="text-xs text-[#F5F2EA]/60">{t.autoWhatsappHint}</p>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(draftSettings.autoWhatsappOnStatus)}
                      onChange={(e) =>
                        setDraftSettings({
                          ...draftSettings,
                          autoWhatsappOnStatus: e.target.checked,
                        })
                      }
                      className="h-4 w-4 accent-[#25D366]"
                    />
                    <span>{draftSettings.autoWhatsappOnStatus ? t.activeLabel : t.pausedLabel}</span>
                  </label>
                </div>
              </div>
              <div className="sm:col-span-2 rounded-xl border border-white/10 bg-[#181715] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-[#F2D675]">
                      {lang === 'ar' ? 'مناطق التوصيل وأسعارها' : 'Delivery Zones & Fees'}
                    </p>
                    <p className="text-xs text-[#F5F2EA]/60">
                      {lang === 'ar'
                        ? 'لو ضفت مناطق، العميل هيختار منطقته ويتحسب سعر التوصيل تلقائياً.'
                        : 'When zones are added, customers pick their area and the fee updates automatically.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const newZone: DeliveryZone = {
                        id: `zone-${Date.now()}`,
                        nameAr: '',
                        nameEn: '',
                        fee: settings.deliveryFee,
                      };
                      setDraftSettings({
                        ...draftSettings,
                        deliveryZones: [...(draftSettings.deliveryZones ?? []), newZone],
                      });
                      setZoneFeeInputs((prev) => ({
                        ...prev,
                        [newZone.id]: String(newZone.fee),
                      }));
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border gold-border bg-[#D4AF37]/10 px-3 py-1.5 text-xs font-bold text-[#F2D675] hover:bg-[#D4AF37]/20 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{lang === 'ar' ? 'إضافة منطقة' : 'Add Zone'}</span>
                  </button>
                </div>
                {(draftSettings.deliveryZones ?? []).length === 0 ? (
                  <p className="text-xs text-[#F5F2EA]/45">
                    {lang === 'ar'
                      ? 'لا توجد مناطق محددة — يتم استخدام رسوم التوصيل الافتراضية.'
                      : 'No zones configured — using the default delivery fee.'}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {(draftSettings.deliveryZones ?? []).map((zone) => (
                      <div
                        key={zone.id}
                        className="grid gap-2 sm:grid-cols-[1fr_1fr_96px_auto] items-center rounded-xl border border-white/10 bg-[#121212] p-2.5"
                      >
                        <input
                          type="text"
                          value={zone.nameAr}
                          maxLength={LIMITS.zoneNameMax}
                          placeholder="اسم المنطقة (عربي)"
                          onChange={(e) =>
                            setDraftSettings({
                              ...draftSettings,
                              deliveryZones: (draftSettings.deliveryZones ?? []).map((z) =>
                                z.id === zone.id ? { ...z, nameAr: e.target.value } : z
                              ),
                            })
                          }
                          className="rounded-lg border border-white/10 bg-[#181715] px-2.5 py-2 text-xs text-[#F5F2EA]"
                        />
                        <input
                          type="text"
                          value={zone.nameEn}
                          maxLength={LIMITS.zoneNameMax}
                          placeholder="Zone name (EN)"
                          onChange={(e) =>
                            setDraftSettings({
                              ...draftSettings,
                              deliveryZones: (draftSettings.deliveryZones ?? []).map((z) =>
                                z.id === zone.id ? { ...z, nameEn: e.target.value } : z
                              ),
                            })
                          }
                          className="rounded-lg border border-white/10 bg-[#181715] px-2.5 py-2 text-xs text-[#F5F2EA]"
                        />
                        <input
                          type="text"
                          inputMode="decimal"
                          dir="ltr"
                          placeholder="Fee"
                          value={zoneFeeInputs[zone.id] ?? String(zone.fee)}
                          onChange={(e) =>
                            setZoneFeeInputs((prev) => ({
                              ...prev,
                              [zone.id]: normalizeNumericInput(e.target.value),
                            }))
                          }
                          className="rounded-lg border border-white/10 bg-[#181715] px-2.5 py-2 text-xs text-[#F5F2EA] text-start tabular-nums"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setDraftSettings({
                              ...draftSettings,
                              deliveryZones: (draftSettings.deliveryZones ?? []).filter(
                                (z) => z.id !== zone.id
                              ),
                            })
                          }
                          aria-label={t.delete}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-red-400/30 text-red-300 hover:bg-red-500/15 cursor-pointer justify-self-end"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <label className="space-y-1.5 text-sm sm:col-span-2">
                <span>العنوان (عربي)</span>
                <input
                  type="text"
                  value={draftSettings.addressAr}
                  onChange={(e) => setDraftSettings({ ...draftSettings, addressAr: e.target.value })}
                  className="w-full rounded-xl border border-white/10 bg-[#181715] px-3.5 py-2.5 text-sm"
                />
              </label>
              <label className="space-y-1.5 text-sm sm:col-span-2">
                <span>Address (English)</span>
                <input
                  type="text"
                  value={draftSettings.addressEn}
                  onChange={(e) => setDraftSettings({ ...draftSettings, addressEn: e.target.value })}
                  className="w-full rounded-xl border border-white/10 bg-[#181715] px-3.5 py-2.5 text-sm"
                />
              </label>
              <label className="space-y-1.5 text-sm sm:col-span-2">
                <span>ساعات العمل (عربي)</span>
                <input
                  type="text"
                  value={draftSettings.hoursAr}
                  onChange={(e) => setDraftSettings({ ...draftSettings, hoursAr: e.target.value })}
                  className="w-full rounded-xl border border-white/10 bg-[#181715] px-3.5 py-2.5 text-sm"
                />
              </label>
              <label className="space-y-1.5 text-sm sm:col-span-2">
                <span>Working Hours (English)</span>
                <input
                  type="text"
                  value={draftSettings.hoursEn}
                  onChange={(e) => setDraftSettings({ ...draftSettings, hoursEn: e.target.value })}
                  className="w-full rounded-xl border border-white/10 bg-[#181715] px-3.5 py-2.5 text-sm"
                />
              </label>
              <label className="space-y-1.5 text-sm sm:col-span-2">
                <span>رابط الخريطة (Google Maps)</span>
                <input
                  type="url"
                  dir="ltr"
                  value={draftSettings.mapUrl}
                  onChange={(e) => setDraftSettings({ ...draftSettings, mapUrl: e.target.value })}
                  className="w-full rounded-xl border border-white/10 bg-[#181715] px-3.5 py-2.5 text-sm text-start"
                />
              </label>
              <div className="sm:col-span-2 space-y-2">
                <span className="block text-sm">Logo (رفع شعار مخصص)</span>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex items-center gap-2 rounded-xl border gold-border bg-[#181715] px-3.5 py-2 text-xs font-medium text-[#F2D675] cursor-pointer hover:bg-[#D4AF37]/10">
                    <ImagePlus className="h-4 w-4" />
                    <span>Upload Logo</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        try {
                          const dataUrl = await compressImageFile(file, 480, 0.8);
                          setDraftSettings({ ...draftSettings, logoUrl: dataUrl });
                        } catch (err) {
                          showError(err);
                        }
                      }}
                    />
                  </label>
                  {draftSettings.logoUrl && (
                    <button
                      type="button"
                      onClick={() => setDraftSettings({ ...draftSettings, logoUrl: '' })}
                      className="text-xs text-red-400 hover:underline cursor-pointer"
                    >
                      Remove Logo
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-5">
              <button
                type="submit"
                className="rounded-xl gold-gradient-bg px-6 py-2.5 text-sm font-bold text-[#0A0A0A] cursor-pointer min-h-[44px]"
              >
                {t.save}
              </button>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 px-3.5 py-2 text-xs font-medium hover:border-[#D4AF37]/40 cursor-pointer min-h-[40px]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{t.exportJson}</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await onResetDefaults();
                      showToast(t.savedSuccess);
                    } catch (err) {
                      showError(err);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-red-400/30 px-3.5 py-2 text-xs font-medium text-red-300 hover:bg-red-500/10 cursor-pointer min-h-[40px]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>{t.resetData}</span>
                </button>
              </div>
            </div>
          </form>
        )}
      </main>

      {/* Item Editor Modal */}
      {editingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSaveItemForm}
            className="max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-2xl border gold-border bg-[#121212] p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#F2D675]">{t.editItem}</h3>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-white/5 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <input
                required
                placeholder="الاسم بالعربي"
                value={editingItem.nameAr}
                onChange={(e) => setEditingItem({ ...editingItem, nameAr: e.target.value })}
                className="rounded-xl border border-white/10 bg-[#181715] px-3 py-2.5 text-sm"
              />
              <input
                required
                placeholder="English Name"
                value={editingItem.nameEn}
                onChange={(e) => setEditingItem({ ...editingItem, nameEn: e.target.value })}
                className="rounded-xl border border-white/10 bg-[#181715] px-3 py-2.5 text-sm"
              />
              <select
                value={editingItem.categoryId}
                onChange={(e) => setEditingItem({ ...editingItem, categoryId: e.target.value })}
                className="rounded-xl border border-white/10 bg-[#181715] px-3 py-2.5 text-sm"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {lang === 'ar' ? c.nameAr : c.nameEn}
                  </option>
                ))}
              </select>
              <input
                required
                type="text"
                inputMode="decimal"
                dir="ltr"
                placeholder="السعر (EGP)"
                value={itemPriceInput}
                onChange={(e) => {
                  const normalized = normalizeNumericInput(e.target.value);
                  setItemPriceInput(normalized);
                  setEditingItem({
                    ...editingItem,
                    price: parsePriceValue(normalized),
                  });
                }}
                className="rounded-xl border border-white/10 bg-[#181715] px-3 py-2.5 text-sm text-start tabular-nums"
              />
              <textarea
                rows={2}
                placeholder="الوصف بالعربي"
                value={editingItem.descriptionAr}
                onChange={(e) =>
                  setEditingItem({ ...editingItem, descriptionAr: e.target.value })
                }
                className="rounded-xl border border-white/10 bg-[#181715] px-3 py-2 text-sm sm:col-span-2"
              />
              <textarea
                rows={2}
                placeholder="English Description"
                value={editingItem.descriptionEn}
                onChange={(e) =>
                  setEditingItem({ ...editingItem, descriptionEn: e.target.value })
                }
                className="rounded-xl border border-white/10 bg-[#181715] px-3 py-2 text-sm sm:col-span-2"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#F2D675]">Variants / الأحجام</span>
                <button
                  type="button"
                  onClick={() => {
                    const newId = `v-${Date.now()}`;
                    const next: ItemVariant[] = [
                      ...(editingItem.variants ?? []),
                      {
                        id: newId,
                        labelAr: '',
                        labelEn: '',
                        price: parsePriceValue(itemPriceInput),
                      },
                    ];
                    setEditingItem({ ...editingItem, variants: next });
                    setVariantPriceInputs((prev) => ({ ...prev, [newId]: itemPriceInput }));
                  }}
                  className="text-xs text-[#D4AF37] hover:underline cursor-pointer"
                >
                  + Add Size
                </button>
              </div>
              {(editingItem.variants ?? []).map((v, i) => (
                <div key={v.id} className="grid grid-cols-12 gap-2">
                  <input
                    placeholder="عربي"
                    value={v.labelAr}
                    onChange={(e) => {
                      const next = [...(editingItem.variants ?? [])];
                      next[i] = { ...v, labelAr: e.target.value };
                      setEditingItem({ ...editingItem, variants: next });
                    }}
                    className="col-span-4 rounded-lg border border-white/10 bg-[#181715] px-2.5 py-2 text-xs"
                  />
                  <input
                    placeholder="EN"
                    value={v.labelEn}
                    onChange={(e) => {
                      const next = [...(editingItem.variants ?? [])];
                      next[i] = { ...v, labelEn: e.target.value };
                      setEditingItem({ ...editingItem, variants: next });
                    }}
                    className="col-span-4 rounded-lg border border-white/10 bg-[#181715] px-2.5 py-2 text-xs"
                  />
                  <input
                    type="text"
                    inputMode="decimal"
                    dir="ltr"
                    placeholder="0"
                    value={variantPriceInputs[v.id] ?? String(v.price)}
                    onChange={(e) => {
                      const normalized = normalizeNumericInput(e.target.value);
                      setVariantPriceInputs((prev) => ({ ...prev, [v.id]: normalized }));
                      const next = [...(editingItem.variants ?? [])];
                      next[i] = { ...v, price: parsePriceValue(normalized) };
                      setEditingItem({ ...editingItem, variants: next });
                    }}
                    className="col-span-3 rounded-lg border border-white/10 bg-[#181715] px-2 py-2 text-xs text-start tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const next = (editingItem.variants ?? []).filter((_, idx) => idx !== i);
                      setEditingItem({ ...editingItem, variants: next });
                      setVariantPriceInputs((prev) => {
                        const copy = { ...prev };
                        delete copy[v.id];
                        return copy;
                      });
                    }}
                    className="col-span-1 flex items-center justify-center text-red-400 cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>

            <div className="space-y-2 border-t border-white/10 pt-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#F2D675]">{t.addonsEditorTitle}</span>
                <button
                  type="button"
                  onClick={() => {
                    const newId = `a-${Date.now()}`;
                    const next: ItemAddon[] = [
                      ...(editingItem.addons ?? []),
                      { id: newId, labelAr: '', labelEn: '', price: 0 },
                    ];
                    setEditingItem({ ...editingItem, addons: next });
                    setAddonPriceInputs((prev) => ({ ...prev, [newId]: '0' }));
                  }}
                  className="text-xs text-[#D4AF37] hover:underline cursor-pointer"
                >
                  + {t.addAddon}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-[#F5F2EA]/50">{t.quickAddPresets}</span>
                {ADDON_PRESETS.map((preset) => {
                  const exists = (editingItem.addons ?? []).some((a) => a.id === preset.id);
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      disabled={exists}
                      onClick={() => {
                        const next = [...(editingItem.addons ?? []), { ...preset }];
                        setEditingItem({ ...editingItem, addons: next });
                        setAddonPriceInputs((prev) => ({
                          ...prev,
                          [preset.id]: String(preset.price),
                        }));
                      }}
                      className="rounded-lg border border-white/10 bg-[#181715] px-2 py-1 text-[11px] text-[#F5F2EA]/80 hover:border-[#D4AF37]/45 hover:text-[#F2D675] disabled:opacity-35 cursor-pointer"
                    >
                      + {lang === 'ar' ? preset.labelAr : preset.labelEn}
                    </button>
                  );
                })}
              </div>

              {(editingItem.addons ?? []).map((a, i) => (
                <div key={a.id} className="grid grid-cols-12 gap-2">
                  <input
                    placeholder="إضافة (عربي)"
                    value={a.labelAr}
                    onChange={(e) => {
                      const next = [...(editingItem.addons ?? [])];
                      next[i] = { ...a, labelAr: e.target.value };
                      setEditingItem({ ...editingItem, addons: next });
                    }}
                    className="col-span-4 rounded-lg border border-white/10 bg-[#181715] px-2.5 py-2 text-xs"
                  />
                  <input
                    placeholder="EN"
                    value={a.labelEn}
                    onChange={(e) => {
                      const next = [...(editingItem.addons ?? [])];
                      next[i] = { ...a, labelEn: e.target.value };
                      setEditingItem({ ...editingItem, addons: next });
                    }}
                    className="col-span-4 rounded-lg border border-white/10 bg-[#181715] px-2.5 py-2 text-xs"
                  />
                  <input
                    type="text"
                    inputMode="decimal"
                    dir="ltr"
                    placeholder="0"
                    value={addonPriceInputs[a.id] ?? String(a.price)}
                    onChange={(e) => {
                      const normalized = normalizeNumericInput(e.target.value);
                      setAddonPriceInputs((prev) => ({ ...prev, [a.id]: normalized }));
                      const next = [...(editingItem.addons ?? [])];
                      next[i] = { ...a, price: parsePriceValue(normalized) };
                      setEditingItem({ ...editingItem, addons: next });
                    }}
                    className="col-span-3 rounded-lg border border-white/10 bg-[#181715] px-2 py-2 text-xs text-start tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const next = (editingItem.addons ?? []).filter((_, idx) => idx !== i);
                      setEditingItem({ ...editingItem, addons: next });
                      setAddonPriceInputs((prev) => {
                        const copy = { ...prev };
                        delete copy[a.id];
                        return copy;
                      });
                    }}
                    className="col-span-1 flex items-center justify-center text-red-400 cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap gap-2">
              {(['best_seller', 'new', 'spicy'] as ItemBadge[]).map((badge) => {
                const active = editingItem.badges?.includes(badge);
                return (
                  <button
                    key={badge}
                    type="button"
                    onClick={() => {
                      const cur = editingItem.badges ?? [];
                      setEditingItem({
                        ...editingItem,
                        badges: active ? cur.filter((b) => b !== badge) : [...cur, badge],
                      });
                    }}
                    className={`rounded-lg border px-3 py-1.5 text-xs cursor-pointer ${
                      active
                        ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#F2D675]'
                        : 'border-white/10 text-[#F5F2EA]/70'
                    }`}
                  >
                    {badge === 'best_seller'
                      ? t.bestSeller
                      : badge === 'new'
                      ? t.newBadge
                      : t.spicyBadge}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-2 rounded-xl border gold-border bg-[#181715] px-3 py-2 text-xs text-[#F2D675] cursor-pointer">
                <ImagePlus className="h-4 w-4" />
                <span>Upload Image</span>
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    try {
                      const dataUrl = await compressImageFile(file, 640, 0.78);
                      setEditingItem({ ...editingItem, imageUrl: dataUrl });
                    } catch (err) {
                      showError(err);
                    }
                  }}
                />
              </label>
              <input
                type="text"
                dir="ltr"
                placeholder="Image URL"
                value={editingItem.imageUrl}
                onChange={(e) => setEditingItem({ ...editingItem, imageUrl: e.target.value })}
                className="flex-1 min-w-[180px] rounded-xl border border-white/10 bg-[#181715] px-3 py-2 text-xs"
              />
            </div>

            <div className="flex justify-end gap-2 border-t border-white/10 pt-4">
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="rounded-xl border border-white/10 px-4 py-2 text-sm cursor-pointer"
              >
                {t.cancel}
              </button>
              <button
                type="submit"
                className="rounded-xl gold-gradient-bg px-5 py-2 text-sm font-bold text-[#0A0A0A] cursor-pointer"
              >
                {t.save}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Category Editor Modal */}
      {editingCat && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSaveCatForm}
            className="w-full max-w-md rounded-2xl border gold-border bg-[#121212] p-5 space-y-4"
          >
            <h3 className="text-lg font-bold text-[#F2D675]">{t.addCategory}</h3>
            <input
              required
              placeholder="اسم الفئة بالعربي"
              value={editingCat.nameAr}
              onChange={(e) => setEditingCat({ ...editingCat, nameAr: e.target.value })}
              className="w-full rounded-xl border border-white/10 bg-[#181715] px-3 py-2.5 text-sm"
            />
            <input
              required
              placeholder="Category Name (English)"
              value={editingCat.nameEn}
              onChange={(e) => setEditingCat({ ...editingCat, nameEn: e.target.value })}
              className="w-full rounded-xl border border-white/10 bg-[#181715] px-3 py-2.5 text-sm"
            />
            <input
              placeholder="ملاحظة الفئة بالعربي (اختياري)"
              value={editingCat.noteAr ?? ''}
              onChange={(e) => setEditingCat({ ...editingCat, noteAr: e.target.value })}
              className="w-full rounded-xl border border-white/10 bg-[#181715] px-3 py-2.5 text-sm"
            />
            <input
              placeholder="Category Note English (optional)"
              value={editingCat.noteEn ?? ''}
              onChange={(e) => setEditingCat({ ...editingCat, noteEn: e.target.value })}
              className="w-full rounded-xl border border-white/10 bg-[#181715] px-3 py-2.5 text-sm"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingCat(null)}
                className="rounded-xl border border-white/10 px-4 py-2 text-sm cursor-pointer"
              >
                {t.cancel}
              </button>
              <button
                type="submit"
                className="rounded-xl gold-gradient-bg px-5 py-2 text-sm font-bold text-[#0A0A0A] cursor-pointer"
              >
                {t.save}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
