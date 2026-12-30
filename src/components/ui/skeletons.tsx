/**
 * Primitivas de skeleton reutilizables alineadas con la identidad visual de
 * Creciendo Contigo (#F4F6FA / #0B1D3A / #E81C23).
 * Server Components ligeros sin JS en cliente.
 */

export function SkeletonBlock({ className = "" }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded-xl bg-slate-200/75 ${className}`}
    />
  );
}

export function PageHeaderSkeleton({
  hasActions = false,
}: {
  hasActions?: boolean;
}) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0 flex-1 space-y-2">
        <div
          aria-hidden="true"
          className="h-[3px] w-10 rounded-full bg-[#E81C23]/40"
        />
        <SkeletonBlock className="h-3 w-36 rounded-md" />
        <SkeletonBlock className="h-8 w-64 max-w-full rounded-lg bg-slate-200/90" />
        <SkeletonBlock className="h-4 w-96 max-w-full rounded-md" />
      </div>
      {hasActions ? (
        <div className="flex items-center gap-2.5 sm:pt-3">
          <SkeletonBlock className="h-9 w-28 rounded-lg" />
          <SkeletonBlock className="h-9 w-36 rounded-lg bg-[#0B1D3A]/15" />
        </div>
      ) : null}
    </div>
  );
}

export function KpiRowSkeleton({
  count = 4,
  compact = false,
}: {
  count?: number;
  compact?: boolean;
}) {
  const cols =
    count === 3
      ? "sm:grid-cols-3"
      : count === 2
        ? "sm:grid-cols-2"
        : "sm:grid-cols-2 xl:grid-cols-4";

  return (
    <div className={`grid gap-3.5 ${cols}`}>
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          aria-hidden="true"
          className={`rounded-2xl border border-slate-200/80 bg-white ${
            compact ? "p-4" : "p-5"
          }`}
        >
          <SkeletonBlock className={compact ? "h-7 w-16" : "h-8 w-20"} />
          <SkeletonBlock className="mt-3 h-3.5 w-28 rounded-md" />
          <SkeletonBlock className="mt-1.5 h-3 w-40 max-w-full rounded-md bg-slate-200/55" />
        </div>
      ))}
    </div>
  );
}

export function TabsBarSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div
      aria-hidden="true"
      className="flex flex-wrap gap-2 border-b border-slate-200 pb-3"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <SkeletonBlock
          key={idx}
          className={`h-9 rounded-lg ${idx === 0 ? "w-40 bg-[#0B1D3A]/15" : "w-32"}`}
        />
      ))}
    </div>
  );
}

export function FilterBarSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-slate-200 bg-white p-3.5"
    >
      <SkeletonBlock className="h-9 min-w-[200px] flex-1 rounded-lg" />
      <SkeletonBlock className="h-9 w-36 rounded-lg" />
      <SkeletonBlock className="h-9 w-36 rounded-lg" />
      <SkeletonBlock className="h-9 w-28 rounded-lg" />
    </div>
  );
}

export function TableSkeleton({
  rows = 6,
  cols = 5,
}: {
  rows?: number;
  cols?: number;
}) {
  return (
    <div
      aria-hidden="true"
      className="overflow-hidden rounded-2xl border border-slate-200 bg-white"
    >
      {/* Cabecera estilo Creciendo Contigo */}
      <div className="flex items-center gap-4 bg-[#0B1D3A]/10 px-5 py-3.5">
        {Array.from({ length: cols }).map((_, idx) => (
          <SkeletonBlock
            key={idx}
            className={`h-3.5 rounded-md bg-[#0B1D3A]/15 ${
              idx === 0 ? "w-44" : "flex-1"
            }`}
          />
        ))}
      </div>

      {/* Filas */}
      <div className="divide-y divide-slate-100">
        {Array.from({ length: rows }).map((_, rIdx) => (
          <div key={rIdx} className="flex items-center gap-4 px-5 py-4">
            {Array.from({ length: cols }).map((_, cIdx) => (
              <div
                key={cIdx}
                className={cIdx === 0 ? "w-44 space-y-1.5" : "flex-1"}
              >
                <SkeletonBlock
                  className={`h-3.5 rounded-md ${
                    cIdx === 0 ? "w-36" : cIdx === cols - 1 ? "w-20 ml-auto" : "w-24"
                  }`}
                />
                {cIdx === 0 ? (
                  <SkeletonBlock className="h-2.5 w-24 rounded-md bg-slate-200/55" />
                ) : null}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function CardsGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div
      aria-hidden="true"
      className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5"
        >
          <SkeletonBlock className="h-4 w-24 rounded-full" />
          <SkeletonBlock className="h-5 w-48 max-w-full rounded-md" />
          <SkeletonBlock className="h-3.5 w-full rounded-md bg-slate-200/60" />
          <SkeletonBlock className="h-3.5 w-4/5 rounded-md bg-slate-200/60" />
          <div className="pt-2">
            <SkeletonBlock className="h-8 w-28 rounded-lg" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function NineBoxGridSkeleton() {
  return (
    <div aria-hidden="true" className="grid gap-4 xl:grid-cols-12">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 xl:col-span-9">
        <div className="grid grid-cols-3 gap-3">
          {Array.from({ length: 9 }).map((_, idx) => (
            <div
              key={idx}
              className="flex h-32 flex-col justify-between rounded-xl border border-slate-200/80 bg-slate-50/80 p-3.5"
            >
              <SkeletonBlock className="h-3.5 w-28 rounded-md" />
              <SkeletonBlock className="h-7 w-10 rounded-lg" />
            </div>
          ))}
        </div>
      </div>
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 xl:col-span-3">
        <SkeletonBlock className="h-4 w-36 rounded-md" />
        <SkeletonBlock className="h-14 w-full rounded-xl" />
        <SkeletonBlock className="h-14 w-full rounded-xl" />
        <SkeletonBlock className="h-14 w-full rounded-xl" />
      </div>
    </div>
  );
}

export function LoadingScreen({
  label = "Cargando módulo...",
  children,
}: {
  label?: string;
  children: React.ReactNode;
}) {
  return (
    <div role="status" aria-live="polite" aria-label={label} className="space-y-5">
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}
