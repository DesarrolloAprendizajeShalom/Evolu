import { Suspense } from "react";
import { PageHeader } from "@/components/ui/primitives";
import { getInstrumentosYAsignaciones } from "@/lib/supabase/queries";
import { EvaluacionesClient } from "./evaluaciones-client";

async function EvaluacionesData() {
  const { instrumentos, asignaciones } = await getInstrumentosYAsignaciones();
  return (
    <EvaluacionesClient
      instrumentos={instrumentos}
      asignaciones={asignaciones}
    />
  );
}

export default function EvaluacionesPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Gestión de Talento"
        title="Evaluaciones"
        description="Configura instrumentos, perfiles, matriz de rutas, programación y consolidado de resultados EVA-006."
      />

      <Suspense
        fallback={
          <div className="h-80 animate-pulse rounded-xl border border-slate-200 bg-white" />
        }
      >
        <EvaluacionesData />
      </Suspense>
    </div>
  );
}
