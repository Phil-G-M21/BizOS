import Link from "next/link";
import { requireBusiness } from "@/lib/business";
import { throwLoadError } from "@/lib/errors";
import { ProductGrid } from "./product-grid";
import { ShareCatalogButton } from "./share-catalog-button";
import { VARIANTS_SELECT, withVariants } from "./product-shared";

export default async function ProductsPage() {
  const { supabase, business } = await requireBusiness();

  const { data: products, error } = await supabase
    .from("products")
    .select(
      `id, name, selling_price, cost_price, stock_quantity, category, sku, low_stock_threshold, image_url, ${VARIANTS_SELECT}`
    )
    .eq("business_id", business.id)
    .order("created_at", { ascending: false });
  // A failed load must not render as "No products yet".
  if (error) throwLoadError("products", error);

  const rows = (products ?? []).map(withVariants);

  return (
    <div className="space-y-6">
      {/* Title and actions stack until lg (see product-grid.tsx for why sm is
          too early with the sidebar showing). */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="text-sm font-medium text-slate-500">Products</div>
          <h1 className="text-3xl font-bold text-slate-900">All products</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <ShareCatalogButton businessId={business.id} />
          <Link
            href="/products/import"
            className="inline-flex w-fit items-center rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50"
          >
            Import
          </Link>
          <Link
            href="/products/new"
            className="inline-flex w-fit items-center rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-medium text-white shadow-sm hover:bg-teal-800"
          >
            + Add Product
          </Link>
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="text-sm text-slate-500">
          No products yet. Click Add Product to create your first one.
        </p>
      ) : (
        <ProductGrid products={rows} />
      )}
    </div>
  );
}
