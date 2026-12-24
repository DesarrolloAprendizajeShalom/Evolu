import { Suspense } from "react";
import { PageHeader, RoleRestrictedNotice } from "@/components/ui/primitives";
import { checkModuleAccess } from "@/lib/auth";
import { getTalentoUnificado } from "@/lib/supabase/queries";
import { TalentoClient } from "./talento-client";

async function TalentoData() {
  const access = await checkModuleAccess([
    "admin",
    "desarrollador",
    "evaluador",
  ]);
  if (!access.allowed || !access.rol) {
    return (
      <RoleRestrictedNotice
        title="Módulo Talento restringido"
        description="La lectura consolidada de Talento, Nine Box y brechas no está disponible para el perfil de Postulante."
      />
    );
  }

  const rows = await getTalentoUnificado(access.rol);
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Gestión de Talento"
        title="Talento"
        description={
          access.rol === "evaluador"
            ? "Lectura de solo consulta acotada a los colaboradores asignados a tu agencia."
            : "Consolida potencial, desempeño, cuadrante Nine Box, Readiness y brecha por colaborador."
        }
      />

      <TalentoClient initialRows={rows} rol={access.rol} />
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
