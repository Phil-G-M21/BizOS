import { redirect } from "next/navigation";
import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { throwLoadError } from "@/lib/errors";

// Returns the signed-in user, their business, and a ready server client.
// Redirects to /login or /onboarding only when the user/business is genuinely
// missing. A *failed* request throws instead (→ the route's error.tsx with a
// retry): redirecting a merchant to /onboarding on a dropped connection could
// lead them to create a second business.
export async function requireBusiness() {
  const supabase = await createClient();

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();
  if (userError && isAuthRetryableFetchError(userError)) {
    throwLoadError("your account", userError);
  }
  if (!user) redirect("/login");

  const { data: businesses, error } = await supabase
    .from("businesses")
    .select("id, name, category, city, region, whatsapp")
    .order("created_at", { ascending: true })
    .limit(1);
  if (error) throwLoadError("your business", error);

  const business = businesses?.[0];
  if (!business) redirect("/onboarding");

  return { supabase, user, business };
}
