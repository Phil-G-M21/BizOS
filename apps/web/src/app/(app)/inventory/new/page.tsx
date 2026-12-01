"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { lookupBusiness } from "@/lib/client-business";
import { friendlyError } from "@/lib/errors";
import { parseCount } from "@/lib/validation";
import { ErrorNotice, LoadingState, Spinner } from "@/components/feedback";
import { VARIANTS_SELECT, withVariants, type ProductVariant } from "../../products/product-shared";

type Product = { id: string; name: string; stock_quantity: number; variants: ProductVariant[] };
type MovementType = "restock" | "return" | "adjustment";

const field =
  "mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-normal outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100";
const label = "block text-sm font-medium text-slate-700";

export default function NewInventoryMovementPage() {
  const router = useRouter();
  const supabase = createClient();

  const [loading, setLoading] = useState(true);
  const [businessId, setBusinessId] = useState<string | null>(null);
  const [products, setProducts] = useState<Product[]>([]);

  const [productId, setProductId] = useState("");
  const [variantId, setVariantId] = useState("");
  const [type, setType] = useState<MovementType>("restock");
  const [direction, setDirection] = useState<"increase" | "decrease">("increase");
  const [quantity, setQuantity] = useState("");
  const [note, setNote] = useState("");

  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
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
      setBusinessId(lookup.businessId);

      const { data: productsData, error: productsError } = await supabase
        .from("products")
        .select(`id, name, stock_quantity, ${VARIANTS_SELECT}`)
        .eq("business_id", lookup.businessId)
        .order("name", { ascending: true });
      // An empty product list here would look like "you have no products".
      if (productsError) {
        setLoadError(friendlyError(productsError, "Couldn't load your products."));
        return;
      }

      setProducts((productsData ?? []).map(withVariants));
      setLoading(false);
    }
    load().finally(() => setRetrying(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadKey]);

  const selectedProduct = products.find((p) => p.id === productId);
  const productVariants = selectedProduct?.variants ?? [];

  async function save() {
    // A double-submitted movement would double the stock change.
    if (saving) return;
    if (!productId) {
      setError("Choose a product.");
      return;
    }
    // A variant product's stock is the sum of its variants (DB trigger), so a
    // movement must target a variant — never the product's stock directly.
    if (productVariants.length > 0 && !variantId) {
      setError("Choose a variant.");
      return;
    }
    // Whole units, at least 1 (stock is an integer column).
    const parsedQty = parseCount(quantity, "Quantity", { required: true, min: 1 });
    if (!parsedQty.ok) {
      setError(parsedQty.error);
      return;
    }
    const qty = parsedQty.value;
    if (!businessId) return;

    const change = type === "adjustment" && direction === "decrease" ? -qty : qty;

    setSaving(true);
    setError(null);

    const { error: insertError } = await supabase.from("inventory_transactions").insert({
      business_id: businessId,
      product_id: productId,
      variant_id: productVariants.length > 0 ? variantId : null,
      order_id: null,
      type,
      change,
      note: note.trim() || null,
    });

    if (insertError) {
      setSaving(false);
      setError(friendlyError(insertError));
      return;
    }

    // Leave `saving` on while navigating so the button can't be re-pressed.
    router.push("/inventory");
    router.refresh();
  }

  if (loading) {
    return loadError ? (
      <div className="max-w-lg">
        <ErrorNotice message={loadError} onRetry={retryLoad} retrying={retrying} />
      </div>
    ) : (
      <LoadingState label="Loading products..." />
    );
  }

  return (
    <div className="max-w-lg">
      <div className="mb-5">
        <div className="text-sm font-medium text-slate-500">Inventory</div>
        <h1 className="text-2xl font-bold text-slate-900">Stock adjustment</h1>
        <p className="mt-1 text-sm text-slate-500">Record stock received, sold, or corrected.</p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="space-y-4">
          <label className={label}>
            Product
            <select
              className={field}
              value={productId}
              onChange={(e) => {
                setProductId(e.target.value);
                setVariantId("");
              }}
            >
              <option value="">Select product</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} — {p.stock_quantity} in stock
                </option>
              ))}
            </select>
          </label>

          {productVariants.length > 0 && (
            <label className={label}>
              Variant
              <select
                className={field}
                value={variantId}
                onChange={(e) => setVariantId(e.target.value)}
              >
                <option value="">Select variant</option>
                {productVariants.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} — {v.stock_quantity} in stock
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className={label}>
            Type
            <select
              className={field}
              value={type}
              onChange={(e) => setType(e.target.value as MovementType)}
            >
              <option value="restock">Restock (adds stock)</option>
              <option value="return">Return (adds stock)</option>
              <option value="adjustment">Adjustment (correct the count)</option>
            </select>
          </label>

          {type === "adjustment" && (
            <label className={label}>
              Direction
              <select
                className={field}
                value={direction}
                onChange={(e) => setDirection(e.target.value as "increase" | "decrease")}
              >
                <option value="increase">Increase stock</option>
                <option value="decrease">Decrease stock</option>
              </select>
            </label>
          )}

          <label className={label}>
            Quantity
            <input
              className={field}
              placeholder="0"
              inputMode="numeric"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
            />
          </label>

          <label className={label}>
            Note
            <textarea
              className={`${field} min-h-24`}
              placeholder="Optional — why this movement happened"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </label>

          {error && <ErrorNotice message={error} />}
        </div>

        <div className="mt-6 flex justify-end gap-3">
          <button
            onClick={() => router.push("/inventory")}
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
            {saving ? "Saving..." : "Save adjustment"}
          </button>
        </div>
      </div>
    </div>
  );
}
