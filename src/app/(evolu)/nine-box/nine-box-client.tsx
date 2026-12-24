"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { SearchIcon, XIcon } from "@/components/icons";
import {
  BrechaBadge,
  EmptyTableRow,
  KpiCard,
  ReadinessBadge,
} from "@/components/ui/primitives";
import {
  CUADRANTES_NINE_BOX,
  CUADRANTES_POR_EJES,
} from "@/lib/nine-box/constants";
import type {
  NivelBrecha,
  Readiness,
  ResultadoTalentoConColaborador,
  RolUsuario,
} from "@/lib/supabase/database.types";
import type { AuditoriaCalibracionItem } from "@/lib/supabase/queries";
import {
  ajustarCalibracionAction,
  recalcularTodosResultadosAction,
  type NineBoxActionResult,
} from "./actions";

type RevisionStatus = "completo" | "por_revisar" | "sin_readiness";

const CELL_TONES_LEGACY: Record<string, string> = {
  indigo: "bg-indigo-50 border-indigo-200 text-indigo-900",
  emerald_soft: "bg-emerald-50/70 border-emerald-200 text-emerald-900",
  emerald: "bg-emerald-100/80 border-emerald-300 text-emerald-950",
  amber: "bg-amber-50 border-amber-200 text-amber-900",
  navy: "bg-blue-50 border-blue-200 text-[#232D5C]",
  emerald_light: "bg-emerald-50 border-emerald-200 text-emerald-900",
  crimson: "bg-rose-50 border-[#E81C23]/30 text-[#E81C23]",
  slate: "bg-slate-50 border-slate-200 text-[#3F3F3F]",
  blue: "bg-blue-50/60 border-blue-200 text-[#232D5C]",
};

const NINE_BOX_GRID: Array<Array<{ label: string; tone: string }>> = (
  ["alto", "medio", "bajo"] as const
).map((y) =>
  (["bajo", "medio", "alto"] as const).map((x) => {
    const def = CUADRANTES_POR_EJES[y][x];
    return {
      label: def.etiqueta,
      tone: CELL_TONES_LEGACY[def.color_token] ?? "bg-slate-50 border-slate-200 text-[#3F3F3F]",
    };
  }),
);

const ALL_CUADRANTES = CUADRANTES_NINE_BOX.map((c) => c.etiqueta);

function getRevisionStatus(row: ResultadoTalentoConColaborador): RevisionStatus {
  if (!row.cuadrante_nine_box) return "por_revisar";
  if (!row.readiness) return "sin_readiness";
  return "completo";
}

