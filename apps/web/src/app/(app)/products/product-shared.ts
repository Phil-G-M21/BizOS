import { collect, parseAmount, parseCount } from "@/lib/validation";

export type Product = {
  id: string;
  name: string;
  selling_price: number;
  cost_price: number;
  stock_quantity: number;
  category: string | null;
  sku?: string | null;
  low_stock_threshold?: number | null;
  image_url?: string | null;
  variants?: ProductVariant[] | null;
};

// A specific version of a product (size/colour) with its own stock. When a
// product has variants, its own stock_quantity is kept equal to their sum by
// a DB trigger — the app never writes it directly.
export type ProductVariant = {
  id: string;
  name: string;
  selling_price: number | null; // null = inherit the product's price
  stock_quantity: number;
  sku: string | null;
};

// Columns to append to a products select to pull its variants along.
export const VARIANTS_SELECT = "product_variants(id, name, selling_price, stock_quantity, sku)";

export function variantPrice(
  variant: Pick<ProductVariant, "selling_price">,
  product: Pick<Product, "selling_price">
) {
  return variant.selling_price ?? product.selling_price;
}

// Supabase returns the embedded relation as `product_variants`; normalise it
// onto `variants`, sorted by name for a stable display order.
export function withVariants<T extends { product_variants?: ProductVariant[] | null }>(
  row: T
): Omit<T, "product_variants"> & { variants: ProductVariant[] } {
  const { product_variants, ...rest } = row;
  return {
    ...rest,
    variants: [...(product_variants ?? [])].sort((a, b) => a.name.localeCompare(b.name)),
  };
}

export function priceRange(product: Pick<Product, "selling_price" | "variants">) {
  const variants = product.variants ?? [];
  if (variants.length === 0) return cedis(product.selling_price);
  const prices = variants.map((v) => variantPrice(v, product));
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  return min === max ? cedis(min) : `${cedis(min)} – ${cedis(max)}`;
}

export const DEFAULT_LOW_STOCK_THRESHOLD = 5;

// Product form numbers, validated (no negatives / non-numbers). Selling price
// is required; a blank cost stays 0 and a blank threshold stays the default.
// `stock` is omitted for variant products (their stock lives on the variants).
export function parseProductNumbers(input: {
  selling: string;
  cost: string;
  stock?: string;
  threshold: string;
}) {
  return collect({
    selling_price: parseAmount(input.selling, "Selling price", { required: true }),
    cost_price: parseAmount(input.cost, "Cost price"),
    stock_quantity:
      input.stock === undefined
        ? ({ ok: true, value: 0 } as const)
        : parseCount(input.stock, "Stock quantity"),
    low_stock_threshold: parseCount(input.threshold, "Low stock threshold", {
      fallback: DEFAULT_LOW_STOCK_THRESHOLD,
    }),
  });
}

export function isLowStock(product: Pick<Product, "stock_quantity" | "low_stock_threshold">) {
  return product.stock_quantity <= (product.low_stock_threshold ?? DEFAULT_LOW_STOCK_THRESHOLD);
}

export const cedis = (n: number) => "GH₵" + Number(n).toLocaleString();
