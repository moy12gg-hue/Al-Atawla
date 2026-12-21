import {
  DEFAULT_CATEGORIES,
  DEFAULT_MENU_ITEMS,
  DEFAULT_SETTINGS,
  IMG_APPETIZERS,
  IMG_BREAD,
  IMG_BURGER,
  IMG_CREPE,
  IMG_CRISPY,
  IMG_FATTAH,
  IMG_FINO,
  IMG_FRIES,
  IMG_GRILLED_CHICKEN,
  IMG_GRILLS,
  IMG_HAWAWSHI,
  IMG_HERO,
  IMG_KOFTA,
  IMG_LIVER,
  IMG_PASTA,
  IMG_PIZZA,
  IMG_PIZZA_CHEESE,
  IMG_PIZZA_CHICKEN,
  IMG_PIZZA_TUNA,
  IMG_RICE,
  IMG_SALAD,
  IMG_SHISH,
  IMG_SPICY_TOUMEYA,
  IMG_SYRIAN,
  IMG_TAHINI,
  IMG_TOUMEYA,
} from '../data/seedMenu';
import type {
  CartItem,
  Category,
  Language,
  MenuItem,
  OrderRecord,
  RestaurantSettings,
} from '../types';

const LEGACY_IMAGE_MAP: Record<string, string> = {
  '/src/assets/images/hero_grills_platter_1797706641084.jpg': IMG_HERO,
  '/src/assets/images/cat_grills_meals_1797706643347.jpg': IMG_GRILLS,
  '/src/assets/images/cat_shawarma_syrian_1797706641833.jpg': IMG_SYRIAN,
  '/src/assets/images/cat_pizza_crepe_1797706642022.jpg': IMG_PIZZA,
  '/src/assets/images/cat_hawawshi_burger_1797706644454.jpg': IMG_HAWAWSHI,
  '/src/assets/images/cat_fattah_pasta_1797706643355.jpg': IMG_FATTAH,
  '/src/assets/images/egyptian_fattah_pasta_real_1797708827663.jpg': IMG_FATTAH,
  '/src/assets/images/egyptian_grills_real_1797708826146.jpg': IMG_GRILLS,
  '/src/assets/images/egyptian_kofta_real_1797709229185.jpg': IMG_KOFTA,
  '/src/assets/images/egyptian_grilled_chicken_real_1797709229841.jpg': IMG_GRILLED_CHICKEN,
  '/src/assets/images/egyptian_shawarma_real_1797708828709.jpg': IMG_SYRIAN,
  '/src/assets/images/egyptian_crispy_chicken_real_1797709031782.jpg': IMG_CRISPY,
  '/src/assets/images/egyptian_liver_real_1797709228762.jpg': IMG_LIVER,
  '/src/assets/images/egyptian_liver_clean.jpg': IMG_LIVER,
  '/src/assets/images/egyptian_fino_real_1797709230015.jpg': IMG_FINO,
  '/src/assets/images/egyptian_pizza_real_1797708826373.jpg': IMG_PIZZA,
  '/src/assets/images/egyptian_pizza_cheese_real_1797709033293.jpg': IMG_PIZZA_CHEESE,
  '/src/assets/images/egyptian_pizza_chicken_real_1797709230105.jpg': IMG_PIZZA_CHICKEN,
  '/src/assets/images/egyptian_pizza_tuna_real_1797709229904.jpg': IMG_PIZZA_TUNA,
  '/src/assets/images/egyptian_crepe_real_1797708825060.jpg': IMG_CREPE,
  '/src/assets/images/egyptian_hawawshi_real_1797708829136.jpg': IMG_HAWAWSHI,
  '/src/assets/images/egyptian_burger_real_1797709030540.jpg': IMG_BURGER,
  '/src/assets/images/egyptian_fattah_real_1797709031232.jpg': IMG_FATTAH,
  '/src/assets/images/egyptian_pasta_real_1797709031275.jpg': IMG_PASTA,
  '/src/assets/images/egyptian_appetizers_real_1797709034461.jpg': IMG_APPETIZERS,
  '/src/assets/images/menu_grills_fresh_1797709957513.jpg': IMG_GRILLS,
  '/src/assets/images/menu_shawarma_fresh_1797709957418.jpg': IMG_SYRIAN,
  '/src/assets/images/menu_pizza_fresh_1797709958277.jpg': IMG_PIZZA,
  '/src/assets/images/menu_crepe_fresh_1797709958451.jpg': IMG_CREPE,
};

