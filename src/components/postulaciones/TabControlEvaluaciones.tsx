"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { SearchIcon } from "@/components/icons";
import { EmptyTableRow, KpiCard } from "@/components/ui/primitives";
import {
  ESTADO_EXPEDIENTE_LABELS,
  ETAPA_POSTULACION_LABELS,
  type EstadoExpediente,
  type EtapaPostulacion,
  type EvaluacionAsignacion,
  type EvaluacionInstrumento,
  type EvaluacionPuestoConfig,
  type OportunidadInterna,
  type PostulacionDetalle,
  type ResultadoTalento,
} from "@/lib/supabase/database.types";
import {
  computeEvalSummary,
  formatMesLabel,
  getAgenciaNombre,
  getMesKey,
  getPuestoObjetivo,
} from "./helpers";

function resolvePrioridad(
  row: PostulacionDetalle,
  summary: ReturnType<typeof computeEvalSummary>,
): "Vencida" | "Histórico sin convocatoria" | "Atención" | "Normal" {
  if (summary.vencidas > 0 || row.prioridad === "Vencida") {
    return "Vencida";
  }
  if (row.es_historico_sin_convocatoria) {
    return "Histórico sin convocatoria";
  }
  if (
    summary.sinAsignar > 0 ||
    summary.pendientes > 0 ||
    row.prioridad === "Atención"
  ) {
    return "Atención";
  }
  return "Normal";
}

const PRIORIDAD_BADGE: Record<string, string> = {
  Vencida: "bg-[#E81C23]/15 text-[#E81C23] ring-[#E81C23]/30",
  "Histórico sin convocatoria":
    "bg-indigo-50 text-indigo-800 ring-indigo-200",
  Atención: "bg-amber-50 text-amber-800 ring-amber-200",
  Normal: "bg-slate-100 text-slate-600 ring-slate-200",
};

