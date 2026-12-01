-- ============================================================
-- BizOS — Variant fulfilment guard
-- Run ONCE in Supabase SQL Editor (after variants.sql).
-- Makes the fulfilment trigger itself refuse to apply stock when
-- an order line uses a product that has variants but no variant
-- was chosen. This closes every path (status dropdown, payments,
-- or anything added later), not just the UI.
-- ============================================================

create or replace function public.apply_order_stock()
returns trigger language plpgsql as $$
declare item record;
begin
  if NEW.status = any(array['paid','processing','completed']) and OLD.stock_applied = false then

    -- Guard: refuse to fulfil if any line is a variant product with no variant chosen.
    if exists (
      select 1
      from public.order_items oi
      join public.products p on p.id = oi.product_id
      where oi.order_id = NEW.id
        and oi.variant_id is null
        and exists (select 1 from public.product_variants v where v.product_id = p.id)
    ) then
      raise exception
        'Cannot fulfil this order: a line uses a product that has variants but no variant was selected. Edit the order and choose a variant first.';
    end if;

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

-- Done. Fulfilment is now blocked at the database for any order with an
-- unresolved variant line, no matter how it is triggered.
