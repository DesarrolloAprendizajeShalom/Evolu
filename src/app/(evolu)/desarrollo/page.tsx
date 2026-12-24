import { Suspense } from "react";
import { PageHeader, RoleRestrictedNotice } from "@/components/ui/primitives";
import { checkModuleAccess } from "@/lib/auth";
import {
  getCatalogosParaPdi,
  getPlanesDesarrollo,
  getResultadosTalento,
} from "@/lib/supabase/queries";
import { DesarrolloClient } from "./desarrollo-client";

async function DesarrolloData() {
  const access = await checkModuleAccess([
    "admin",
    "desarrollador",
    "evaluador",
  ]);
  if (!access.allowed || !access.rol) {
    return (
      <RoleRestrictedNotice
        title="Módulo Desarrollo (PDI) restringido"
        description="El seguimiento de planes de desarrollo y acciones estructuradas no está disponible para el perfil de Postulante."
      />
    );
  }

  const [planes, resultados, catalogos] = await Promise.all([
    getPlanesDesarrollo(),
    access.rol === "evaluador"
      ? Promise.resolve([])
      : getResultadosTalento(),
    access.rol === "evaluador"
      ? Promise.resolve({ competencias: [], staffUsuarios: [] })
      : getCatalogosParaPdi(),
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
        description={
          access.rol === "evaluador"
            ? "Vista de solo lectura de planes y acciones PDI acotada a colaboradores de tu agencia."
            : "Flujo completo: Diagnóstico → Plan 70/20/10 (pdi_acciones) → Seguimiento → Reevaluación → Decisión / Sucesión."
        }
      />

      <DesarrolloClient
        planes={planes}
        candidatosBrecha={candidatosBrecha}
        competencias={catalogos.competencias}
        staffUsuarios={catalogos.staffUsuarios}
        rol={access.rol}
      />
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
