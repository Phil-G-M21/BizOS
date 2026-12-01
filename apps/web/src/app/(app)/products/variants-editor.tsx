"use client";

import type { ProductVariant } from "./product-shared";

// One editable variant row. `id` is set for variants already saved; their
// stock is read-only here (it moves through Inventory so it stays audited),
// while new rows take a starting stock.
export type VariantRow = {
  key: string;
  id?: string;
  name: string;
  price: string; // "" = inherit the product's price
  stock: string;
  sku: string;
};

let variantKeySeq = 0;
export function newVariantRow(stock = ""): VariantRow {
  variantKeySeq += 1;
  return { key: `variant-${variantKeySeq}`, name: "", price: "", stock, sku: "" };
}

export function variantRowFromSaved(v: ProductVariant): VariantRow {
  variantKeySeq += 1;
  return {
    key: `variant-${variantKeySeq}`,
    id: v.id,
    name: v.name,
    price: v.selling_price === null ? "" : String(v.selling_price),
    stock: String(v.stock_quantity),
    sku: v.sku ?? "",
  };
}

// Shape of a row as written to product_variants (stock only for new rows).
export function variantRowFields(row: VariantRow) {
  return {
    name: row.name.trim(),
    selling_price: row.price.trim() === "" ? null : Number(row.price) || 0,
    sku: row.sku.trim() || null,
  };
}

export function validateVariantRows(rows: VariantRow[]): string | null {
  const names = rows.map((r) => r.name.trim().toLowerCase());
  if (names.some((n) => !n)) return "Every variant needs a name.";
  if (new Set(names).size !== names.length) return "Variant names must be unique.";
  return null;
}

const input =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100";

export function VariantsEditor({
  rows,
  onChange,
  productPrice,
}: {
  rows: VariantRow[];
  onChange: (rows: VariantRow[]) => void;
  productPrice: string;
}) {
  function update(key: string, patch: Partial<VariantRow>) {
    onChange(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }

  return (
    <div>
      <div className="flex items-center justify-between">
        <div className="text-sm font-medium text-slate-700">
          Variants <span className="font-normal text-slate-400">(optional — e.g. sizes or colours)</span>
        </div>
      </div>
      {rows.length > 0 && (
        <p className="mt-1 text-xs text-slate-400">
          Stock is tracked per variant. Leave a price blank to use the product price
          {productPrice ? ` (GH₵${productPrice})` : ""}.
        </p>
      )}

      <div className="mt-2 space-y-3">
        {rows.map((row) => (
          <div
            key={row.key}
            className="grid grid-cols-2 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-[1.5fr_1fr_1fr_1fr_auto] sm:items-end"
          >
            <label className="col-span-2 text-xs font-medium text-slate-600 sm:col-span-1">
              Name
              <input
                className={`${input} mt-1`}
                placeholder="e.g. Medium / Black"
                value={row.name}
                onChange={(e) => update(row.key, { name: e.target.value })}
              />
            </label>
            <label className="text-xs font-medium text-slate-600">
              Price
              <input
                className={`${input} mt-1`}
                placeholder="Inherit"
                inputMode="numeric"
                value={row.price}
                onChange={(e) => update(row.key, { price: e.target.value })}
              />
            </label>
            {row.id ? (
              <div className="text-xs font-medium text-slate-600">
                Stock
                <div
                  className="mt-1 rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-sm text-slate-500"
                  title="Adjust stock from Inventory"
                >
                  {row.stock}
                </div>
              </div>
            ) : (
              <label className="text-xs font-medium text-slate-600">
                Starting stock
                <input
                  className={`${input} mt-1`}
                  placeholder="0"
                  inputMode="numeric"
                  value={row.stock}
                  onChange={(e) => update(row.key, { stock: e.target.value })}
                />
              </label>
            )}
            <label className="text-xs font-medium text-slate-600">
              SKU
              <input
                className={`${input} mt-1`}
                placeholder="Optional"
                value={row.sku}
                onChange={(e) => update(row.key, { sku: e.target.value })}
              />
            </label>
            <button
              type="button"
              onClick={() => onChange(rows.filter((r) => r.key !== row.key))}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50"
            >
              Remove
            </button>
          </div>
        ))}
      </div>

      {rows.some((r) => r.id) && (
        <p className="mt-2 text-xs text-slate-400">Adjust existing variants&apos; stock from Inventory.</p>
      )}

      <button
        type="button"
        onClick={() => onChange([...rows, newVariantRow()])}
        className="mt-3 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
      >
        + Add variant
      </button>
    </div>
  );
}
