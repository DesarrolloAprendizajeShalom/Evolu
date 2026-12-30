import {
  FilterBarSkeleton,
  KpiRowSkeleton,
  LoadingScreen,
  PageHeaderSkeleton,
  TableSkeleton,
} from "@/components/ui/skeletons";

export default function PadronLoading() {
  return (
    <LoadingScreen label="Cargando padrón RR. HH....">
      <PageHeaderSkeleton hasActions />
      <KpiRowSkeleton count={4} compact />
      <FilterBarSkeleton />
      <TableSkeleton rows={8} cols={6} />
    </LoadingScreen>
  );
}
