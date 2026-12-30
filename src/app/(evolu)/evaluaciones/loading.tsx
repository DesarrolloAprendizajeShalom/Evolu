import {
  FilterBarSkeleton,
  KpiRowSkeleton,
  LoadingScreen,
  PageHeaderSkeleton,
  TableSkeleton,
  TabsBarSkeleton,
} from "@/components/ui/skeletons";

export default function EvaluacionesLoading() {
  return (
    <LoadingScreen label="Cargando evaluaciones...">
      <PageHeaderSkeleton hasActions />
      <TabsBarSkeleton count={3} />
      <KpiRowSkeleton count={4} compact />
      <FilterBarSkeleton />
      <TableSkeleton rows={6} cols={5} />
    </LoadingScreen>
  );
}
