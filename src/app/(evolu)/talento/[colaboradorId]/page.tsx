import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FichaTalentoContent } from "@/components/nine-box/FichaTalentoDrawer";
import { PageHeader, RoleRestrictedNotice } from "@/components/ui/primitives";
import { getFichaTalentoData } from "@/lib/supabase/queries";

async function FichaTalentoLoader({
  params,
}: {
  params: Promise<{ colaboradorId: string }>;
}) {
  const { colaboradorId } = await params;
  const result = await getFichaTalentoData(colaboradorId);

  if (result.status === "forbidden") {
    return (
      <RoleRestrictedNotice
        title="Ficha de Talento restringida"
        description="El perfil de Postulante no tiene acceso a fichas comparativas ni analíticas de talento."
      />
    );
  }

  if (result.status === "not_found") {
    notFound();
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Gestión de Talento"
        title="Ficha de Talento"
        description="Consolidado individual de desempeño, potencial, riesgos, brechas, PDI y evolución histórica."
        actions={
          <div className="flex flex-wrap gap-2">
            <Link
              href="/talento"
              className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-[#3F3F3F] hover:bg-slate-50"
            >
              ← Volver a Talento
            </Link>
            <Link
              href="/nine-box"
              className="rounded-lg bg-[#232D5C] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1b2349]"
            >
              Ir a Nine Box
            </Link>
          </div>
        }
      />

      <FichaTalentoContent data={result.data} />
    </div>
  );
}

export default function FichaTalentoPage({
  params,
}: {
  params: Promise<{ colaboradorId: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="h-96 animate-pulse rounded-xl border border-slate-200 bg-white" />
      }
    >
      <FichaTalentoLoader params={params} />
    </Suspense>
  );
}
