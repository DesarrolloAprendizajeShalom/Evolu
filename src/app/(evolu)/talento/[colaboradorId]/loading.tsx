import {
  LoadingScreen,
  PageHeaderSkeleton,
  SkeletonBlock,
  TableSkeleton,
} from "@/components/ui/skeletons";

export default function FichaTalentoLoading() {
  return (
    <LoadingScreen label="Cargando ficha de talento...">
      <SkeletonBlock className="h-4 w-36 rounded-md" />
      <PageHeaderSkeleton hasActions />
      <div className="grid gap-4 lg:grid-cols-2">
        <SkeletonBlock className="h-48 rounded-2xl border border-slate-200/80 bg-white" />
        <SkeletonBlock className="h-48 rounded-2xl border border-slate-200/80 bg-white" />
      </div>
      <TableSkeleton rows={4} cols={5} />
    </LoadingScreen>
  );
}
