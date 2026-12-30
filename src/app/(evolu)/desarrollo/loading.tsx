import {
  FilterBarSkeleton,
  KpiRowSkeleton,
  LoadingScreen,
  PageHeaderSkeleton,
  TableSkeleton,
} from "@/components/ui/skeletons";

export default function DesarrolloLoading() {
  return (
    <LoadingScreen label="Cargando planes de desarrollo...">
      <PageHeaderSkeleton hasActions />
      <KpiRowSkeleton count={4} />
      <FilterBarSkeleton />
      <TableSkeleton rows={5} cols={5} />
    </LoadingScreen>
  );
}
