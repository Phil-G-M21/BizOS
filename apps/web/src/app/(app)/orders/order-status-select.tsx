"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { friendlyError } from "@/lib/errors";

const STATUSES = [
  "draft",
  "pending_payment",
  "paid",
  "processing",
  "completed",
  "cancelled",
  "refunded",
] as const;

const STATUS_STYLES: Record<string, string> = {
  draft: "bg-slate-100 text-slate-700",
  pending_payment: "bg-amber-100 text-amber-700",
  paid: "bg-emerald-100 text-emerald-700",
  processing: "bg-blue-100 text-blue-700",
  completed: "bg-emerald-100 text-emerald-700",
  cancelled: "bg-red-100 text-red-700",
  refunded: "bg-purple-100 text-purple-700",
};

// Entering any of these from a status outside them fires the DB trigger that
// moves stock for every order line (see apply_order_stock in variants.sql).
const STOCK_APPLYING_STATUSES = ["paid", "processing", "completed"];
const EDITABLE_STATUSES = ["draft", "pending_payment"];

// Order lines saved before variants existed (or before the order form required
// one) can point at a product that now has variants but carry no variant_id.
// Fulfilling such a line would move the product's stock directly and break
// "product stock = sum of its variants", so it must be edited first.
type ItemCheckRow = {
  name: string;
  variant_id: string | null;
  products: { product_variants: { id: string }[] | null } | { product_variants: { id: string }[] | null }[] | null;
};

function needsVariant(item: ItemCheckRow) {
  if (item.variant_id) return false;
  const product = Array.isArray(item.products) ? item.products[0] : item.products;
  return (product?.product_variants?.length ?? 0) > 0;
}

export function OrderStatusSelect({ id, status }: { id: string; status: string }) {
  const router = useRouter();
  const supabase = createClient();
  const [current, setCurrent] = useState(status);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleChange(next: string) {
    if (saving || next === current) return;
    setSaving(true);
    setError(null);

    const appliesStock =
      STOCK_APPLYING_STATUSES.includes(next) && !STOCK_APPLYING_STATUSES.includes(current);
    if (appliesStock) {
      const { data: items, error: checkError } = await supabase
        .from("order_items")
        .select("name, variant_id, products(product_variants(id))")
        .eq("order_id", id);
      if (checkError) {
        setSaving(false);
        setError(friendlyError(checkError));
        return;
      }
      const missing = ((items ?? []) as ItemCheckRow[]).filter(needsVariant);
      if (missing.length > 0) {
        // Leave the select on its current status — nothing was changed.
        setSaving(false);
        // Only draft/pending orders can be edited (the edit page redirects
        // others), so a cancelled/refunded order must go back to draft first.
        const editable = EDITABLE_STATUSES.includes(current);
        setError(
          `Can't mark as ${next.replace("_", " ")}: ${missing.map((m) => m.name).join(", ")} ${
            missing.length === 1 ? "needs" : "need"
          } a variant. ${
            editable
              ? "Edit the order and pick variants first."
              : "Set it back to draft, then edit the order and pick variants first."
          }`
        );
        return;
      }
    }

    // Show the new status optimistically, but put it back if the save fails —
    // previously a failed save left the dropdown showing a status the order
    // didn't have (and the DB fulfilment guard's message was swallowed).
    const previous = current;
    setCurrent(next);
    const { error: updateError } = await supabase
      .from("orders")
      .update({ status: next })
      .eq("id", id);
    if (updateError) {
      setCurrent(previous);
      setSaving(false);
      setError(friendlyError(updateError, "Couldn't change the status."));
      return;
    }
    setSaving(false);
    router.refresh();
  }

  return (
    <div className="inline-flex flex-col items-start gap-1">
      <select
        value={current}
        disabled={saving}
        onChange={(e) => handleChange(e.target.value)}
        className={`rounded-full border-0 px-2.5 py-1.5 text-xs font-semibold outline-none focus:ring-2 focus:ring-teal-200 disabled:opacity-60 ${
          STATUS_STYLES[current] ?? "bg-slate-100 text-slate-700"
        }`}
      >
        {STATUSES.map((s) => (
          <option key={s} value={s}>
            {s.replace("_", " ")}
          </option>
        ))}
      </select>
      {error && (
        <p role="alert" className="max-w-[16rem] text-xs font-normal text-red-600">
          {error}
          {EDITABLE_STATUSES.includes(current) && (
            <>
              {" "}
              <Link href={`/orders/${id}/edit`} className="font-semibold underline">
                Edit order
              </Link>
            </>
          )}
        </p>
      )}
    </div>
  );
}
