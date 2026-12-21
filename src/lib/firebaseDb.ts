import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import type {
  CartItem,
  CashierRecord,
  Category,
  Coupon,
  CouponType,
  DayShift,
  DeliveryZone,
  ItemAddon,
  ItemBadge,
  MenuItem,
  OrderRecord,
  OrderStatus,
  OrderStatusTracker,
  RestaurantSettings,
  Review,
  StaffRole,
} from '../types';
import {
  clampStr,
  db,
  handleFirestoreError,
  LIMITS,
  OperationType,
  sanitizeId,
} from './firebase';

const COLLECTIONS = {
  settings: 'settings',
  categories: 'categories',
  menuItems: 'menuItems',
  orders: 'orders',
  orderStatus: 'orderStatus',
  reviews: 'reviews',
  dayShifts: 'dayShifts',
  coupons: 'coupons',
  cashiers: 'cashiers',
  admins: 'admins',
  users: 'users',
} as const;

const SETTINGS_DOC_ID = 'restaurant';
const ALLOWED_BADGES: ItemBadge[] = ['best_seller', 'new', 'spicy'];

function toIsoString(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string') return value;
  return new Date().toISOString();
}

function buildSettingsPayload(settings: RestaurantSettings) {
  const cleanPhone = clampStr(settings.phone, LIMITS.phoneMax);
  const cleanWhatsapp = settings.whatsappNumber.replace(/[^\d+]/g, '').slice(0, LIMITS.whatsappMax);
  const payload: Record<string, unknown> = {
    nameAr: clampStr(settings.nameAr, 80) || 'العتاولة',
    nameEn: clampStr(settings.nameEn, 80) || 'Al Atawla',
    taglineAr: clampStr(settings.taglineAr, LIMITS.taglineMax),
    taglineEn: clampStr(settings.taglineEn, LIMITS.taglineMax),
    addressAr: clampStr(settings.addressAr, LIMITS.addressMax),
    addressEn: clampStr(settings.addressEn, LIMITS.addressMax),
    hoursAr: clampStr(settings.hoursAr, LIMITS.hoursMax),
    hoursEn: clampStr(settings.hoursEn, LIMITS.hoursMax),
    phone: LIMITS.phonePattern.test(cleanPhone) && cleanPhone.length >= 7 ? cleanPhone : '01028874809',
    secondaryPhone: clampStr(settings.secondaryPhone, LIMITS.phoneMax),
    whatsappNumber:
      LIMITS.whatsappPattern.test(cleanWhatsapp) && cleanWhatsapp.length >= 8
        ? cleanWhatsapp
        : '201028874809',
    deliveryFee: Math.max(0, Math.min(1000, Number(settings.deliveryFee) || 0)),
    mapUrl: clampStr(settings.mapUrl, LIMITS.mapUrlMax),
    currencyAr: clampStr(settings.currencyAr, LIMITS.currencyMax) || 'ج.م',
    currencyEn: clampStr(settings.currencyEn, LIMITS.currencyMax) || 'EGP',
    isOpen: settings.isOpen !== false,
    closedMessageAr: clampStr(settings.closedMessageAr, LIMITS.closedMsgMax),
    closedMessageEn: clampStr(settings.closedMessageEn, LIMITS.closedMsgMax),
    autoWhatsappOnStatus: Boolean(settings.autoWhatsappOnStatus),
    minOrderAmount: Math.max(
      0,
      Math.min(LIMITS.minOrderAmountMax, Number(settings.minOrderAmount) || 0)
    ),
    estimatedDeliveryAr: clampStr(settings.estimatedDeliveryAr, LIMITS.estimatedDeliveryMax),
    estimatedDeliveryEn: clampStr(settings.estimatedDeliveryEn, LIMITS.estimatedDeliveryMax),
    deliveryZones: sanitizeDeliveryZones(settings.deliveryZones),
    updatedAt: serverTimestamp(),
  };
  if (settings.logoUrl && settings.logoUrl.length <= LIMITS.imageUrlMax) {
    payload.logoUrl = settings.logoUrl;
  }
  return payload;
}

