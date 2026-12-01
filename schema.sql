-- ============================================================
-- BizOS — complete database schema
-- Run this ONCE in a fresh Supabase project: SQL Editor > New query > paste all > Run.
-- Safe to re-run; it uses "if not exists" / "or replace" where possible.
-- Keep this file in your repo (apps/web or a /supabase folder) so your
-- backend is never lost again.
-- ============================================================

-- ---------- 1. TABLES ----------

create table if not exists public.businesses (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references auth.users (id) on delete cascade,
  name        text not null,
  category    text,
  region      text,
  city        text,
  whatsapp    text,
  created_at  timestamptz not null default now()
);
create index if not exists businesses_owner_id_idx on public.businesses (owner_id);

create table if not exists public.products (
  id                  uuid primary key default gen_random_uuid(),
  business_id         uuid not null references public.businesses (id) on delete cascade,
  name                text not null,
  selling_price       numeric(12,2) not null default 0,
  cost_price          numeric(12,2) not null default 0,
  stock_quantity      integer not null default 0,
  category            text,
  image_url           text,
  sku                 text,
  low_stock_threshold integer not null default 5,
  created_at          timestamptz not null default now()
);
create index if not exists products_business_id_idx on public.products (business_id);

create table if not exists public.customers (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name        text not null,
  phone       text,
  email       text,
  address     text,
  notes       text,
  created_at  timestamptz not null default now()
);
create index if not exists customers_business_id_idx on public.customers (business_id);

create table if not exists public.orders (
  id            uuid primary key default gen_random_uuid(),
  business_id   uuid not null references public.businesses (id) on delete cascade,
  customer_id   uuid references public.customers (id) on delete set null,
  status        text not null default 'draft',
  delivery_fee  numeric(12,2) not null default 0,
  total         numeric(12,2) not null default 0,
  stock_applied boolean not null default false,
  public_token  uuid not null default gen_random_uuid(),
  created_at    timestamptz not null default now()
);
create index if not exists orders_business_id_idx on public.orders (business_id);
create unique index if not exists orders_public_token_idx on public.orders (public_token);

create table if not exists public.order_items (
  id          uuid primary key default gen_random_uuid(),
  order_id    uuid not null references public.orders (id) on delete cascade,
  product_id  uuid references public.products (id) on delete set null,
  name        text not null,
  unit_price  numeric(12,2) not null default 0,
  quantity    integer not null default 1,
  created_at  timestamptz not null default now()
);
create index if not exists order_items_order_id_idx on public.order_items (order_id);

create table if not exists public.inventory_transactions (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  product_id  uuid references public.products (id) on delete set null,
  order_id    uuid references public.orders (id) on delete set null,
  type        text not null,          -- 'sale','restock','adjustment','return'
  change      integer not null,       -- negative = out, positive = in
  note        text,
  created_at  timestamptz not null default now()
);
create index if not exists inventory_tx_business_idx on public.inventory_transactions (business_id);
create index if not exists inventory_tx_product_idx  on public.inventory_transactions (product_id);

create table if not exists public.payments (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  order_id    uuid not null references public.orders (id) on delete cascade,
  amount      numeric(12,2) not null default 0,
  method      text not null default 'cash',   -- 'cash','momo','bank','other'
  note        text,
  created_at  timestamptz not null default now()
);
create index if not exists payments_business_idx on public.payments (business_id);
create index if not exists payments_order_idx    on public.payments (order_id);

create table if not exists public.expenses (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  title       text not null,
  category    text,
  amount      numeric(12,2) not null default 0,
  spent_on    date not null default current_date,
  note        text,
  created_at  timestamptz not null default now()
);
create index if not exists expenses_business_idx on public.expenses (business_id);

create table if not exists public.catalogs (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name        text not null,
  created_at  timestamptz not null default now()
);
create index if not exists catalogs_business_idx on public.catalogs (business_id);

