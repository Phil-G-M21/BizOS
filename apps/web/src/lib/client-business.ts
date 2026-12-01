import type { SupabaseClient } from "@supabase/supabase-js";
import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { friendlyError } from "./errors";

// Client-side counterpart of requireBusiness(). Crucially it separates "the
// request failed" from "this user has no business": the old inline lookups
// sent both to /onboarding, so a dropped connection could lead a merchant to
// create a second business.
export type BusinessLookup =
  | { status: "ok"; businessId: string }
  | { status: "redirect"; to: "/login" | "/onboarding" }
  | { status: "error"; message: string };

export async function lookupBusiness(supabase: SupabaseClient): Promise<BusinessLookup> {
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError && isAuthRetryableFetchError(userError)) {
    return { status: "error", message: friendlyError(userError) };
  }
  if (!userData.user) return { status: "redirect", to: "/login" };

  const { data: businesses, error } = await supabase
    .from("businesses")
    .select("id")
    .order("created_at", { ascending: true })
    .limit(1);
  if (error) return { status: "error", message: friendlyError(error) };

  const business = businesses?.[0];
  if (!business) return { status: "redirect", to: "/onboarding" };
  return { status: "ok", businessId: business.id };
}
