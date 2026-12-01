"use client";

import { createClient } from "@/lib/supabase/client";
import { ActionButton } from "@/components/action-button";

export function DeleteButton({ id }: { id: string }) {
  const supabase = createClient();

  return (
    <ActionButton
      confirmText="Delete this customer?"
      pendingLabel="Deleting..."
      run={() => supabase.from("customers").delete().eq("id", id)}
      className="rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-medium text-red-600 hover:bg-red-50"
    >
      Delete
    </ActionButton>
  );
}
