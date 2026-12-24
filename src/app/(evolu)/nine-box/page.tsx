import { Suspense } from "react";
import { PageHeader, RoleRestrictedNotice } from "@/components/ui/primitives";
import { checkModuleAccess } from "@/lib/auth";
import {
  getResultadosTalento,
  getResultadosTalentoAuditoria,
} from "@/lib/supabase/queries";
import { NineBoxClient } from "./nine-box-client";

async function NineBoxData() {
  const access = await checkModuleAccess(["admin", "desarrollador"]);
  if (!access.allowed || !access.rol) {
    return (
      <RoleRestrictedNotice
        title="Módulo Nine Box restringido"
        description="La calibración Nine Box y ajuste de Readiness es exclusiva de Administrador y Equipo D&A."
      />
    );
  }

  const [rows, auditoria] = await Promise.all([
    getResultadosTalento(),
    getResultadosTalentoAuditoria(),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Gestión de Talento"
        title="Nine Box"
        description="Audita la calidad de datos, visualiza la matriz 3×3 y calibra potencial, desempeño, Readiness y brechas con trazabilidad."
      />
      <NineBoxClient
        initialRows={rows}
        auditoria={auditoria}
        rol={access.rol}
      />
    </div>
  );
}

export default function NineBoxPage() {
  return (
    <Suspense
      fallback={
        <div className="h-72 animate-pulse rounded-xl border border-slate-200 bg-white" />
      }
    >
      <NineBoxData />
    </Suspense>
  );
}
