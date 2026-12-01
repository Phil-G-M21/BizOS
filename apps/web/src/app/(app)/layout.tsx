import Link from "next/link";
import { BriefcaseBusiness } from "lucide-react";
import { requireBusiness } from "@/lib/business";
import { SignOutButton } from "./sign-out-button";
import { NavContent } from "./nav-link";
import { MobileNav } from "./mobile-nav";
import { HEADER_BAR } from "./header-bar";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { business, user } = await requireBusiness();

  const initial = (user.email ?? "?").slice(0, 1).toUpperCase();

  return (
    // min-h-dvh (not 100vh/min-h-screen) so mobile browser chrome doesn't push
    // the page past the visible viewport.
    <div className="flex min-h-dvh bg-slate-50 text-slate-900">
      {/* Sticky + viewport-height + self-start: the sidebar no longer stretches to
          the full height of long pages (which left a tall dead column under
          Settings); its nav scrolls on its own if it ever outgrows the viewport. */}
      <aside className="hidden w-64 shrink-0 border-r border-slate-200 bg-white sm:sticky sm:top-0 sm:flex sm:h-dvh sm:flex-col sm:self-start">
        <div className={`flex items-center gap-3 px-6 ${HEADER_BAR}`}>
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-teal-700 shadow-sm shadow-teal-900/20">
            <BriefcaseBusiness className="h-5 w-5 text-white" />
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold text-slate-900">{business.name}</div>
            <div className="truncate text-xs text-slate-500">{business.category}</div>
          </div>
        </div>

        <nav className="min-h-0 flex-1 space-y-6 overflow-y-auto px-4 py-5">
          <NavContent />
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* HEADER_BAR is shared with the sidebar's business block and the mobile
            drawer header, so all three bottom borders line up exactly. */}
        <header className={`sticky top-0 z-20 bg-white/80 backdrop-blur-xl ${HEADER_BAR}`}>
          {/* Left block takes the leftover space (flex-1 min-w-0) and clips/truncates
              its text; the right block keeps its size. Every text line on the
              left is single-line truncated — an unwrappable word ("TODAY") in a
              shrunk min-w-0 box otherwise overflows visibly under the chip. */}
          <div className="flex h-full items-center justify-between gap-4 px-4 sm:gap-6 sm:px-6 lg:px-8">
            <div className="flex min-w-0 flex-1 items-center gap-3 overflow-hidden">
              <MobileNav businessName={business.name} businessCategory={business.category} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs uppercase tracking-[0.2em] text-slate-400">
                  Today at
                </div>
                <div className="truncate text-lg font-semibold text-slate-900">
                  {business.name}
                </div>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2 sm:gap-3">
              <Link
                href="/account"
                title={user.email ?? undefined}
                className="flex min-w-0 items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 transition hover:bg-slate-100"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#d97757] text-sm font-semibold text-white">
                  {initial}
                </div>
                {/* Email shows from md (below that the sidebar leaves too little room);
                    capped and ellipsised so the chip can't grow into the left text. */}
                <div className="hidden min-w-0 md:block">
                  <div className="max-w-[8rem] truncate text-sm font-medium text-slate-900 lg:max-w-[12rem]">
                    {user.email}
                  </div>
                  <div className="truncate text-xs text-slate-500">Merchant</div>
                </div>
              </Link>
              <SignOutButton />
            </div>
          </div>
        </header>

        <main className="p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
