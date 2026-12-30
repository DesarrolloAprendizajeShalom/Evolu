import {
  FilterBarSkeleton,
  KpiRowSkeleton,
  LoadingScreen,
  PageHeaderSkeleton,
  TableSkeleton,
} from "@/components/ui/skeletons";

export default function SeguimientoLoading() {
  return (
    <LoadingScreen label="Cargando seguimiento...">
      <PageHeaderSkeleton hasActions />
      <KpiRowSkeleton count={4} />
      <FilterBarSkeleton />
      <TableSkeleton rows={6} cols={5} />
    </LoadingScreen>
  );
}
