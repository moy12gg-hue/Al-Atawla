import type { Language, OrderRecord, RestaurantSettings } from '../types';

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function printHtmlViaHiddenIframe(html: string): void {
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(iframe);

  const cleanup = () => {
    setTimeout(() => {
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    }, 1000);
  };

  iframe.onload = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } catch {
      // ignore print errors in sandboxed frames
    } finally {
      cleanup();
    }
  };

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc) {
    cleanup();
    return;
  }
  doc.open();
  doc.write(html);
  doc.close();
}

export function printOrderReceipt(
  order: OrderRecord,
  settings: RestaurantSettings,
  lang: Language
): void {
  const isAr = lang === 'ar';
  const dir = isAr ? 'rtl' : 'ltr';
  const currency = isAr ? settings.currencyAr : settings.currencyEn;
  const brand = isAr ? settings.nameAr : settings.nameEn;
  const dateText = new Date(order.createdAt).toLocaleString(isAr ? 'ar-EG' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const rowsHtml = order.items
    .map((line) => {
      const name = escapeHtml(isAr ? line.nameAr : line.nameEn);
      const variant = isAr ? line.variantLabelAr : line.variantLabelEn;
      const addonsText = (line.addons ?? [])
        .map((a) => escapeHtml(isAr ? a.labelAr : a.labelEn))
        .filter(Boolean)
        .join('، ');
      const lineTotal = (line.unitPrice * line.quantity).toFixed(0);
      return `
        <tr>
          <td class="qty">${line.quantity}×</td>
          <td class="item">
            <div class="item-name">${name}${variant ? ` (${escapeHtml(variant)})` : ''}</div>
            ${addonsText ? `<div class="meta">+ ${addonsText}</div>` : ''}
            ${line.notes ? `<div class="meta">${isAr ? 'ملاحظة' : 'Note'}: ${escapeHtml(line.notes)}</div>` : ''}
          </td>
          <td class="price">${lineTotal}</td>
        </tr>
      `;
    })
    .join('');

  const discountVal = Number(order.discount ?? 0);

  const html = `<!doctype html>
<html lang="${lang}" dir="${dir}">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(order.reference)}</title>
<style>
  @page { size: 80mm auto; margin: 4mm; }
  * { box-sizing: border-box; }
  body {
    font-family: 'Segoe UI', Tahoma, Arial, sans-serif;
    margin: 0;
    padding: 4px 6px;
    color: #000;
    background: #fff;
    font-size: 12px;
    line-height: 1.45;
  }
  .center { text-align: center; }
  .brand { font-size: 20px; font-weight: 800; letter-spacing: 0.5px; margin: 0; }
  .sub { font-size: 11px; color: #333; margin: 2px 0; }
  .divider { border-top: 1px dashed #000; margin: 8px 0; }
  .ref-box {
    border: 1.5px solid #000;
    padding: 5px 8px;
    margin: 6px 0;
    text-align: center;
    font-size: 15px;
    font-weight: 800;
  }
  .kv { display: flex; justify-content: space-between; gap: 8px; margin: 2px 0; }
  .kv .k { color: #333; }
  .kv .v { font-weight: 700; text-align: ${isAr ? 'left' : 'right'}; }
  table { width: 100%; border-collapse: collapse; margin: 4px 0; }
  th { border-bottom: 1px solid #000; padding: 3px 0; font-size: 11px; text-align: ${isAr ? 'right' : 'left'}; }
  td { padding: 5px 0; vertical-align: top; border-bottom: 1px dotted #999; }
  td.qty { width: 28px; font-weight: 700; }
  td.price { width: 52px; font-weight: 700; text-align: ${isAr ? 'left' : 'right'}; }
  .item-name { font-weight: 700; }
  .meta { font-size: 10px; color: #333; margin-top: 1px; }
  .total-row { font-size: 15px; font-weight: 900; border-top: 1.5px solid #000; padding-top: 6px; margin-top: 6px; }
  .foot { margin-top: 10px; font-size: 10px; color: #444; text-align: center; }
</style>
</head>
<body>
  <div class="center">
    <h1 class="brand">${escapeHtml(brand)}</h1>
    <div class="sub">${escapeHtml(settings.phone)}</div>
    <div class="sub">${escapeHtml(isAr ? settings.addressAr : settings.addressEn)}</div>
  </div>
  <div class="ref-box">${escapeHtml(order.reference)} — ${order.orderType === 'delivery' ? (isAr ? 'توصيل' : 'DELIVERY') : isAr ? 'استلام' : 'PICKUP'}</div>
  <div class="kv"><span class="k">${isAr ? 'التاريخ' : 'Date'}</span><span class="v">${escapeHtml(dateText)}</span></div>
  <div class="kv"><span class="k">${isAr ? 'العميل' : 'Customer'}</span><span class="v">${escapeHtml(order.customerName)}</span></div>
  <div class="kv"><span class="k">${isAr ? 'الهاتف' : 'Phone'}</span><span class="v" dir="ltr">${escapeHtml(order.customerPhone)}</span></div>
  ${order.deliveryZone ? `<div class="kv"><span class="k">${isAr ? 'المنطقة' : 'Zone'}</span><span class="v">${escapeHtml(order.deliveryZone)}</span></div>` : ''}
  ${order.address ? `<div class="kv"><span class="k">${isAr ? 'العنوان' : 'Address'}</span><span class="v">${escapeHtml(order.address)}</span></div>` : ''}
  ${order.notes ? `<div class="kv"><span class="k">${isAr ? 'ملاحظات' : 'Notes'}</span><span class="v">${escapeHtml(order.notes)}</span></div>` : ''}
  <div class="divider"></div>
  <table>
    <thead>
      <tr>
        <th style="width:28px">#</th>
        <th>${isAr ? 'الصنف' : 'Item'}</th>
        <th style="width:52px;text-align:${isAr ? 'left' : 'right'}">${escapeHtml(currency)}</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="kv"><span class="k">${isAr ? 'المجموع الفرعي' : 'Subtotal'}</span><span class="v">${order.subtotal} ${escapeHtml(currency)}</span></div>
  ${discountVal > 0 ? `<div class="kv"><span class="k">${isAr ? 'خصم' : 'Discount'}${order.couponCode ? ` (${escapeHtml(order.couponCode)})` : ''}</span><span class="v">-${discountVal} ${escapeHtml(currency)}</span></div>` : ''}
  <div class="kv"><span class="k">${isAr ? 'التوصيل' : 'Delivery'}</span><span class="v">${order.deliveryFee} ${escapeHtml(currency)}</span></div>
  <div class="kv total-row"><span>${isAr ? 'الإجمالي' : 'TOTAL'}</span><span>${order.total} ${escapeHtml(currency)}</span></div>
  <div class="divider"></div>
  <div class="foot">${isAr ? 'شكراً لطلبك من العتاولة — بالهناء والشفاء' : 'Thank you for ordering from Al Atawla!'}</div>
</body>
</html>`;

  printHtmlViaHiddenIframe(html);
}

export function printDailyReport(
  title: string,
  orders: OrderRecord[],
  settings: RestaurantSettings,
  lang: Language
): void {
  const isAr = lang === 'ar';
  const dir = isAr ? 'rtl' : 'ltr';
  const currency = isAr ? settings.currencyAr : settings.currencyEn;
  const brand = isAr ? settings.nameAr : settings.nameEn;

  const active = orders.filter((o) => o.status !== 'cancelled');
  const completed = orders.filter((o) => o.status === 'completed');
  const cancelled = orders.filter((o) => o.status === 'cancelled');
  const revenue = active.reduce((sum, o) => sum + o.total, 0);
  const discounts = active.reduce((sum, o) => sum + Number(o.discount ?? 0), 0);

  const statusLabel = (s: OrderRecord['status']) => {
    const map = {
      new: isAr ? 'جديد' : 'New',
      confirmed: isAr ? 'مؤكد' : 'Confirmed',
      completed: isAr ? 'مكتمل' : 'Completed',
      cancelled: isAr ? 'ملغي' : 'Cancelled',
    };
    return map[s] ?? s;
  };

  const rows = orders
    .map((o) => {
      const time = new Date(o.createdAt).toLocaleTimeString(isAr ? 'ar-EG' : 'en-GB', {
        hour: '2-digit',
        minute: '2-digit',
      });
      return `
        <tr>
          <td>${escapeHtml(o.reference)}</td>
          <td>${escapeHtml(time)}</td>
          <td>${escapeHtml(o.customerName)}</td>
          <td>${o.orderType === 'delivery' ? (isAr ? 'توصيل' : 'Delivery') : isAr ? 'استلام' : 'Pickup'}</td>
          <td>${escapeHtml(statusLabel(o.status))}</td>
          <td class="num">${o.total} ${escapeHtml(currency)}</td>
        </tr>
      `;
    })
    .join('');

  const html = `<!doctype html>
<html lang="${lang}" dir="${dir}">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(title)}</title>
<style>
  @page { size: A4; margin: 14mm; }
  body { font-family: 'Segoe UI', Tahoma, Arial, sans-serif; color: #111; margin: 0; font-size: 12px; }
  h1 { margin: 0 0 4px; font-size: 20px; }
  .sub { color: #555; margin-bottom: 14px; font-size: 12px; }
  .cards { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 16px; }
  .card { border: 1px solid #d4af37; background: #faf7ee; padding: 10px; border-radius: 6px; }
  .card .k { font-size: 11px; color: #555; }
  .card .v { font-size: 18px; font-weight: 800; margin-top: 2px; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border: 1px solid #ddd; padding: 6px 8px; text-align: ${isAr ? 'right' : 'left'}; }
  th { background: #181715; color: #f2d675; font-size: 11px; }
  td.num { text-align: ${isAr ? 'left' : 'right'}; font-weight: 700; }
</style>
</head>
<body>
  <h1>${escapeHtml(brand)} — ${escapeHtml(title)}</h1>
  <div class="sub">${new Date().toLocaleString(isAr ? 'ar-EG' : 'en-GB')}</div>
  <div class="cards">
    <div class="card"><div class="k">${isAr ? 'إجمالي الطلبات' : 'Total Orders'}</div><div class="v">${orders.length}</div></div>
    <div class="card"><div class="k">${isAr ? 'مكتمل / ملغي' : 'Done / Cancelled'}</div><div class="v">${completed.length} / ${cancelled.length}</div></div>
    <div class="card"><div class="k">${isAr ? 'إجمالي الخصومات' : 'Total Discounts'}</div><div class="v">${discounts} ${escapeHtml(currency)}</div></div>
    <div class="card"><div class="k">${isAr ? 'صافي الإيرادات' : 'Net Revenue'}</div><div class="v">${revenue} ${escapeHtml(currency)}</div></div>
  </div>
  <table>
    <thead>
      <tr>
        <th>${isAr ? 'رقم الطلب' : 'Ref'}</th>
        <th>${isAr ? 'الوقت' : 'Time'}</th>
        <th>${isAr ? 'العميل' : 'Customer'}</th>
        <th>${isAr ? 'النوع' : 'Type'}</th>
        <th>${isAr ? 'الحالة' : 'Status'}</th>
        <th>${isAr ? 'الإجمالي' : 'Total'}</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>
</body>
</html>`;

  printHtmlViaHiddenIframe(html);
}

export function printQrCard(
  qrDataUrl: string,
  menuUrl: string,
  settings: RestaurantSettings,
  lang: Language
): void {
  const isAr = lang === 'ar';
  const dir = isAr ? 'rtl' : 'ltr';
  const brand = isAr ? settings.nameAr : settings.nameEn;

  const html = `<!doctype html>
<html lang="${lang}" dir="${dir}">
<head>
<meta charset="utf-8" />
<title>QR — ${escapeHtml(brand)}</title>
<style>
  @page { size: A5; margin: 10mm; }
  body {
    margin: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 92vh;
    font-family: 'Segoe UI', Tahoma, Arial, sans-serif;
    background: #fff;
  }
  .tent {
    width: 340px;
    padding: 28px 22px;
    border: 3px solid #D4AF37;
    border-radius: 18px;
    background: #0A0A0A;
    color: #F5F2EA;
    text-align: center;
  }
  .brand { font-size: 32px; font-weight: 800; color: #F2D675; margin: 0 0 6px; }
  .tag { font-size: 13px; color: #CFC6B2; margin: 0 0 18px; }
  .qr-wrap {
    background: #fff;
    display: inline-block;
    padding: 14px;
    border-radius: 14px;
    border: 2px solid #D4AF37;
  }
  .qr-wrap img { width: 220px; height: 220px; display: block; }
  .cta { font-size: 16px; font-weight: 700; color: #F2D675; margin: 18px 0 6px; }
  .url { font-size: 11px; color: #CFC6B2; word-break: break-all; }
  .phone { margin-top: 10px; font-size: 12px; color: #D4AF37; font-weight: 700; }
</style>
</head>
<body>
  <div class="tent">
    <h1 class="brand">${escapeHtml(brand)}</h1>
    <p class="tag">${escapeHtml(isAr ? settings.taglineAr : settings.taglineEn)}</p>
    <div class="qr-wrap"><img src="${qrDataUrl}" alt="QR Code" /></div>
    <div class="cta">${isAr ? 'امسح الكود لتصفح المنيو والطلب' : 'Scan to browse menu & order'}</div>
    <div class="url" dir="ltr">${escapeHtml(menuUrl)}</div>
    <div class="phone" dir="ltr">${escapeHtml(settings.phone)}</div>
  </div>
</body>
</html>`;

  printHtmlViaHiddenIframe(html);
}
