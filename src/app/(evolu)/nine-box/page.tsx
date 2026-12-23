import { Suspense } from "react";
import { PageHeader, RoleRestrictedNotice } from "@/components/ui/primitives";
import { checkModuleAccess } from "@/lib/auth";
import { getResultadosTalento } from "@/lib/supabase/queries";
import { NineBoxClient } from "./nine-box-client";

async function NineBoxData() {
  const access = await checkModuleAccess(["admin", "desarrollador"]);
  if (!access.allowed) {
    return (
      <RoleRestrictedNotice
        title="Módulo Nine Box restringido"
        description="La calibración Nine Box y ajuste de Readiness es exclusiva de Administrador y Equipo D&A."
      />
    );
  }

  const rows = await getResultadosTalento();
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Gestión de Talento"
        title="Nine Box"
        description="Audita la calidad de datos y calibra potencial, desempeño y Readiness antes del comité."
      />
      <NineBoxClient initialRows={rows} />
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
