import type { Language, OrderRecord, RestaurantSettings } from '../types';

function csvCell(value: string | number | undefined): string {
  const str = String(value ?? '').replace(/"/g, '""');
  return `"${str}"`;
}

/**
 * Exports orders as an Excel-compatible UTF-8 BOM CSV file (safe for Arabic text).
 */
export function exportOrdersCsv(
  orders: OrderRecord[],
  filename: string,
  lang: Language,
  settings: RestaurantSettings
): void {
  const isAr = lang === 'ar';
  const currency = isAr ? settings.currencyAr : settings.currencyEn;

  const headers = isAr
    ? [
        'رقم الطلب',
        'التاريخ والوقت',
        'العميل',
        'الهاتف',
        'نوع الطلب',
        'العنوان',
        'الأصناف',
        'المجموع الفرعي',
        'الكوبون',
        'الخصم',
        'التوصيل',
        `الإجمالي (${currency})`,
        'الحالة',
        'ملاحظات',
      ]
    : [
        'Reference',
        'Date/Time',
        'Customer',
        'Phone',
        'Type',
        'Address',
        'Items',
        'Subtotal',
        'Coupon',
        'Discount',
        'Delivery',
        `Total (${currency})`,
        'Status',
        'Notes',
      ];

  const statusLabels: Record<OrderRecord['status'], string> = {
    new: isAr ? 'جديد' : 'New',
    confirmed: isAr ? 'مؤكد' : 'Confirmed',
    completed: isAr ? 'مكتمل' : 'Completed',
    cancelled: isAr ? 'ملغي' : 'Cancelled',
  };

  const lines = [
    headers.map(csvCell).join(','),
    ...orders.map((order) => {
      const itemsText = order.items
        .map((line) => {
          const name = isAr ? line.nameAr : line.nameEn;
          const variant = isAr ? line.variantLabelAr : line.variantLabelEn;
          const addons = (line.addons ?? [])
            .map((a) => (isAr ? a.labelAr : a.labelEn))
            .filter(Boolean)
            .join('+');
          return `${line.quantity}x ${name}${variant ? ` (${variant})` : ''}${addons ? ` [${addons}]` : ''}`;
        })
        .join(' | ');

      const created = new Date(order.createdAt).toLocaleString(isAr ? 'ar-EG' : 'en-GB');
      return [
        order.reference,
        created,
        order.customerName,
        order.customerPhone,
        order.orderType === 'delivery' ? (isAr ? 'توصيل' : 'Delivery') : isAr ? 'استلام' : 'Pickup',
        order.address ?? '',
        itemsText,
        order.subtotal,
        order.couponCode ?? '',
        order.discount ?? 0,
        order.deliveryFee,
        order.total,
        statusLabels[order.status] ?? order.status,
        order.notes ?? '',
      ]
        .map(csvCell)
        .join(',');
    }),
  ];

  // UTF-8 BOM ensures Excel renders Arabic headers and cells properly
  const csvContent = '\uFEFF' + lines.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
