"use client";

import { createClient } from "@/lib/supabase/client";
import { ActionButton } from "@/components/action-button";

export function AddButton({ catalogId, productId }: { catalogId: string; productId: string }) {
  const supabase = createClient();

  return (
    <ActionButton
      pendingLabel="Adding..."
      run={() =>
        supabase.from("catalog_products").insert({ catalog_id: catalogId, product_id: productId })
      }
      className="rounded-lg bg-teal-700 px-3 py-2 text-xs font-medium text-white hover:bg-teal-800"
    >
      Add
    </ActionButton>
  );
}
