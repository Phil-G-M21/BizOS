"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { lookupBusiness } from "@/lib/client-business";
import { friendlyError } from "@/lib/errors";
import { ErrorNotice, Spinner } from "@/components/feedback";

export default function NewCatalogPage() {
  const router = useRouter();
  const supabase = createClient();

  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function save() {
    if (loading) return;
    if (!name.trim()) {
      setError("Enter a catalog name.");
      return;
    }

    setLoading(true);
    setError(null);

    const lookup = await lookupBusiness(supabase);
    if (lookup.status === "redirect") {
      router.push(lookup.to);
      return;
    }
    if (lookup.status === "error") {
      setLoading(false);
      setError(lookup.message);
      return;
    }

    const { data: catalog, error } = await supabase
      .from("catalogs")
      .insert({ business_id: lookup.businessId, name: name.trim() })
      .select("id")
      .single();

    if (error || !catalog) {
      setLoading(false);
      setError(friendlyError(error, "Could not create catalog."));
      return;
    }
    // Leave `loading` on while navigating so the button can't be re-pressed.
    router.push(`/catalogs/${catalog.id}`);
    router.refresh();
  }

  const field =
    "mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-normal outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100";
  const label = "block text-sm font-medium text-slate-700";

  return (
    <div className="max-w-lg">
      <div className="mb-5">
        <div className="text-sm font-medium text-slate-500">Catalogs</div>
        <h1 className="text-2xl font-bold text-slate-900">New catalog</h1>
        <p className="mt-1 text-sm text-slate-500">Group products into a named collection.</p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="space-y-4">
          <label className={label}>
            Catalog name
            <input
              className={field}
              placeholder="e.g. Phones"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>

          {error && <ErrorNotice message={error} />}
        </div>

        <div className="mt-6 flex justify-end gap-3">
          <button
            onClick={() => router.push("/catalogs")}
            className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            onClick={save}
            disabled={loading || !name.trim()}
            className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
          >
            {loading && <Spinner />}
            {loading ? "Saving..." : "Save catalog"}
          </button>
        </div>
      </div>
    </div>
  );
}
