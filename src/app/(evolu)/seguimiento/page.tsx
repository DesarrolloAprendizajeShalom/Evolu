import { Suspense } from "react";
import {
  PlaceholderModule,
  RoleRestrictedNotice,
} from "@/components/ui/primitives";
import { checkModuleAccess } from "@/lib/auth";

async function SeguimientoContent() {
  const access = await checkModuleAccess(["admin", "desarrollador"]);
  if (!access.allowed) {
    return (
      <RoleRestrictedNotice
        title="Módulo Seguimiento restringido"
        description="El tablero de seguimiento de comités y PDI es exclusivo de Administrador y Equipo D&A."
      />
    );
  }

  return (
    <PlaceholderModule
      eyebrow="Decisiones"
      title="Seguimiento"
      description="Monitoreo configurable de acuerdos de comité, hitos de PDI y evolución de brechas."
      tables={[
        "planes_desarrollo",
        "resultados_talento",
        "evaluaciones_asignaciones",
      ]}
      capabilities={[
        "Tablero configurable de compromisos post-calibración",
        "Alertas automáticas de retrasos en PDI y evaluaciones vencidas",
        "Trazabilidad de reevaluaciones y cierre de brechas críticas",
        "Bitácora de seguimiento por colaborador y líder evaluador",
      ]}
    />
  );
}

export default function SeguimientoPage() {
  return (
    <Suspense
      fallback={
        <div className="h-72 animate-pulse rounded-xl border border-slate-200 bg-white" />
      }
    >
      <SeguimientoContent />
    </Suspense>
  );
}
