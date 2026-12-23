import { Suspense } from "react";
import { PageHeader, RoleRestrictedNotice } from "@/components/ui/primitives";
import { checkModuleAccess } from "@/lib/auth";
import { getResultadosTalento } from "@/lib/supabase/queries";
import { TalentoClient } from "./talento-client";

async function TalentoData() {
  const access = await checkModuleAccess(["admin", "desarrollador"]);
  if (!access.allowed) {
    return (
      <RoleRestrictedNotice
        title="Módulo Talento restringido"
        description="La lectura consolidada de Talento, Nine Box y brechas es exclusiva de Administrador y Equipo D&A."
      />
    );
  }

  const rows = await getResultadosTalento();
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Gestión de Talento"
        title="Talento"
        description="Consolida potencial, desempeño, cuadrante Nine Box, Readiness y brecha por colaborador."
        actions={
          <>
            <button
              type="button"
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-[#3F3F3F] shadow-2xs transition hover:bg-slate-50"
            >
              Exportar vista
            </button>
            <button
              type="button"
              className="rounded-lg bg-[#232D5C] px-4 py-2 text-sm font-semibold text-white shadow-2xs transition hover:bg-[#1b2349]"
            >
              Actualizar lectura
            </button>
          </>
        }
      />

      <TalentoClient initialRows={rows} />
    </div>
  );
}

export default function TalentoPage() {
  return (
    <Suspense
      fallback={
        <div className="h-72 animate-pulse rounded-xl border border-slate-200 bg-white" />
      }
    >
      <TalentoData />
    </Suspense>
  );
}