export function NineBoxClient({
  initialRows,
  auditoria,
  rol,
}: {
  initialRows: ResultadoTalentoConColaborador[];
  auditoria: AuditoriaCalibracionItem[];
  rol: RolUsuario;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [search, setSearch] = useState("");
  const [estadoFiltro, setEstadoFiltro] = useState<"" | RevisionStatus>("");
  const [cuadranteFiltro, setCuadranteFiltro] = useState("");
  const [selected, setSelected] =
    useState<ResultadoTalentoConColaborador | null>(null);
  const [feedback, setFeedback] = useState<NineBoxActionResult | null>(null);

  // Estado formulario calibración manual (solo admin)
  const [editCuadrante, setEditCuadrante] = useState("");
  const [editReadiness, setEditReadiness] = useState<Readiness>("ready_soon");
  const [editBrecha, setEditBrecha] = useState<NivelBrecha>("moderada");
  const [editJustificacion, setEditJustificacion] = useState("");

  const isAdmin = rol === "admin";

  const openFicha = (row: ResultadoTalentoConColaborador) => {
    setSelected(row);
    setEditCuadrante(row.cuadrante_nine_box ?? "Colaborador Clave");
    setEditReadiness((row.readiness ?? "ready_soon") as Readiness);
    setEditBrecha((row.brecha ?? "moderada") as NivelBrecha);
    setEditJustificacion(row.justificacion_ajuste ?? "");
  };

  const metrics = useMemo(() => {
    const procesosEnMatriz = initialRows.length;
    const conNineBox = initialRows.filter((r) => Boolean(r.cuadrante_nine_box)).length;
    const porRevisar = initialRows.filter(
      (r) =>
        !r.cuadrante_nine_box ||
        r.potencial_pct === null ||
        r.desempeno_pct === null,
    ).length;
    const sinReadiness = initialRows.filter((r) => !r.readiness).length;

    return { procesosEnMatriz, conNineBox, porRevisar, sinReadiness };
  }, [initialRows]);

  const countsByCuadrante = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of initialRows) {
      if (r.cuadrante_nine_box) {
        map.set(
          r.cuadrante_nine_box,
          (map.get(r.cuadrante_nine_box) ?? 0) + 1,
        );
      }
    }
    return map;
  }, [initialRows]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return initialRows.filter((row) => {
      const nombre = row.colaborador?.nombres_apellidos?.toLowerCase() ?? "";
      const agencia = row.colaborador?.agencia_sede?.toLowerCase() ?? "";
      const destino = row.puesto_objetivo.toLowerCase();

      if (
        query &&
        !nombre.includes(query) &&
        !agencia.includes(query) &&
        !destino.includes(query)
      ) {
        return false;
      }

      if (estadoFiltro && getRevisionStatus(row) !== estadoFiltro) {
        return false;
      }

      if (cuadranteFiltro && row.cuadrante_nine_box !== cuadranteFiltro) {
        return false;
      }

      return true;
    });
  }, [initialRows, search, estadoFiltro, cuadranteFiltro]);

  const handleRecalcular = () => {
    startTransition(async () => {
      const res = await recalcularTodosResultadosAction();
      setFeedback(res);
      router.refresh();
    });
  };

  const handleSaveCalibracion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    startTransition(async () => {
      const res = await ajustarCalibracionAction({
        resultadoId: selected.id,
        cuadranteNineBox: editCuadrante,
        readiness: editReadiness,
        brecha: editBrecha,
        justificacion: editJustificacion,
      });
      setFeedback(res);
      if (res.ok) {
        setSelected(null);
        router.refresh();
      }
    });
  };

  const selectedAuditoria = useMemo(() => {
    if (!selected) return [];
    return auditoria.filter((a) => a.resultado_id === selected.id);
  }, [selected, auditoria]);

  return (
    <div className="space-y-6">
      {feedback?.message || feedback?.error ? (
        <div
          role={feedback.error ? "alert" : "status"}
          className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-medium ${
            feedback.error
              ? "border-[#E81C23]/50 bg-[#E81C23]/15 text-[#3F3F3F]"
              : "border-emerald-200 bg-emerald-50/80 text-emerald-900"
          }`}
        >
          <span>{feedback.error ?? feedback.message}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Cerrar notificación"
            className="rounded p-0.5 opacity-70 hover:opacity-100"
          >
            <XIcon className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      {/* Calidad de información para calibración */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#232D5C]">
              Calidad de información para calibración
            </h2>
            <p className="text-xs text-slate-500">
              Control de completitud y consolidación automática antes del comité
              Nine Box (respeta ajustes manuales auditados).
            </p>
          </div>
          <button
            type="button"
            disabled={isPending}
            onClick={handleRecalcular}
            className="shrink-0 rounded-lg bg-[#232D5C] px-4 py-2 text-xs font-semibold text-white shadow-2xs transition hover:bg-[#1b2349] disabled:opacity-60"
          >
            {isPending ? "Recalculando..." : "Recalcular consolidación"}
          </button>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard
            label="Procesos en matriz"
            value={metrics.procesosEnMatriz}
            tone="blue"
          />
          <KpiCard
            label="Con Nine Box"
            value={metrics.conNineBox}
            tone="emerald"
          />
          <KpiCard
            label="Por revisar"
            value={metrics.porRevisar}
            tone="amber"
          />
          <KpiCard
            label="Sin readiness"
            value={metrics.sinReadiness}
            tone="rose"
          />
        </div>
      </section>

      {/* Matriz visual 3x3 */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-[#232D5C]">
              Matriz Nine Box 3×3 (Potencial vs Desempeño)
            </h2>
            <p className="text-xs text-slate-500">
              Haz clic en cualquier cuadrante para filtrar la tabla inferior.
            </p>
          </div>
          {cuadranteFiltro ? (
            <button
              type="button"
              onClick={() => setCuadranteFiltro("")}
              className="text-xs font-semibold text-[#232D5C] hover:underline"
            >
              Limpiar filtro: {cuadranteFiltro}
            </button>
          ) : null}
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2.5">
          {NINE_BOX_GRID.flat().map((cell) => {
            const count = countsByCuadrante.get(cell.label) ?? 0;
            const active = cuadranteFiltro === cell.label;
            return (
              <button
                key={cell.label}
                type="button"
                onClick={() =>
                  setCuadranteFiltro(active ? "" : cell.label)
                }
                className={`rounded-xl border p-3.5 text-left transition ${cell.tone} ${
                  active ? "ring-2 ring-[#232D5C]" : "hover:opacity-90"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold">{cell.label}</span>
                  <span className="rounded-full bg-white/80 px-2 py-0.5 font-mono text-xs font-bold">
                    {count}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Filtros + tabla */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-sm">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar colaborador, agencia o puesto..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50/50 py-2 pr-3 pl-9 text-sm text-[#3F3F3F] outline-none focus:border-[#232D5C] focus:bg-white"
            />
          </div>

          <select
            value={estadoFiltro}
            onChange={(e) =>
              setEstadoFiltro(e.target.value as "" | RevisionStatus)
            }
            aria-label="Filtrar por estado de revisión"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#3F3F3F] outline-none focus:border-[#232D5C]"
          >
            <option value="">Estado de revisión (Todos)</option>
            <option value="completo">Listo para comité</option>
            <option value="por_revisar">Por revisar</option>
            <option value="sin_readiness">Sin readiness</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3.5">Colaborador</th>
                <th className="px-4 py-3.5">Puesto objetivo</th>
                <th className="px-4 py-3.5">Pot / Des / Riesgo</th>
                <th className="px-4 py-3.5">Cuadrante</th>
                <th className="px-4 py-3.5">Readiness</th>
                <th className="px-4 py-3.5">Brecha</th>
                <th className="px-4 py-3.5 text-right">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {filtered.length === 0 ? (
                <EmptyTableRow
                  colSpan={7}
                  title="No hay procesos disponibles en la matriz Nine Box"
                  description="Al completar evaluaciones D&A y pulsar 'Recalcular consolidación', los colaboradores aparecerán aquí."
                />
              ) : (
                filtered.map((row) => (
                  <tr
                    key={row.id}
                    className="transition-colors hover:bg-slate-50/70"
                  >
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-[#3F3F3F]">
                        {row.colaborador?.nombres_apellidos ?? "Colaborador"}
                      </p>
                      <p className="text-xs text-slate-500">
                        {row.colaborador?.agencia_sede ?? "Sin agencia"}
                        {row.ajustado_manual ? " · Ajustado" : ""}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[#3F3F3F]/85">
                      {row.puesto_objetivo}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-[#3F3F3F]">
                      {row.potencial_pct ?? "—"}% / {row.desempeno_pct ?? "—"}%{" "}
                      <span className="text-amber-700">
                        ({row.riesgo_barreras_pct ?? "—"}%)
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-xs font-semibold text-[#232D5C]">
                      {row.cuadrante_nine_box ?? "Sin asignar"}
                    </td>
                    <td className="px-4 py-3.5">
                      <ReadinessBadge value={row.readiness} />
                    </td>
                    <td className="px-4 py-3.5">
                      <BrechaBadge value={row.brecha} />
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => openFicha(row)}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#232D5C] transition hover:border-[#232D5C]/30 hover:bg-[#232D5C]/5"
                      >
                        Ver ficha
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Modal de Ficha de Calibración + Ajuste Manual Auditado */}
      {selected ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          onKeyDown={(e) => {
            if (e.key === "Escape") setSelected(null);
          }}
        >
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#E81C23]/80">
                  Ficha de calibración Nine Box
                </p>
                <h3 className="mt-1 text-lg font-bold text-[#232D5C]">
                  {selected.colaborador?.nombres_apellidos ?? "Colaborador"}
                </h3>
                <p className="text-xs text-slate-500">
                  {selected.colaborador?.puesto_actual ?? "Sin puesto"} ·{" "}
                  {selected.colaborador?.agencia_sede ?? "Sin sede"} →{" "}
                  <strong>{selected.puesto_objetivo}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="Cerrar ficha"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>

            <dl className="mt-4 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
              <div className="rounded-lg bg-slate-50 p-3">
                <dt className="text-slate-500">Potencial</dt>
                <dd className="mt-1 text-base font-bold text-[#232D5C]">
                  {selected.potencial_pct ?? "—"}%
                </dd>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <dt className="text-slate-500">Desempeño</dt>
                <dd className="mt-1 text-base font-bold text-[#232D5C]">
                  {selected.desempeno_pct ?? "—"}%
                </dd>
              </div>
              <div className="rounded-lg bg-amber-50 p-3">
                <dt className="text-amber-800">Riesgo Barreras</dt>
                <dd className="mt-1 text-base font-bold text-amber-950">
                  {selected.riesgo_barreras_pct ?? "—"}%
                </dd>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <dt className="text-slate-500">Cálculo auto</dt>
                <dd className="mt-1 font-semibold text-[#3F3F3F]">
                  {selected.cuadrante_auto ?? selected.cuadrante_nine_box ?? "—"}
                </dd>
              </div>
            </dl>

            {/* Ajuste manual por comité (solo admin) */}
            {isAdmin ? (
              <form
                onSubmit={handleSaveCalibracion}
                className="mt-5 space-y-3 rounded-xl border border-[#232D5C]/20 bg-[#232D5C]/4 p-4"
              >
                <p className="text-xs font-bold text-[#232D5C]">
                  Ajuste manual del comité (auditado)
                </p>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#3F3F3F]">
                      Cuadrante Nine Box
                    </label>
                    <select
                      value={editCuadrante}
                      onChange={(e) => setEditCuadrante(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    >
                      {ALL_CUADRANTES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-[#3F3F3F]">
                      Readiness
                    </label>
                    <select
                      value={editReadiness}
                      onChange={(e) =>
                        setEditReadiness(e.target.value as Readiness)
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    >
                      <option value="ready_now">Ready Now</option>
                      <option value="ready_soon">Ready Soon</option>
                      <option value="ready_later">Ready Later</option>
                      <option value="not_ready">Not Ready</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-[#3F3F3F]">
                      Brecha
                    </label>
                    <select
                      value={editBrecha}
                      onChange={(e) =>
                        setEditBrecha(e.target.value as NivelBrecha)
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    >
                      <option value="sin_brecha">Sin brecha</option>
                      <option value="moderada">Moderada</option>
                      <option value="critica">Crítica</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#3F3F3F]">
                    Justificación obligatoria del ajuste *
                  </label>
                  <textarea
                    required
                    minLength={10}
                    rows={2}
                    value={editJustificacion}
                    onChange={(e) => setEditJustificacion(e.target.value)}
                    placeholder="Indica el sustento del comité de calibración..."
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setSelected(null)}
                    className="rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-[#3F3F3F]"
                  >
                    Cerrar
                  </button>
                  <button
                    type="submit"
                    disabled={isPending}
                    className="rounded-lg bg-[#232D5C] px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
                  >
                    {isPending ? "Guardando..." : "Guardar ajuste auditado"}
                  </button>
                </div>
              </form>
            ) : selected.ajustado_manual ? (
              <div className="mt-4 rounded-xl border border-[#232D5C]/20 bg-[#232D5C]/5 p-3.5 text-xs">
                <p className="font-semibold text-[#232D5C]">
                  Calibración ajustada manualmente por Administrador
                </p>
                <p className="mt-1 text-[#3F3F3F]/85">
                  {selected.justificacion_ajuste}
                </p>
              </div>
            ) : null}

            {/* Trazabilidad de auditoría */}
            <div className="mt-5 space-y-2 border-t border-slate-100 pt-4">
              <h4 className="text-xs font-bold uppercase tracking-wide text-[#232D5C]">
                Historial de cambios de calibración ({selectedAuditoria.length})
              </h4>
              {selectedAuditoria.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Sin ajustes manuales registrados.
                </p>
              ) : (
                <ul className="space-y-2">
                  {selectedAuditoria.map((log) => (
                    <li
                      key={log.id}
                      className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs"
                    >
                      <p className="font-semibold text-[#3F3F3F]">
                        {log.usuario?.nombre_completo ?? "Administrador"} ·{" "}
                        <span className="font-normal text-slate-500">
                          {new Date(log.created_at).toLocaleString("es-PE")}
                        </span>
                      </p>
                      <p className="mt-1 text-[#3F3F3F]/85">
                        {log.justificacion}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
