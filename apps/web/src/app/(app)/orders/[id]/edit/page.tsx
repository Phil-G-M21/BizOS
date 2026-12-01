"use client";

import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { lookupBusiness } from "@/lib/client-business";
import { friendlyError, isNotFound } from "@/lib/errors";
import { ErrorNotice, LoadingState } from "@/components/feedback";
import { OrderForm, type InitialOrderLine } from "../../order-form";

const EDITABLE_STATUSES = ["draft", "pending_payment"];

export default function EditOrderPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const supabase = createClient();

  const [loading, setLoading] = useState(true);
  const [customerId, setCustomerId] = useState<string | null>(null);
  const [deliveryFee, setDeliveryFee] = useState(0);
  const [lines, setLines] = useState<InitialOrderLine[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);
  // Bumped by "Try again" to re-run the load effect.
  const [reloadKey, setReloadKey] = useState(0);

  function retryLoad() {
    setLoadError(null);
    setRetrying(true);
    setReloadKey((k) => k + 1);
  }

  useEffect(() => {
    async function load() {
      const lookup = await lookupBusiness(supabase);
      if (lookup.status === "redirect") {
        router.push(lookup.to);
        return;
      }
      if (lookup.status === "error") {
        setLoadError(lookup.message);
        return;
      }

      const { data: order, error: fetchError } = await supabase
        .from("orders")
        .select("id, status, customer_id, delivery_fee")
        .eq("id", id)
        .eq("business_id", lookup.businessId)
        .single();

      if (isNotFound(fetchError)) {
        router.push("/orders");
        return;
      }
      if (fetchError || !order) {
        setLoadError(friendlyError(fetchError, "Couldn't load this order."));
        return;
      }

      // Stock and payments have already been applied via triggers for any
      // order past this stage — editing it here would desync them.
      if (!EDITABLE_STATUSES.includes(order.status)) {
        router.push(`/orders/${id}`);
        return;
      }

      const { data: items, error: itemsError } = await supabase
        .from("order_items")
        .select("product_id, variant_id, name, unit_price, quantity")
        .eq("order_id", id);
      // Critical: saving replaces all of the order's lines, so opening the
      // form after a failed item load would let the merchant wipe them.
      if (itemsError) {
        setLoadError(friendlyError(itemsError, "Couldn't load this order's items."));
        return;
      }

      setCustomerId(order.customer_id);
      setDeliveryFee(order.delivery_fee);
      setLines(
        (items ?? []).map((item) => ({
          productId: item.product_id ?? "",
          variantId: item.variant_id ?? null,
          name: item.name,
          unitPrice: item.unit_price,
          quantity: item.quantity,
        }))
      );
      setLoading(false);
    }
    load().finally(() => setRetrying(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, reloadKey]);

  if (loading) {
    return loadError ? (
      <div className="max-w-2xl">
        <ErrorNotice message={loadError} onRetry={retryLoad} retrying={retrying} />
      </div>
    ) : (
      <LoadingState label="Loading order..." />
    );
  }

  return (
    <div className="max-w-2xl">
      <div className="mb-5">
        <div className="text-sm font-medium text-slate-500">Orders</div>
        <h1 className="text-2xl font-bold text-slate-900">Edit order</h1>
        <p className="mt-1 text-sm text-slate-500">
          Update the customer, items, or delivery fee. The total is recalculated as you go.
        </p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <OrderForm
          orderId={id}
          initialCustomerId={customerId}
          initialDeliveryFee={deliveryFee}
          initialLines={lines}
          onCancel={() => router.push(`/orders/${id}`)}
          onSaved={() => {
            router.push(`/orders/${id}`);
            router.refresh();
          }}
        />
      </div>
    </div>
  );
}
