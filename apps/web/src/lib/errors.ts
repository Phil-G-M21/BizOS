import { isAuthRetryableFetchError } from "@supabase/supabase-js";

// Shared error helpers so every page reports failures the same way, and so a
// dropped mobile connection is never mistaken for "no data" / "not found".

const NETWORK_PATTERN =
  /failed to fetch|fetch failed|networkerror|network request failed|load failed|network error|timed? ?out|econn|enotfound|offline/i;

function messageOf(err: unknown): string {
  if (!err) return "";
  if (typeof err === "string") return err;
  if (typeof err === "object" && "message" in err) {
    return String((err as { message?: unknown }).message ?? "");
  }
  return String(err);
}

export function isNetworkError(err: unknown): boolean {
  if (!err) return false;
  if (isAuthRetryableFetchError(err)) return true;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
  return NETWORK_PATTERN.test(messageOf(err));
}

export const CONNECTION_MESSAGE =
  "Connection problem — check your internet and try again.";

// A user-facing message for a failed fetch/save. Network failures get a clear
// "connection" message; anything else keeps its (Supabase) message, falling
// back to a generic one.
export function friendlyError(
  err: unknown,
  fallback = "Something went wrong. Please try again."
): string {
  if (isNetworkError(err)) return CONNECTION_MESSAGE;
  const message = messageOf(err).trim();
  return message || fallback;
}

// A genuine "not found", as opposed to a failed request:
// - PGRST116: `.single()` matched no rows.
// - 22P02: the id in the URL isn't a valid uuid (a mistyped/truncated link),
//   which can never match a row either.
export function isNotFound(error: { code?: string } | null | undefined): boolean {
  return error?.code === "PGRST116" || error?.code === "22P02";
}

// For server components: a failed load is thrown so the route's error.tsx shows
// a retryable error screen instead of the page rendering as if empty.
export function throwLoadError(what: string, error: unknown): never {
  console.error(`Failed to load ${what}:`, error);
  throw new Error(`Couldn't load ${what}.`);
}
