import { Suspense } from "react";
import { PageHeader, RoleRestrictedNotice } from "@/components/ui/primitives";
import { checkModuleAccess } from "@/lib/auth";
import {
  getPlanesDesarrollo,
  getResultadosTalento,
} from "@/lib/supabase/queries";
import { DesarrolloClient } from "./desarrollo-client";

async function DesarrolloData() {
  const access = await checkModuleAccess(["admin", "desarrollador"]);
  if (!access.allowed) {
    return (
      <RoleRestrictedNotice
        title="Módulo Desarrollo (PDI) restringido"
        description="El seguimiento global de planes de desarrollo y brechas es exclusivo de Administrador y Equipo D&A."
      />
    );
  }

  const [planes, resultados] = await Promise.all([
    getPlanesDesarrollo(),
    getResultadosTalento(),
  ]);

  const candidatosBrecha = resultados.filter(
    (r) =>
      r.brecha === "moderada" ||
      r.brecha === "critica" ||
      r.readiness === "ready_soon" ||
      r.readiness === "ready_later",
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Gestión de Talento"
        title="Desarrollo (PDI)"
        description="Flujo completo: Diagnóstico → Plan 70/20/10 → Seguimiento → Reevaluación → Decisión / Sucesión."
      />

      <DesarrolloClient planes={planes} candidatosBrecha={candidatosBrecha} />
    </div>
  );
}

export default function DesarrolloPage() {
  return (
    <Suspense
      fallback={
        <div className="h-80 animate-pulse rounded-xl border border-slate-200 bg-white" />
      }
    >
      <DesarrolloData />
    </Suspense>
  );
}
