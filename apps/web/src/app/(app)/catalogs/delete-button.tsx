"use client";

import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { ActionButton } from "@/components/action-button";

export function DeleteButton({ id }: { id: string }) {
  const router = useRouter();
  const supabase = createClient();

  // Two steps (links, then the catalog); stop at the first failure so the
  // merchant is told instead of being sent back to the list as if it worked.
  async function deleteCatalog() {
    const { error: linksError } = await supabase
      .from("catalog_products")
      .delete()
      .eq("catalog_id", id);
    if (linksError) return { error: linksError };
    return supabase.from("catalogs").delete().eq("id", id);
  }

  return (
    <ActionButton
      confirmText="Delete this catalog? Its products will not be deleted."
      pendingLabel="Deleting..."
      run={deleteCatalog}
      onSuccess={() => {
        router.push("/catalogs");
        router.refresh();
      }}
      className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-medium text-red-600 hover:bg-red-50"
    >
      Delete catalog
    </ActionButton>
  );
}
