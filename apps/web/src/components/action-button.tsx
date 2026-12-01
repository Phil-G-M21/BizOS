"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { friendlyError } from "@/lib/errors";
import { Spinner } from "./feedback";

// A button that runs one Supabase write (delete/remove/add...). It shows a
// pending state, ignores repeat taps while running, and reports failures
// instead of silently doing nothing — the old buttons awaited the request,
// ignored its error, and refreshed as if it had worked.
export function ActionButton({
  children,
  pendingLabel,
  confirmText,
  run,
  onSuccess,
  className,
}: {
  children: ReactNode;
  pendingLabel: string;
  confirmText?: string;
  // Resolve with the request's `error` (null/undefined on success).
  run: () => PromiseLike<{ error: unknown }>;
  // Defaults to refreshing the current route.
  onSuccess?: () => void;
  className: string;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleClick() {
    if (pending) return;
    if (confirmText && !confirm(confirmText)) return;
    setPending(true);
    setError(null);
    let result: { error: unknown };
    try {
      result = await run();
    } catch (err) {
      result = { error: err };
    }
    if (result.error) {
      setPending(false);
      setError(friendlyError(result.error));
      return;
    }
    if (onSuccess) onSuccess();
    else router.refresh();
    setPending(false);
  }

  return (
    <span className="inline-flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={handleClick}
        disabled={pending}
        className={`inline-flex items-center gap-1.5 disabled:opacity-50 ${className}`}
      >
        {pending && <Spinner className="h-3.5 w-3.5" />}
        {pending ? pendingLabel : children}
      </button>
      {error && (
        <span role="alert" className="max-w-[14rem] text-right text-xs text-red-600">
          {error}
        </span>
      )}
    </span>
  );
}
