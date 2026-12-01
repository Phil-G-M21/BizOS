"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { lookupBusiness } from "@/lib/client-business";
import { friendlyError } from "@/lib/errors";
import { ErrorNotice, Spinner } from "@/components/feedback";
import { ProductImageField } from "../product-image-field";
import { parseProductNumbers } from "../product-shared";
import {
  VariantsEditor,
  validateVariantRows,
  variantRowFields,
  variantRowStock,
  type VariantRow,
} from "../variants-editor";

const CATEGORIES = ["Fashion", "Beauty", "Electronics", "Food", "Shoes", "Cosmetics", "Home", "Other"];

export default function NewProductPage() {
  const router = useRouter();
  const supabase = createClient();

  const [businessId, setBusinessId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [selling, setSelling] = useState("");
  const [cost, setCost] = useState("");
  const [stock, setStock] = useState("");
  const [category, setCategory] = useState("Electronics");
  const [sku, setSku] = useState("");
  const [lowStockThreshold, setLowStockThreshold] = useState("5");
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [imageUploading, setImageUploading] = useState(false);
  const [variants, setVariants] = useState<VariantRow[]>([]);
  const hasVariants = variants.length > 0;
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);

  // The image field needs a business id to know where to upload before
  // the product itself is ever saved, so this is fetched up front.
  // Bumped by "Try again" to re-run the load effect.
  const [reloadKey, setReloadKey] = useState(0);

  function retryLoad() {
    setLoadError(null);
    setRetrying(true);
    setReloadKey((k) => k + 1);
  }

  useEffect(() => {
    async function loadBusiness() {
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
    }

    loadBusiness().finally(() => setRetrying(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadKey]);

  // Carry any stock already typed into the first variant, so switching to
  // variants doesn't silently drop it.
  function changeVariants(next: VariantRow[]) {
    if (variants.length === 0 && next.length === 1 && stock.trim() && !next[0].stock) {
      next = [{ ...next[0], stock }];
    }
    setVariants(next);
  }

  async function save() {
    if (!businessId || loading || imageUploading) return;

    if (!name.trim()) {
      setError("Enter a product name.");
      return;
    }
    const numbers = parseProductNumbers({
      selling,
      cost,
      stock: hasVariants ? undefined : stock,
      threshold: lowStockThreshold,
    });
    if (!numbers.ok) {
      setError(numbers.error);
      return;
    }
    const variantError = validateVariantRows(variants);
    if (variantError) {
      setError(variantError);
      return;
    }

    setLoading(true);
    setError(null);

    // With variants, product stock starts at 0 and the DB trigger keeps it
    // equal to the sum of the variants' stock.
    const { data: product, error } = await supabase
      .from("products")
      .insert({
        business_id: businessId,
        name: name.trim(),
        selling_price: numbers.values.selling_price,
        cost_price: numbers.values.cost_price,
        stock_quantity: hasVariants ? 0 : numbers.values.stock_quantity,
        category,
        sku: sku.trim() || null,
        low_stock_threshold: numbers.values.low_stock_threshold,
        image_url: imageUrl,
      })
      .select("id")
      .single();

    if (error || !product) {
      setLoading(false);
      setError(friendlyError(error, "Could not save the product."));
      return;
    }

    if (hasVariants) {
      const { error: variantsError } = await supabase.from("product_variants").insert(
        variants.map((v) => ({
          product_id: product.id,
          ...variantRowFields(v),
          stock_quantity: variantRowStock(v),
        }))
      );
      if (variantsError) {
        // Brand-new product with nothing referencing it yet — roll it back so
        // retrying doesn't leave a half-saved duplicate behind.
        await supabase.from("products").delete().eq("id", product.id);
        setLoading(false);
        setError(`Could not save the variants — ${friendlyError(variantsError)}`);
        return;
      }
    }

    // Leave `loading` on while navigating so the button can't be re-pressed.
    router.push("/products");
    router.refresh();
  }

  const field =
    "mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-normal outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100";
  const label = "block text-sm font-medium text-slate-700";

  return (
    <div className="max-w-lg">
      <div className="mb-5">
        <div className="text-sm font-medium text-slate-500">Products</div>
        <h1 className="text-2xl font-bold text-slate-900">Add a product</h1>
        <p className="mt-1 text-sm text-slate-500">Add a new product to your catalog.</p>
      </div>

      {loadError && (
        <ErrorNotice message={loadError} onRetry={retryLoad} retrying={retrying} className="mb-4" />
      )}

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
            {hasVariants ? (
              <div>
                <div className={label}>Stock quantity</div>
                <div className="mt-1.5 rounded-lg border border-slate-200 bg-slate-100 px-3 py-2.5 text-sm text-slate-500">
                  {variants.reduce((sum, v) => sum + (Number(v.stock) || 0), 0)} units
                </div>
                <p className="mt-1 text-xs text-slate-400">Total of the variants below.</p>
              </div>
            ) : (
              <label className={label}>
                Stock quantity
                <input
                  className={field}
                  placeholder="0"
                  inputMode="numeric"
                  value={stock}
                  onChange={(e) => setStock(e.target.value)}
                />
              </label>
            )}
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
            disabled={loading || imageUploading || !name.trim() || !businessId}
            className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
          >
            {(loading || imageUploading || (!businessId && !loadError)) && <Spinner />}
            {imageUploading ? "Uploading image..." : loading ? "Saving..." : !businessId && !loadError ? "Loading..." : "Save product"}
          </button>
        </div>
      </div>
    </div>
  );
}
