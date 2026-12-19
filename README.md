# العتاولة | Al Atawla — Digital Menu & Ordering App

A bilingual (Arabic RTL / English LTR), gold-and-black installable PWA digital menu built for **Al Atawla (العتاولة)** grills and Syrian food, preloaded with all 12 categories and 97 menu items transcribed from the restaurant's printed menu.

## What's Included
- **Digital Menu & Search**: 12 categories, 97 real items with EGP pricing, size variants (`صغير / كبير`, `سنجل / دبل`, `عادي / كبير`), badges, loading skeletons, and original printed menu viewer.
- **Persistent Cart & WhatsApp Ordering**: Quantity steppers, item notes, Egyptian mobile validation, order reference generation, order history saving, and formatted Arabic/English WhatsApp messages.
- **AI Menu Assistant**: Server-side `/api/chat` route with rate limiting that answers strictly about Al Atawla's menu, prices, hours, and delivery using the live menu context.
- **Admin Dashboard**: Protected owner portal to manage categories, items, prices, variants, availability, images, orders & statuses, restaurant settings, logo, and JSON backups.
  - Local preview credentials (before connecting backend): `admin@alatawla.com` / `atawla2026`.
- **Installable PWA**: `manifest.webmanifest`, service worker (`public/sw.js`), gold-and-black PNG icons (`192`, `512`, `maskable`, `apple-touch-icon`), in-app install button & iOS guide, and offline banner.

## Environment Variables
Configure in `.env` (or AI Studio **Settings > Secrets**):
- `GEMINI_API_KEY` — Used exclusively on the server in `server.ts` for `/api/chat`.
- `APP_URL` — Public application URL.
- `PORT` — Server port (defaults to `3000`).

## Connecting Supabase Later
1. Run `supabase/schema.sql` in your Supabase project's **SQL Editor** to create tables and Row Level Security policies.
2. Create a public Storage bucket for menu item images and logos.
3. Replace the `localStorage` calls inside `src/lib/storage.ts` with Supabase client calls (`categories`, `menu_items`, `restaurant_settings`, `orders`, and Supabase Auth for admin login).

## Running Locally
```bash
npm install
npm run dev
npm run build
```
