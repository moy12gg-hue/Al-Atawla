-- Al Atawla (العتاولة) — Ready-to-run Supabase PostgreSQL Schema & RLS Policies
-- Run this in Supabase SQL Editor when connecting your production database.

create extension if not exists "pgcrypto";

-- 1. Categories
create table if not exists public.categories (
  id text primary key,
  name_ar text not null,
  name_en text not null,
  note_ar text,
  note_en text,
  image_url text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

-- 2. Menu items
create table if not exists public.menu_items (
  id text primary key,
  category_id text not null references public.categories(id) on delete cascade,
  name_ar text not null,
  name_en text not null,
  description_ar text not null default '',
  description_en text not null default '',
  price numeric(10, 2) not null default 0,
  variants jsonb not null default '[]'::jsonb,
  image_url text not null default '',
  available boolean not null default true,
  badges jsonb not null default '[]'::jsonb,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Restaurant settings (singleton row id = 1)
create table if not exists public.restaurant_settings (
  id integer primary key check (id = 1),
  name_ar text not null default 'العتاولة',
  name_en text not null default 'Al Atawla',
  tagline_ar text not null default 'فكرتنا في أكلتنا',
  tagline_en text not null default 'Our Idea Is In Our Food',
  logo_url text default '',
  address_ar text default '',
  address_en text default '',
  hours_ar text default 'خدمة التوصيل 24 ساعة يومياً',
  hours_en text default '24-Hour Delivery Daily',
  phone text not null default '01028874809',
  secondary_phone text default '01105014791',
  whatsapp_number text not null default '201028874809',
  delivery_fee numeric(10, 2) not null default 20,
  map_url text default '',
  currency_ar text not null default 'ج.م',
  currency_en text not null default 'EGP',
  updated_at timestamptz not null default now()
);

-- 4. Orders
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  reference text unique not null,
  customer_name text not null,
  customer_phone text not null,
  order_type text not null check (order_type in ('delivery', 'pickup')),
  address text,
  notes text,
  items jsonb not null,
  subtotal numeric(10, 2) not null,
  delivery_fee numeric(10, 2) not null default 0,
  total numeric(10, 2) not null,
  language text not null default 'ar' check (language in ('ar', 'en')),
  status text not null default 'new' check (status in ('new', 'confirmed', 'completed', 'cancelled')),
  created_at timestamptz not null default now()
);

-- 5. Enable Row Level Security (RLS)
alter table public.categories enable row level security;
alter table public.menu_items enable row level security;
alter table public.restaurant_settings enable row level security;
alter table public.orders enable row level security;

-- Public read access for menu & settings
create policy "Public read categories" on public.categories for select using (true);
create policy "Public read menu_items" on public.menu_items for select using (true);
create policy "Public read restaurant_settings" on public.restaurant_settings for select using (true);

-- Authenticated admin write access
create policy "Admin write categories" on public.categories for all
  using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "Admin write menu_items" on public.menu_items for all
  using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "Admin write restaurant_settings" on public.restaurant_settings for all
  using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

-- Customers can create orders, only authenticated admin can read/update/delete orders
create policy "Public create orders" on public.orders for insert with check (true);
create policy "Admin read orders" on public.orders for select using (auth.role() = 'authenticated');
create policy "Admin update orders" on public.orders for update using (auth.role() = 'authenticated');
create policy "Admin delete orders" on public.orders for delete using (auth.role() = 'authenticated');
