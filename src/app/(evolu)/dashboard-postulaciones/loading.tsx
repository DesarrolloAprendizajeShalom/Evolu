import {
  KpiRowSkeleton,
  LoadingScreen,
  PageHeaderSkeleton,
  SkeletonBlock,
  TableSkeleton,
} from "@/components/ui/skeletons";

export default function DashboardPostulacionesLoading() {
  return (
    <LoadingScreen label="Cargando dashboard de postulaciones...">
      <PageHeaderSkeleton hasActions />
      <KpiRowSkeleton count={4} />
      <div className="grid gap-4 lg:grid-cols-2">
        <SkeletonBlock className="h-64 rounded-2xl border border-slate-200/80 bg-white" />
        <SkeletonBlock className="h-64 rounded-2xl border border-slate-200/80 bg-white" />
      </div>
      <TableSkeleton rows={5} cols={5} />
    </LoadingScreen>
  );
}
