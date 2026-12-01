"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { ProductImageField } from "../product-image-field";
import {
  VariantsEditor,
  validateVariantRows,
  variantRowFields,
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
  const [variants, setVariants] = useState<VariantRow[]>([]);
  const hasVariants = variants.length > 0;
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    // The image field needs a business id to know where to upload before
    // the product itself is ever saved, so this is fetched up front.
    async function loadBusiness() {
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
    }
    loadBusiness();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Carry any stock already typed into the first variant, so switching to
  // variants doesn't silently drop it.
  function changeVariants(next: VariantRow[]) {
    if (variants.length === 0 && next.length === 1 && stock.trim() && !next[0].stock) {
      next = [{ ...next[0], stock }];
    }
    setVariants(next);
  }

  async function save() {
    if (!businessId) return;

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
        name,
        selling_price: Number(selling) || 0,
        cost_price: Number(cost) || 0,
        stock_quantity: hasVariants ? 0 : Number(stock) || 0,
        category,
        sku: sku.trim() || null,
        low_stock_threshold: Number(lowStockThreshold) || 5,
        image_url: imageUrl,
      })
      .select("id")
      .single();

    if (error || !product) {
      setLoading(false);
      setError(error?.message ?? "Could not save the product.");
      return;
    }

    if (hasVariants) {
      const { error: variantsError } = await supabase.from("product_variants").insert(
        variants.map((v) => ({
          product_id: product.id,
          ...variantRowFields(v),
          stock_quantity: Number(v.stock) || 0,
        }))
      );
      if (variantsError) {
        // Brand-new product with nothing referencing it yet — roll it back so
        // retrying doesn't leave a half-saved duplicate behind.
        await supabase.from("products").delete().eq("id", product.id);
        setLoading(false);
        setError(`Could not save the variants (${variantsError.message}).`);
        return;
      }
    }

    setLoading(false);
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
            disabled={loading || !name || !businessId}
            className="rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
          >
            {loading ? "Saving..." : "Save product"}
          </button>
        </div>
      </div>
    </div>
  );
}
