import {
  FilterBarSkeleton,
  KpiRowSkeleton,
  LoadingScreen,
  PageHeaderSkeleton,
  TableSkeleton,
  TabsBarSkeleton,
} from "@/components/ui/skeletons";

export default function PostulacionesLoading() {
  return (
    <LoadingScreen label="Cargando postulaciones...">
      <PageHeaderSkeleton />
      <TabsBarSkeleton count={4} />
      <KpiRowSkeleton count={4} compact />
      <FilterBarSkeleton />
      <TableSkeleton rows={6} cols={6} />
    </LoadingScreen>
  );
}
