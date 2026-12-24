import { Suspense } from "react";
import { RutasEvaluacionesShell } from "@/components/rutas-evaluaciones/RutasEvaluacionesShell";
import { RoleRestrictedNotice } from "@/components/ui/primitives";
import { checkModuleAccess } from "@/lib/auth";
import { getRutasEvaluacionesWorkspaceData } from "@/lib/supabase/queries";

async function RutasEvaluacionesContent() {
  const access = await checkModuleAccess(["admin", "desarrollador"]);
  if (!access.allowed || !access.rol) {
    return (
      <RoleRestrictedNotice
        title="Rutas y Evaluaciones restringido"
        description="La parametrización de rutas de carrera, matriz por puesto y banco de evaluaciones corresponde únicamente a Administrador y Equipo D&A."
      />
    );
  }

  const data = await getRutasEvaluacionesWorkspaceData();

  return <RutasEvaluacionesShell data={data} rol={access.rol} />;
}

export default function RutasEvaluacionesPage() {
  return (
    <Suspense
      fallback={
        <div className="h-96 animate-pulse rounded-xl border border-slate-200 bg-white" />
      }
    >
      <RutasEvaluacionesContent />
    </Suspense>
  );
}