function sanitizeDeliveryZones(zones?: DeliveryZone[]): DeliveryZone[] {
  return (zones ?? [])
    .slice(0, LIMITS.maxDeliveryZones)
    .map((z, idx) => ({
      id: sanitizeId(z.id || `zone-${idx}`, 'zone'),
      nameAr: clampStr(z.nameAr, LIMITS.zoneNameMax),
      nameEn: clampStr(z.nameEn || z.nameAr, LIMITS.zoneNameMax),
      fee: Math.max(0, Math.min(1000, Number(z.fee) || 0)),
    }))
    .filter((z) => z.nameAr.length > 0 && z.nameEn.length > 0);
}

function buildCategoryPayload(cat: Category) {
  const id = sanitizeId(cat.id, 'cat');
  const payload: Record<string, unknown> = {
    id,
    nameAr: clampStr(cat.nameAr, LIMITS.catNameMax) || 'قسم',
    nameEn: clampStr(cat.nameEn, LIMITS.catNameMax) || 'Category',
    sortOrder: Math.max(0, Math.min(1000, Number(cat.sortOrder) || 0)),
    updatedAt: serverTimestamp(),
  };
  if (cat.noteAr !== undefined) payload.noteAr = clampStr(cat.noteAr, LIMITS.noteMax);
  if (cat.noteEn !== undefined) payload.noteEn = clampStr(cat.noteEn, LIMITS.noteMax);
  if (cat.imageUrl !== undefined && cat.imageUrl.length <= LIMITS.imageUrlMax) {
    payload.imageUrl = cat.imageUrl;
  }
  return { id, payload };
}

function sanitizeAddons(addons?: ItemAddon[]): ItemAddon[] {
  return (addons ?? [])
    .slice(0, LIMITS.maxAddons)
    .map((a, idx) => ({
      id: sanitizeId(a.id || `a-${idx}`, 'a'),
      labelAr: clampStr(a.labelAr, 60),
      labelEn: clampStr(a.labelEn, 60),
      price: Math.max(0, Math.min(50000, Number(a.price) || 0)),
    }))
    .filter((a) => a.labelAr.length > 0 || a.labelEn.length > 0);
}

function buildMenuItemPayload(item: MenuItem) {
  const id = sanitizeId(item.id, 'item');
  const categoryId = sanitizeId(item.categoryId, 'cat');
  const variants = (item.variants ?? [])
    .slice(0, LIMITS.maxVariants)
    .map((v, idx) => ({
      id: sanitizeId(v.id || `v-${idx}`, 'v'),
      labelAr: clampStr(v.labelAr, 60),
      labelEn: clampStr(v.labelEn, 60),
      price: Math.max(0, Math.min(50000, Number(v.price) || 0)),
    }));
  const addons = sanitizeAddons(item.addons);
  const badges = (item.badges ?? [])
    .filter((b): b is ItemBadge => ALLOWED_BADGES.includes(b))
    .slice(0, LIMITS.maxBadges);

  const payload: Record<string, unknown> = {
    id,
    categoryId,
    nameAr: clampStr(item.nameAr, LIMITS.nameArMax) || 'صنف',
    nameEn: clampStr(item.nameEn, LIMITS.nameEnMax) || 'Item',
    descriptionAr: clampStr(item.descriptionAr, LIMITS.descriptionMax),
    descriptionEn: clampStr(item.descriptionEn, LIMITS.descriptionMax),
    price: Math.max(0, Math.min(50000, Number(item.price) || 0)),
    imageUrl: (item.imageUrl ?? '').slice(0, LIMITS.imageUrlMax),
    available: Boolean(item.available),
    sortOrder: Math.max(0, Math.min(5000, Number(item.sortOrder) || 0)),
    updatedAt: serverTimestamp(),
  };
  if (variants.length > 0) payload.variants = variants;
  if (addons.length > 0) payload.addons = addons;
  if (badges.length > 0) payload.badges = badges;
  return { id, payload };
}

function sanitizeLineItem(line: CartItem): Record<string, unknown> {
  const clean: Record<string, unknown> = {
    cartKey: clampStr(line.cartKey, 300) || line.itemId,
    itemId: sanitizeId(line.itemId, 'item'),
    nameAr: clampStr(line.nameAr, LIMITS.nameArMax) || 'صنف',
    nameEn: clampStr(line.nameEn, LIMITS.nameEnMax) || 'Item',
    imageUrl: (line.imageUrl ?? '').slice(0, LIMITS.imageUrlMax),
    unitPrice: Math.max(0, Math.min(50000, Number(line.unitPrice) || 0)),
    quantity: Math.max(1, Math.min(100, Math.round(Number(line.quantity) || 1))),
  };
  if (line.variantId) clean.variantId = sanitizeId(line.variantId, 'v');
  if (line.variantLabelAr) clean.variantLabelAr = clampStr(line.variantLabelAr, 60);
  if (line.variantLabelEn) clean.variantLabelEn = clampStr(line.variantLabelEn, 60);
  const addons = sanitizeAddons(line.addons);
  if (addons.length > 0) clean.addons = addons;
  if (line.notes) clean.notes = clampStr(line.notes, LIMITS.lineNotesMax);
  return clean;
}

