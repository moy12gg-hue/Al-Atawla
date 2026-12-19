import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Download,
  ImagePlus,
  LayoutDashboard,
  LogOut,
  Package,
  Plus,
  RotateCcw,
  Settings,
  ShoppingBag,
  Tags,
  Trash2,
  X,
} from 'lucide-react';
import type {
  Category,
  ItemBadge,
  ItemVariant,
  Language,
  MenuItem,
  OrderRecord,
  OrderStatus,
  RestaurantSettings,
} from '../types';
import { formatCurrency, strings } from '../lib/i18n';
import { IMG_GRILLS } from '../data/seedMenu';
import { BrandLogo } from './BrandLogo';

interface AdminDashboardProps {
  lang: Language;
  authenticated: boolean;
  categories: Category[];
  items: MenuItem[];
  orders: OrderRecord[];
  settings: RestaurantSettings;
  onLogin: () => void;
  onLogout: () => void;
  onExit: () => void;
  onToggleLang: () => void;
  onSaveCategories: (cats: Category[]) => void;
  onSaveItems: (items: MenuItem[]) => void;
  onSaveOrders: (orders: OrderRecord[]) => void;
  onSaveSettings: (settings: RestaurantSettings) => void;
  onResetDefaults: () => void;
}

type AdminTab = 'overview' | 'orders' | 'items' | 'categories' | 'settings';

