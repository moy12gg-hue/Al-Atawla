export type Language = 'ar' | 'en';

export type ItemBadge = 'best_seller' | 'new' | 'spicy';

export interface ItemVariant {
  id: string;
  labelAr: string;
  labelEn: string;
  price: number;
}

export interface ItemAddon {
  id: string;
  labelAr: string;
  labelEn: string;
  price: number;
}

export type CouponType = 'percent' | 'fixed';

export interface Coupon {
  code: string;
  type: CouponType;
  value: number;
  minOrder: number;
  active: boolean;
}

export interface Category {
  id: string;
  nameAr: string;
  nameEn: string;
  noteAr?: string;
  noteEn?: string;
  imageUrl?: string;
  sortOrder: number;
}

export interface MenuItem {
  id: string;
  categoryId: string;
  nameAr: string;
  nameEn: string;
  descriptionAr: string;
  descriptionEn: string;
  price: number;
  variants?: ItemVariant[];
  addons?: ItemAddon[];
  imageUrl: string;
  available: boolean;
  badges?: ItemBadge[];
  sortOrder: number;
}

export interface CartItem {
  cartKey: string;
  itemId: string;
  nameAr: string;
  nameEn: string;
  imageUrl: string;
  variantId?: string;
  variantLabelAr?: string;
  variantLabelEn?: string;
  addons?: ItemAddon[];
  unitPrice: number;
  quantity: number;
  notes?: string;
}

export interface DeliveryZone {
  id: string;
  nameAr: string;
  nameEn: string;
  fee: number;
}

export type StaffRole = 'admin' | 'cashier';

export interface CashierRecord {
  email: string;
  name: string;
  active: boolean;
  addedAt: string;
}

export type OrderType = 'delivery' | 'pickup';
export type OrderStatus = 'new' | 'confirmed' | 'completed' | 'cancelled';

export interface OrderRecord {
  id: string;
  reference: string;
  customerName: string;
  customerPhone: string;
  orderType: OrderType;
  deliveryZone?: string;
  address?: string;
  notes?: string;
  items: CartItem[];
  subtotal: number;
  couponCode?: string;
  discount?: number;
  deliveryFee: number;
  total: number;
  language: Language;
  status: OrderStatus;
  createdAt: string;
}

export interface OrderStatusTracker {
  reference: string;
  orderId: string;
  status: OrderStatus;
  orderType: OrderType;
  itemCount: number;
  total: number;
  createdAt: string;
  updatedAt: string;
}

export interface DayShift {
  id: string;
  label: string;
  startedAt: string;
  closedAt: string;
  orderCount: number;
  completedCount: number;
  cancelledCount: number;
  revenue: number;
}

export interface RestaurantSettings {
  nameAr: string;
  nameEn: string;
  taglineAr: string;
  taglineEn: string;
  logoUrl?: string;
  addressAr: string;
  addressEn: string;
  hoursAr: string;
  hoursEn: string;
  phone: string;
  secondaryPhone: string;
  whatsappNumber: string;
  deliveryFee: number;
  mapUrl: string;
  currencyAr: string;
  currencyEn: string;
  isOpen?: boolean;
  closedMessageAr?: string;
  closedMessageEn?: string;
  autoWhatsappOnStatus?: boolean;
  minOrderAmount?: number;
  estimatedDeliveryAr?: string;
  estimatedDeliveryEn?: string;
  deliveryZones?: DeliveryZone[];
}

export interface Review {
  id: string;
  itemId: string;
  authorName: string;
  rating: number;
  comment: string;
  ownerUid?: string;
  createdAt: string;
}

export interface ItemRatingSummary {
  average: number;
  count: number;
  latestComment?: string;
  latestAuthor?: string;
}
