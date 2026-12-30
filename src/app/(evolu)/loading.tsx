import {
  CardsGridSkeleton,
  KpiRowSkeleton,
  LoadingScreen,
  PageHeaderSkeleton,
  SkeletonBlock,
} from "@/components/ui/skeletons";

export default function InicioLoading() {
  return (
    <LoadingScreen label="Cargando inicio...">
      <PageHeaderSkeleton hasActions />
      <KpiRowSkeleton count={4} />
      <div className="grid gap-3.5 md:grid-cols-12">
        <SkeletonBlock className="h-[108px] rounded-2xl border border-slate-200/80 bg-white md:col-span-8" />
        <SkeletonBlock className="h-[108px] rounded-2xl border border-slate-200/80 bg-white md:col-span-4" />
      </div>
      <CardsGridSkeleton count={6} />
    </LoadingScreen>
  );
}
