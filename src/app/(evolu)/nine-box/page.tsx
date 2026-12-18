import { Suspense } from "react";
import { PageHeader } from "@/components/ui/primitives";
import { getResultadosTalento } from "@/lib/supabase/queries";
import { NineBoxClient } from "./nine-box-client";

async function NineBoxData() {
  const rows = await getResultadosTalento();
  return <NineBoxClient initialRows={rows} />;
}

export default function NineBoxPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Gestión de Talento"
        title="Nine Box"
        description="Audita la calidad de datos y calibra potencial, desempeño y Readiness antes del comité."
      />

      <Suspense
        fallback={
          <div className="h-72 animate-pulse rounded-xl border border-slate-200 bg-white" />
        }
      >
        <NineBoxData />
      </Suspense>
    </div>
  );
}
