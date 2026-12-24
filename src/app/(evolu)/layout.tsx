import { io } from "next/cache";
import { Suspense, type ReactNode } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { requireAuth } from "@/lib/auth";
import { getSidebarContext } from "@/lib/supabase/queries";

function EvoluShellSkeleton() {
  return (
    <div className="min-h-screen bg-[#f8fafc] text-[#3F3F3F]">
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-[272px] lg:bg-[#232D5C]" />
      <main className="min-h-screen lg:pl-[272px]">
        <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <div className="h-44 animate-pulse rounded-2xl border border-slate-200 bg-white p-6" />
        </div>
      </main>
    </div>
  );
}

async function AppShellWithData({ children }: { children: ReactNode }) {
  await io();
  await requireAuth("/login");
  const context = await getSidebarContext();
  return <AppShell context={context}>{children}</AppShell>;
}

export default function EvoluLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<EvoluShellSkeleton />}>
      <AppShellWithData>{children}</AppShellWithData>
    </Suspense>
  );
}
