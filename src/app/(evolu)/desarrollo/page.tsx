import { Suspense } from "react";
import { PageHeader, RoleRestrictedNotice } from "@/components/ui/primitives";
import { checkModuleAccess } from "@/lib/auth";
import { getPlanesDesarrollo } from "@/lib/supabase/queries";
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

  const planes = await getPlanesDesarrollo();
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Gestión de Talento"
        title="Desarrollo (PDI)"
        description="Seguimiento integral del ciclo Diagnóstico → PDI → Seguimiento → Reevaluación."
        actions={
          <button
            type="button"
            className="rounded-lg bg-[#232D5C] px-4 py-2 text-sm font-semibold text-white shadow-2xs transition hover:bg-[#1b2349]"
          >
            + Nuevo PDI
          </button>
        }
      />

      <DesarrolloClient planes={planes} />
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
