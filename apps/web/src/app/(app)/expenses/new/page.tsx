"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { lookupBusiness } from "@/lib/client-business";
import { friendlyError } from "@/lib/errors";
import { parseAmount } from "@/lib/validation";
import { ErrorNotice, Spinner } from "@/components/feedback";

const CATEGORIES = [
  "Advertising",
  "Packaging",
  "Transport",
  "Rent",
  "Utilities",
  "Staff",
  "Other",
];

const today = () => new Date().toISOString().slice(0, 10);

export default function NewExpensePage() {
  const router = useRouter();
  const supabase = createClient();

  const [title, setTitle] = useState("");
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [amount, setAmount] = useState("");
  const [spentOn, setSpentOn] = useState(today());
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function save() {
    // A double-submitted expense would be recorded twice.
    if (loading) return;
    if (!title.trim()) {
      setError("Enter what the expense was for.");
      return;
    }
    const parsedAmount = parseAmount(amount, "Amount", { required: true });
    if (!parsedAmount.ok) {
      setError(parsedAmount.error);
      return;
    }
    if (parsedAmount.value <= 0) {
      setError("Enter an amount greater than 0.");
      return;
    }
    if (!spentOn) {
      setError("Choose the date it was spent.");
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

    const { error } = await supabase.from("expenses").insert({
      business_id: lookup.businessId,
      title: title.trim(),
      category,
      amount: parsedAmount.value,
      spent_on: spentOn,
      note: note.trim() || null,
    });

    if (error) {
      setLoading(false);
      setError(friendlyError(error));
      return;
    }
    // Leave `loading` on while navigating so the button can't be re-pressed.
    router.push("/expenses");
    router.refresh();
  }

  const field =
    "mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-normal outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100";
  const label = "block text-sm font-medium text-slate-700";

  return (
    <div className="max-w-lg">
      <div className="mb-5">
        <div className="text-sm font-medium text-slate-500">Expenses</div>
        <h1 className="text-2xl font-bold text-slate-900">Add an expense</h1>
        <p className="mt-1 text-sm text-slate-500">Keep track of what it costs to run the shop.</p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="space-y-4">
          <label className={label}>
            Title
            <input
              className={field}
              placeholder="e.g. Facebook ads"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className={label}>
              Category
              <select className={field} value={category} onChange={(e) => setCategory(e.target.value)}>
                {CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label className={label}>
              Amount
              <input
                className={field}
                placeholder="0.00"
                inputMode="numeric"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </label>
          </div>

          <label className={label}>
            Date
            <input
              className={field}
              type="date"
              value={spentOn}
              onChange={(e) => setSpentOn(e.target.value)}
            />
          </label>

          <label className={label}>
            Note
            <textarea
              className={`${field} min-h-24`}
              placeholder="Optional"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </label>

          {error && <ErrorNotice message={error} />}
        </div>

        <div className="mt-6 flex justify-end gap-3">
          <button
            onClick={() => router.push("/expenses")}
            className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            onClick={save}
            disabled={loading || !title.trim() || !spentOn}
            className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
          >
            {loading && <Spinner />}
            {loading ? "Saving..." : "Save expense"}
          </button>
        </div>
      </div>
    </div>
  );
}
