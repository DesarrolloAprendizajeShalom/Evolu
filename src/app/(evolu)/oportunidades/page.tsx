import Link from "next/link";
import { Suspense } from "react";
import { AlertTriangleIcon, PlusIcon } from "@/components/icons";
import {
  EmptyTableRow,
  OportunidadStatusBadge,
  PageHeader,
} from "@/components/ui/primitives";
import { getOportunidadesConRutas } from "@/lib/supabase/queries";

async function OportunidadesContent() {
  const oportunidades = await getOportunidadesConRutas();

  const sinRuta = oportunidades.filter(
    (op) => op.estado === "abierta" && !op.ruta_id,
  );
  const conRutaInactiva = oportunidades.filter(
    (op) => op.estado === "abierta" && op.ruta && !op.ruta.activa,
  );

  const hasRouteWarnings = sinRuta.length > 0 || conRutaInactiva.length > 0;

  return (
    <div className="space-y-5">
      {/* Alertas de validación de rutas */}
      <section
        className={`rounded-xl border p-4 ${
          hasRouteWarnings
            ? "border-[#E81C23]/50 bg-[#E81C23]/20"
            : "border-slate-200 bg-white"
        }`}
      >
        <div className="flex items-start gap-3">
          <AlertTriangleIcon
            className={`mt-0.5 h-5 w-5 shrink-0 ${
              hasRouteWarnings ? "text-[#E81C23]/80" : "text-[#232D5C]"
            }`}
          />
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-semibold text-[#232D5C]">
              Alertas de validación de rutas de carrera
            </h2>
            <p className="mt-1 text-xs leading-5 text-[#3F3F3F]/85">
              {hasRouteWarnings ? (
                <>
                  Se detectaron{" "}
                  <strong>{sinRuta.length} convocatorias sin ruta</strong> y{" "}
                  <strong>
                    {conRutaInactiva.length} con ruta inactiva
                  </strong>
                  . Verifica la configuración en{" "}
                  <Link
                    href="/rutas-evaluaciones"
                    className="font-semibold underline"
                  >
                    Rutas y Evaluaciones
                  </Link>{" "}
                  antes de aprobar postulaciones.
                </>
              ) : (
                <>
                  Regla activa: toda convocatoria abierta debe vincularse a una
                  ruta válida en <code className="font-mono">rutas_carrera</code>{" "}
                  para habilitar automáticamente la validación D&amp;A y la
                  matriz de evaluaciones.
                </>
              )}
            </p>
          </div>
        </div>
      </section>

      {/* Tabla de oportunidades */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3.5">Oportunidad / Puesto / Código</th>
                <th className="px-4 py-3.5">Área / Sede</th>
                <th className="px-4 py-3.5">Vigencia</th>
                <th className="px-4 py-3.5 text-center">Cupos</th>
                <th className="px-4 py-3.5">Estado</th>
                <th className="px-4 py-3.5 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {oportunidades.length === 0 ? (
                <EmptyTableRow
                  colSpan={6}
                  title="Aún no hay oportunidades internas publicadas"
                  description="Registra convocatorias en public.oportunidades_internas (código VAC-...) para gestionar cupos, vigencia y postulaciones."
                />
              ) : (
                oportunidades.map((op) => (
                  <tr
                    key={op.id}
                    className="transition-colors hover:bg-slate-50/70"
                  >
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-[#3F3F3F]">{op.titulo}</p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span>{op.puesto_objetivo}</span>
                        <span>·</span>
                        <span className="font-mono font-semibold text-[#232D5C]">
                          {op.codigo_vacante}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-[#3F3F3F]/80">
                      {op.area_sede}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">
                      {op.fecha_inicio} → {op.fecha_fin}
                    </td>
                    <td className="px-4 py-3.5 text-center font-semibold text-[#3F3F3F]">
                      {op.cupos}
                    </td>
                    <td className="px-4 py-3.5">
                      <OportunidadStatusBadge value={op.estado} />
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-2 text-xs font-semibold">
                        <Link
                          href="/postulaciones"
                          className="text-[#232D5C] hover:text-[#1b2349]"
                        >
                          Ver solicitudes ({op.total_postulaciones ?? 0})
                        </Link>
                        <span className="text-slate-300">·</span>
                        <button
                          type="button"
                          className="text-[#3F3F3F]/75 hover:text-[#232D5C]"
                        >
                          Editar
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

export default function OportunidadesPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Administración de Desarrollo"
        title="Oportunidades Internas"
        description="Publica convocatorias internas (VAC), valida rutas de carrera y monitorea cupos vigentes."
        actions={
          <button
            type="button"
            className="inline-flex items-center gap-2 rounded-lg bg-[#232D5C] px-4 py-2 text-sm font-semibold text-white shadow-2xs transition hover:bg-[#1b2349]"
          >
            <PlusIcon className="h-4 w-4" />
            Nueva oportunidad
          </button>
        }
      />

      <Suspense
        fallback={
          <div className="h-72 animate-pulse rounded-xl border border-slate-200 bg-white" />
        }
      >
        <OportunidadesContent />
      </Suspense>
    </div>
  );
}
