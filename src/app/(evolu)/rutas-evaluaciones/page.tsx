import { Suspense } from "react";
import { PageHeader, RoleRestrictedNotice } from "@/components/ui/primitives";
import { checkModuleAccess } from "@/lib/auth";
import { getCatalogoPosicionesYRutas } from "@/lib/supabase/queries";
import { RutasClient } from "./rutas-client";

async function RutasEvaluacionesContent() {
  const access = await checkModuleAccess(["admin", "desarrollador"]);
  if (!access.allowed || !access.rol) {
    return (
      <RoleRestrictedNotice
        title="Rutas y Evaluaciones restringido"
        description="La parametrización de rutas de carrera y puestos habilitados corresponde únicamente a Administrador y Equipo D&A."
      />
    );
  }

  const { catalogo, rutas } = await getCatalogoPosicionesYRutas();

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Administración de Desarrollo"
        title="Rutas y Evaluaciones"
        description="Explora todas las posiciones de planilla agrupadas por departamento y habilita qué puestos pueden postular a cada puesto objetivo."
      />

      <RutasClient catalogo={catalogo} rutas={rutas} rol={access.rol} />
    </div>
  );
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
