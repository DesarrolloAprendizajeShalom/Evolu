import { Suspense } from "react";
import {
  PlaceholderModule,
  RoleRestrictedNotice,
} from "@/components/ui/primitives";
import { checkModuleAccess } from "@/lib/auth";

async function RutasEvaluacionesContent() {
  const access = await checkModuleAccess(["admin", "desarrollador"]);
  if (!access.allowed) {
    return (
      <RoleRestrictedNotice
        title="Rutas y Evaluaciones restringido"
        description="La parametrización de rutas de carrera y modelo EVA corresponde únicamente a Administrador y Equipo D&A."
      />
    );
  }

  return (
    <PlaceholderModule
      eyebrow="Administración de Desarrollo"
      title="Rutas y Evaluaciones"
      description="Configuración de rutas de carrera (puesto origen → puesto destino), criterios mínimos y parámetros del modelo EVA."
      tables={[
        "rutas_carrera",
        "evaluaciones_instrumentos",
        "configuracion_modelo",
        "oportunidades_internas",
      ]}
      capabilities={[
        "Rutas puesto_origen → puesto_destino con antigüedad mínima y rango de edad",
        "Pesos parametrizables de EVA-001 a EVA-006 en configuracion_modelo",
        "Cortes Bajo/Medio/Alto del Nine Box y umbrales de Readiness/Brecha",
        "Validación de convocatorias abiertas frente a rutas activas",
      ]}
    />
  );
}

export default function RutasEvaluacionesPage() {
  return (
    <Suspense
      fallback={
        <div className="h-72 animate-pulse rounded-xl border border-slate-200 bg-white" />
      }
    >
      <RutasEvaluacionesContent />
    </Suspense>
  );
}
