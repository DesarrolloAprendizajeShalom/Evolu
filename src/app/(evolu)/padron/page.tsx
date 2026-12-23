import { Suspense } from "react";
import { PageHeader } from "@/components/ui/primitives";
import { getCurrentSystemProfile } from "@/lib/auth";
import { getPadronPaginado } from "@/lib/supabase/queries";
import { PadronClient } from "./padron-client";

type SearchParamsInput = Promise<
  Record<string, string | string[] | undefined>
>;

function pickFirst(val: string | string[] | undefined): string {
  if (Array.isArray(val)) return val[0] ?? "";
  return val ?? "";
}

async function PadronContent({
  searchParams,
}: {
  searchParams: SearchParamsInput;
}) {
  const [profile, sp] = await Promise.all([
    getCurrentSystemProfile(),
    searchParams,
  ]);

  const sysUser = profile?.systemUser;
  if (!sysUser || !sysUser.activo) {
    return (
      <section className="rounded-xl border border-[#E81C23]/50 bg-[#E81C23]/15 p-6">
        <h2 className="text-base font-semibold text-[#232D5C]">
          Acceso no habilitado
        </h2>
        <p className="mt-1 text-sm text-[#3F3F3F]/85">
          Tu usuario no cuenta con un perfil activo en EVOLU.
        </p>
      </section>
    );
  }

  if (sysUser.rol === "postulante") {
    return (
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-2xs">
        <h2 className="text-base font-semibold text-[#232D5C]">
          Módulo reservado para gestión de RR. HH.
        </h2>
        <p className="mt-1 text-sm text-[#3F3F3F]/80">
          El directorio maestro del padrón está disponible para Administrador,
          Equipo de Desarrollo (D&amp;A) y Encargados de Agencia.
        </p>
      </section>
    );
  }

  const q = pickFirst(sp.q);
  const status = pickFirst(sp.status);
  const agencia = pickFirst(sp.agencia);
  const puesto = pickFirst(sp.puesto);
  const page = Math.max(1, Number.parseInt(pickFirst(sp.page) || "1", 10) || 1);
  const pageSize = Number.parseInt(pickFirst(sp.pageSize) || "25", 10) || 25;

  const result = await getPadronPaginado({
    page,
    pageSize,
    q,
    status,
    agencia,
    puesto,
    rol: sysUser.rol,
  });

  return (
    <PadronClient
      result={result}
      rol={sysUser.rol}
      initialFilters={{ q, status, agencia, puesto }}
    />
  );
}

export default function PadronPage({
  searchParams,
}: {
  searchParams: SearchParamsInput;
}) {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Administración de Desarrollo"
        title="Padrón RR. HH."
        description="Directorio maestro sincronizado desde Google Sheets (~21,000 colaboradores) con control de estados ERP y elegibilidad."
      />

      <Suspense
        fallback={
          <div className="h-96 animate-pulse rounded-xl border border-slate-200 bg-white" />
        }
      >
        <PadronContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
