"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { lookupBusiness } from "@/lib/client-business";
import { friendlyError } from "@/lib/errors";
import { emailError } from "@/lib/validation";
import { ErrorNotice, Spinner } from "@/components/feedback";

export default function NewCustomerPage() {
  const router = useRouter();
  const supabase = createClient();

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function save() {
    if (loading) return;
    if (!name.trim()) {
      setError("Enter the customer's name.");
      return;
    }
    const invalidEmail = emailError(email);
    if (invalidEmail) {
      setError(invalidEmail);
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

    const { error } = await supabase.from("customers").insert({
      business_id: lookup.businessId,
      name: name.trim(),
      phone,
      email: email.trim(),
      address,
      notes,
    });

    if (error) {
      setLoading(false);
      setError(friendlyError(error));
      return;
    }
    // Leave `loading` on while navigating so the button can't be re-pressed.
    router.push("/customers");
    router.refresh();
  }

  const field =
    "mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-normal outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100";
  const label = "block text-sm font-medium text-slate-700";

  return (
    <div className="max-w-lg">
      <div className="mb-5">
        <div className="text-sm font-medium text-slate-500">Customers</div>
        <h1 className="text-2xl font-bold text-slate-900">Add a customer</h1>
        <p className="mt-1 text-sm text-slate-500">Save the people who keep coming back.</p>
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
            disabled={loading || !name.trim()}
            className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
          >
            {loading && <Spinner />}
            {loading ? "Saving..." : "Save customer"}
          </button>
        </div>
      </div>
    </div>
  );
}
