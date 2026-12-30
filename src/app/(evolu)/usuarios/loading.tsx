import {
  FilterBarSkeleton,
  KpiRowSkeleton,
  LoadingScreen,
  PageHeaderSkeleton,
  SkeletonBlock,
  TableSkeleton,
} from "@/components/ui/skeletons";

export default function UsuariosLoading() {
  return (
    <LoadingScreen label="Cargando usuarios y accesos...">
      <PageHeaderSkeleton />
      <SkeletonBlock className="h-[72px] w-full rounded-2xl border border-slate-200/80 bg-white" />
      <KpiRowSkeleton count={4} compact />
      <FilterBarSkeleton />
      <TableSkeleton rows={6} cols={5} />
    </LoadingScreen>
  );
}
