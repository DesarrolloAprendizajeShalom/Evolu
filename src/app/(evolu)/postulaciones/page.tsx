import { Suspense } from "react";
import { PageHeader, RoleRestrictedNotice } from "@/components/ui/primitives";
import { checkModuleAccess } from "@/lib/auth";
import { getPostulacionesDetalle } from "@/lib/supabase/queries";
import { PostulacionesClient } from "./postulaciones-client";

async function PostulacionesData() {
  const access = await checkModuleAccess(["admin", "desarrollador"]);
  if (!access.allowed) {
    return (
      <RoleRestrictedNotice
        title="Bandeja de Postulaciones D&A restringida"
        description="La revisión y aprobación de postulaciones corresponde únicamente a Administrador y Equipo D&A."
      />
    );
  }

  const postulaciones = await getPostulacionesDetalle();

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Administración de Desarrollo"
        title="Postulaciones"
        description="Valida elegibilidad automática, agencia y encargado asignado; aprueba o rechaza con motivos estandarizados."
      />
      <PostulacionesClient postulaciones={postulaciones} canReview />
    </div>
  );
}

export default function PostulacionesPage() {
  return (
    <Suspense
      fallback={
        <div className="h-80 animate-pulse rounded-xl border border-slate-200 bg-white" />
      }
    >
      <PostulacionesData />
    </Suspense>
  );
}
