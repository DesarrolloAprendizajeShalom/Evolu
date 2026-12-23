import { Suspense } from "react";
import { PageHeader } from "@/components/ui/primitives";
import { getCurrentSystemProfile } from "@/lib/auth";
import { getPostulacionesDetalle } from "@/lib/supabase/queries";
import { PostulacionesClient } from "./postulaciones-client";

async function PostulacionesData() {
  const [postulaciones, profile] = await Promise.all([
    getPostulacionesDetalle(),
    getCurrentSystemProfile(),
  ]);
  const rol = profile?.systemUser?.rol;
  const canReview =
    Boolean(profile?.systemUser?.activo) &&
    (rol === "admin" || rol === "desarrollador");

  return (
    <PostulacionesClient postulaciones={postulaciones} canReview={canReview} />
  );
}

export default function PostulacionesPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Administración de Desarrollo"
        title="Postulaciones"
        description="Valida elegibilidad automática, agencia y encargado asignado; aprueba o rechaza con motivos estandarizados."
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
