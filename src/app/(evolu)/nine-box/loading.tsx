import {
  FilterBarSkeleton,
  KpiRowSkeleton,
  LoadingScreen,
  NineBoxGridSkeleton,
  PageHeaderSkeleton,
  SkeletonBlock,
  TabsBarSkeleton,
} from "@/components/ui/skeletons";

export default function NineBoxLoading() {
  return (
    <LoadingScreen label="Cargando Nine Box...">
      <PageHeaderSkeleton />
      <SkeletonBlock className="h-11 w-full rounded-xl border border-slate-200/80 bg-white" />
      <TabsBarSkeleton count={4} />
      <KpiRowSkeleton count={4} compact />
      <FilterBarSkeleton />
      <NineBoxGridSkeleton />
    </LoadingScreen>
  );
}