const KNOWN_SEED_URLS = new Set([
  ...Object.keys(LEGACY_IMAGE_MAP),
  IMG_HERO,
  IMG_GRILLS,
  IMG_KOFTA,
  IMG_GRILLED_CHICKEN,
  IMG_SHISH,
  IMG_SYRIAN,
  IMG_CRISPY,
  IMG_LIVER,
  IMG_FINO,
  IMG_PIZZA,
  IMG_PIZZA_CHEESE,
  IMG_PIZZA_CHICKEN,
  IMG_PIZZA_TUNA,
  IMG_CREPE,
  IMG_HAWAWSHI,
  IMG_BURGER,
  IMG_FATTAH,
  IMG_PASTA,
  IMG_APPETIZERS,
  IMG_TOUMEYA,
  IMG_SPICY_TOUMEYA,
  IMG_TAHINI,
  IMG_BREAD,
  IMG_RICE,
  IMG_FRIES,
  IMG_SALAD,
]);

export function isSeedImageUrl(url: string): boolean {
  return KNOWN_SEED_URLS.has(url);
}

const DEFAULT_ITEM_IMG_MAP = new Map<string, string>(
  DEFAULT_MENU_ITEMS.map((item) => [item.id, item.imageUrl])
);

const DEFAULT_CAT_IMG_MAP = new Map<string, string | undefined>(
  DEFAULT_CATEGORIES.map((cat) => [cat.id, cat.imageUrl])
);

function migrateImageUrl(
  url: string | undefined,
  categoryId?: string,
  itemId?: string
): string | undefined {
  if (!url) return url;
  if (!KNOWN_SEED_URLS.has(url)) return url;
  if (itemId && DEFAULT_ITEM_IMG_MAP.has(itemId)) {
    return DEFAULT_ITEM_IMG_MAP.get(itemId);
  }
  if (categoryId && DEFAULT_CAT_IMG_MAP.has(categoryId)) {
    return DEFAULT_CAT_IMG_MAP.get(categoryId) ?? url;
  }
  return LEGACY_IMAGE_MAP[url] ?? url;
}

const KEYS = {
  language: 'atawla_lang_v1',
  cart: 'atawla_cart_v1',
  categories: 'atawla_categories_v1',
  items: 'atawla_items_v1',
  settings: 'atawla_settings_v1',
  orders: 'atawla_orders_v1',
  favorites: 'atawla_favorites_v1',
  trackedOrders: 'atawla_tracked_orders_v1',
  recentOrders: 'atawla_recent_orders_v1',
  orderSound: 'atawla_admin_sound_v1',
} as const;

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors gracefully
  }
}

/**
 * Storage repository adapter.
 * Currently backed by localStorage so the entire app works immediately.
 * When connecting Supabase/PostgreSQL later, swap these functions to call
 * Supabase tables + Auth + Storage without changing any UI component.
 */