const STATUS_STYLES: Record<OrderStatus, string> = {
  new: 'text-[#F2D675] border-[#D4AF37]/40 bg-[#D4AF37]/10',
  confirmed: 'text-sky-300 border-sky-400/35 bg-sky-500/10',
  completed: 'text-emerald-300 border-emerald-400/35 bg-emerald-500/10',
  cancelled: 'text-red-300 border-red-400/35 bg-red-500/10',
};

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  lang,
  authenticated,
  categories,
  items,
  orders,
  settings,
  onLogin,
  onLogout,
  onExit,
  onToggleLang,
  onSaveCategories,
  onSaveItems,
  onSaveOrders,
  onSaveSettings,
  onResetDefaults,
}) => {
  const t = strings[lang];
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');

  const [tab, setTab] = useState<AdminTab>('overview');
  const [statusFilter, setStatusFilter] = useState<OrderStatus | 'all'>('all');
  const [itemSearch, setItemSearch] = useState('');
  const [itemCatFilter, setItemCatFilter] = useState<string>('all');
  const [toast, setToast] = useState('');

  // Editors
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [editingCat, setEditingCat] = useState<Category | null>(null);
  const [draftSettings, setDraftSettings] = useState<RestaurantSettings>(settings);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 2200);
  };

  const handleLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (
      email.trim().toLowerCase() === 'admin@alatawla.com' &&
      password === 'atawla2026'
    ) {
      setLoginError('');
      onLogin();
      return;
    }
    setLoginError(t.invalidCredentials);
  };

  const stats = useMemo(() => {
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startOfWeek = startOfDay - 6 * 24 * 60 * 60 * 1000;

    let today = 0;
    let week = 0;
    let revenue = 0;
    const itemTotals = new Map<string, { nameAr: string; nameEn: string; qty: number }>();

    for (const order of orders) {
      const ts = new Date(order.createdAt).getTime();
      if (order.status !== 'cancelled') {
        revenue += order.total;
        if (ts >= startOfDay) today += 1;
        if (ts >= startOfWeek) week += 1;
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

    return { today, week, revenue, topItems };
  }, [orders]);

  if (!authenticated) {
    return (
      <div className="min-h-dvh bg-[#0A0A0A] text-[#F5F2EA] flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-md rounded-3xl border gold-border bg-[#121212] p-6 sm:p-8 shadow-2xl space-y-6">
          <div className="text-center space-y-3">
            <div className="flex justify-center">
              <BrandLogo settings={settings} lang={lang} size="md" />
            </div>
            <h1 className="text-xl font-bold text-[#F2D675]">{t.adminLoginTitle}</h1>
            <p className="text-sm text-[#F5F2EA]/65">{t.adminLoginSubtitle}</p>
          </div>

          <form onSubmit={handleLoginSubmit} className="space-y-4">
            <div>
              <label htmlFor="admin-email" className="block text-sm font-medium mb-1.5">
                {t.email}
              </label>
              <input
                id="admin-email"
                type="email"
                dir="ltr"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full rounded-xl border border-white/10 bg-[#191815] px-3.5 py-2.5 text-sm text-[#F5F2EA] focus:border-[#D4AF37]/60 focus:outline-none min-h-[44px] text-start"
              />
            </div>

            <div>
              <label htmlFor="admin-password" className="block text-sm font-medium mb-1.5">
                {t.password}
              </label>
              <input
                id="admin-password"
                type="password"
                dir="ltr"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="w-full rounded-xl border border-white/10 bg-[#191815] px-3.5 py-2.5 text-sm text-[#F5F2EA] focus:border-[#D4AF37]/60 focus:outline-none min-h-[44px] text-start"
              />
            </div>

            {loginError && <p className="text-xs text-red-400">{loginError}</p>}

            <button
              type="submit"
              className="w-full rounded-xl gold-gradient-bg py-3 text-sm font-bold text-[#0A0A0A] hover:brightness-105 cursor-pointer min-h-[46px]"
            >
              {t.signIn}
            </button>
          </form>

          <p className="rounded-xl border border-white/10 bg-[#171612] p-3 text-xs leading-relaxed text-[#F5F2EA]/60">
            {t.adminDemoNote}
          </p>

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

  const filteredOrders =
    statusFilter === 'all' ? orders : orders.filter((o) => o.status === statusFilter);

  const filteredItems = items.filter((item) => {
    const matchCat = itemCatFilter === 'all' || item.categoryId === itemCatFilter;
    const q = itemSearch.trim().toLowerCase();
    const matchQ =
      !q ||
      item.nameAr.toLowerCase().includes(q) ||
      item.nameEn.toLowerCase().includes(q);
    return matchCat && matchQ;
  });

  const handleSaveItemForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;
    const cleanedVariants = (editingItem.variants ?? []).filter(
      (v) => v.labelAr.trim() || v.labelEn.trim()
    );
    const nextItem: MenuItem = {
      ...editingItem,
      variants: cleanedVariants.length > 0 ? cleanedVariants : undefined,
      price: Number(editingItem.price) || 0,
    };

    const exists = items.some((i) => i.id === nextItem.id);
    const updated = exists
      ? items.map((i) => (i.id === nextItem.id ? nextItem : i))
      : [...items, nextItem];

    onSaveItems(updated);
    setEditingItem(null);
    showToast(t.savedSuccess);
  };

  const handleMoveItem = (id: string, dir: -1 | 1) => {
    const sorted = [...items].sort((a, b) => a.sortOrder - b.sortOrder);
    const idx = sorted.findIndex((i) => i.id === id);
    const swapIdx = idx + dir;
    if (idx < 0 || swapIdx < 0 || swapIdx >= sorted.length) return;
    const tempOrder = sorted[idx].sortOrder;
    sorted[idx] = { ...sorted[idx], sortOrder: sorted[swapIdx].sortOrder };
    sorted[swapIdx] = { ...sorted[swapIdx], sortOrder: tempOrder };
    onSaveItems(sorted.sort((a, b) => a.sortOrder - b.sortOrder));
  };

  const handleSaveCatForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCat) return;
    const exists = categories.some((c) => c.id === editingCat.id);
    const updated = exists
      ? categories.map((c) => (c.id === editingCat.id ? editingCat : c))
      : [...categories, editingCat];
    onSaveCategories(updated);
    setEditingCat(null);
    showToast(t.savedSuccess);
  };

  const handleMoveCat = (id: string, dir: -1 | 1) => {
    const sorted = [...categories].sort((a, b) => a.sortOrder - b.sortOrder);
    const idx = sorted.findIndex((c) => c.id === id);
    const swapIdx = idx + dir;
    if (idx < 0 || swapIdx < 0 || swapIdx >= sorted.length) return;
    const copy = [...sorted];
    const [moved] = copy.splice(idx, 1);
    copy.splice(swapIdx, 0, moved);
    onSaveCategories(copy.map((c, i) => ({ ...c, sortOrder: i + 1 })));
  };

  const handleExportJson = () => {
    const payload = JSON.stringify({ settings, categories, items, orders }, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `al-atawla-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const tabs: Array<{ id: AdminTab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: t.tabOverview, icon: <LayoutDashboard className="h-4 w-4" /> },
    { id: 'orders', label: t.tabOrders, icon: <ShoppingBag className="h-4 w-4" /> },
    { id: 'items', label: t.tabItems, icon: <Package className="h-4 w-4" /> },
    { id: 'categories', label: t.tabCategories, icon: <Tags className="h-4 w-4" /> },
    { id: 'settings', label: t.tabSettings, icon: <Settings className="h-4 w-4" /> },
  ];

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
              {t.adminLoginTitle}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleLang}
              className="rounded-lg border border-white/10 px-3 h-9 text-xs font-medium text-[#F5F2EA]/80 hover:text-[#F2D675] cursor-pointer"
            >
              {lang === 'ar' ? 'EN' : 'ع'}
            </button>
            <button
              type="button"
              onClick={onExit}
              className="rounded-lg border gold-border px-3 h-9 text-xs font-medium text-[#F2D675] hover:bg-[#D4AF37]/10 cursor-pointer whitespace-nowrap"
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
                if (item.id === 'settings') setDraftSettings(settings);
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

      <main className="mx-auto max-w-7xl px-4 sm:px-6 py-6 sm:py-8">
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
                {filteredOrders.map((order) => (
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
                        {order.address && (
                          <p className="mt-1 text-xs text-[#F5F2EA]/70">{order.address}</p>
                        )}
                      </div>

                      <div className="text-end space-y-2">
                        <p className="text-base font-bold text-[#F2D675] tabular-nums">
                          {formatCurrency(order.total, lang, settings)}
                        </p>
                        <p className="text-[11px] text-[#F5F2EA]/50">
                          {new Date(order.createdAt).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB')}
                        </p>
                        <select
                          aria-label={statusLabel(order.status)}
                          value={order.status}
                          onChange={(e) => {
                            const updated = orders.map((o) =>
                              o.id === order.id
                                ? { ...o, status: e.target.value as OrderStatus }
                                : o
                            );
                            onSaveOrders(updated);
                            showToast(t.savedSuccess);
                          }}
                          className="rounded-lg border border-white/15 bg-[#181715] px-2.5 py-1.5 text-xs text-[#F5F2EA]"
                        >
                          <option value="new">{t.statusNew}</option>
                          <option value="confirmed">{t.statusConfirmed}</option>
                          <option value="completed">{t.statusCompleted}</option>
                          <option value="cancelled">{t.statusCancelled}</option>
                        </select>
                      </div>
                    </div>

                    <div className="border-t border-white/[0.06] pt-3 space-y-1 text-xs text-[#F5F2EA]/80">
                      {order.items.map((line) => (
                        <div key={line.cartKey} className="flex justify-between gap-2">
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
                      ))}
                      {order.notes && (
                        <p className="pt-1.5 text-[#F2D675]/80">{order.notes}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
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
                onClick={() =>
                  setEditingItem({
                    id: `item-${Date.now()}`,
                    categoryId: categories[0]?.id ?? 'grills',
                    nameAr: '',
                    nameEn: '',
                    descriptionAr: '',
                    descriptionEn: '',
                    price: 50,
                    imageUrl: IMG_GRILLS,
                    available: true,
                    badges: [],
                    sortOrder: items.length + 1,
                  })
                }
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
                        onClick={() => {
                          onSaveItems(
                            items.map((i) =>
                              i.id === item.id ? { ...i, available: !i.available } : i
                            )
                          );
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
                        onClick={() => setEditingItem({ ...item, variants: item.variants ? [...item.variants] : [] })}
                        className="rounded-lg border border-white/10 px-2.5 py-1.5 text-xs hover:border-[#D4AF37]/50 hover:text-[#F2D675] cursor-pointer"
                      >
                        {t.edit}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onSaveItems(items.filter((i) => i.id !== item.id));
                          showToast(t.savedSuccess);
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
                        onClick={() => {
                          onSaveCategories(categories.filter((c) => c.id !== cat.id));
                          showToast(t.savedSuccess);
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

        {tab === 'settings' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onSaveSettings(draftSettings);
              showToast(t.savedSuccess);
            }}
            className="max-w-2xl space-y-5 rounded-2xl border border-white/10 bg-[#121212] p-5 sm:p-6"
          >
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
                <span>رسوم التوصيل (ج.م)</span>
                <input
                  type="number"
                  min={0}
                  value={draftSettings.deliveryFee}
                  onChange={(e) =>
                    setDraftSettings({ ...draftSettings, deliveryFee: Number(e.target.value) || 0 })
                  }
                  className="w-full rounded-xl border border-white/10 bg-[#181715] px-3.5 py-2.5 text-sm tabular-nums"
                />
              </label>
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
                        const dataUrl = await fileToDataUrl(file);
                        setDraftSettings({ ...draftSettings, logoUrl: dataUrl });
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
                  onClick={() => {
                    onResetDefaults();
                    showToast(t.savedSuccess);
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
                type="number"
                min={0}
                placeholder="السعر (EGP)"
                value={editingItem.price}
                onChange={(e) =>
                  setEditingItem({ ...editingItem, price: Number(e.target.value) || 0 })
                }
                className="rounded-xl border border-white/10 bg-[#181715] px-3 py-2.5 text-sm tabular-nums"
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
                    const next: ItemVariant[] = [
                      ...(editingItem.variants ?? []),
                      { id: `v-${Date.now()}`, labelAr: '', labelEn: '', price: editingItem.price },
                    ];
                    setEditingItem({ ...editingItem, variants: next });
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
                    type="number"
                    min={0}
                    value={v.price}
                    onChange={(e) => {
                      const next = [...(editingItem.variants ?? [])];
                      next[i] = { ...v, price: Number(e.target.value) || 0 };
                      setEditingItem({ ...editingItem, variants: next });
                    }}
                    className="col-span-3 rounded-lg border border-white/10 bg-[#181715] px-2 py-2 text-xs tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const next = (editingItem.variants ?? []).filter((_, idx) => idx !== i);
                      setEditingItem({ ...editingItem, variants: next });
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
                    const dataUrl = await fileToDataUrl(file);
                    setEditingItem({ ...editingItem, imageUrl: dataUrl });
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
