import { Suspense } from "react";
import { EvaluationRunner } from "@/components/evaluaciones/EvaluationRunner";
import { RoleRestrictedNotice } from "@/components/ui/primitives";
import { getCurrentSystemProfile } from "@/lib/auth";
import { getEvaluacionEjecucionData } from "@/lib/supabase/queries";

async function EvaluacionDetalleContent({
  params,
}: {
  params: Promise<{ asignacionId: string }>;
}) {
  const [{ asignacionId }, profile] = await Promise.all([
    params,
    getCurrentSystemProfile(),
  ]);
  const sysUser = profile?.systemUser;

  if (!sysUser || !sysUser.activo) {
    return (
      <RoleRestrictedNotice
        title="Acceso no habilitado"
        description="Tu usuario no cuenta con un perfil activo en EVOLU."
      />
    );
  }

  const data = await getEvaluacionEjecucionData(asignacionId);
  if (!data) {
    return (
      <RoleRestrictedNotice
        title="Evaluación no disponible"
        description="No se encontró la asignación solicitada o tu perfil no tiene permisos para acceder a ella."
        fallbackHref={
          sysUser.rol === "admin" || sysUser.rol === "desarrollador"
            ? "/evaluaciones"
            : "/mis-evaluaciones"
        }
        fallbackLabel="Volver a la bandeja"
      />
    );
  }

  const backHref =
    sysUser.rol === "admin" || sysUser.rol === "desarrollador"
      ? "/evaluaciones"
      : "/mis-evaluaciones";

  return (
    <EvaluationRunner
      data={data}
      rol={sysUser.rol}
      usuarioId={sysUser.id}
      backHref={backHref}
    />
  );
}

export default function EvaluacionEjecucionPage({
  params,
}: {
  params: Promise<{ asignacionId: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="h-96 animate-pulse rounded-xl border border-slate-200 bg-white" />
      }
    >
      <EvaluacionDetalleContent params={params} />
    </Suspense>
  );
}