export interface CatalogSnapshot {
  settings: RestaurantSettings | null;
  categories: Category[];
  items: MenuItem[];
  isEmpty: boolean;
}

export async function fetchCatalog(): Promise<CatalogSnapshot> {
  const [settingsSnap, catsSnap, itemsSnap] = await Promise.all([
    getDoc(doc(db, COLLECTIONS.settings, SETTINGS_DOC_ID)).catch((err) =>
      handleFirestoreError(err, OperationType.GET, `${COLLECTIONS.settings}/${SETTINGS_DOC_ID}`)
    ),
    getDocs(query(collection(db, COLLECTIONS.categories), orderBy('sortOrder'), limit(50))).catch(
      (err) => handleFirestoreError(err, OperationType.LIST, COLLECTIONS.categories)
    ),
    getDocs(query(collection(db, COLLECTIONS.menuItems), orderBy('sortOrder'), limit(300))).catch(
      (err) => handleFirestoreError(err, OperationType.LIST, COLLECTIONS.menuItems)
    ),
  ]);

  const settings = settingsSnap.exists()
    ? ({
        nameAr: String(settingsSnap.data().nameAr ?? ''),
        nameEn: String(settingsSnap.data().nameEn ?? ''),
        taglineAr: String(settingsSnap.data().taglineAr ?? ''),
        taglineEn: String(settingsSnap.data().taglineEn ?? ''),
        logoUrl: settingsSnap.data().logoUrl ? String(settingsSnap.data().logoUrl) : undefined,
        addressAr: String(settingsSnap.data().addressAr ?? ''),
        addressEn: String(settingsSnap.data().addressEn ?? ''),
        hoursAr: String(settingsSnap.data().hoursAr ?? ''),
        hoursEn: String(settingsSnap.data().hoursEn ?? ''),
        phone: String(settingsSnap.data().phone ?? ''),
        secondaryPhone: String(settingsSnap.data().secondaryPhone ?? ''),
        whatsappNumber: String(settingsSnap.data().whatsappNumber ?? ''),
        deliveryFee: Number(settingsSnap.data().deliveryFee ?? 0),
        mapUrl: String(settingsSnap.data().mapUrl ?? ''),
        currencyAr: String(settingsSnap.data().currencyAr ?? 'ج.م'),
        currencyEn: String(settingsSnap.data().currencyEn ?? 'EGP'),
        isOpen: settingsSnap.data().isOpen !== false,
        closedMessageAr: settingsSnap.data().closedMessageAr
          ? String(settingsSnap.data().closedMessageAr)
          : undefined,
        closedMessageEn: settingsSnap.data().closedMessageEn
          ? String(settingsSnap.data().closedMessageEn)
          : undefined,
        autoWhatsappOnStatus: Boolean(settingsSnap.data().autoWhatsappOnStatus),
        minOrderAmount: Number(settingsSnap.data().minOrderAmount ?? 0),
        estimatedDeliveryAr: settingsSnap.data().estimatedDeliveryAr
          ? String(settingsSnap.data().estimatedDeliveryAr)
          : undefined,
        estimatedDeliveryEn: settingsSnap.data().estimatedDeliveryEn
          ? String(settingsSnap.data().estimatedDeliveryEn)
          : undefined,
        deliveryZones: Array.isArray(settingsSnap.data().deliveryZones)
          ? (settingsSnap.data().deliveryZones as DeliveryZone[])
          : undefined,
      } satisfies RestaurantSettings)
    : null;

  const categories: Category[] = catsSnap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      nameAr: String(data.nameAr ?? ''),
      nameEn: String(data.nameEn ?? ''),
      noteAr: data.noteAr ? String(data.noteAr) : undefined,
      noteEn: data.noteEn ? String(data.noteEn) : undefined,
      imageUrl: data.imageUrl ? String(data.imageUrl) : undefined,
      sortOrder: Number(data.sortOrder ?? 0),
    };
  });

  const items: MenuItem[] = itemsSnap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      categoryId: String(data.categoryId ?? ''),
      nameAr: String(data.nameAr ?? ''),
      nameEn: String(data.nameEn ?? ''),
      descriptionAr: String(data.descriptionAr ?? ''),
      descriptionEn: String(data.descriptionEn ?? ''),
      price: Number(data.price ?? 0),
      variants: Array.isArray(data.variants) ? data.variants : undefined,
      addons: Array.isArray(data.addons) ? data.addons : undefined,
      imageUrl: String(data.imageUrl ?? ''),
      available: Boolean(data.available),
      badges: Array.isArray(data.badges) ? data.badges : undefined,
      sortOrder: Number(data.sortOrder ?? 0),
    };
  });

  return {
    settings,
    categories,
    items,
    isEmpty:
      (!settingsSnap.exists() && categories.length === 0 && items.length === 0) ||
      (!settingsSnap.exists() && items.length < 5),
  };
}

