"use client";

import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { lookupBusiness } from "@/lib/client-business";
import { friendlyError, isNotFound } from "@/lib/errors";
import { emailError } from "@/lib/validation";
import { ErrorNotice, LoadingState, Spinner } from "@/components/feedback";

export default function EditCustomerPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const supabase = createClient();

  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);
  // Bumped by "Try again" to re-run the load effect.
  const [reloadKey, setReloadKey] = useState(0);

  function retryLoad() {
    setLoadError(null);
    setRetrying(true);
    setReloadKey((k) => k + 1);
  }

  // The form is only shown once the customer has loaded, so a failed load
  // can never be saved back over the real record as blank fields.
  useEffect(() => {
    async function load() {
      const lookup = await lookupBusiness(supabase);
      if (lookup.status === "redirect") {
        router.push(lookup.to);
        return;
      }
      if (lookup.status === "error") {
        setLoadError(lookup.message);
        return;
      }

      const { data: customer, error: fetchError } = await supabase
        .from("customers")
        .select("id, name, phone, email, address, notes")
        .eq("id", id)
        .eq("business_id", lookup.businessId)
        .single();

      if (isNotFound(fetchError)) {
        router.push("/customers");
        return;
      }
      if (fetchError || !customer) {
        setLoadError(friendlyError(fetchError, "Couldn't load this customer."));
        return;
      }

      setName(customer.name ?? "");
      setPhone(customer.phone ?? "");
      setEmail(customer.email ?? "");
      setAddress(customer.address ?? "");
      setNotes(customer.notes ?? "");
      setLoading(false);
    }
    load().finally(() => setRetrying(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, reloadKey]);

  async function save() {
    if (saving) return;
    if (!name.trim()) {
      setError("Enter the customer's name.");
      return;
    }
    const invalidEmail = emailError(email);
    if (invalidEmail) {
      setError(invalidEmail);
      return;
    }

    setSaving(true);
    setError(null);

    const { error: updateError } = await supabase
      .from("customers")
      .update({ name: name.trim(), phone, email: email.trim(), address, notes })
      .eq("id", id);

    if (updateError) {
      setSaving(false);
      setError(friendlyError(updateError));
      return;
    }
    // Leave `saving` on while navigating so the button can't be re-pressed.
    router.push("/customers");
    router.refresh();
  }

  const field =
    "mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-normal outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100";
  const label = "block text-sm font-medium text-slate-700";

  if (loading) {
    return loadError ? (
      <div className="max-w-lg">
        <ErrorNotice message={loadError} onRetry={retryLoad} retrying={retrying} />
      </div>
    ) : (
      <LoadingState label="Loading customer..." />
    );
  }

  return (
    <div className="max-w-lg">
      <div className="mb-5">
        <div className="text-sm font-medium text-slate-500">Customers</div>
        <h1 className="text-2xl font-bold text-slate-900">Edit customer</h1>
        <p className="mt-1 text-sm text-slate-500">Update this customer&apos;s details.</p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="space-y-4">
          <label className={label}>
            Name
            <input
              className={field}
              placeholder="e.g. Ama Mensah"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className={label}>
              Phone
              <input
                className={field}
                placeholder="+233 24 000 0000"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </label>
            <label className={label}>
              Email
              <input
                className={field}
                placeholder="customer@example.com"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
          </div>

          <label className={label}>
            Address
            <input
              className={field}
              placeholder="e.g. 12 Ring Road, Accra"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
          </label>

          <label className={label}>
            Notes
            <textarea
              className={`${field} min-h-24`}
              placeholder="Anything worth remembering about this customer"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </label>

          {error && <ErrorNotice message={error} />}
        </div>

        <div className="mt-6 flex justify-end gap-3">
          <button
            onClick={() => router.push("/customers")}
            className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            onClick={save}
            disabled={saving || !name.trim()}
            className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
          >
            {saving && <Spinner />}
            {saving ? "Saving..." : "Save changes"}
          </button>
        </div>
      </div>
    </div>
  );
}
