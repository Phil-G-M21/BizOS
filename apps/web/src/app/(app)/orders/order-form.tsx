"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { lookupBusiness } from "@/lib/client-business";
import { friendlyError } from "@/lib/errors";
import { parseAmount } from "@/lib/validation";
import { ErrorNotice, LoadingState, Spinner } from "@/components/feedback";
import {
  VARIANTS_SELECT,
  variantPrice,
  withVariants,
  type ProductVariant,
} from "../products/product-shared";

type Customer = { id: string; name: string };
type Product = { id: string; name: string; selling_price: number; variants: ProductVariant[] };
type Line = {
  key: string;
  productId: string;
  variantId: string; // "" when the product has no variants (or none picked yet)
  name: string;
  unitPrice: number;
  quantity: number;
};

// Stored on the order line so receipts/history read e.g. "Black Dress (Medium)".
function variantLineName(product: Product, variant: ProductVariant) {
  return `${product.name} (${variant.name})`;
}

const cedis = (n: number) => "GH₵" + n.toLocaleString();

const field =
  "mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-normal outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100";
const label = "block text-sm font-medium text-slate-700";

// crypto.randomUUID() only exists in secure contexts (https or localhost) — it's
// undefined when the dev server is reached over plain http on a LAN IP (e.g. from
// a phone on the same hotspot), which throws here. This key is only a React list
// key, never sent to Supabase, so a simple counter is all it needs.
let lineKeySeq = 0;
function newLine(): Line {
  lineKeySeq += 1;
  return {
    key: `line-${lineKeySeq}`,
    productId: "",
    variantId: "",
    name: "",
    unitPrice: 0,
    quantity: 1,
  };
}

function lineFromInitial(initial: InitialOrderLine): Line {
  lineKeySeq += 1;
  return { key: `line-${lineKeySeq}`, ...initial, variantId: initial.variantId ?? "" };
}

export type InitialOrderLine = {
  productId: string;
  variantId?: string | null;
  name: string;
  unitPrice: number;
  quantity: number;
};