export async function checkUserIsAdmin(user: User | null): Promise<boolean> {
  if (!user || !user.emailVerified) return false;
  try {
    await getDoc(doc(db, COLLECTIONS.admins, user.uid));
    return true;
  } catch {
    return false;
  }
}

export async function checkUserRole(user: User | null): Promise<StaffRole | null> {
  if (!user || !user.emailVerified) return null;
  if (await checkUserIsAdmin(user)) return 'admin';
  const emailLower = (user.email ?? '').trim().toLowerCase();
  if (!emailLower) return null;
  try {
    const snap = await getDoc(doc(db, COLLECTIONS.cashiers, emailLower));
    if (snap.exists() && snap.data().active === true) {
      return 'cashier';
    }
    return null;
  } catch {
    return null;
  }
}

export async function saveSettingsToDb(settings: RestaurantSettings): Promise<void> {
  const path = `${COLLECTIONS.settings}/${SETTINGS_DOC_ID}`;
  try {
    await setDoc(doc(db, COLLECTIONS.settings, SETTINGS_DOC_ID), buildSettingsPayload(settings));
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function upsertCategoryInDb(cat: Category): Promise<void> {
  const { id, payload } = buildCategoryPayload(cat);
  const path = `${COLLECTIONS.categories}/${id}`;
  try {
    await setDoc(doc(db, COLLECTIONS.categories, id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteCategoryInDb(categoryId: string): Promise<void> {
  const path = `${COLLECTIONS.categories}/${categoryId}`;
  try {
    await deleteDoc(doc(db, COLLECTIONS.categories, categoryId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveCategoryOrderInDb(categories: Category[]): Promise<void> {
  try {
    const batch = writeBatch(db);
    for (const cat of categories) {
      const { id, payload } = buildCategoryPayload(cat);
      batch.set(doc(db, COLLECTIONS.categories, id), payload);
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, COLLECTIONS.categories);
  }
}

export async function upsertMenuItemInDb(item: MenuItem): Promise<void> {
  const { id, payload } = buildMenuItemPayload(item);
  const path = `${COLLECTIONS.menuItems}/${id}`;
  try {
    await setDoc(doc(db, COLLECTIONS.menuItems, id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteMenuItemInDb(itemId: string): Promise<void> {
  const path = `${COLLECTIONS.menuItems}/${itemId}`;
  try {
    await deleteDoc(doc(db, COLLECTIONS.menuItems, itemId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function toggleMenuItemAvailabilityInDb(
  item: MenuItem,
  available: boolean
): Promise<void> {
  await upsertMenuItemInDb({ ...item, available });
}

export async function swapMenuItemOrderInDb(a: MenuItem, b: MenuItem): Promise<void> {
  try {
    const batch = writeBatch(db);
    const first = buildMenuItemPayload({ ...a, sortOrder: b.sortOrder });
    const second = buildMenuItemPayload({ ...b, sortOrder: a.sortOrder });
    batch.set(doc(db, COLLECTIONS.menuItems, first.id), first.payload);
    batch.set(doc(db, COLLECTIONS.menuItems, second.id), second.payload);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, COLLECTIONS.menuItems);
  }
}

export async function createOrderInDb(order: OrderRecord, ownerUid?: string): Promise<void> {
  const id = sanitizeId(order.id, 'ord');
  const reference = sanitizeId(order.reference.toUpperCase(), 'AT').slice(0, LIMITS.referenceMax);
  const path = `${COLLECTIONS.orders}/${id}`;
  const cleanItems = order.items.slice(0, LIMITS.maxOrderItems).map(sanitizeLineItem);
  const itemCount = Math.max(
    1,
    Math.min(
      400,
      cleanItems.reduce((sum, line) => sum + Number(line.quantity ?? 1), 0)
    )
  );
  const deliveryFee =
    order.orderType === 'pickup' ? 0 : Math.max(0, Math.min(1000, Number(order.deliveryFee) || 0));
  const subtotal = Math.max(0, Math.min(500000, Math.round((Number(order.subtotal) || 0) * 100) / 100));
  const rawDiscount = Math.max(0, Math.min(subtotal, Number(order.discount) || 0));
  const discount = Math.round(rawDiscount * 100) / 100;
  const cleanCoupon = order.couponCode
    ? order.couponCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, LIMITS.couponCodeMax)
    : '';
  const total = Math.max(0, Math.round((subtotal - discount + deliveryFee) * 100) / 100);

  const orderPayload: Record<string, unknown> = {
    id,
    reference,
    customerName: clampStr(order.customerName, LIMITS.nameArMax),
    customerPhone: clampStr(order.customerPhone, LIMITS.phoneMax),
    orderType: order.orderType,
    items: cleanItems,
    subtotal,
    deliveryFee,
    total,
    language: order.language,
    status: 'new',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (discount > 0 && cleanCoupon) {
    orderPayload.couponCode = cleanCoupon;
    orderPayload.discount = discount;
  } else if (discount > 0) {
    orderPayload.discount = discount;
  }
  if (order.orderType === 'delivery' && order.deliveryZone) {
    orderPayload.deliveryZone = clampStr(order.deliveryZone, LIMITS.deliveryZoneMax);
  }
  if (order.orderType === 'delivery' && order.address) {
    orderPayload.address = clampStr(order.address, LIMITS.orderAddressMax);
  }
  if (order.notes) {
    orderPayload.notes = clampStr(order.notes, LIMITS.orderNotesMax);
  }
  if (ownerUid) {
    orderPayload.ownerUid = sanitizeId(ownerUid, 'usr');
  }

  const statusPayload: Record<string, unknown> = {
    reference,
    orderId: id,
    status: 'new',
    orderType: order.orderType,
    itemCount,
    total,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, COLLECTIONS.orders, id), orderPayload);
    batch.set(doc(db, COLLECTIONS.orderStatus, reference), statusPayload);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export function subscribeAdminOrders(
  onData: (orders: OrderRecord[]) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, COLLECTIONS.orders),
    orderBy('createdAt', 'desc'),
    limit(500)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const orders: OrderRecord[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          reference: String(data.reference ?? d.id),
          customerName: String(data.customerName ?? ''),
          customerPhone: String(data.customerPhone ?? ''),
          orderType: data.orderType === 'pickup' ? 'pickup' : 'delivery',
          deliveryZone: data.deliveryZone ? String(data.deliveryZone) : undefined,
          address: data.address ? String(data.address) : undefined,
          notes: data.notes ? String(data.notes) : undefined,
          items: Array.isArray(data.items) ? (data.items as CartItem[]) : [],
          subtotal: Number(data.subtotal ?? 0),
          couponCode: data.couponCode ? String(data.couponCode) : undefined,
          discount: typeof data.discount === 'number' ? data.discount : undefined,
          deliveryFee: Number(data.deliveryFee ?? 0),
          total: Number(data.total ?? 0),
          language: data.language === 'en' ? 'en' : 'ar',
          status: (data.status as OrderStatus) ?? 'new',
          createdAt: toIsoString(data.createdAt),
        };
      });
      onData(orders);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, COLLECTIONS.orders);
      } catch (wrapped) {
        onError(wrapped);
      }
    }
  );
}

export async function updateOrderStatusInDb(
  orderId: string,
  reference: string,
  status: OrderStatus
): Promise<void> {
  const path = `${COLLECTIONS.orders}/${orderId}`;
  const cleanRef = sanitizeId(reference.toUpperCase(), 'AT');
  try {
    const statusRef = doc(db, COLLECTIONS.orderStatus, cleanRef);
    const statusSnap = await getDoc(statusRef);
    const batch = writeBatch(db);
    batch.update(doc(db, COLLECTIONS.orders, orderId), {
      status,
      updatedAt: serverTimestamp(),
    });
    if (statusSnap.exists()) {
      batch.update(statusRef, {
        status,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteOrderInDb(orderId: string, reference: string): Promise<void> {
  const cleanOrderId = sanitizeId(orderId, 'ord');
  const cleanRef = sanitizeId(reference.toUpperCase(), 'AT');
  const path = `${COLLECTIONS.orders}/${cleanOrderId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, COLLECTIONS.orders, cleanOrderId));
    batch.delete(doc(db, COLLECTIONS.orderStatus, cleanRef));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export function subscribeDayShifts(
  onData: (shifts: DayShift[]) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, COLLECTIONS.dayShifts),
    orderBy('closedAt', 'desc'),
    limit(120)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const shifts: DayShift[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          label: String(data.label ?? ''),
          startedAt: toIsoString(data.startedAt),
          closedAt: toIsoString(data.closedAt),
          orderCount: Math.max(0, Math.round(Number(data.orderCount) || 0)),
          completedCount: Math.max(0, Math.round(Number(data.completedCount) || 0)),
          cancelledCount: Math.max(0, Math.round(Number(data.cancelledCount) || 0)),
          revenue: Math.max(0, Number(data.revenue) || 0),
        };
      });
      onData(shifts);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, COLLECTIONS.dayShifts);
      } catch (wrapped) {
        onError(wrapped);
      }
    }
  );
}

export interface CreateDayShiftInput {
  label: string;
  startedAtMs: number;
  orderCount: number;
  completedCount: number;
  cancelledCount: number;
  revenue: number;
}

export async function createDayShiftInDb(input: CreateDayShiftInput): Promise<void> {
  const randomPart = Math.random().toString(36).slice(2, 6);
  const id = sanitizeId(`shift-${Date.now()}-${randomPart}`, 'shift');
  const label = clampStr(input.label, LIMITS.shiftLabelMax) || new Date().toISOString().slice(0, 10);
  const safeStartMs = Math.min(input.startedAtMs, Date.now());
  const path = `${COLLECTIONS.dayShifts}/${id}`;
  try {
    await setDoc(doc(db, COLLECTIONS.dayShifts, id), {
      id,
      label,
      startedAt: Timestamp.fromMillis(safeStartMs),
      closedAt: serverTimestamp(),
      orderCount: Math.max(0, Math.round(input.orderCount)),
      completedCount: Math.max(0, Math.round(input.completedCount)),
      cancelledCount: Math.max(0, Math.round(input.cancelledCount)),
      revenue: Math.max(0, Math.round(input.revenue * 100) / 100),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteDayShiftWithOrdersInDb(
  shiftId: string,
  ordersInShift: OrderRecord[]
): Promise<void> {
  const cleanShiftId = sanitizeId(shiftId, 'shift');
  const path = `${COLLECTIONS.dayShifts}/${cleanShiftId}`;
  try {
    const CHUNK = 150;
    for (let i = 0; i < ordersInShift.length; i += CHUNK) {
      const batch = writeBatch(db);
      for (const order of ordersInShift.slice(i, i + CHUNK)) {
        batch.delete(doc(db, COLLECTIONS.orders, sanitizeId(order.id, 'ord')));
        batch.delete(
          doc(db, COLLECTIONS.orderStatus, sanitizeId(order.reference.toUpperCase(), 'AT'))
        );
      }
      await batch.commit();
    }
    await deleteDoc(doc(db, COLLECTIONS.dayShifts, cleanShiftId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export function subscribeOrderStatus(
  reference: string,
  onData: (tracker: OrderStatusTracker | null) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  const cleanRef = reference.trim().toUpperCase().replace(/^#/, '');
  const path = `${COLLECTIONS.orderStatus}/${cleanRef}`;
  return onSnapshot(
    doc(db, COLLECTIONS.orderStatus, cleanRef),
    (snapshot) => {
      if (!snapshot.exists()) {
        onData(null);
        return;
      }
      const data = snapshot.data();
      onData({
        reference: String(data.reference ?? snapshot.id),
        orderId: String(data.orderId ?? ''),
        status: (data.status as OrderStatus) ?? 'new',
        orderType: data.orderType === 'pickup' ? 'pickup' : 'delivery',
        itemCount: Number(data.itemCount ?? 1),
        total: Number(data.total ?? 0),
        createdAt: toIsoString(data.createdAt),
        updatedAt: toIsoString(data.updatedAt),
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError(wrapped);
      }
    }
  );
}

export async function fetchUserFavoritesFromDb(userId: string): Promise<string[]> {
  const path = `${COLLECTIONS.users}/${userId}/preferences/favorites`;
  try {
    const snap = await getDoc(doc(db, COLLECTIONS.users, userId, 'preferences', 'favorites'));
    if (!snap.exists()) return [];
    const ids = snap.data().itemIds;
    return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export async function saveUserFavoritesToDb(userId: string, itemIds: string[]): Promise<void> {
  const path = `${COLLECTIONS.users}/${userId}/preferences/favorites`;
  const cleanIds = Array.from(new Set(itemIds)).slice(0, LIMITS.maxFavorites);
  try {
    await setDoc(doc(db, COLLECTIONS.users, userId, 'preferences', 'favorites'), {
      ownerUid: userId,
      itemIds: cleanIds,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fetchReviews(): Promise<Review[]> {
  try {
    const q = query(
      collection(db, COLLECTIONS.reviews),
      orderBy('createdAt', 'desc'),
      limit(250)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        itemId: String(data.itemId ?? ''),
        authorName: String(data.authorName ?? ''),
        rating: Math.max(1, Math.min(5, Math.round(Number(data.rating) || 5))),
        comment: String(data.comment ?? ''),
        ownerUid: data.ownerUid ? String(data.ownerUid) : undefined,
        createdAt: toIsoString(data.createdAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, COLLECTIONS.reviews);
  }
}

export interface CreateReviewInput {
  itemId: string;
  authorName: string;
  rating: number;
  comment: string;
}

export async function createReviewInDb(
  input: CreateReviewInput,
  ownerUid?: string
): Promise<Review> {
  const randomPart = Math.random().toString(36).slice(2, 8);
  const id = sanitizeId(`rev-${Date.now()}-${randomPart}`, 'rev');
  const itemId = sanitizeId(input.itemId, 'item');
  const authorName = clampStr(input.authorName, LIMITS.reviewAuthorMax);
  const comment = clampStr(input.comment, LIMITS.reviewCommentMax);
  const rating = Math.max(1, Math.min(5, Math.round(Number(input.rating) || 5)));

  const payload: Record<string, unknown> = {
    id,
    itemId,
    authorName,
    rating,
    comment,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (ownerUid) {
    payload.ownerUid = sanitizeId(ownerUid, 'usr');
  }

  const path = `${COLLECTIONS.reviews}/${id}`;
  try {
    await setDoc(doc(db, COLLECTIONS.reviews, id), payload);
    return {
      id,
      itemId,
      authorName,
      rating,
      comment,
      ownerUid: ownerUid ? sanitizeId(ownerUid, 'usr') : undefined,
      createdAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteReviewInDb(reviewId: string): Promise<void> {
  const cleanId = sanitizeId(reviewId, 'rev');
  const path = `${COLLECTIONS.reviews}/${cleanId}`;
  try {
    await deleteDoc(doc(db, COLLECTIONS.reviews, cleanId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export function normalizeCouponCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, LIMITS.couponCodeMax);
}

function parseCouponDoc(id: string, data: Record<string, unknown>): Coupon {
  const type: CouponType = data.type === 'fixed' ? 'fixed' : 'percent';
  return {
    code: String(data.code ?? id),
    type,
    value: Math.max(0, Number(data.value) || 0),
    minOrder: Math.max(0, Number(data.minOrder) || 0),
    active: Boolean(data.active),
  };
}

export async function lookupCouponByCode(rawCode: string): Promise<Coupon | null> {
  const code = normalizeCouponCode(rawCode);
  if (!code) return null;
  try {
    const snap = await getDoc(doc(db, COLLECTIONS.coupons, code));
    if (!snap.exists()) return null;
    return parseCouponDoc(snap.id, snap.data() as Record<string, unknown>);
  } catch {
    return null;
  }
}

export function subscribeAdminCoupons(
  onData: (coupons: Coupon[]) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, COLLECTIONS.coupons), limit(100));
  return onSnapshot(
    q,
    (snapshot) => {
      const coupons = snapshot.docs
        .map((d) => parseCouponDoc(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => a.code.localeCompare(b.code));
      onData(coupons);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, COLLECTIONS.coupons);
      } catch (wrapped) {
        onError(wrapped);
      }
    }
  );
}

export async function upsertCouponInDb(coupon: Coupon): Promise<void> {
  const code = normalizeCouponCode(coupon.code);
  if (!code) throw new Error('Invalid coupon code');
  const type: CouponType = coupon.type === 'fixed' ? 'fixed' : 'percent';
  const maxVal = type === 'percent' ? 100 : 50000;
  const value = Math.max(1, Math.min(maxVal, Number(coupon.value) || 0));
  const minOrder = Math.max(0, Math.min(50000, Number(coupon.minOrder) || 0));
  const path = `${COLLECTIONS.coupons}/${code}`;
  try {
    await setDoc(doc(db, COLLECTIONS.coupons, code), {
      code,
      type,
      value,
      minOrder,
      active: Boolean(coupon.active),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteCouponInDb(rawCode: string): Promise<void> {
  const code = normalizeCouponCode(rawCode);
  if (!code) return;
  const path = `${COLLECTIONS.coupons}/${code}`;
  try {
    await deleteDoc(doc(db, COLLECTIONS.coupons, code));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export function normalizeCashierEmail(raw: string): string {
  return raw.trim().toLowerCase().slice(0, LIMITS.cashierEmailMax);
}

export function subscribeCashiers(
  onData: (cashiers: CashierRecord[]) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, COLLECTIONS.cashiers), limit(100));
  return onSnapshot(
    q,
    (snapshot) => {
      const cashiers: CashierRecord[] = snapshot.docs
        .map((d) => {
          const data = d.data();
          return {
            email: String(data.email ?? d.id),
            name: String(data.name ?? ''),
            active: Boolean(data.active),
            addedAt: toIsoString(data.addedAt),
          };
        })
        .sort((a, b) => a.email.localeCompare(b.email));
      onData(cashiers);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, COLLECTIONS.cashiers);
      } catch (wrapped) {
        onError(wrapped);
      }
    }
  );
}

export async function upsertCashierInDb(
  rawEmail: string,
  name: string,
  active: boolean,
  isExisting = false
): Promise<void> {
  const email = normalizeCashierEmail(rawEmail);
  const cleanName = clampStr(name, LIMITS.cashierNameMax);
  if (!email || !/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email)) {
    throw new Error('Invalid cashier email');
  }
  if (!cleanName) throw new Error('Cashier name is required');
  const path = `${COLLECTIONS.cashiers}/${email}`;
  try {
    const ref = doc(db, COLLECTIONS.cashiers, email);
    if (isExisting) {
      await setDoc(
        ref,
        {
          name: cleanName,
          active: Boolean(active),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    } else {
      await setDoc(ref, {
        email,
        name: cleanName,
        active: Boolean(active),
        addedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteCashierInDb(rawEmail: string): Promise<void> {
  const email = normalizeCashierEmail(rawEmail);
  if (!email) return;
  const path = `${COLLECTIONS.cashiers}/${email}`;
  try {
    await deleteDoc(doc(db, COLLECTIONS.cashiers, email));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function seedDefaultMenuToFirestore(
  categories: Category[],
  items: MenuItem[],
  settings: RestaurantSettings
): Promise<void> {
  try {
    // Step 1: Commit settings + categories first so all category docs exist before items
    const metaBatch = writeBatch(db);
    metaBatch.set(doc(db, COLLECTIONS.settings, SETTINGS_DOC_ID), buildSettingsPayload(settings));
    for (const cat of categories) {
      const { id, payload } = buildCategoryPayload(cat);
      metaBatch.set(doc(db, COLLECTIONS.categories, id), payload);
    }
    await metaBatch.commit();

    // Step 2: Commit menu items in small chunks to stay well inside Firestore rules lookup limits
    const CHUNK = 15;
    for (let i = 0; i < items.length; i += CHUNK) {
      const batch = writeBatch(db);
      for (const item of items.slice(i, i + CHUNK)) {
        const { id, payload } = buildMenuItemPayload(item);
        batch.set(doc(db, COLLECTIONS.menuItems, id), payload);
      }
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'seed_default_menu');
  }
}

export function compressImageFile(file: File, maxDim = 640, quality = 0.78): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
