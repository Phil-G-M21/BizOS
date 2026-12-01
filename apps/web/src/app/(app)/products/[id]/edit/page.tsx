"use client";

import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { lookupBusiness } from "@/lib/client-business";
import { friendlyError, isNotFound } from "@/lib/errors";
import { ErrorNotice, LoadingState, Spinner } from "@/components/feedback";
import { ProductImageField } from "../../product-image-field";
import {
  parseProductNumbers,
  VARIANTS_SELECT,
  withVariants,
  type ProductVariant,
} from "../../product-shared";
import {
  VariantsEditor,
  validateVariantRows,
  variantRowFields,
  variantRowFromSaved,
  variantRowStock,
  type VariantRow,
} from "../../variants-editor";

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
  const [imageUploading, setImageUploading] = useState(false);
  const [savedVariants, setSavedVariants] = useState<ProductVariant[]>([]);
  const [variants, setVariants] = useState<VariantRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [loadError, setLoadError] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);

  // The form is only shown once the product has loaded, so a failed load can
  // never be saved back over the real product as blank fields.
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

      const { data: product, error: fetchError } = await supabase
        .from("products")
        .select(
          `id, name, selling_price, cost_price, stock_quantity, category, sku, low_stock_threshold, image_url, ${VARIANTS_SELECT}`
        )
        .eq("id", id)
        .eq("business_id", lookup.businessId)
        .single();

      // Only a genuine "no such product" goes back to the list; a failed
      // request shows a retryable error instead.
      if (isNotFound(fetchError)) {
        router.push("/products");
        return;
      }
      if (fetchError || !product) {
        setLoadError(friendlyError(fetchError, "Couldn't load this product."));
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

    load().finally(() => setRetrying(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, reloadKey]);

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
    if (saving || imageUploading) return;
    if (!name.trim()) {
      setError("Enter a product name.");
      return;
    }
    // Stock isn't edited here (it moves via Inventory), so it isn't validated.
    const numbers = parseProductNumbers({ selling, cost, threshold: lowStockThreshold });
    if (!numbers.ok) {
      setError(numbers.error);
      return;
    }
    const variantError = validateVariantRows(variants);
    if (variantError) {
      setError(variantError);
      return;
    }

    setSaving(true);
    setError(null);

    const keptIds = new Set(variants.filter((v) => v.id).map((v) => v.id));
    const removedIds = savedVariants.filter((v) => !keptIds.has(v.id)).map((v) => v.id);

    // A variant that appears on any order line can never be deleted: whatever
    // status that order is in, a later reversal or re-activation would move
    // stock with variant_id = null (the FK sets it null on delete), hitting
    // the product directly and breaking "product stock = sum of variants".
    if (removedIds.length > 0) {
      const { data: usedItems, error: checkError } = await supabase
        .from("order_items")
        .select("variant_id")
        .in("variant_id", removedIds);
      if (checkError) {
        setSaving(false);
        setError(friendlyError(checkError));
        return;
      }
      if (usedItems && usedItems.length > 0) {
        const blocked = savedVariants
          .filter((v) => usedItems.some((item) => item.variant_id === v.id))
          .map((v) => v.name);
        const plural = blocked.length > 1;
        setSaving(false);
        setError(
          `Can't remove ${blocked.join(", ")} — ${plural ? "they have" : "it has"} order history. To retire ${plural ? "them" : "it"}, keep ${plural ? "them" : "it"} and set ${plural ? "their" : "its"} stock to 0 from Inventory instead.`
        );
        return;
      }
    }

    const { error: updateError } = await supabase
      .from("products")
      .update({
        name: name.trim(),
        selling_price: numbers.values.selling_price,
        cost_price: numbers.values.cost_price,
        category,
        sku: sku.trim() || null,
        low_stock_threshold: numbers.values.low_stock_threshold,
        image_url: imageUrl,
      })
      .eq("id", id);

    if (updateError) {
      setSaving(false);
      setError(friendlyError(updateError));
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
        setError(`Product saved, but removing variants failed — ${friendlyError(deleteError)}`);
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
        setError(`Product saved, but updating ${fields.name} failed — ${friendlyError(variantError)}`);
        return;
      }
    }

    const newRows = variants.filter((v) => !v.id);
    if (newRows.length > 0) {
      const { error: insertError } = await supabase.from("product_variants").insert(
        newRows.map((v) => ({
          product_id: id,
          ...variantRowFields(v),
          stock_quantity: variantRowStock(v),
        }))
      );
      if (insertError) {
        setSaving(false);
        setError(`Product saved, but adding variants failed — ${friendlyError(insertError)}`);
        return;
      }
    }

    // Leave `saving` on while navigating so the button can't be re-pressed.
    router.push("/products");
    router.refresh();
  }

  const field =
    "mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-normal outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100";
  const label = "block text-sm font-medium text-slate-700";

  if (loading) {
    return loadError ? (
      <div className="max-w-lg">
        <ErrorNotice message={loadError} onRetry={retryLoad} retrying={retrying} />
      </div>
    ) : (
      <LoadingState label="Loading product..." />
    );
  }

  return (
    <div className="max-w-lg">
      <div className="mb-5">
        <div className="text-sm font-medium text-slate-500">Products</div>
        <h1 className="text-2xl font-bold text-slate-900">Edit product</h1>
        <p className="mt-1 text-sm text-slate-500">Update your product&apos;s details.</p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="space-y-4">
          <ProductImageField
            businessId={businessId}
            imageUrl={imageUrl}
            onChange={setImageUrl}
            onBusyChange={setImageUploading}
          />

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
              Cost price <span className="font-normal text-slate-400">(optional)</span>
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

          {error && <ErrorNotice message={error} />}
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
            disabled={saving || imageUploading || !name.trim()}
            className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
          >
            {(saving || imageUploading) && <Spinner />}
            {imageUploading ? "Uploading image..." : saving ? "Saving..." : "Save changes"}
          </button>
        </div>
      </div>
    </div>
  );
}
