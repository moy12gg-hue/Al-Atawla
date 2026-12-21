import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Check, Clock } from 'lucide-react';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import type {
  CartItem,
  CashierRecord,
  Category,
  Coupon,
  DayShift,
  ItemAddon,
  ItemVariant,
  Language,
  MenuItem,
  OrderRecord,
  OrderStatus,
  RestaurantSettings,
  Review,
  ItemRatingSummary,
  StaffRole,
} from './types';
import {
  DEFAULT_CATEGORIES,
  DEFAULT_MENU_ITEMS,
  DEFAULT_SETTINGS,
} from './data/seedMenu';
import { auth, googleProvider, testConnection } from './lib/firebase';
import {
  checkUserRole,
  createDayShiftInDb,
  createOrderInDb,
  createReviewInDb,
  deleteCashierInDb,
  deleteCategoryInDb,
  deleteCouponInDb,
  deleteDayShiftWithOrdersInDb,
  deleteMenuItemInDb,
  deleteOrderInDb,
  deleteReviewInDb,
  fetchCatalog,
  fetchReviews,
  fetchUserFavoritesFromDb,
  saveCategoryOrderInDb,
  saveSettingsToDb,
  saveUserFavoritesToDb,
  seedDefaultMenuToFirestore,
  subscribeAdminCoupons,
  subscribeAdminOrders,
  subscribeCashiers,
  subscribeDayShifts,
  swapMenuItemOrderInDb,
  toggleMenuItemAvailabilityInDb,
  updateOrderStatusInDb,
  upsertCashierInDb,
  upsertCategoryInDb,
  upsertCouponInDb,
  upsertMenuItemInDb,
} from './lib/firebaseDb';
import { storage } from './lib/storage';
import { strings } from './lib/i18n';
import { Header } from './components/Header';
import { HeroSection } from './components/HeroSection';
import { CategoryNav } from './components/CategoryNav';
import { MenuCard } from './components/MenuCard';
import { ItemDetailModal } from './components/ItemDetailModal';
import { CartDrawer } from './components/CartDrawer';
import { CheckoutModal } from './components/CheckoutModal';
import { FloatingActions } from './components/FloatingActions';
import { InfoFooter } from './components/InfoFooter';
import { PrintedMenuModal } from './components/PrintedMenuModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { OrderTrackerModal } from './components/OrderTrackerModal';
import { AdminDashboard } from './components/AdminDashboard';
import { FlyToCartLayer, type FlyingCartItem } from './components/FlyToCartLayer';
import { SplashScreen } from './components/SplashScreen';
import { FeaturedCarousel } from './components/FeaturedCarousel';
import { CategoryBanner } from './components/CategoryBanner';
import { MobileCartBar } from './components/MobileCartBar';
import { ReviewsShowcase } from './components/ReviewsShowcase';

