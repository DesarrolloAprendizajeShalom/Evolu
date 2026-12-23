import { Suspense } from "react";
import { RoleRestrictedNotice } from "@/components/ui/primitives";
import { PostulacionesShell } from "@/components/postulaciones/PostulacionesShell";
import { checkModuleAccess } from "@/lib/auth";
import { getPostulacionesWorkspaceData } from "@/lib/supabase/queries";

async function PostulacionesData() {
  const access = await checkModuleAccess(["admin", "desarrollador"]);
  if (!access.allowed || !access.rol) {
    return (
      <RoleRestrictedNotice
        title="Bandeja de Postulaciones D&A restringida"
        description="La revisión de solicitudes, gestión de expedientes y control operativo corresponde únicamente a Administrador y Equipo D&A."
      />
    );
  }

  const data = await getPostulacionesWorkspaceData();

  return (
    <PostulacionesShell
      data={data}
      rol={access.rol}
      referenceNowMs={data.referenceNowMs}
    />
  );
}

export default function PostulacionesPage() {
  return (
    <Suspense
      fallback={
        <div className="h-96 animate-pulse rounded-xl border border-slate-200 bg-white" />
      }
    >
      <PostulacionesData />
    </Suspense>
  );
}
