import {
  LoadingScreen,
  PageHeaderSkeleton,
  TableSkeleton,
} from "@/components/ui/skeletons";

export default function OportunidadesLoading() {
  return (
    <LoadingScreen label="Cargando oportunidades internas...">
      <PageHeaderSkeleton hasActions />
      <TableSkeleton rows={6} cols={6} />
    </LoadingScreen>
  );
}
