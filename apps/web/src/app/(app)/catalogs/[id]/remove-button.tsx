"use client";

import { createClient } from "@/lib/supabase/client";
import { ActionButton } from "@/components/action-button";

export function RemoveButton({ catalogId, productId }: { catalogId: string; productId: string }) {
  const supabase = createClient();

  return (
    <ActionButton
      pendingLabel="Removing..."
      run={() =>
        supabase
          .from("catalog_products")
          .delete()
          .eq("catalog_id", catalogId)
          .eq("product_id", productId)
      }
      className="rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-medium text-red-600 hover:bg-red-50"
    >
      Remove
    </ActionButton>
  );
}
