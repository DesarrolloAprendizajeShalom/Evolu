import { Suspense } from "react";
import { ExportReportePanel } from "@/components/dashboard/ExportReportePanel";
import {
  EmptyTableRow,
  KpiCard,
  PageHeader,
  RoleRestrictedNotice,
} from "@/components/ui/primitives";
import { checkModuleAccess } from "@/lib/auth";
import {
  getBandejaAsignacionesParaRol,
  getDashboardPostulacionesData,
  getPostulacionesDetalle,
  getResultadosTalento,
} from "@/lib/supabase/queries";

async function DashboardPostulacionesContent() {
  const access = await checkModuleAccess(["admin", "desarrollador"]);
  if (!access.allowed || !access.rol) {
    return (
      <RoleRestrictedNotice
        title="Dashboard de Postulaciones restringido"
        description="Los indicadores ejecutivos y reportes gerenciales son exclusivos de Administrador y Equipo D&A."
      />
    );
  }

  const [dashboard, postulaciones, asignaciones, resultados] =
    await Promise.all([
      getDashboardPostulacionesData(),
      getPostulacionesDetalle(),
      getBandejaAsignacionesParaRol(access.rol),
      getResultadosTalento(),
    ]);

  const {
    recibidas,
    porRevisar,
    mas48Horas,
    alertaSolicitudHoras,
    aprobadas,
    descartadas,
    promedioHoras,
    tasaAprobacion,
    evaluacionesVencidas,
    series,
    maxDayCount,
    motivos,
    resultadosPorConvocatoria,
  } = dashboard;

  const agenciasExport = Array.from(
    new Set(
      postulaciones
        .map((p) => p.agencia_snapshot ?? p.colaborador?.agencia_sede ?? "")
        .filter(Boolean),
    ),
  ).sort((a, b) => a.localeCompare(b, "es"));
  const puestosExport = Array.from(
    new Set(
      [
        ...postulaciones.map((p) => p.oportunidad?.puesto_objetivo ?? ""),
        ...resultados.map((r) => r.puesto_objetivo),
      ].filter(Boolean),
    ),
  ).sort((a, b) => a.localeCompare(b, "es"));

  const evalsCompletadas = asignaciones.filter(
    (a) => a.estado === "completada",
  ).length;
  const evalsAlertasCriticas = asignaciones.filter(
    (a) => a.tiene_alerta_critica,
  ).length;
  const brechasCriticas = resultados.filter(
    (r) => r.brecha === "critica",
  ).length;
  const nineBoxEstrellas = resultados.filter(
    (r) => r.cuadrante_nine_box === "Estrella",
  ).length;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Administración de Desarrollo"
        title="Dashboard y Reporte Gerencial"
        description="Indicadores consolidados de convocatorias, postulantes, evaluaciones, alertas críticas, brechas y Nine Box con exportación Excel multi-hoja."
      />

      <ExportReportePanel
        convocatorias={resultadosPorConvocatoria.map((r) => ({
          codigo: r.codigo,
          titulo: r.titulo,
        }))}
        agencias={agenciasExport}
        puestos={puestosExport}
      />

      {/* Resumen ejecutivo de Talento y Alertas */}
      <section className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          compact
          label="Evaluaciones completadas"
          value={evalsCompletadas}
          tone="emerald"
        />
        <KpiCard
          compact
          label="Alertas críticas EVA"
          value={evalsAlertasCriticas}
          tone="rose"
        />
        <KpiCard
          compact
          label="Brechas críticas Nine Box"
          value={brechasCriticas}
          tone="amber"
        />
        <KpiCard
          compact
          label="Cuadrante Estrella"
          value={nineBoxEstrellas}
          tone="blue"
        />
      </section>
      {/* 8 KPIs compactos */}
      <section className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          compact
          label="Solicitudes recibidas"
          value={recibidas}
          tone="blue"
        />
        <KpiCard compact label="Por revisar" value={porRevisar} tone="amber" />
        <KpiCard
          compact
          label={`Más de ${alertaSolicitudHoras} horas`}
          value={mas48Horas}
          tone="rose"
        />
        <KpiCard
          compact
          label="Aprobadas"
          value={aprobadas}
          tone="emerald"
        />
        <KpiCard
          compact
          label="Descartadas"
          value={descartadas}
          tone="slate"
        />
        <KpiCard
          compact
          label="Atención promedio"
          value={`${promedioHoras} h`}
          tone="indigo"
        />
        <KpiCard
          compact
          label="Tasa de aprobación"
          value={tasaAprobacion}
          tone="emerald"
        />
        <KpiCard
          compact
          label="Evaluaciones vencidas"
          value={evaluacionesVencidas}
          tone="rose"
        />
      </section>

      {/* Contenedor para gráfico de los últimos 14 días */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#232D5C]">
              Tendencia de postulaciones — últimos 14 días
            </h2>
            <p className="text-xs text-slate-500">
              Volumen diario de solicitudes registradas en{" "}
              <code className="font-mono">public.postulaciones</code>.
            </p>
          </div>
          <span className="inline-flex w-fit items-center rounded-full bg-[#232D5C]/8 px-2.5 py-1 text-xs font-medium text-[#232D5C]">
            Ventana móvil: 14 días
          </span>
        </div>

        <div className="mt-6 grid h-48 grid-cols-14 items-end gap-2 border-b border-slate-100 pb-3">
          {series.map((day) => {
            const pct =
              day.count > 0
                ? Math.max(12, Math.round((day.count / maxDayCount) * 100))
                : 6;
            return (
              <div
                key={day.key}
                className="flex h-full flex-col items-center justify-end gap-1.5"
              >
                <span className="text-[10px] font-semibold text-slate-500">
                  {day.count > 0 ? day.count : ""}
                </span>
                <div
                  title={`${day.label}: ${day.count} solicitudes`}
                  className={`w-full max-w-8 rounded-t-md transition-all ${
                    day.count > 0 ? "bg-[#232D5C]" : "bg-slate-100"
                  }`}
                  style={{ height: `${pct}%` }}
                />
                <span className="text-[10px] text-slate-400">{day.label}</span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Tablas inferiores: Motivos de descarte + Resultados por convocatoria */}
      <div className="grid gap-6 lg:grid-cols-5">
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs lg:col-span-2">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="text-base font-semibold text-[#232D5C]">
              Motivos de descarte
            </h2>
            <p className="text-xs text-slate-500">
              Distribución de solicitudes rechazadas por causa.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3">Motivo</th>
                  <th className="px-4 py-3 text-right">Casos</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {motivos.length === 0 ? (
                  <EmptyTableRow
                    colSpan={2}
                    title="Sin descartes registrados"
                    description="Cuando existan postulaciones rechazadas, sus motivos se agruparán automáticamente aquí."
                  />
                ) : (
                  motivos.map((item) => (
                    <tr key={item.motivo}>
                      <td className="px-5 py-3 text-slate-700">{item.motivo}</td>
                      <td className="px-4 py-3 text-right font-semibold text-[#3F3F3F]">
                        {item.cantidad}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs lg:col-span-3">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="text-base font-semibold text-[#232D5C]">
              Resultados por convocatoria
            </h2>
            <p className="text-xs text-slate-500">
              Resumen de solicitudes recibidas, pendientes, aprobadas y
              descartadas por vacante.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3">Convocatoria</th>
                  <th className="px-3 py-3 text-right">Recibidas</th>
                  <th className="px-3 py-3 text-right">Pend.</th>
                  <th className="px-3 py-3 text-right">Aprob.</th>
                  <th className="px-4 py-3 text-right">Desc.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {resultadosPorConvocatoria.length === 0 ? (
                  <EmptyTableRow
                    colSpan={5}
                    title="Sin convocatorias activas"
                    description="Registra oportunidades internas para visualizar el rendimiento de cada proceso."
                  />
                ) : (
                  resultadosPorConvocatoria.map((row) => (
                    <tr key={row.id}>
                      <td className="px-5 py-3">
                        <p className="font-medium text-[#3F3F3F]">
                          {row.titulo}
                        </p>
                        <p className="font-mono text-xs text-[#232D5C]">
                          {row.codigo}
                        </p>
                      </td>
                      <td className="px-3 py-3 text-right font-semibold text-[#3F3F3F]">
                        {row.recibidas}
                      </td>
                      <td className="px-3 py-3 text-right text-amber-700">
                        {row.pendientes}
                      </td>
                      <td className="px-3 py-3 text-right text-emerald-700">
                        {row.aprobadas}
                      </td>
                      <td className="px-4 py-3 text-right font-medium text-[#3F3F3F]">
                        {row.descartadas}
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

export default function DashboardPostulacionesPage() {
  return (
    <Suspense
      fallback={
        <div className="h-96 animate-pulse rounded-xl border border-slate-200 bg-white" />
      }
    >
      <DashboardPostulacionesContent />
    </Suspense>
  );
}
