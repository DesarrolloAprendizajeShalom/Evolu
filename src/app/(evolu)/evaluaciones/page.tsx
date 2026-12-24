import { Suspense } from "react";
import { PageHeader, RoleRestrictedNotice } from "@/components/ui/primitives";
import { checkModuleAccess } from "@/lib/auth";
import {
  getBandejaAsignacionesParaRol,
  getInstrumentosYAsignaciones,
} from "@/lib/supabase/queries";
import { EvaluacionesClient } from "./evaluaciones-client";

async function EvaluacionesData() {
  const access = await checkModuleAccess(["admin", "desarrollador"]);
  if (!access.allowed || !access.rol) {
    return (
      <RoleRestrictedNotice
        title="Administración de Evaluaciones restringida"
        description="La configuración de instrumentos EVA-001 a EVA-007+ corresponde a Administración y Equipo D&A. Consulta tu bandeja en Mis evaluaciones."
        fallbackHref="/mis-evaluaciones"
        fallbackLabel="Ir a Mis evaluaciones"
      />
    );
  }

  const [{ instrumentos }, asignaciones] = await Promise.all([
    getInstrumentosYAsignaciones(),
    getBandejaAsignacionesParaRol(access.rol),
  ]);
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Gestión de Talento"
        title="Evaluaciones"
        description="Supervisa el catálogo EVA-001 a EVA-007+, entrevistas D&A, notas de evidencia y consolidado de resultados."
      />
      <EvaluacionesClient
        instrumentos={instrumentos}
        asignaciones={asignaciones}
      />
    </div>
  );
}

export default function EvaluacionesPage() {
  return (
    <Suspense
      fallback={
        <div className="h-80 animate-pulse rounded-xl border border-slate-200 bg-white" />
      }
    >
      <EvaluacionesData />
    </Suspense>
  );
}
