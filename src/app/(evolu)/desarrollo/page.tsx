import { Suspense } from "react";
import { PageHeader } from "@/components/ui/primitives";
import { getPlanesDesarrollo } from "@/lib/supabase/queries";
import { DesarrolloClient } from "./desarrollo-client";

async function DesarrolloData() {
  const planes = await getPlanesDesarrollo();
  return <DesarrolloClient planes={planes} />;
}

export default function DesarrolloPage() {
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

      <Suspense
        fallback={
          <div className="h-80 animate-pulse rounded-xl border border-slate-200 bg-white" />
        }
      >
        <DesarrolloData />
      </Suspense>
    </div>
  );
}
