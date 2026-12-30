import {
  CardsGridSkeleton,
  KpiRowSkeleton,
  LoadingScreen,
  PageHeaderSkeleton,
} from "@/components/ui/skeletons";

export default function MisEvaluacionesLoading() {
  return (
    <LoadingScreen label="Cargando mis evaluaciones...">
      <PageHeaderSkeleton />
      <KpiRowSkeleton count={3} compact />
      <CardsGridSkeleton count={3} />
    </LoadingScreen>
  );
}
