import {
  CardsGridSkeleton,
  KpiRowSkeleton,
  LoadingScreen,
  PageHeaderSkeleton,
} from "@/components/ui/skeletons";

export default function SucesionLoading() {
  return (
    <LoadingScreen label="Cargando sucesión...">
      <PageHeaderSkeleton hasActions />
      <KpiRowSkeleton count={3} compact />
      <CardsGridSkeleton count={6} />
    </LoadingScreen>
  );
}