export const storage = {
  getLanguage(): Language {
    const val = localStorage.getItem(KEYS.language);
    return val === 'en' ? 'en' : 'ar';
  },
  setLanguage(lang: Language): void {
    localStorage.setItem(KEYS.language, lang);
  },

  getCart(): CartItem[] {
    const data = readJson<CartItem[]>(KEYS.cart, []);
    return data.map((line) => ({
      ...line,
      imageUrl: migrateImageUrl(line.imageUrl, undefined, line.itemId) ?? line.imageUrl,
    }));
  },
  setCart(cart: CartItem[]): void {
    writeJson(KEYS.cart, cart);
  },

  getCategories(): Category[] {
    const data = readJson<Category[] | null>(KEYS.categories, null);
    if (!data || data.length === 0) return DEFAULT_CATEGORIES;
    return data.map((cat) => ({
      ...cat,
      imageUrl: migrateImageUrl(cat.imageUrl, cat.id),
    }));
  },
  setCategories(categories: Category[]): void {
    writeJson(KEYS.categories, categories);
  },

  getItems(): MenuItem[] {
    const data = readJson<MenuItem[] | null>(KEYS.items, null);
    if (!data || data.length === 0) return DEFAULT_MENU_ITEMS;
    return data.map((item) => ({
      ...item,
      imageUrl: migrateImageUrl(item.imageUrl, item.categoryId, item.id) ?? item.imageUrl,
    }));
  },
  setItems(items: MenuItem[]): void {
    writeJson(KEYS.items, items);
  },

  getSettings(): RestaurantSettings {
    const data = readJson<Partial<RestaurantSettings> | null>(KEYS.settings, null);
    if (!data) return DEFAULT_SETTINGS;
    return {
      ...DEFAULT_SETTINGS,
      ...data,
      logoUrl: data.logoUrl ? data.logoUrl : DEFAULT_SETTINGS.logoUrl,
    };
  },
  setSettings(settings: RestaurantSettings): void {
    writeJson(KEYS.settings, settings);
  },

  getOrders(): OrderRecord[] {
    return readJson<OrderRecord[]>(KEYS.orders, []);
  },
  setOrders(orders: OrderRecord[]): void {
    writeJson(KEYS.orders, orders);
  },
  addOrder(order: OrderRecord): OrderRecord[] {
    const updated = [order, ...this.getOrders()];
    this.setOrders(updated);
    return updated;
  },

  getFavorites(): string[] {
    return readJson<string[]>(KEYS.favorites, []);
  },
  setFavorites(ids: string[]): void {
    writeJson(KEYS.favorites, ids);
  },

  getTrackedOrderRefs(): string[] {
    return readJson<string[]>(KEYS.trackedOrders, []);
  },
  addTrackedOrderRef(reference: string): string[] {
    const clean = reference.trim().toUpperCase().replace(/^#/, '');
    if (!clean) return this.getTrackedOrderRefs();
    const next = [clean, ...this.getTrackedOrderRefs().filter((r) => r !== clean)].slice(0, 5);
    writeJson(KEYS.trackedOrders, next);
    return next;
  },

  getRecentOrders(): OrderRecord[] {
    return readJson<OrderRecord[]>(KEYS.recentOrders, []);
  },
  addRecentOrder(order: OrderRecord): OrderRecord[] {
    const cleanRef = order.reference.trim().toUpperCase().replace(/^#/, '');
    const next = [
      { ...order, reference: cleanRef },
      ...this.getRecentOrders().filter((o) => o.reference.toUpperCase() !== cleanRef),
    ].slice(0, 5);
    writeJson(KEYS.recentOrders, next);
    return next;
  },

  getOrderSoundEnabled(): boolean {
    const raw = localStorage.getItem(KEYS.orderSound);
    if (raw === null) return true;
    return raw === 'true';
  },
  setOrderSoundEnabled(enabled: boolean): void {
    localStorage.setItem(KEYS.orderSound, enabled ? 'true' : 'false');
  },

  resetMenuDefaults(): {
    categories: Category[];
    items: MenuItem[];
    settings: RestaurantSettings;
  } {
    writeJson(KEYS.categories, DEFAULT_CATEGORIES);
    writeJson(KEYS.items, DEFAULT_MENU_ITEMS);
    writeJson(KEYS.settings, DEFAULT_SETTINGS);
    return {
      categories: DEFAULT_CATEGORIES,
      items: DEFAULT_MENU_ITEMS,
      settings: DEFAULT_SETTINGS,
    };
  },
};
