"use client";

import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { ActionButton } from "@/components/action-button";

export function SignOutButton() {
  const router = useRouter();
  const supabase = createClient();

  return (
    <ActionButton
      pendingLabel="Signing out..."
      run={() => supabase.auth.signOut()}
      onSuccess={() => {
        router.push("/login");
        router.refresh();
      }}
      className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
    >
      Sign out
    </ActionButton>
  );
}
