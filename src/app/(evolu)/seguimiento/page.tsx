import Link from "next/link";
import { Suspense } from "react";
import {
  EmptyTableRow,
  KpiCard,
  PageHeader,
  RoleRestrictedNotice,
} from "@/components/ui/primitives";
import { checkModuleAccess } from "@/lib/auth";
import {
  getBandejaAsignacionesParaRol,
  getPlanesDesarrollo,
} from "@/lib/supabase/queries";

async function SeguimientoContent() {
  const access = await checkModuleAccess(["admin", "desarrollador"]);
  if (!access.allowed || !access.rol) {
    return (
      <RoleRestrictedNotice
        title="Módulo Seguimiento restringido"
        description="El tablero de seguimiento de comités y PDI es exclusivo de Administrador y Equipo D&A."
      />
    );
  }

  const [planes, asignaciones] = await Promise.all([
    getPlanesDesarrollo(),
    getBandejaAsignacionesParaRol(access.rol),
  ]);

  const planesEnRiesgo = planes.filter((p) => p.estado === "en_riesgo");
  const evalsVencidas = asignaciones.filter((a) => a.estado === "vencida");
  const evalsAlertaCritica = asignaciones.filter((a) => a.tiene_alerta_critica);
  const reevalProgramadas = planes.filter((p) => Boolean(p.reevaluacion_fecha));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Decisiones"
        title="Seguimiento"
        description="Monitoreo unificado de PDI en riesgo, evaluaciones vencidas, alertas críticas y próximas reevaluaciones."
        actions={
          <Link
            href="/desarrollo"
            className="rounded-lg bg-[#232D5C] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1b2349]"
          >
            Gestionar PDI
          </Link>
        }
      />

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="PDI en riesgo"
          value={planesEnRiesgo.length}
          tone="rose"
        />
        <KpiCard
          label="Evaluaciones vencidas"
          value={evalsVencidas.length}
          tone="amber"
        />
        <KpiCard
          label="Alertas críticas EVA"
          value={evalsAlertaCritica.length}
          tone="rose"
        />
        <KpiCard
          label="Reevaluaciones agendadas"
          value={reevalProgramadas.length}
          tone="indigo"
        />
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs">
          <div className="border-b border-slate-200 px-5 py-3.5">
            <h2 className="text-sm font-bold text-[#232D5C]">
              Alertas críticas y vencimientos de evaluación
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Colaborador</th>
                  <th className="px-4 py-2.5">EVA</th>
                  <th className="px-4 py-2.5">Motivo</th>
                  <th className="px-4 py-2.5 text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {evalsVencidas.length === 0 && evalsAlertaCritica.length === 0 ? (
                  <EmptyTableRow
                    colSpan={4}
                    title="Sin vencimientos ni alertas críticas"
                    description="Todas las evaluaciones se encuentran al día."
                  />
                ) : (
                  [...evalsAlertaCritica, ...evalsVencidas]
                    .filter((a, i, arr) => arr.findIndex((x) => x.id === a.id) === i)
                    .map((a) => (
                      <tr key={a.id}>
                        <td className="px-4 py-2.5 font-medium text-[#3F3F3F]">
                          {a.colaborador?.nombres_apellidos ?? "—"}
                        </td>
                        <td className="px-4 py-2.5 font-mono font-bold text-[#232D5C]">
                          {a.instrumento?.codigo ?? "EVA"}
                        </td>
                        <td className="px-4 py-2.5">
                          {a.tiene_alerta_critica ? (
                            <span className="rounded bg-[#E81C23]/15 px-1.5 py-0.5 font-semibold text-[#E81C23]">
                              Alerta crítica
                            </span>
                          ) : (
                            <span className="rounded bg-amber-100 px-1.5 py-0.5 font-semibold text-amber-800">
                              Vencida
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <Link
                            href={`/evaluaciones/${a.id}`}
                            className="font-semibold text-[#232D5C] hover:underline"
                          >
                            Ver →
                          </Link>
                        </td>
                      </tr>
                    ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs">
          <div className="border-b border-slate-200 px-5 py-3.5">
            <h2 className="text-sm font-bold text-[#232D5C]">
              Planes PDI en seguimiento / riesgo
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Colaborador</th>
                  <th className="px-4 py-2.5">Avance</th>
                  <th className="px-4 py-2.5">Estado</th>
                  <th className="px-4 py-2.5">Reevaluación</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {planes.length === 0 ? (
                  <EmptyTableRow
                    colSpan={4}
                    title="Sin planes PDI activos"
                    description="Crea planes 70/20/10 en /desarrollo para monitorearlos aquí."
                  />
                ) : (
                  planes.map((p) => (
                    <tr key={p.id}>
                      <td className="px-4 py-2.5 font-medium text-[#3F3F3F]">
                        {p.colaborador?.nombres_apellidos ?? "—"}
                      </td>
                      <td className="px-4 py-2.5 font-mono">
                        {p.avance_pct}%
                      </td>
                      <td className="px-4 py-2.5 uppercase font-semibold">
                        {p.estado}
                      </td>
                      <td className="px-4 py-2.5 text-slate-500">
                        {p.reevaluacion_fecha ?? p.fecha_fin ?? "—"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}

export default function SeguimientoPage() {
  return (
    <Suspense
      fallback={
        <div className="h-72 animate-pulse rounded-xl border border-slate-200 bg-white" />
      }
    >
      <SeguimientoContent />
    </Suspense>
  );
}