create table if not exists public.catalog_products (
  catalog_id uuid not null references public.catalogs (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  primary key (catalog_id, product_id)
);

-- ---------- 2. ROW LEVEL SECURITY ----------

alter table public.businesses            enable row level security;
alter table public.products              enable row level security;
alter table public.customers             enable row level security;
alter table public.orders                enable row level security;
alter table public.order_items           enable row level security;
alter table public.inventory_transactions enable row level security;
alter table public.payments              enable row level security;
alter table public.expenses              enable row level security;
alter table public.catalogs              enable row level security;
alter table public.catalog_products      enable row level security;

-- businesses: owner only
drop policy if exists "own businesses - all" on public.businesses;
create policy "own businesses - all" on public.businesses for all
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- products: through owned business
drop policy if exists "own products - all" on public.products;
create policy "own products - all" on public.products for all
  using (exists (select 1 from public.businesses b where b.id = products.business_id and b.owner_id = auth.uid()))
  with check (exists (select 1 from public.businesses b where b.id = products.business_id and b.owner_id = auth.uid()));

-- customers
drop policy if exists "own customers - all" on public.customers;
create policy "own customers - all" on public.customers for all
  using (exists (select 1 from public.businesses b where b.id = customers.business_id and b.owner_id = auth.uid()))
  with check (exists (select 1 from public.businesses b where b.id = customers.business_id and b.owner_id = auth.uid()));

-- orders
drop policy if exists "own orders - all" on public.orders;
create policy "own orders - all" on public.orders for all
  using (exists (select 1 from public.businesses b where b.id = orders.business_id and b.owner_id = auth.uid()))
  with check (exists (select 1 from public.businesses b where b.id = orders.business_id and b.owner_id = auth.uid()));

-- order_items: through owned order
drop policy if exists "own order_items - all" on public.order_items;
create policy "own order_items - all" on public.order_items for all
  using (exists (select 1 from public.orders o join public.businesses b on b.id = o.business_id
                 where o.id = order_items.order_id and b.owner_id = auth.uid()))
  with check (exists (select 1 from public.orders o join public.businesses b on b.id = o.business_id
                      where o.id = order_items.order_id and b.owner_id = auth.uid()));

-- inventory_transactions
drop policy if exists "own inventory - select" on public.inventory_transactions;
drop policy if exists "own inventory - insert" on public.inventory_transactions;
create policy "own inventory - select" on public.inventory_transactions for select
  using (exists (select 1 from public.businesses b where b.id = inventory_transactions.business_id and b.owner_id = auth.uid()));
create policy "own inventory - insert" on public.inventory_transactions for insert
  with check (exists (select 1 from public.businesses b where b.id = inventory_transactions.business_id and b.owner_id = auth.uid()));

-- payments
drop policy if exists "own payments - select" on public.payments;
drop policy if exists "own payments - insert" on public.payments;
drop policy if exists "own payments - delete" on public.payments;
create policy "own payments - select" on public.payments for select
  using (exists (select 1 from public.businesses b where b.id = payments.business_id and b.owner_id = auth.uid()));
create policy "own payments - insert" on public.payments for insert
  with check (exists (select 1 from public.businesses b where b.id = payments.business_id and b.owner_id = auth.uid()));
create policy "own payments - delete" on public.payments for delete
  using (exists (select 1 from public.businesses b where b.id = payments.business_id and b.owner_id = auth.uid()));

-- expenses
drop policy if exists "own expenses - all" on public.expenses;
create policy "own expenses - all" on public.expenses for all
  using (exists (select 1 from public.businesses b where b.id = expenses.business_id and b.owner_id = auth.uid()))
  with check (exists (select 1 from public.businesses b where b.id = expenses.business_id and b.owner_id = auth.uid()));

-- catalogs
drop policy if exists "own catalogs - all" on public.catalogs;
create policy "own catalogs - all" on public.catalogs for all
  using (exists (select 1 from public.businesses b where b.id = catalogs.business_id and b.owner_id = auth.uid()))
  with check (exists (select 1 from public.businesses b where b.id = catalogs.business_id and b.owner_id = auth.uid()));

-- catalog_products: through owned catalog
drop policy if exists "own catalog_products - all" on public.catalog_products;
create policy "own catalog_products - all" on public.catalog_products for all
  using (exists (select 1 from public.catalogs c join public.businesses b on b.id = c.business_id
                 where c.id = catalog_products.catalog_id and b.owner_id = auth.uid()))
  with check (exists (select 1 from public.catalogs c join public.businesses b on b.id = c.business_id
                      where c.id = catalog_products.catalog_id and b.owner_id = auth.uid()));

-- ---------- 3. TRIGGERS (stock + payment automation) ----------

-- Each inventory_transactions row adjusts the product's stock.
create or replace function public.apply_inventory_change()
returns trigger language plpgsql as $$
begin
  if NEW.product_id is not null then
    update public.products
      set stock_quantity = stock_quantity + NEW.change
      where id = NEW.product_id;
  end if;
  return NEW;
end;
$$;
drop trigger if exists trg_apply_inventory_change on public.inventory_transactions;
create trigger trg_apply_inventory_change
  after insert on public.inventory_transactions
  for each row execute function public.apply_inventory_change();

-- When an order becomes paid, write 'sale' rows; when reversed, write 'return' rows.
create or replace function public.apply_order_stock()
returns trigger language plpgsql as $$
declare item record;
begin
  if NEW.status = any(array['paid','processing','completed']) and OLD.stock_applied = false then
    for item in select product_id, quantity from public.order_items where order_id = NEW.id loop
      insert into public.inventory_transactions (business_id, product_id, order_id, type, change, note)
        values (NEW.business_id, item.product_id, NEW.id, 'sale', -item.quantity, 'Order fulfilled');
    end loop;
    NEW.stock_applied := true;
  elsif NEW.status = any(array['draft','pending_payment','cancelled','refunded']) and OLD.stock_applied = true then
    for item in select product_id, quantity from public.order_items where order_id = NEW.id loop
      insert into public.inventory_transactions (business_id, product_id, order_id, type, change, note)
        values (NEW.business_id, item.product_id, NEW.id, 'return', item.quantity, 'Order reversed');
    end loop;
    NEW.stock_applied := false;
  end if;
  return NEW;
end;
$$;
drop trigger if exists trg_apply_order_stock on public.orders;
create trigger trg_apply_order_stock
  before update of status on public.orders
  for each row execute function public.apply_order_stock();

-- When payments cover an order's total, mark it paid; if they no longer do, roll back.
create or replace function public.sync_order_payment_status()
returns trigger language plpgsql as $$
declare
  the_order_id uuid;
  order_total  numeric(12,2);
  paid_so_far  numeric(12,2);
  cur_status   text;
begin
  the_order_id := coalesce(NEW.order_id, OLD.order_id);
  select total, status into order_total, cur_status
    from public.orders where id = the_order_id;
  select coalesce(sum(amount), 0) into paid_so_far
    from public.payments where order_id = the_order_id;
  if paid_so_far >= order_total and order_total > 0
     and cur_status in ('draft','pending_payment') then
    update public.orders set status = 'paid' where id = the_order_id;
  elsif paid_so_far < order_total and cur_status = 'paid' then
    update public.orders set status = 'pending_payment' where id = the_order_id;
  end if;
  return null;
end;
$$;
drop trigger if exists trg_sync_order_payment_status on public.payments;
create trigger trg_sync_order_payment_status
  after insert or delete on public.payments
  for each row execute function public.sync_order_payment_status();

-- ---------- 4. PUBLIC VIEWS (safe windows for logged-out visitors) ----------

create or replace view public.public_catalog_business as
  select id, name, category, city, region, whatsapp
  from public.businesses;

create or replace view public.public_catalog_products as
  select id, business_id, name, selling_price, category, image_url,
         (stock_quantity > 0) as in_stock
  from public.products;

create or replace view public.public_order as
  select o.public_token, o.status, o.total, o.delivery_fee, o.created_at,
         b.name as business_name, b.whatsapp as business_whatsapp,
         c.name as customer_name
  from public.orders o
  join public.businesses b on b.id = o.business_id
  left join public.customers c on c.id = o.customer_id;

create or replace view public.public_order_items as
  select o.public_token, oi.name, oi.unit_price, oi.quantity
  from public.order_items oi
  join public.orders o on o.id = oi.order_id;

grant select on public.public_catalog_business to anon, authenticated;
grant select on public.public_catalog_products to anon, authenticated;
grant select on public.public_order            to anon, authenticated;
grant select on public.public_order_items      to anon, authenticated;

-- ---------- 5. STORAGE (product images) ----------

insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do update set public = true;

drop policy if exists "own business can upload product images" on storage.objects;
drop policy if exists "own business can update product images" on storage.objects;
drop policy if exists "own business can delete product images" on storage.objects;

create policy "own business can upload product images"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'product-images'
  and (storage.foldername(name))[1] in (
    select b.id::text from public.businesses b where b.owner_id = auth.uid()
  )
);
create policy "own business can update product images"
on storage.objects for update to authenticated
using (
  bucket_id = 'product-images'
  and (storage.foldername(name))[1] in (
    select b.id::text from public.businesses b where b.owner_id = auth.uid()
  )
);
create policy "own business can delete product images"
on storage.objects for delete to authenticated
using (
  bucket_id = 'product-images'
  and (storage.foldername(name))[1] in (
    select b.id::text from public.businesses b where b.owner_id = auth.uid()
  )
);

-- Done. Your BizOS backend is fully rebuilt.
