"use client";

import { AlertTriangle, Loader2, RefreshCw } from "lucide-react";

// Shared loading / error UI so every page looks the same while waiting on a
// slow connection or after a failed request.

export function Spinner({ className = "h-4 w-4" }: { className?: string }) {
  return <Loader2 className={`animate-spin ${className}`} aria-hidden="true" />;
}

export function LoadingState({ label = "Loading..." }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-center gap-2 py-10 text-sm text-slate-500"
    >
      <Spinner className="h-5 w-5 text-teal-700" />
      {label}
    </div>
  );
}

export function ErrorNotice({
  message,
  onRetry,
  retrying = false,
  className = "",
}: {
  message: string;
  onRetry?: () => void;
  retrying?: boolean;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={`flex flex-wrap items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 ${className}`}
    >
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <span className="min-w-0 flex-1 break-words">{message}</span>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          disabled={retrying}
          className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
        >
          {retrying ? <Spinner className="h-3.5 w-3.5" /> : <RefreshCw className="h-3.5 w-3.5" />}
          Try again
        </button>
      )}
    </div>
  );
}

// Shared body for the route error.tsx files.
export function RouteError({
  retry,
  audience = "merchant",
}: {
  retry: () => void;
  // Public pages (shop / order links) are seen by customers, not merchants.
  audience?: "merchant" | "public";
}) {
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-50">
        <AlertTriangle className="h-6 w-6 text-red-600" />
      </div>
      <h2 className="mt-4 text-lg font-semibold text-slate-900">Couldn&apos;t load this page</h2>
      <p className="mt-1 text-sm text-slate-500">
        {audience === "merchant"
          ? "This is usually a connection problem. Check your internet and try again — your data is safe."
          : "This is usually a connection problem. Check your internet and try again."}
      </p>
      <button
        type="button"
        onClick={() => retry()}
        className="mt-5 inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800"
      >
        <RefreshCw className="h-4 w-4" />
        Try again
      </button>
    </div>
  );
}