export default function App() {
  const [lang, setLang] = useState<Language>(() => storage.getLanguage());
  const [categories, setCategories] = useState<Category[]>(() => storage.getCategories());
  const [items, setItems] = useState<MenuItem[]>(() => storage.getItems());
  const [settings, setSettings] = useState<RestaurantSettings>(() => storage.getSettings());
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [dayShifts, setDayShifts] = useState<DayShift[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [cashiers, setCashiers] = useState<CashierRecord[]>([]);
  const [cart, setCart] = useState<CartItem[]>(() => storage.getCart());
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => storage.getFavorites());
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false);

  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [staffRole, setStaffRole] = useState<StaffRole | null>(null);
  const isAdmin = staffRole === 'admin';
  const [checkingAdmin, setCheckingAdmin] = useState(false);
  const [isDbEmpty, setIsDbEmpty] = useState(false);

  const isAdminPath = () => {
    const cleanPath = window.location.pathname.replace(/\/+$/, '');
    return cleanPath === '/admin';
  };

  const [view, setView] = useState<'store' | 'admin'>(() =>
    isAdminPath() ? 'admin' : 'store'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategoryId, setActiveCategoryId] = useState<string>(
    () => storage.getCategories()[0]?.id ?? 'grills'
  );
  const [selectedItem, setSelectedItem] = useState<MenuItem | null>(null);
  const [focusReviews, setFocusReviews] = useState(false);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [printedMenuOpen, setPrintedMenuOpen] = useState(false);
  const [trackerOpen, setTrackerOpen] = useState(false);
  const [trackerRef, setTrackerRef] = useState<string | null>(null);
  const [recentOrderRefs, setRecentOrderRefs] = useState<string[]>(() =>
    storage.getTrackedOrderRefs()
  );
  const [recentOrders, setRecentOrders] = useState<OrderRecord[]>(() =>
    storage.getRecentOrders()
  );
  const [addedToastName, setAddedToastName] = useState<string | null>(null);
  const addedToastTimer = useRef<number | null>(null);
  const [flyingItems, setFlyingItems] = useState<FlyingCartItem[]>([]);
  const [cartBounceKey, setCartBounceKey] = useState(0);

  const isScrollingToSection = useRef(false);

  // Sync view strictly with direct /admin URL path
  useEffect(() => {
    const onPopState = () => {
      setView(isAdminPath() ? 'admin' : 'store');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const handleExitAdmin = useCallback(() => {
    setView('store');
    if (isAdminPath()) {
      window.history.pushState(null, '', '/');
    }
  }, []);

  const favoriteSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);

  const sortedCategories = useMemo(
    () => [...categories].sort((a, b) => a.sortOrder - b.sortOrder),
    [categories]
  );

  // Sync RTL/LTR direction and document title with selected language
  useEffect(() => {
    storage.setLanguage(lang);
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.title =
      lang === 'ar'
        ? `${settings.nameAr} | ${settings.nameEn} — مشويات وأكلات سورية`
        : `${settings.nameEn} | ${settings.nameAr} — Charcoal Grills & Syrian Food`;
  }, [lang, settings.nameAr, settings.nameEn]);

  // Boot Firebase connection check, auth listener, and public catalog fetch
  useEffect(() => {
    void testConnection();
    const unsub = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);
      if (user) {
        const remoteFavs = await fetchUserFavoritesFromDb(user.uid);
        if (remoteFavs.length > 0) {
          setFavoriteIds((prev) => Array.from(new Set([...prev, ...remoteFavs])));
        }
      } else {
        setStaffRole(null);
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Verify admin or cashier authorization strictly against Firestore rules when on /admin
  useEffect(() => {
    if (view !== 'admin' || !authReady) return;
    if (!currentUser) {
      setStaffRole(null);
      setCheckingAdmin(false);
      return;
    }
    let active = true;
    setCheckingAdmin(true);
    checkUserRole(currentUser)
      .then((role) => {
        if (active) setStaffRole(role);
      })
      .finally(() => {
        if (active) setCheckingAdmin(false);
      });
    return () => {
      active = false;
    };
  }, [view, authReady, currentUser]);

  useEffect(() => {
    let active = true;
    fetchCatalog()
      .then((snap) => {
        if (!active) return;
        setIsDbEmpty(snap.isEmpty);
        if (snap.isEmpty) {
          setCategories(DEFAULT_CATEGORIES);
          setItems(DEFAULT_MENU_ITEMS);
          setSettings(DEFAULT_SETTINGS);
          storage.setCategories(DEFAULT_CATEGORIES);
          storage.setItems(DEFAULT_MENU_ITEMS);
          storage.setSettings(DEFAULT_SETTINGS);
          setActiveCategoryId(DEFAULT_CATEGORIES[0].id);
          return;
        }
        if (snap.settings) {
          setSettings(snap.settings);
          storage.setSettings(snap.settings);
        }
        if (snap.categories.length > 0) {
          setCategories(snap.categories);
          storage.setCategories(snap.categories);
          setActiveCategoryId((prev) =>
            snap.categories.some((c) => c.id === prev) ? prev : snap.categories[0].id
          );
        }
        if (snap.items.length > 0) {
          setItems(snap.items);
          storage.setItems(snap.items);
        }
      })
      .catch(() => {
        // Keep cached/default catalog displayed when offline
      });
    fetchReviews()
      .then((list) => {
        if (active) setReviews(list);
      })
      .catch(() => {
        // Keep empty review list when offline or unavailable
      });
    return () => {
      active = false;
    };
  }, []);

  // Live orders & saved daily shifts for staff; coupons & cashiers strictly for admin
  const adminUid = currentUser?.uid;
  useEffect(() => {
    if (view !== 'admin' || !authReady || !staffRole || !adminUid) return;
    const unsubOrders = subscribeAdminOrders(
      (liveOrders) => setOrders(liveOrders),
      () => {
        // Structured error logged in subscribeAdminOrders
      }
    );
    const unsubShifts = subscribeDayShifts(
      (liveShifts) => setDayShifts(liveShifts),
      () => {
        // Structured error logged in subscribeDayShifts
      }
    );
    const unsubCoupons =
      staffRole === 'admin'
        ? subscribeAdminCoupons(
            (liveCoupons) => setCoupons(liveCoupons),
            () => {
              // Structured error logged in subscribeAdminCoupons
            }
          )
        : () => {};
    const unsubCashiers =
      staffRole === 'admin'
        ? subscribeCashiers(
            (liveCashiers) => setCashiers(liveCashiers),
            () => {
              // Structured error logged in subscribeCashiers
            }
          )
        : () => {};
    return () => {
      unsubOrders();
      unsubShifts();
      unsubCoupons();
      unsubCashiers();
    };
  }, [view, authReady, staffRole, adminUid]);

  // Persist cart automatically (local draft)
  useEffect(() => {
    storage.setCart(cart);
  }, [cart]);

  // Persist favorites locally and debounce sync to Firestore when signed in
  const favSyncTimer = useRef<number | null>(null);
  useEffect(() => {
    storage.setFavorites(favoriteIds);
    if (!authReady || !adminUid) return;
    if (favSyncTimer.current !== null) {
      window.clearTimeout(favSyncTimer.current);
    }
    favSyncTimer.current = window.setTimeout(() => {
      saveUserFavoritesToDb(adminUid, favoriteIds).catch(() => {});
      favSyncTimer.current = null;
    }, 1000);
    return () => {
      if (favSyncTimer.current !== null) {
        window.clearTimeout(favSyncTimer.current);
      }
    };
  }, [favoriteIds, authReady, adminUid]);

  const toggleFavorite = useCallback((itemId: string) => {
    setFavoriteIds((prev) =>
      prev.includes(itemId) ? prev.filter((id) => id !== itemId) : [...prev, itemId]
    );
  }, []);

  // Scroll-spy for category sections
  useEffect(() => {
    if (view !== 'store' || searchQuery.trim() || showFavoritesOnly) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (isScrollingToSection.current) return;
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]) {
          const id = visible[0].target.getAttribute('data-cat-section');
          if (id) setActiveCategoryId(id);
        }
      },
      { rootMargin: '-140px 0px -60% 0px', threshold: [0, 0.25] }
    );

    const nodes = document.querySelectorAll('[data-cat-section]');
    nodes.forEach((n) => observer.observe(n));
    return () => observer.disconnect();
  }, [view, searchQuery, showFavoritesOnly, sortedCategories]);

  const filteredByCategory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sortedCategories
      .map((category) => {
        const catItems = items
          .filter((item) => item.categoryId === category.id)
          .filter((item) => (!showFavoritesOnly ? true : favoriteSet.has(item.id)))
          .filter((item) => {
            if (!q) return true;
            return (
              item.nameAr.toLowerCase().includes(q) ||
              item.nameEn.toLowerCase().includes(q) ||
              item.descriptionAr.toLowerCase().includes(q) ||
              item.descriptionEn.toLowerCase().includes(q)
            );
          })
          .sort((a, b) => a.sortOrder - b.sortOrder);
        return { category, items: catItems };
      })
      .filter((group) => group.items.length > 0);
  }, [sortedCategories, items, searchQuery, showFavoritesOnly, favoriteSet]);

  const categoryItemCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const item of items) {
      counts[item.categoryId] = (counts[item.categoryId] ?? 0) + 1;
    }
    return counts;
  }, [items]);

  const visibleItems = useMemo(
    () => filteredByCategory.flatMap((group) => group.items),
    [filteredByCategory]
  );

  const selectedIndex = useMemo(
    () => (selectedItem ? visibleItems.findIndex((i) => i.id === selectedItem.id) : -1),
    [selectedItem, visibleItems]
  );

  const reviewsByItem = useMemo(() => {
    const map: Record<string, Review[]> = {};
    for (const rev of reviews) {
      if (!map[rev.itemId]) map[rev.itemId] = [];
      map[rev.itemId].push(rev);
    }
    return map;
  }, [reviews]);

  const ratingSummaries = useMemo(() => {
    const map: Record<string, ItemRatingSummary> = {};
    for (const [itemId, list] of Object.entries(reviewsByItem)) {
      if (list.length === 0) continue;
      const sum = list.reduce((acc, r) => acc + r.rating, 0);
      const withComment = list.find((r) => r.comment.trim().length > 0);
      map[itemId] = {
        average: sum / list.length,
        count: list.length,
        latestComment: withComment?.comment,
        latestAuthor: withComment?.authorName,
      };
    }
    return map;
  }, [reviewsByItem]);

  const handleOpenDetail = useCallback((item: MenuItem) => {
    setFocusReviews(false);
    setSelectedItem(item);
  }, []);

  const handleOpenReviews = useCallback((item: MenuItem) => {
    setFocusReviews(true);
    setSelectedItem(item);
  }, []);

  const handleSubmitReview = useCallback(
    async (input: { itemId: string; authorName: string; rating: number; comment: string }) => {
      const created = await createReviewInDb(input, currentUser?.uid);
      setReviews((prev) => [created, ...prev]);
    },
    [currentUser?.uid]
  );

  const handleDeleteReview = useCallback(async (reviewId: string) => {
    await deleteReviewInDb(reviewId);
    setReviews((prev) => prev.filter((r) => r.id !== reviewId));
  }, []);

  const handlePrevItem = useCallback(() => {
    if (visibleItems.length < 2 || selectedIndex < 0) return;
    const prevIdx = (selectedIndex - 1 + visibleItems.length) % visibleItems.length;
    setFocusReviews(false);
    setSelectedItem(visibleItems[prevIdx]);
  }, [visibleItems, selectedIndex]);

  const handleNextItem = useCallback(() => {
    if (visibleItems.length < 2 || selectedIndex < 0) return;
    const nextIdx = (selectedIndex + 1) % visibleItems.length;
    setFocusReviews(false);
    setSelectedItem(visibleItems[nextIdx]);
  }, [visibleItems, selectedIndex]);

  useEffect(() => {
    return () => {
      if (addedToastTimer.current !== null) {
        window.clearTimeout(addedToastTimer.current);
      }
    };
  }, []);

  const cartCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  const cartSubtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0),
    [cart]
  );

  const cartQtyByItemId = useMemo(() => {
    const map: Record<string, number> = {};
    for (const line of cart) {
      map[line.itemId] = (map[line.itemId] ?? 0) + line.quantity;
    }
    return map;
  }, [cart]);

  const featuredItems = useMemo(() => {
    const available = items.filter((i) => i.available);
    const badged = available.filter(
      (i) => i.badges?.includes('best_seller') || i.badges?.includes('new')
    );
    if (badged.length >= 4) return badged.slice(0, 10);
    const rated = [...available]
      .filter((i) => (ratingSummaries[i.id]?.count ?? 0) > 0)
      .sort((a, b) => (ratingSummaries[b.id]?.average ?? 0) - (ratingSummaries[a.id]?.average ?? 0));
    const merged = Array.from(new Map([...badged, ...rated, ...available].map((i) => [i.id, i])).values());
    return merged.slice(0, 10);
  }, [items, ratingSummaries]);

  const launchFlyToCart = useCallback((imageUrl: string, sourceRect?: DOMRect) => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || !sourceRect) {
      setCartBounceKey((k) => k + 1);
      return;
    }

    const targetEl = document.querySelector('[data-cart-target="header"]');
    if (!targetEl) {
      setCartBounceKey((k) => k + 1);
      return;
    }

    const targetRect = targetEl.getBoundingClientRect();
    const id = `fly-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setFlyingItems((prev) => [
      ...prev.slice(-5),
      {
        id,
        imageUrl,
        startX: sourceRect.left + sourceRect.width / 2,
        startY: sourceRect.top + sourceRect.height / 2,
        targetX: targetRect.left + targetRect.width / 2,
        targetY: targetRect.top + targetRect.height / 2,
      },
    ]);
  }, []);

  const handleFlyLand = useCallback((id: string) => {
    setFlyingItems((prev) => prev.filter((item) => item.id !== id));
    setCartBounceKey((k) => k + 1);
  }, []);

  const addToCart = useCallback(
    (
      item: MenuItem,
      variant: ItemVariant | undefined,
      quantity: number,
      notes: string,
      sourceRect?: DOMRect,
      selectedAddons?: ItemAddon[]
    ) => {
      const cleanAddons = selectedAddons && selectedAddons.length > 0 ? selectedAddons : undefined;
      const addonsKey = cleanAddons
        ? cleanAddons
            .map((a) => a.id)
            .sort()
            .join(',')
        : 'no-addons';
      const addonsTotal = cleanAddons
        ? cleanAddons.reduce((sum, a) => sum + (Number(a.price) || 0), 0)
        : 0;
      const unitPrice = (variant ? variant.price : item.price) + addonsTotal;
      const cartKey = `${item.id}::${variant?.id ?? 'base'}::${addonsKey}::${notes}`;
      setCart((prev) => {
        const existing = prev.find((line) => line.cartKey === cartKey);
        if (existing) {
          return prev.map((line) =>
            line.cartKey === cartKey
              ? { ...line, quantity: line.quantity + quantity }
              : line
          );
        }
        return [
          ...prev,
          {
            cartKey,
            itemId: item.id,
            nameAr: item.nameAr,
            nameEn: item.nameEn,
            imageUrl: item.imageUrl,
            variantId: variant?.id,
            variantLabelAr: variant?.labelAr,
            variantLabelEn: variant?.labelEn,
            addons: cleanAddons,
            unitPrice,
            quantity,
            notes: notes || undefined,
          },
        ];
      });
      launchFlyToCart(item.imageUrl, sourceRect);
      setAddedToastName(lang === 'ar' ? item.nameAr : item.nameEn);
      if (addedToastTimer.current !== null) {
        window.clearTimeout(addedToastTimer.current);
      }
      addedToastTimer.current = window.setTimeout(() => {
        setAddedToastName(null);
        addedToastTimer.current = null;
      }, 1000);
    },
    [lang, launchFlyToCart]
  );

  const handleQuickAdd = useCallback(
    (item: MenuItem, sourceRect?: DOMRect) => {
      addToCart(item, undefined, 1, '', sourceRect);
    },
    [addToCart]
  );

  const updateCartQty = (cartKey: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((line) =>
          line.cartKey === cartKey ? { ...line, quantity: line.quantity + delta } : line
        )
        .filter((line) => line.quantity > 0)
    );
  };

  const updateItemCartQty = useCallback((itemId: string, delta: number) => {
    setCart((prev) => {
      // Find the matching simple/last line for this menu item
      let targetIdx = -1;
      for (let i = prev.length - 1; i >= 0; i -= 1) {
        if (prev[i].itemId === itemId) {
          targetIdx = i;
          break;
        }
      }
      if (targetIdx < 0) return prev;
      const target = prev[targetIdx];
      const nextQty = target.quantity + delta;
      if (nextQty <= 0) {
        return prev.filter((_, idx) => idx !== targetIdx);
      }
      return prev.map((line, idx) =>
        idx === targetIdx ? { ...line, quantity: nextQty } : line
      );
    });
  }, []);

  const handleUpsellQuickAdd = useCallback(
    (item: MenuItem) => {
      const defaultVariant =
        item.variants && item.variants.length > 0
          ? [...item.variants].sort((a, b) => a.price - b.price)[0]
          : undefined;
      addToCart(item, defaultVariant, 1, '');
    },
    [addToCart]
  );

  const updateCartItemVariant = useCallback((cartKey: string, nextVariant: ItemVariant) => {
    setCart((prev) => {
      const target = prev.find((line) => line.cartKey === cartKey);
      if (!target) return prev;
      const addonsTotal = target.addons
        ? target.addons.reduce((sum, a) => sum + (Number(a.price) || 0), 0)
        : 0;
      const addonsKey =
        target.addons && target.addons.length > 0
          ? target.addons
              .map((a) => a.id)
              .sort()
              .join(',')
          : 'no-addons';
      const newCartKey = `${target.itemId}::${nextVariant.id}::${addonsKey}::${target.notes ?? ''}`;
      if (newCartKey === cartKey) return prev;

      const newUnitPrice = nextVariant.price + addonsTotal;
      const existingMatch = prev.find((line) => line.cartKey === newCartKey);
      if (existingMatch) {
        return prev
          .filter((line) => line.cartKey !== cartKey)
          .map((line) =>
            line.cartKey === newCartKey
              ? { ...line, quantity: line.quantity + target.quantity }
              : line
          );
      }

      return prev.map((line) =>
        line.cartKey === cartKey
          ? {
              ...line,
              cartKey: newCartKey,
              variantId: nextVariant.id,
              variantLabelAr: nextVariant.labelAr,
              variantLabelEn: nextVariant.labelEn,
              unitPrice: newUnitPrice,
            }
          : line
      );
    });
  }, []);

  const removeCartItem = (cartKey: string) => {
    setCart((prev) => prev.filter((line) => line.cartKey !== cartKey));
  };

  const openTracker = useCallback(
    (ref?: string) => {
      const targetRef = ref
        ? ref.trim().toUpperCase().replace(/^#/, '')
        : (storage.getTrackedOrderRefs()[0] ?? recentOrderRefs[0] ?? null);
      if (ref && targetRef) {
        setRecentOrderRefs(storage.addTrackedOrderRef(targetRef));
      }
      setTrackerRef(targetRef);
      setTrackerOpen(true);
    },
    [recentOrderRefs]
  );

  const handleOrderComplete = async (order: OrderRecord) => {
    const cleanRef = order.reference.trim().toUpperCase().replace(/^#/, '');
    const savedOrder = { ...order, reference: cleanRef };
    setRecentOrderRefs(storage.addTrackedOrderRef(cleanRef));
    setRecentOrders(storage.addRecentOrder(savedOrder));
    setTrackerRef(cleanRef);
    try {
      await createOrderInDb(savedOrder, currentUser?.uid);
    } finally {
      setCart([]);
    }
  };

  const handleReorder = useCallback(
    (order: OrderRecord) => {
      if (!order.items || order.items.length === 0) return;
      setCart((prev) => {
        const next = [...prev];
        for (const line of order.items) {
          const existingIdx = next.findIndex((i) => i.cartKey === line.cartKey);
          if (existingIdx >= 0) {
            next[existingIdx] = {
              ...next[existingIdx],
              quantity: Math.min(50, next[existingIdx].quantity + line.quantity),
            };
          } else {
            next.push({ ...line });
          }
        }
        return next;
      });
      setCartOpen(true);
      setAddedToastName(strings[lang].reorderedToast);
      if (addedToastTimer.current !== null) {
        window.clearTimeout(addedToastTimer.current);
      }
      addedToastTimer.current = window.setTimeout(() => {
        setAddedToastName(null);
        addedToastTimer.current = null;
      }, 1600);
    },
    [lang]
  );

  const scrollRafId = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (scrollRafId.current !== null) {
        window.cancelAnimationFrame(scrollRafId.current);
      }
    };
  }, []);

  const scrollToElement = useCallback((id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    const headerHeight = document.querySelector('header')?.offsetHeight ?? 64;
    const navHeight = id === 'menu' ? 0 : (document.getElementById('menu')?.offsetHeight ?? 64);
    const y = el.getBoundingClientRect().top + window.scrollY - (headerHeight + navHeight + (id === 'menu' ? 0 : 12));
    window.scrollTo({ top: Math.max(0, y), behavior: 'auto' });
  }, []);

  const handleSelectCategory = useCallback(
    (id: string) => {
      isScrollingToSection.current = true;
      if (scrollRafId.current !== null) {
        window.cancelAnimationFrame(scrollRafId.current);
      }

      const finish = () => {
        scrollToElement(`cat-${id}`);
        setActiveCategoryId(id);
        scrollRafId.current = window.requestAnimationFrame(() => {
          isScrollingToSection.current = false;
          scrollRafId.current = null;
        });
      };

      if (searchQuery || showFavoritesOnly) {
        setSearchQuery('');
        setShowFavoritesOnly(false);
        scrollRafId.current = window.requestAnimationFrame(finish);
      } else {
        finish();
      }
    },
    [searchQuery, showFavoritesOnly, scrollToElement]
  );

  const handleToggleFavoritesView = useCallback(() => {
    setShowFavoritesOnly((prev) => {
      const next = !prev;
      if (next) {
        scrollToElement('menu');
      }
      return next;
    });
  }, [scrollToElement]);

  const toggleLang = () => setLang((prev) => (prev === 'ar' ? 'en' : 'ar'));

  if (view === 'admin') {
    return (
      <AdminDashboard
        lang={lang}
        authReady={authReady && !checkingAdmin}
        user={currentUser}
        staffRole={staffRole}
        isDbEmpty={isDbEmpty}
        categories={sortedCategories}
        items={items}
        orders={orders}
        dayShifts={dayShifts}
        coupons={coupons}
        cashiers={cashiers}
        settings={settings}
        onGoogleLogin={async () => {
          await signInWithPopup(auth, googleProvider);
        }}
        onEmailPasswordLogin={async (email, password) => {
          await signInWithEmailAndPassword(auth, email, password);
        }}
        onLogout={async () => {
          await signOut(auth);
          setOrders([]);
          setDayShifts([]);
          setCoupons([]);
          setCashiers([]);
          setStaffRole(null);
        }}
        onExit={handleExitAdmin}
        onToggleLang={toggleLang}
        onSeedDatabase={async () => {
          await seedDefaultMenuToFirestore(
            DEFAULT_CATEGORIES,
            DEFAULT_MENU_ITEMS,
            DEFAULT_SETTINGS
          );
          setCategories(DEFAULT_CATEGORIES);
          setItems(DEFAULT_MENU_ITEMS);
          setSettings(DEFAULT_SETTINGS);
          storage.setCategories(DEFAULT_CATEGORIES);
          storage.setItems(DEFAULT_MENU_ITEMS);
          storage.setSettings(DEFAULT_SETTINGS);
          setIsDbEmpty(false);
        }}
        onUpsertCategory={async (cat) => {
          await upsertCategoryInDb(cat);
          setCategories((prev) => {
            const exists = prev.some((c) => c.id === cat.id);
            const next = exists ? prev.map((c) => (c.id === cat.id ? cat : c)) : [...prev, cat];
            storage.setCategories(next);
            return next;
          });
          setIsDbEmpty(false);
        }}
        onDeleteCategory={async (catId) => {
          await deleteCategoryInDb(catId);
          setCategories((prev) => {
            const next = prev.filter((c) => c.id !== catId);
            storage.setCategories(next);
            return next;
          });
        }}
        onReorderCategories={async (cats) => {
          await saveCategoryOrderInDb(cats);
          setCategories(cats);
          storage.setCategories(cats);
        }}
        onUpsertItem={async (nextItem) => {
          await upsertMenuItemInDb(nextItem);
          setItems((prev) => {
            const exists = prev.some((i) => i.id === nextItem.id);
            const next = exists
              ? prev.map((i) => (i.id === nextItem.id ? nextItem : i))
              : [...prev, nextItem];
            storage.setItems(next);
            return next;
          });
          setIsDbEmpty(false);
        }}
        onDeleteItem={async (itemId) => {
          await deleteMenuItemInDb(itemId);
          setItems((prev) => {
            const next = prev.filter((i) => i.id !== itemId);
            storage.setItems(next);
            return next;
          });
        }}
        onToggleItemAvailable={async (item, available) => {
          await toggleMenuItemAvailabilityInDb(item, available);
          setItems((prev) => {
            const next = prev.map((i) => (i.id === item.id ? { ...i, available } : i));
            storage.setItems(next);
            return next;
          });
        }}
        onSwapItemOrder={async (a, b) => {
          await swapMenuItemOrderInDb(a, b);
          setItems((prev) => {
            const next = prev
              .map((i) =>
                i.id === a.id
                  ? { ...i, sortOrder: b.sortOrder }
                  : i.id === b.id
                  ? { ...i, sortOrder: a.sortOrder }
                  : i
              )
              .sort((x, y) => x.sortOrder - y.sortOrder);
            storage.setItems(next);
            return next;
          });
        }}
        onUpdateOrderStatus={async (
          orderId: string,
          reference: string,
          status: OrderStatus
        ) => {
          await updateOrderStatusInDb(orderId, reference, status);
        }}
        onDeleteOrder={async (orderId: string, reference: string) => {
          if (!isAdmin) return;
          await deleteOrderInDb(orderId, reference);
        }}
        onStartNewDay={async (input) => {
          if (!isAdmin) return;
          await createDayShiftInDb(input);
        }}
        onDeleteDayShift={async (shiftId: string, ordersInShift: OrderRecord[]) => {
          if (!isAdmin) return;
          await deleteDayShiftWithOrdersInDb(shiftId, ordersInShift);
        }}
        onUpsertCoupon={async (coupon: Coupon) => {
          if (!isAdmin) return;
          await upsertCouponInDb(coupon);
        }}
        onDeleteCoupon={async (code: string) => {
          if (!isAdmin) return;
          await deleteCouponInDb(code);
        }}
        onUpsertCashier={async (email, name, active, isExisting) => {
          if (!isAdmin) return;
          await upsertCashierInDb(email, name, active, isExisting);
        }}
        onDeleteCashier={async (email) => {
          if (!isAdmin) return;
          await deleteCashierInDb(email);
        }}
        onSaveSettings={async (nextSettings) => {
          if (!isAdmin) return;
          await saveSettingsToDb(nextSettings);
          setSettings(nextSettings);
          storage.setSettings(nextSettings);
          setIsDbEmpty(false);
        }}
        onResetDefaults={async () => {
          await seedDefaultMenuToFirestore(
            DEFAULT_CATEGORIES,
            DEFAULT_MENU_ITEMS,
            DEFAULT_SETTINGS
          );
          setCategories(DEFAULT_CATEGORIES);
          setItems(DEFAULT_MENU_ITEMS);
          setSettings(DEFAULT_SETTINGS);
          storage.setCategories(DEFAULT_CATEGORIES);
          storage.setItems(DEFAULT_MENU_ITEMS);
          storage.setSettings(DEFAULT_SETTINGS);
          setIsDbEmpty(false);
        }}
      />
    );
  }

  const t = strings[lang];

  return (
    <div className={`min-h-dvh bg-[#0A0A0A] text-[#F5F2EA] ${cartCount > 0 ? 'pb-20 md:pb-0' : ''}`}>
      <SplashScreen settings={settings} lang={lang} />
      <OfflineIndicator lang={lang} />

      <Header
        settings={settings}
        lang={lang}
        cartCount={cartCount}
        cartBounceKey={cartBounceKey}
        hasTrackedOrder={recentOrderRefs.length > 0}
        onToggleLang={toggleLang}
        onOpenCart={() => setCartOpen(true)}
        onOpenTracker={() => openTracker()}
        onScrollTo={scrollToElement}
      />

      {settings.isOpen === false && (
        <div
          role="status"
          className="border-b border-amber-400/35 bg-amber-500/15 px-4 py-2.5 text-center text-xs sm:text-sm font-medium text-amber-100"
        >
          <span className="inline-flex items-center justify-center gap-2">
            <Clock className="h-4 w-4 shrink-0 text-amber-300" />
            <span>
              {(lang === 'ar' ? settings.closedMessageAr : settings.closedMessageEn) ||
                t.closedDefaultBanner}
            </span>
          </span>
        </div>
      )}

      <main>
        <HeroSection
          settings={settings}
          lang={lang}
          totalItems={items.length}
          totalCategories={sortedCategories.length}
          onBrowseMenu={() => scrollToElement('menu')}
          onOpenPrintedMenu={() => setPrintedMenuOpen(true)}
        />

        <CategoryNav
          categories={sortedCategories}
          itemCounts={categoryItemCounts}
          activeCategoryId={activeCategoryId}
          searchQuery={searchQuery}
          lang={lang}
          favoriteCount={favoriteIds.length}
          showFavoritesOnly={showFavoritesOnly}
          onToggleFavoritesView={handleToggleFavoritesView}
          onSelectCategory={handleSelectCategory}
          onSearchChange={setSearchQuery}
        />

        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-12 sm:space-y-16">
          {!searchQuery.trim() && !showFavoritesOnly && featuredItems.length > 0 && (
            <FeaturedCarousel
              items={featuredItems}
              lang={lang}
              settings={settings}
              onOpenDetail={handleOpenDetail}
              onQuickAdd={handleQuickAdd}
            />
          )}

          {filteredByCategory.length === 0 ? (
            <div className="rounded-3xl border border-white/10 bg-[#121212] py-16 px-6 text-center space-y-3">
              <p className="text-lg font-bold text-[#F2D675]">
                {showFavoritesOnly ? t.noFavoritesTitle : t.noResults}
              </p>
              {showFavoritesOnly && (
                <p className="mx-auto max-w-sm text-sm text-[#F5F2EA]/65">
                  {t.noFavoritesDesc}
                </p>
              )}
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setShowFavoritesOnly(false);
                }}
                className="mt-2 rounded-xl gold-gradient-bg px-5 py-2.5 text-sm font-bold text-[#0A0A0A] cursor-pointer"
              >
                {showFavoritesOnly ? t.browseAllItems : t.clearSearch}
              </button>
            </div>
          ) : (
            filteredByCategory.map(({ category, items: catItems }) => (
              <motion.section
                key={category.id}
                id={`cat-${category.id}`}
                data-cat-section={category.id}
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.05 }}
                transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
                className="scroll-mt-52 md:scroll-mt-44 space-y-4"
              >
                <CategoryBanner
                  category={category}
                  itemCount={catItems.length}
                  fallbackImage={catItems[0]?.imageUrl}
                  lang={lang}
                />

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5 sm:gap-3">
                  {catItems.map((item) => (
                    <MenuCard
                      key={item.id}
                      item={item}
                      lang={lang}
                      settings={settings}
                      isFavorite={favoriteSet.has(item.id)}
                      cartQty={cartQtyByItemId[item.id] ?? 0}
                      ratingSummary={ratingSummaries[item.id]}
                      onToggleFavorite={toggleFavorite}
                      onOpenDetail={handleOpenDetail}
                      onOpenReviews={handleOpenReviews}
                      onQuickAdd={handleQuickAdd}
                      onUpdateItemQty={updateItemCartQty}
                    />
                  ))}
                </div>
              </motion.section>
            ))
          )}
        </div>
      </main>

      <ReviewsShowcase
        reviews={reviews}
        items={items}
        lang={lang}
        onSelectDish={handleOpenDetail}
      />

      <InfoFooter
        settings={settings}
        lang={lang}
        onOpenPrintedMenu={() => setPrintedMenuOpen(true)}
        onOpenTracker={() => openTracker()}
      />

      <MobileCartBar
        itemCount={cartCount}
        subtotal={cartSubtotal}
        lang={lang}
        settings={settings}
        onOpenCart={() => setCartOpen(true)}
      />

      <FloatingActions
        lang={lang}
        settings={settings}
        hasMobileCartBar={cartCount > 0}
      />

      <FlyToCartLayer items={flyingItems} onLand={handleFlyLand} />

      {addedToastName && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed top-[104px] md:top-20 left-1/2 -translate-x-1/2 z-50 inline-flex items-center gap-2 rounded-xl border gold-border-strong bg-[#12110E] px-4 py-2 text-xs sm:text-sm font-bold text-[#F2D675] shadow-xl whitespace-nowrap max-w-[90vw]"
        >
          <Check className="h-4 w-4 text-emerald-400 shrink-0" />
          <span className="truncate">
            {t.addedFeedback}: {addedToastName}
          </span>
        </div>
      )}

      <ItemDetailModal
        item={selectedItem}
        lang={lang}
        settings={settings}
        isFavorite={selectedItem ? favoriteSet.has(selectedItem.id) : false}
        isAdmin={isAdmin}
        reviews={selectedItem ? reviewsByItem[selectedItem.id] ?? [] : []}
        focusReviews={focusReviews}
        canNavigate={visibleItems.length > 1 && selectedIndex >= 0}
        currentIndex={selectedIndex}
        totalCount={visibleItems.length}
        onPrev={handlePrevItem}
        onNext={handleNextItem}
        onToggleFavorite={toggleFavorite}
        onClose={() => {
          setSelectedItem(null);
          setFocusReviews(false);
        }}
        onAddToCart={addToCart}
        onSubmitReview={handleSubmitReview}
        onDeleteReview={handleDeleteReview}
      />

      <CartDrawer
        isOpen={cartOpen}
        items={cart}
        menuItems={items}
        lang={lang}
        settings={settings}
        onClose={() => setCartOpen(false)}
        onUpdateQty={updateCartQty}
        onChangeItemVariant={updateCartItemVariant}
        onRemoveItem={removeCartItem}
        onQuickAddItem={handleUpsellQuickAdd}
        onProceedCheckout={() => {
          setCartOpen(false);
          setCheckoutOpen(true);
        }}
      />

      <CheckoutModal
        isOpen={checkoutOpen}
        items={cart}
        lang={lang}
        settings={settings}
        onClose={() => setCheckoutOpen(false)}
        onOrderComplete={handleOrderComplete}
        onTrackOrder={(ref) => openTracker(ref)}
      />

      <OrderTrackerModal
        isOpen={trackerOpen}
        initialReference={trackerRef}
        recentRefs={recentOrderRefs}
        recentOrders={recentOrders}
        lang={lang}
        settings={settings}
        onSelectRef={(ref) => {
          setTrackerRef(ref);
          setRecentOrderRefs(storage.addTrackedOrderRef(ref));
        }}
        onReorder={handleReorder}
        onClose={() => setTrackerOpen(false)}
      />

      <PrintedMenuModal
        isOpen={printedMenuOpen}
        lang={lang}
        onClose={() => setPrintedMenuOpen(false)}
      />
    </div>
  );
}
