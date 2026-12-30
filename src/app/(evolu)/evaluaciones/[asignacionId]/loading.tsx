import {
  LoadingScreen,
  PageHeaderSkeleton,
  SkeletonBlock,
} from "@/components/ui/skeletons";

export default function EvaluacionEjecucionLoading() {
  return (
    <LoadingScreen label="Cargando instrumento de evaluación...">
      <PageHeaderSkeleton />
      <SkeletonBlock className="h-14 w-full rounded-2xl border border-slate-200/80 bg-white" />
      <SkeletonBlock className="h-64 w-full rounded-2xl border border-slate-200/80 bg-white" />
      <div className="flex justify-end gap-2.5">
        <SkeletonBlock className="h-10 w-28 rounded-lg" />
        <SkeletonBlock className="h-10 w-36 rounded-lg bg-[#0B1D3A]/15" />
      </div>
    </LoadingScreen>
  );
}
