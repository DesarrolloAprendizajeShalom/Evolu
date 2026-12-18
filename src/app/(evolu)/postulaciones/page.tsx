import { Suspense } from "react";
import { PageHeader } from "@/components/ui/primitives";
import { getPostulacionesDetalle } from "@/lib/supabase/queries";
import { PostulacionesClient } from "./postulaciones-client";

async function PostulacionesData() {
  const postulaciones = await getPostulacionesDetalle();
  return <PostulacionesClient postulaciones={postulaciones} />;
}

export default function PostulacionesPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Administración de Desarrollo"
        title="Postulaciones"
        description="Valida solicitudes de movilidad interna, expedientes, evaluaciones asignadas y alertas SLA."
      />

      <Suspense
        fallback={
          <div className="h-80 animate-pulse rounded-xl border border-slate-200 bg-white" />
        }
      >
        <PostulacionesData />
      </Suspense>
    </div>
  );
}