export function OrderForm({
  orderId,
  initialCustomerId,
  initialDeliveryFee,
  initialLines,
  onCancel,
  onSaved,
}: {
  orderId?: string;
  initialCustomerId?: string | null;
  initialDeliveryFee?: number;
  initialLines?: InitialOrderLine[];
  onCancel: () => void;
  onSaved: () => void;
}) {
  const router = useRouter();
  const supabase = createClient();
  const isEditing = Boolean(orderId);

  const [loading, setLoading] = useState(true);
  const [businessId, setBusinessId] = useState<string | null>(null);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);

  const [customerId, setCustomerId] = useState(initialCustomerId ?? "");
  const [deliveryFee, setDeliveryFee] = useState(
    initialDeliveryFee !== undefined ? String(initialDeliveryFee) : ""
  );
  const [lines, setLines] = useState<Line[]>(() =>
    initialLines && initialLines.length > 0 ? initialLines.map(lineFromInitial) : [newLine()]
  );

  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // Set once a *new* order row exists but its items haven't saved yet, so
  // pressing Save again completes that order instead of creating a second one.
  const [createdOrderId, setCreatedOrderId] = useState<string | null>(null);

  const [loadError, setLoadError] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);
  // Bumped by "Try again" to re-run the load effect.
  const [reloadKey, setReloadKey] = useState(0);

  function retryLoad() {
    setLoadError(null);
    setRetrying(true);
    setReloadKey((k) => k + 1);
  }

  // The form stays hidden until customers and products have loaded: with
  // empty lists, an edited order's lines/customer would look blank.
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
      setBusinessId(lookup.businessId);

      const [
        { data: customersData, error: customersError },
        { data: productsData, error: productsError },
      ] = await Promise.all([
        supabase
          .from("customers")
          .select("id, name")
          .eq("business_id", lookup.businessId)
          .order("name", { ascending: true }),
        supabase
          .from("products")
          .select(`id, name, selling_price, ${VARIANTS_SELECT}`)
          .eq("business_id", lookup.businessId)
          .order("name", { ascending: true }),
      ]);
      if (customersError || productsError) {
        setLoadError(friendlyError(customersError ?? productsError));
        return;
      }

      setCustomers(customersData ?? []);
      setProducts((productsData ?? []).map(withVariants));
      setLoading(false);
    }
    load().finally(() => setRetrying(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadKey]);

  function addLine() {
    setLines((current) => [...current, newLine()]);
  }

  function removeLine(key: string) {
    setLines((current) => (current.length > 1 ? current.filter((l) => l.key !== key) : current));
  }

  function setLineProduct(key: string, productId: string) {
    const product = products.find((p) => p.id === productId);
    const needsVariant = (product?.variants.length ?? 0) > 0;
    setLines((current) =>
      current.map((l) =>
        l.key === key
          ? {
              ...l,
              productId,
              variantId: "",
              name: product?.name ?? "",
              // A variant product has no price until a variant is picked.
              unitPrice: needsVariant ? 0 : product?.selling_price ?? 0,
            }
          : l
      )
    );
  }

  function setLineVariant(key: string, variantId: string) {
    setLines((current) =>
      current.map((l) => {
        if (l.key !== key) return l;
        const product = products.find((p) => p.id === l.productId);
        const variant = product?.variants.find((v) => v.id === variantId);
        if (!product || !variant) {
          return { ...l, variantId: "", name: product?.name ?? "", unitPrice: 0 };
        }
        return {
          ...l,
          variantId,
          name: variantLineName(product, variant),
          unitPrice: variantPrice(variant, product),
        };
      })
    );
  }

  // The variant on a line, if it still exists on that product.
  function lineVariants(line: Line) {
    return products.find((p) => p.id === line.productId)?.variants ?? [];
  }

  function setLineQuantity(key: string, quantity: number) {
    setLines((current) =>
      // Whole units only, at least 1.
      current.map((l) =>
        l.key === key ? { ...l, quantity: Math.max(1, Math.floor(quantity) || 1) } : l
      )
    );
  }

  const itemsTotal = useMemo(
    () => lines.reduce((sum, l) => (l.productId ? sum + l.unitPrice * l.quantity : sum), 0),
    [lines]
  );
  const deliveryFeeParsed = parseAmount(deliveryFee, "Delivery fee");
  // Shown in the running total; a negative/invalid fee is blocked at save.
  const deliveryFeeNumber = deliveryFeeParsed.ok ? deliveryFeeParsed.value : 0;
  const orderTotal = itemsTotal + deliveryFeeNumber;

  async function save() {
    if (saving) return;
    if (!deliveryFeeParsed.ok) {
      setError(deliveryFeeParsed.error);
      return;
    }
    const validLines = lines.filter((l) => l.productId);
    if (validLines.length === 0) {
      setError("Add at least one product line.");
      return;
    }
    // A variant product's stock lives on its variants, so every such line must
    // name one — otherwise fulfilment would move the product's stock directly.
    const missingVariant = validLines.find((l) => {
      const variants = lineVariants(l);
      return variants.length > 0 && !variants.some((v) => v.id === l.variantId);
    });
    if (missingVariant) {
      const product = products.find((p) => p.id === missingVariant.productId);
      setError(`Choose a variant for ${product?.name ?? missingVariant.name}.`);
      return;
    }
    if (!businessId) return;

    setSaving(true);
    setError(null);

    const itemRows = (forOrderId: string) =>
      validLines.map((l) => ({
        order_id: forOrderId,
        product_id: l.productId,
        variant_id: l.variantId || null,
        name: l.name,
        unit_price: l.unitPrice,
        quantity: l.quantity,
      }));

    // Editing an existing order, or retrying a new order whose row was
    // created but whose items failed: update that row and replace its items.
    const existingOrderId = (isEditing && orderId) || createdOrderId;
    if (existingOrderId) {
      // Scoping by status here too (not just the page-level redirect) means a
      // stale tab can't push edits through after the order's stock/payment
      // triggers have already fired for it elsewhere.
      const { data: updated, error: updateError } = await supabase
        .from("orders")
        .update({
          customer_id: customerId || null,
          delivery_fee: deliveryFeeNumber,
          total: orderTotal,
        })
        .eq("id", existingOrderId)
        .in("status", ["draft", "pending_payment"])
        .select("id");

      if (updateError) {
        setSaving(false);
        setError(friendlyError(updateError));
        return;
      }
      if (!updated || updated.length === 0) {
        setSaving(false);
        setError("This order can no longer be edited.");
        return;
      }

      const { error: deleteError } = await supabase
        .from("order_items")
        .delete()
        .eq("order_id", existingOrderId);
      if (deleteError) {
        setSaving(false);
        setError(friendlyError(deleteError));
        return;
      }

      const { error: itemsError } = await supabase
        .from("order_items")
        .insert(itemRows(existingOrderId));

      if (itemsError) {
        setSaving(false);
        setError(
          `The order was saved but its items weren't — ${friendlyError(itemsError)} Press Save again to retry.`
        );
        return;
      }

      // Leave `saving` on: the caller navigates away / closes the form.
      onSaved();
      return;
    }

    const { data: order, error: orderError } = await supabase
      .from("orders")
      .insert({
        business_id: businessId,
        customer_id: customerId || null,
        status: "draft",
        delivery_fee: deliveryFeeNumber,
        total: orderTotal,
      })
      .select("id")
      .single();

    if (orderError || !order) {
      setSaving(false);
      setError(friendlyError(orderError, "Could not create the order."));
      return;
    }

    const { error: itemsError } = await supabase.from("order_items").insert(itemRows(order.id));

    if (itemsError) {
      // Remember the new order so the next Save fills it in rather than
      // creating a duplicate.
      setCreatedOrderId(order.id);
      setSaving(false);
      setError(
        `Order #${order.id.slice(0, 8).toUpperCase()} was created but its items weren't saved — ${friendlyError(itemsError)} Press Save again to retry.`
      );
      return;
    }

    // Leave `saving` on: the caller navigates away / closes the form.
    onSaved();
  }

  if (loading) {
    return loadError ? (
      <ErrorNotice message={loadError} onRetry={retryLoad} retrying={retrying} />
    ) : (
      <LoadingState label="Loading customers and products..." />
    );
  }

  return (
    <div className="space-y-4">
      <label className={label}>
        Customer
        <select
          className={field}
          value={customerId}
          onChange={(e) => setCustomerId(e.target.value)}
        >
          <option value="">Walk-in / no customer</option>
          {customers.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>

      <div>
        <div className={label}>Items</div>
        <div className="mt-1.5 space-y-3">
          {lines.map((line) => (
            <div
              key={line.key}
              className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:flex-row sm:items-end"
            >
              <label className="flex-1 text-sm font-medium text-slate-700">
                Product
                <select
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
                  value={line.productId}
                  onChange={(e) => setLineProduct(line.key, e.target.value)}
                >
                  <option value="">Select product</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} —{" "}
                      {p.variants.length > 0
                        ? `${p.variants.length} variant${p.variants.length === 1 ? "" : "s"}`
                        : cedis(p.selling_price)}
                    </option>
                  ))}
                </select>
              </label>

              {lineVariants(line).length > 0 && (
                <label className="flex-1 text-sm font-medium text-slate-700">
                  Variant
                  <select
                    className={`mt-1.5 w-full rounded-lg border bg-white px-3 py-2.5 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100 ${
                      line.variantId && lineVariants(line).some((v) => v.id === line.variantId)
                        ? "border-slate-200"
                        : "border-amber-300"
                    }`}
                    value={
                      lineVariants(line).some((v) => v.id === line.variantId) ? line.variantId : ""
                    }
                    onChange={(e) => setLineVariant(line.key, e.target.value)}
                  >
                    <option value="">Select variant</option>
                    {lineVariants(line).map((v) => {
                      const product = products.find((p) => p.id === line.productId)!;
                      return (
                        <option key={v.id} value={v.id}>
                          {v.name} — {cedis(variantPrice(v, product))} · {v.stock_quantity} in stock
                        </option>
                      );
                    })}
                  </select>
                </label>
              )}

              <label className="w-full text-sm font-medium text-slate-700 sm:w-24">
                Qty
                <input
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
                  type="number"
                  min={1}
                  value={line.quantity}
                  onChange={(e) => setLineQuantity(line.key, Number(e.target.value) || 1)}
                />
              </label>

              <div className="w-full text-sm text-slate-600 sm:w-28">
                <div className="text-xs text-slate-400">Subtotal</div>
                <div className="mt-1.5 py-2.5 font-semibold text-slate-900">
                  {cedis(line.unitPrice * line.quantity)}
                </div>
              </div>

              <button
                type="button"
                onClick={() => removeLine(line.key)}
                disabled={lines.length === 1}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50 sm:self-end"
              >
                Remove
              </button>
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={addLine}
          className="mt-3 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          + Add item
        </button>
      </div>

      <label className={label}>
        Delivery fee
        <input
          className={field}
          placeholder="0.00"
          inputMode="numeric"
          value={deliveryFee}
          onChange={(e) => setDeliveryFee(e.target.value)}
        />
      </label>

      <div className="flex items-center justify-between rounded-lg bg-teal-50 px-4 py-3">
        <span className="text-sm font-medium text-teal-800">Order total</span>
        <strong className="text-lg text-teal-900">{cedis(orderTotal)}</strong>
      </div>

      {error && <ErrorNotice message={error} />}

      <div className="mt-2 flex justify-end gap-3">
        <button
          onClick={onCancel}
          className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          Cancel
        </button>
        <button
          onClick={save}
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
        >
          {saving && <Spinner />}
          {saving ? "Saving..." : isEditing ? "Save changes" : "Save order"}
        </button>
      </div>
    </div>
  );
}
