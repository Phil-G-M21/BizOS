"use client";

import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { ProductImageField } from "../../product-image-field";
import { VARIANTS_SELECT, withVariants, type ProductVariant } from "../../product-shared";
import {
  VariantsEditor,
  validateVariantRows,
  variantRowFields,
  variantRowFromSaved,
  type VariantRow,
} from "../../variants-editor";

// Orders in these states haven't had stock applied yet; deleting a variant
// they reference would make fulfilment move product-level stock instead.
const OPEN_ORDER_STATUSES = ["draft", "pending_payment"];

const CATEGORIES = ["Fashion", "Beauty", "Electronics", "Food", "Shoes", "Cosmetics", "Home", "Other"];

export default function EditProductPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const supabase = createClient();

  const [loading, setLoading] = useState(true);
  const [businessId, setBusinessId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [selling, setSelling] = useState("");
  const [cost, setCost] = useState("");
  const [stockQuantity, setStockQuantity] = useState(0);
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [sku, setSku] = useState("");
  const [lowStockThreshold, setLowStockThreshold] = useState("5");
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [savedVariants, setSavedVariants] = useState<ProductVariant[]>([]);
  const [variants, setVariants] = useState<VariantRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    async function load() {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) {
        router.push("/login");
        return;
      }

      const { data: businesses } = await supabase
        .from("businesses")
        .select("id")
        .order("created_at", { ascending: true })
        .limit(1);
      const business = businesses?.[0];
      if (!business) {
        router.push("/onboarding");
        return;
      }
      setBusinessId(business.id);

      const { data: product, error: fetchError } = await supabase
        .from("products")
        .select(
          `id, name, selling_price, cost_price, stock_quantity, category, sku, low_stock_threshold, image_url, ${VARIANTS_SELECT}`
        )
        .eq("id", id)
        .eq("business_id", business.id)
        .single();

      if (fetchError || !product) {
        router.push("/products");
        return;
      }

      const { variants: loadedVariants } = withVariants(product);
      setSavedVariants(loadedVariants);
      setVariants(loadedVariants.map(variantRowFromSaved));

      setName(product.name);
      setSelling(String(product.selling_price));
      setCost(String(product.cost_price));
      setStockQuantity(product.stock_quantity);
      setCategory(product.category ?? CATEGORIES[0]);
      setSku(product.sku ?? "");
      setLowStockThreshold(String(product.low_stock_threshold ?? 5));
      setImageUrl(product.image_url ?? null);
      setLoading(false);
    }
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const hadVariants = savedVariants.length > 0;
  const hasVariants = variants.length > 0;
  // A plain product with stock is about to become a variant product: the
  // trigger will replace its stock with the variants' total.
  const convertingWithStock = !hadVariants && hasVariants && stockQuantity > 0;
  const removingAllVariants = hadVariants && !hasVariants;

  function changeVariants(next: VariantRow[]) {
    if (!hadVariants && variants.length === 0 && next.length === 1 && stockQuantity > 0) {
      next = [{ ...next[0], stock: String(stockQuantity) }];
    }
    setVariants(next);
  }

  async function save() {
    const variantError = validateVariantRows(variants);
    if (variantError) {
      setError(variantError);
      return;
    }

    setSaving(true);
    setError(null);

    const keptIds = new Set(variants.filter((v) => v.id).map((v) => v.id));
    const removedIds = savedVariants.filter((v) => !keptIds.has(v.id)).map((v) => v.id);

    if (removedIds.length > 0) {
      const { data: openItems, error: checkError } = await supabase
        .from("order_items")
        .select("variant_id, orders!inner(id, status)")
        .in("variant_id", removedIds)
        .in("orders.status", OPEN_ORDER_STATUSES);
      if (checkError) {
        setSaving(false);
        setError(checkError.message);
        return;
      }
      if (openItems && openItems.length > 0) {
        const blocked = savedVariants
          .filter((v) => openItems.some((item) => item.variant_id === v.id))
          .map((v) => v.name);
        const orderRefs = Array.from(
          new Set(
            openItems.map((item) => {
              const order = Array.isArray(item.orders) ? item.orders[0] : item.orders;
              return `#${String(order?.id ?? "").slice(0, 8).toUpperCase()}`;
            })
          )
        );
        setSaving(false);
        setError(
          `Can't remove ${blocked.join(", ")} — still on open order${orderRefs.length === 1 ? "" : "s"} ${orderRefs.join(", ")}. Edit or cancel those orders first.`
        );
        return;
      }
    }

    const { error: updateError } = await supabase
      .from("products")
      .update({
        name,
        selling_price: Number(selling) || 0,
        cost_price: Number(cost) || 0,
        category,
        sku: sku.trim() || null,
        low_stock_threshold: Number(lowStockThreshold) || 5,
        image_url: imageUrl,
      })
      .eq("id", id);

    if (updateError) {
      setSaving(false);
      setError(updateError.message);
      return;
    }

    // Variant changes. Existing variants never have their stock written here —
    // that moves through Inventory (and order triggers) so it stays audited.
    if (removedIds.length > 0) {
      const { error: deleteError } = await supabase
        .from("product_variants")
        .delete()
        .in("id", removedIds);
      if (deleteError) {
        setSaving(false);
        setError(`Product saved, but removing variants failed (${deleteError.message}).`);
        return;
      }
    }

    for (const row of variants.filter((v) => v.id)) {
      const saved = savedVariants.find((v) => v.id === row.id);
      const fields = variantRowFields(row);
      if (
        saved &&
        saved.name === fields.name &&
        saved.selling_price === fields.selling_price &&
        saved.sku === fields.sku
      ) {
        continue;
      }
      const { error: variantError } = await supabase
        .from("product_variants")
        .update(fields)
        .eq("id", row.id!);
      if (variantError) {
        setSaving(false);
        setError(`Product saved, but updating ${fields.name} failed (${variantError.message}).`);
        return;
      }
    }

    const newRows = variants.filter((v) => !v.id);
    if (newRows.length > 0) {
      const { error: insertError } = await supabase.from("product_variants").insert(
        newRows.map((v) => ({
          product_id: id,
          ...variantRowFields(v),
          stock_quantity: Number(v.stock) || 0,
        }))
      );
      if (insertError) {
        setSaving(false);
        setError(`Product saved, but adding variants failed (${insertError.message}).`);
        return;
      }
    }

    setSaving(false);
    router.push("/products");
    router.refresh();
  }

  const field =
    "mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-normal outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100";
  const label = "block text-sm font-medium text-slate-700";

  if (loading) {
    return <p className="text-sm text-slate-500">Loading...</p>;
  }

  return (
    <div className="max-w-lg">
      <div className="mb-5">
        <div className="text-sm font-medium text-slate-500">Products</div>
        <h1 className="text-2xl font-bold text-slate-900">Edit product</h1>
        <p className="mt-1 text-sm text-slate-500">Update your product's details.</p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="space-y-4">
          <ProductImageField businessId={businessId} imageUrl={imageUrl} onChange={setImageUrl} />

          <label className={label}>
            Product name
            <input
              className={field}
              placeholder="e.g. Black Dress"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className={label}>
              Selling price
              <input
                className={field}
                placeholder="0.00"
                inputMode="numeric"
                value={selling}
                onChange={(e) => setSelling(e.target.value)}
              />
            </label>
            <label className={label}>
              Cost price
              <input
                className={field}
                placeholder="0.00"
                inputMode="numeric"
                value={cost}
                onChange={(e) => setCost(e.target.value)}
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <div className={label}>Stock quantity</div>
              <div className="mt-1.5 rounded-lg border border-slate-200 bg-slate-100 px-3 py-2.5 text-sm text-slate-500">
                {hasVariants
                  ? variants.reduce((sum, v) => sum + (Number(v.stock) || 0), 0)
                  : removingAllVariants
                    ? 0
                    : stockQuantity}{" "}
                units
              </div>
              <p className="mt-1 text-xs text-slate-400">
                {hasVariants ? "Total of the variants below." : "Adjust stock from Inventory."}
              </p>
            </div>
            <label className={label}>
              Category
              <select className={field} value={category} onChange={(e) => setCategory(e.target.value)}>
                {CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className={label}>
              SKU <span className="font-normal text-slate-400">(optional)</span>
              <input
                className={field}
                placeholder="e.g. BD-001"
                value={sku}
                onChange={(e) => setSku(e.target.value)}
              />
            </label>
            <label className={label}>
              Low stock threshold
              <input
                className={field}
                placeholder="5"
                inputMode="numeric"
                value={lowStockThreshold}
                onChange={(e) => setLowStockThreshold(e.target.value)}
              />
            </label>
          </div>

          <VariantsEditor rows={variants} onChange={changeVariants} productPrice={selling} />

          {convertingWithStock && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
              This product currently has {stockQuantity} units. Once it has variants, its stock
              becomes the total of the variants&apos; starting stock — the first variant has been
              pre-filled with {stockQuantity} so nothing is lost.
            </p>
          )}
          {removingAllVariants && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
              Removing every variant sets this product&apos;s stock to 0. Restock it from
              Inventory afterwards.
            </p>
          )}

          {error && <p className="text-sm text-red-600">{error}</p>}
        </div>

        <div className="mt-6 flex justify-end gap-3">
          <button
            onClick={() => router.push("/products")}
            className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            onClick={save}
            disabled={saving || !name}
            className="rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save changes"}
          </button>
        </div>
      </div>
    </div>
  );
}
