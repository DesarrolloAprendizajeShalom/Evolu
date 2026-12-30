import {
  FilterBarSkeleton,
  LoadingScreen,
  PageHeaderSkeleton,
  TableSkeleton,
  TabsBarSkeleton,
} from "@/components/ui/skeletons";

export default function RutasEvaluacionesLoading() {
  return (
    <LoadingScreen label="Cargando rutas y evaluaciones...">
      <PageHeaderSkeleton hasActions />
      <TabsBarSkeleton count={3} />
      <FilterBarSkeleton />
      <TableSkeleton rows={6} cols={5} />
    </LoadingScreen>
  );
}
