-- ============================================================
-- BizOS — Product Variants migration
-- Run ONCE in Supabase SQL Editor, after the main schema.sql.
-- Adds per-variant stock (e.g. sizes/colours) and wires the
-- stock triggers so ordering a variant moves that variant's stock.
-- ============================================================

-- 1. The variants table: a specific version of a product with its own stock.
create table if not exists public.product_variants (
  id             uuid primary key default gen_random_uuid(),
  product_id     uuid not null references public.products (id) on delete cascade,
  name           text not null,            -- e.g. "Medium / Black", "42", "Red"
  selling_price  numeric(12,2),            -- null = inherit the product's selling price
  stock_quantity integer not null default 0,
  sku            text,
  created_at     timestamptz not null default now()
);
create index if not exists product_variants_product_idx on public.product_variants (product_id);

alter table public.product_variants enable row level security;
drop policy if exists "own product_variants - all" on public.product_variants;
create policy "own product_variants - all" on public.product_variants for all
  using (exists (select 1 from public.products p join public.businesses b on b.id = p.business_id
                 where p.id = product_variants.product_id and b.owner_id = auth.uid()))
  with check (exists (select 1 from public.products p join public.businesses b on b.id = p.business_id
                      where p.id = product_variants.product_id and b.owner_id = auth.uid()));

-- 2. Order items and inventory rows can target a specific variant.
alter table public.order_items
  add column if not exists variant_id uuid references public.product_variants (id) on delete set null;
alter table public.inventory_transactions
  add column if not exists variant_id uuid references public.product_variants (id) on delete set null;

-- 3. A stock change hits the variant when one is named, else the product.
create or replace function public.apply_inventory_change()
returns trigger language plpgsql as $$
begin
  if NEW.variant_id is not null then
    update public.product_variants
      set stock_quantity = stock_quantity + NEW.change
      where id = NEW.variant_id;
  elsif NEW.product_id is not null then
    update public.products
      set stock_quantity = stock_quantity + NEW.change
      where id = NEW.product_id;
  end if;
  return NEW;
end;
$$;

-- 4. Keep a product's own stock equal to the sum of its variants,
--    so the dashboard, analytics and low-stock logic keep working unchanged.
create or replace function public.sync_product_stock_from_variants()
returns trigger language plpgsql as $$
declare pid uuid;
begin
  pid := coalesce(NEW.product_id, OLD.product_id);
  update public.products
    set stock_quantity = coalesce(
      (select sum(stock_quantity) from public.product_variants where product_id = pid), 0)
    where id = pid;
  return null;
end;
$$;
drop trigger if exists trg_sync_product_stock on public.product_variants;
create trigger trg_sync_product_stock
  after insert or update or delete on public.product_variants
  for each row execute function public.sync_product_stock_from_variants();

-- 5. When an order is fulfilled/reversed, move the variant's stock (if the
--    line item has one), otherwise the product's stock.
create or replace function public.apply_order_stock()
returns trigger language plpgsql as $$
declare item record;
begin
  if NEW.status = any(array['paid','processing','completed']) and OLD.stock_applied = false then
    for item in select product_id, variant_id, quantity from public.order_items where order_id = NEW.id loop
      insert into public.inventory_transactions (business_id, product_id, variant_id, order_id, type, change, note)
        values (NEW.business_id, item.product_id, item.variant_id, NEW.id, 'sale', -item.quantity, 'Order fulfilled');
    end loop;
    NEW.stock_applied := true;
  elsif NEW.status = any(array['draft','pending_payment','cancelled','refunded']) and OLD.stock_applied = true then
    for item in select product_id, variant_id, quantity from public.order_items where order_id = NEW.id loop
      insert into public.inventory_transactions (business_id, product_id, variant_id, order_id, type, change, note)
        values (NEW.business_id, item.product_id, item.variant_id, NEW.id, 'return', item.quantity, 'Order reversed');
    end loop;
    NEW.stock_applied := false;
  end if;
  return NEW;
end;
$$;

-- Done. Variants are supported end-to-end at the database level.
