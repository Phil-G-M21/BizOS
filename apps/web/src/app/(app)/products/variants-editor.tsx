"use client";

import { X } from "lucide-react";
import { parseAmount, parseCount } from "@/lib/validation";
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
export function newVariantRow(stock = "", name = ""): VariantRow {
  variantKeySeq += 1;
  return { key: `variant-${variantKeySeq}`, name, price: "", stock, sku: "" };
}

// Shortcut buttons only — the Name field stays free text for colours, shoe
// numbers and anything custom.
const QUICK_SIZES = ["XS", "S", "M", "L", "XL", "XXL"];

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
// Rows are validated first (validateVariantRows), so parses here succeed.
export function variantRowFields(row: VariantRow) {
  const price = parseAmount(row.price, "Price");
  return {
    name: row.name.trim(),
    selling_price: row.price.trim() === "" || !price.ok ? null : price.value,
    sku: row.sku.trim() || null,
  };
}

// Starting stock for a new row (blank = 0).
export function variantRowStock(row: VariantRow) {
  const stock = parseCount(row.stock, "Stock");
  return stock.ok ? stock.value : 0;
}

export function validateVariantRows(rows: VariantRow[]): string | null {
  const names = rows.map((r) => r.name.trim().toLowerCase());
  if (names.some((n) => !n)) return "Every variant needs a name.";
  if (new Set(names).size !== names.length) return "Variant names must be unique.";
  for (const row of rows) {
    const label = row.name.trim();
    if (row.price.trim() !== "") {
      const price = parseAmount(row.price, `${label} price`);
      if (!price.ok) return price.error;
    }
    // Saved variants' stock is read-only here (moves via Inventory).
    if (!row.id) {
      const stock = parseCount(row.stock, `${label} starting stock`);
      if (!stock.ok) return stock.error;
    }
  }
  return null;
}

const input =
  "w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100 @md:px-2.5";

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

  const usedNames = new Set(rows.map((r) => r.name.trim().toLowerCase()));

  function addSize(size: string) {
    if (usedNames.has(size.toLowerCase())) return;
    onChange([...rows, newVariantRow("", size)]);
  }

  return (
    // Container queries (@container / @md:) size the rows by the editor's own
    // width, not the viewport — the sidebar and the max-w-lg card mean the
    // viewport says little about how much room the row actually has.
    <div className="@container">
      <div className="text-sm font-medium text-slate-700">
        Variants <span className="font-normal text-slate-400">(optional — e.g. sizes or colours)</span>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-xs text-slate-500">Quick add:</span>
        {QUICK_SIZES.map((size) => {
          const added = usedNames.has(size.toLowerCase());
          return (
            <button
              key={size}
              type="button"
              onClick={() => addSize(size)}
              disabled={added}
              aria-pressed={added}
              title={added ? `${size} already added` : `Add ${size}`}
              className={`min-w-10 rounded-full border px-2.5 py-1 text-xs font-semibold transition ${
                added
                  ? "cursor-default border-slate-200 bg-slate-100 text-slate-400"
                  : "border-teal-200 bg-teal-50 text-teal-800 hover:bg-teal-100"
              }`}
            >
              {size}
            </button>
          );
        })}
      </div>

      {rows.length > 0 && (
        <p className="mt-2 text-xs text-slate-400">
          Stock is tracked per variant. Leave a price blank to use the product price
          {productPrice ? ` (GH₵${productPrice})` : ""}.
        </p>
      )}

      <div className="mt-2 space-y-3">
        {rows.map((row) => (
          <div
            key={row.key}
            className="grid grid-cols-1 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 @md:grid-cols-[minmax(6rem,1.4fr)_minmax(4.5rem,1fr)_minmax(4.5rem,1fr)_minmax(4.5rem,1fr)_2.25rem] @md:items-end"
          >
            <label className="text-xs font-medium text-slate-600">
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
              aria-label={`Remove ${row.name.trim() || "variant"}`}
              title="Remove variant"
              className="flex w-full items-center justify-center rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50 @md:h-[38px] @md:px-0"
            >
              {/* Full label when stacked; a compact icon in the single-row layout
                  so Name/Price/Stock keep the width. */}
              <span className="@md:hidden">Remove</span>
              <X className="hidden h-4 w-4 @md:block" />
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