export function TabControlEvaluaciones({
  postulaciones,
  oportunidades,
  instrumentos,
  puestoConfigs,
  asignaciones,
  resultadosTalento,
  soloPendientesInicial,
  onOpenFichaDA,
  onOpenExpediente,
  onIrSolicitudesPendientes,
}: {
  postulaciones: PostulacionDetalle[];
  oportunidades: OportunidadInterna[];
  instrumentos: EvaluacionInstrumento[];
  puestoConfigs: EvaluacionPuestoConfig[];
  asignaciones: EvaluacionAsignacion[];
  resultadosTalento: ResultadoTalento[];
  soloPendientesInicial: boolean;
  onOpenFichaDA: (row: PostulacionDetalle) => void;
  onOpenExpediente: (row: PostulacionDetalle) => void;
  onIrSolicitudesPendientes: () => void;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [search, setSearch] = useState("");
  const [mesFiltro, setMesFiltro] = useState("");
  const [convocatoriaFiltro, setConvocatoriaFiltro] = useState("");
  const [puestoFiltro, setPuestoFiltro] = useState("");
  const [agenciaFiltro, setAgenciaFiltro] = useState("");
  const [estadoFiltro, setEstadoFiltro] = useState<"" | EstadoExpediente>("");
  const [etapaFiltro, setEtapaFiltro] = useState<"" | EtapaPostulacion>("");
  const [prioridadFiltro, setPrioridadFiltro] = useState("");
  const [soloPendientes, setSoloPendientes] = useState(soloPendientesInicial);

  const expedientes = useMemo(
    () =>
      postulaciones.filter(
        (p) =>
          p.estado === "aprobada" ||
          Boolean(p.codigo_expediente) ||
          p.es_historico_sin_convocatoria,
      ),
    [postulaciones],
  );

  const enriched = useMemo(() => {
    return expedientes.map((row) => {
      const summary = computeEvalSummary(
        row.id,
        asignaciones,
        instrumentos,
        getPuestoObjetivo(row),
        puestoConfigs,
      );
      const prioridad = resolvePrioridad(row, summary);
      return { row, summary, prioridad };
    });
  }, [expedientes, asignaciones, instrumentos, puestoConfigs]);

  const kpis = useMemo(() => {
    const conConvocatoria = enriched.filter(
      (e) => !e.row.es_historico_sin_convocatoria && Boolean(e.row.oportunidad_id),
    ).length;
    const historicosSinConvocatoria = enriched.filter(
      (e) => e.row.es_historico_sin_convocatoria,
    ).length;
    const requierenAtencion = enriched.filter(
      (e) =>
        e.row.estado_expediente !== "anulada" &&
        (e.prioridad === "Vencida" ||
          e.prioridad === "Atención" ||
          e.summary.sinAsignar > 0 ||
          e.summary.vencidas > 0),
    ).length;

    const porAsignar = enriched.reduce(
      (acc, e) => acc + e.summary.sinAsignar,
      0,
    );
    const pendientesRespuesta = asignaciones.filter(
      (a) => a.estado === "pendiente",
    ).length;
    const vencidas = asignaciones.filter((a) => a.estado === "vencida").length;
    const matricesPorRevisar = resultadosTalento.filter(
      (r) => !r.cuadrante_nine_box || !r.readiness,
    ).length;
    const solicitudesPendientesDA = postulaciones.filter(
      (p) => p.estado === "pendiente_validacion",
    ).length;
    const asignacionesSinVinculoHistorico = asignaciones.filter(
      (a) => !a.postulacion_id,
    ).length;

    return {
      conConvocatoria,
      historicosSinConvocatoria,
      requierenAtencion,
      porAsignar,
      pendientesRespuesta,
      vencidas,
      matricesPorRevisar,
      solicitudesPendientesDA,
      asignacionesSinVinculoHistorico,
    };
  }, [enriched, asignaciones, resultadosTalento, postulaciones]);

  const filterOptions = useMemo(() => {
    const meses = new Set<string>();
    const puestos = new Set<string>();
    const agencias = new Set<string>();
    expedientes.forEach((e) => {
      meses.add(getMesKey(e.created_at));
      puestos.add(getPuestoObjetivo(e));
      agencias.add(getAgenciaNombre(e));
    });
    return {
      meses: Array.from(meses).sort().reverse(),
      puestos: Array.from(puestos).sort((a, b) => a.localeCompare(b, "es")),
      agencias: Array.from(agencias).sort((a, b) => a.localeCompare(b, "es")),
    };
  }, [expedientes]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enriched.filter(({ row, summary, prioridad }) => {
      if (
        soloPendientes &&
        summary.pendientes === 0 &&
        summary.sinAsignar === 0 &&
        summary.vencidas === 0
      ) {
        return false;
      }
      if (mesFiltro && getMesKey(row.created_at) !== mesFiltro) return false;
      if (convocatoriaFiltro && row.oportunidad_id !== convocatoriaFiltro) {
        return false;
      }
      if (puestoFiltro && getPuestoObjetivo(row) !== puestoFiltro) return false;
      if (agenciaFiltro && getAgenciaNombre(row) !== agenciaFiltro) {
        return false;
      }
      const estadoExp = row.estado_expediente ?? "activa";
      if (estadoFiltro && estadoExp !== estadoFiltro) return false;
      if (etapaFiltro && row.etapa_actual !== etapaFiltro) return false;
      if (prioridadFiltro && prioridad !== prioridadFiltro) return false;

      if (q) {
        const dni = row.colaborador?.dni?.toLowerCase() ?? "";
        const nombre = row.colaborador?.nombres_apellidos?.toLowerCase() ?? "";
        const pos = row.codigo_expediente?.toLowerCase() ?? "";
        const pObj = getPuestoObjetivo(row).toLowerCase();
        if (
          !dni.includes(q) &&
          !nombre.includes(q) &&
          !pos.includes(q) &&
          !pObj.includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [
    enriched,
    soloPendientes,
    mesFiltro,
    convocatoriaFiltro,
    puestoFiltro,
    agenciaFiltro,
    estadoFiltro,
    etapaFiltro,
    prioridadFiltro,
    search,
  ]);

  const clearFilters = () => {
    setSearch("");
    setMesFiltro("");
    setConvocatoriaFiltro("");
    setPuestoFiltro("");
    setAgenciaFiltro("");
    setEstadoFiltro("");
    setEtapaFiltro("");
    setPrioridadFiltro("");
    setSoloPendientes(false);
  };

  return (
    <div className="space-y-5">
      {/* Cabecera */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-bold text-[#232D5C]">
            Control operativo de postulaciones
          </h2>
          <p className="text-xs text-[#3F3F3F]/75">
            Supervisa la cobertura de las evaluaciones obligatorias definidas
            por puesto destino y los expedientes que requieren atención.
          </p>
        </div>

        <button
          type="button"
          disabled={isPending}
          onClick={() => startTransition(() => router.refresh())}
          className="shrink-0 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#3F3F3F] shadow-2xs transition hover:bg-slate-50"
        >
          {isPending ? "Actualizando..." : "Actualizar"}
        </button>
      </div>

      {/* 9 KPIs en grid responsive */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <KpiCard
          compact
          label="Expedientes con convocatoria"
          value={kpis.conConvocatoria}
          tone="blue"
        />
        <KpiCard
          compact
          label="Históricos sin convocatoria"
          value={kpis.historicosSinConvocatoria}
          tone="indigo"
        />
        <KpiCard
          compact
          label="Expedientes que requieren atención"
          value={kpis.requierenAtencion}
          tone="amber"
        />
        <KpiCard
          compact
          label="Evaluaciones por asignar"
          value={kpis.porAsignar}
          tone="slate"
        />
        <KpiCard
          compact
          label="Evaluaciones pendientes de respuesta"
          value={kpis.pendientesRespuesta}
          tone="amber"
        />
        <KpiCard
          compact
          label="Evaluaciones vencidas"
          value={kpis.vencidas}
          tone="rose"
        />
        <KpiCard
          compact
          label="Matrices por revisar"
          value={kpis.matricesPorRevisar}
          tone="indigo"
        />
        <KpiCard
          compact
          label="Solicitudes pendientes D&A"
          value={kpis.solicitudesPendientesDA}
          tone="rose"
        />
        <KpiCard
          compact
          label="Asignaciones sin vínculo histórico"
          value={kpis.asignacionesSinVinculoHistorico}
          tone="slate"
        />
      </section>

      {/* Filtros combinados (2 filas) + botones rápidos */}
      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="DNI, nombre, POS-... o puesto"
              className="w-full rounded-lg border border-slate-200 bg-slate-50/50 py-2 pr-3 pl-9 text-xs text-[#3F3F3F] outline-none focus:border-[#232D5C] focus:bg-white"
            />
          </div>

          <select
            value={mesFiltro}
            onChange={(e) => setMesFiltro(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-[#3F3F3F]"
          >
            <option value="">Mes (Todos)</option>
            {filterOptions.meses.map((m) => (
              <option key={m} value={m}>
                {formatMesLabel(m)}
              </option>
            ))}
          </select>

          <select
            value={convocatoriaFiltro}
            onChange={(e) => setConvocatoriaFiltro(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-[#3F3F3F]"
          >
            <option value="">Convocatoria (Todas)</option>
            {oportunidades.map((op) => (
              <option key={op.id} value={op.id}>
                {op.codigo_vacante} · {op.titulo}
              </option>
            ))}
          </select>

          <select
            value={puestoFiltro}
            onChange={(e) => setPuestoFiltro(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-[#3F3F3F]"
          >
            <option value="">Puesto (Todos)</option>
            {filterOptions.puestos.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <select
            value={agenciaFiltro}
            onChange={(e) => setAgenciaFiltro(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-[#3F3F3F]"
          >
            <option value="">Agencia (Todas)</option>
            {filterOptions.agencias.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>

          <select
            value={estadoFiltro}
            onChange={(e) =>
              setEstadoFiltro(e.target.value as "" | EstadoExpediente)
            }
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-[#3F3F3F]"
          >
            <option value="">Estado (Todos)</option>
            {(
              Object.entries(ESTADO_EXPEDIENTE_LABELS) as [
                EstadoExpediente,
                string,
              ][]
            ).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>

          <select
            value={etapaFiltro}
            onChange={(e) =>
              setEtapaFiltro(e.target.value as "" | EtapaPostulacion)
            }
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-[#3F3F3F]"
          >
            <option value="">Etapa (Todas)</option>
            {(
              Object.entries(ETAPA_POSTULACION_LABELS) as [
                EtapaPostulacion,
                string,
              ][]
            ).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>

          <select
            value={prioridadFiltro}
            onChange={(e) => setPrioridadFiltro(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-[#3F3F3F]"
          >
            <option value="">Prioridad (Todas)</option>
            <option value="Vencida">Vencida</option>
            <option value="Atención">Atención</option>
            <option value="Histórico sin convocatoria">
              Histórico sin convocatoria
            </option>
            <option value="Normal">Normal</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSoloPendientes((v) => !v)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                soloPendientes
                  ? "bg-[#232D5C] text-white"
                  : "border border-slate-200 bg-white text-[#3F3F3F] hover:bg-slate-50"
              }`}
            >
              Mostrar todos los pendientes
            </button>

            <button
              type="button"
              onClick={clearFilters}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-[#3F3F3F] hover:bg-slate-50"
            >
              Limpiar filtros
            </button>
          </div>

          <button
            type="button"
            onClick={onIrSolicitudesPendientes}
            className="text-xs font-semibold text-[#232D5C] hover:underline"
          >
            Ver solicitudes pendientes de D&amp;A ({kpis.solicitudesPendientesDA}
            ) →
          </button>
        </div>
      </section>

      {/* Tabla operativa */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3.5">Colaborador / Agencia</th>
                <th className="px-4 py-3.5">Convocatoria / Puesto</th>
                <th className="px-4 py-3.5">Etapa y Estado</th>
                <th className="px-4 py-3.5">Evaluaciones obligatorias</th>
                <th className="px-4 py-3.5">Prioridad</th>
                <th className="px-5 py-3.5 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {filtered.length === 0 ? (
                <EmptyTableRow
                  colSpan={6}
                  title="Sin expedientes en control operativo"
                  description="No se encontraron expedientes o evaluaciones pendientes para los filtros seleccionados."
                />
              ) : (
                filtered.map(({ row, summary, prioridad }) => {
                  const estadoExp = (row.estado_expediente ??
                    "activa") as EstadoExpediente;
                  const avance = Math.max(
                    0,
                    Math.min(100, Math.round(Number(row.avance_pct ?? 0))),
                  );

                  return (
                    <tr
                      key={row.id}
                      className="transition-colors hover:bg-slate-50/70"
                    >
                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-[#232D5C]">
                          {row.colaborador?.nombres_apellidos ??
                            "Sin nombre vinculado"}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {getAgenciaNombre(row)} ·{" "}
                          <span className="font-mono font-semibold text-[#3F3F3F]">
                            {row.codigo_expediente ?? row.codigo_solicitud}
                          </span>
                        </p>
                      </td>

                      <td className="px-4 py-3.5">
                        <p className="text-xs font-semibold text-[#3F3F3F]">
                          {row.oportunidad?.codigo_vacante ??
                            "Histórico sin convocatoria"}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {getPuestoObjetivo(row)}
                        </p>
                      </td>

                      <td className="px-4 py-3.5">
                        <p className="text-xs font-semibold text-[#232D5C]">
                          {ETAPA_POSTULACION_LABELS[row.etapa_actual] ??
                            row.etapa_actual}{" "}
                          ·{" "}
                          <span className="text-[#3F3F3F]">
                            {ESTADO_EXPEDIENTE_LABELS[estadoExp] ?? estadoExp}
                          </span>
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          Avance: {avance}%
                        </p>
                      </td>

                      <td className="px-4 py-3.5">
                        <p className="text-xs font-semibold text-[#3F3F3F]">
                          {summary.completadas}/{summary.totalObligatorias}{" "}
                          completadas
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {summary.sinAsignar} sin asignar ·{" "}
                          {summary.pendientes} pendientes ·{" "}
                          <span
                            className={
                              summary.vencidas > 0
                                ? "font-semibold text-[#E81C23]"
                                : ""
                            }
                          >
                            {summary.vencidas} vencidas
                          </span>
                        </p>
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${
                            PRIORIDAD_BADGE[prioridad] ?? PRIORIDAD_BADGE.Normal
                          }`}
                        >
                          {prioridad}
                        </span>
                      </td>

                      <td className="px-5 py-3.5 text-right text-xs font-semibold whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onOpenFichaDA(row)}
                          className="text-[#232D5C] hover:underline"
                        >
                          Ficha D&amp;A →
                        </button>
                        <span className="mx-2 text-slate-300">·</span>
                        <button
                          type="button"
                          onClick={() => onOpenExpediente(row)}
                          className="text-[#3F3F3F] hover:text-[#232D5C] hover:underline"
                        >
                          Expediente →
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
