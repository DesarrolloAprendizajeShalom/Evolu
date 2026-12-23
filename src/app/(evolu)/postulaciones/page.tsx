import { Suspense } from "react";
import { RoleRestrictedNotice } from "@/components/ui/primitives";
import { PostulacionesShell } from "@/components/postulaciones/PostulacionesShell";
import { checkModuleAccess } from "@/lib/auth";
import { getPostulacionesWorkspaceData } from "@/lib/supabase/queries";

type SearchParamsInput = Promise<
  Record<string, string | string[] | undefined>
>;

async function PostulacionesData({
  searchParams,
}: {
  searchParams: SearchParamsInput;
}) {
  const [access, sp] = await Promise.all([
    checkModuleAccess(["admin", "desarrollador"]),
    searchParams,
  ]);
  if (!access.allowed || !access.rol) {
    return (
      <RoleRestrictedNotice
        title="Bandeja de Postulaciones D&A restringida"
        description="La revisión de solicitudes, gestión de expedientes y control operativo corresponde únicamente a Administrador y Equipo D&A."
      />
    );
  }

  const rawConv = sp.convocatoria;
  const initialConvocatoriaCodigo = Array.isArray(rawConv)
    ? (rawConv[0] ?? "")
    : (rawConv ?? "");

  const data = await getPostulacionesWorkspaceData();

  return (
    <PostulacionesShell
      data={data}
      rol={access.rol}
      referenceNowMs={data.referenceNowMs}
      initialConvocatoriaCodigo={initialConvocatoriaCodigo}
    />
  );
}

export default function PostulacionesPage({
  searchParams,
}: {
  searchParams: SearchParamsInput;
}) {
  return (
    <Suspense
      fallback={
        <div className="h-96 animate-pulse rounded-xl border border-slate-200 bg-white" />
      }
    >
      <PostulacionesData searchParams={searchParams} />
    </Suspense>
  );
}
