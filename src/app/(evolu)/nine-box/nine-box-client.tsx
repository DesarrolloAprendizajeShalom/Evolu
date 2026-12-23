"use client";

import { useMemo, useState } from "react";
import { SearchIcon, XIcon } from "@/components/icons";
import {
  BrechaBadge,
  EmptyTableRow,
  KpiCard,
  ReadinessBadge,
} from "@/components/ui/primitives";
import type { ResultadoTalentoConColaborador } from "@/lib/supabase/database.types";

type RevisionStatus = "completo" | "por_revisar" | "sin_readiness";

function getRevisionStatus(row: ResultadoTalentoConColaborador): RevisionStatus {
  if (!row.cuadrante_nine_box) return "por_revisar";
  if (!row.readiness) return "sin_readiness";
  return "completo";
}

export function NineBoxClient({
  initialRows,
}: {
  initialRows: ResultadoTalentoConColaborador[];
}) {
  const [search, setSearch] = useState("");
  const [estadoFiltro, setEstadoFiltro] = useState<"" | RevisionStatus>("");
  const [selected, setSelected] =
    useState<ResultadoTalentoConColaborador | null>(null);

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

      return true;
    });
  }, [initialRows, search, estadoFiltro]);

  return (
    <div className="space-y-6">
      {/* Tarjeta de Calidad de información para calibración */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#232D5C]">
              Calidad de información para calibración
            </h2>
            <p className="text-xs text-slate-500">
              Control de completitud antes de sesiones de comité Nine Box.
            </p>
          </div>
          <span className="inline-flex w-fit items-center rounded-full bg-[#232D5C]/8 px-2.5 py-1 text-xs font-medium text-[#232D5C]">
            Fuente: resultados_talento
          </span>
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
                <th className="px-4 py-3.5">Cuadrante Nine Box</th>
                <th className="px-4 py-3.5">Readiness</th>
                <th className="px-4 py-3.5">Estado de revisión</th>
                <th className="px-4 py-3.5 text-right">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {filtered.length === 0 ? (
                <EmptyTableRow
                  colSpan={6}
                  title="No hay procesos disponibles en la matriz Nine Box"
                  description="Los colaboradores evaluados en public.resultados_talento aparecerán aquí listos para calibración y revisión de ficha."
                />
              ) : (
                filtered.map((row) => {
                  const status = getRevisionStatus(row);
                  return (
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
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-[#3F3F3F]/80">
                        {row.puesto_objetivo}
                      </td>
                      <td className="px-4 py-3.5 font-medium text-[#232D5C]">
                        {row.cuadrante_nine_box ?? "Sin asignar"}
                      </td>
                      <td className="px-4 py-3.5">
                        <ReadinessBadge value={row.readiness} />
                      </td>
                      <td className="px-4 py-3.5">
                        {status === "completo" ? (
                          <span className="inline-flex rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200">
                            Listo para comité
                          </span>
                        ) : status === "sin_readiness" ? (
                          <span className="inline-flex rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-medium text-rose-700 ring-1 ring-inset ring-rose-200">
                            Sin readiness
                          </span>
                        ) : (
                          <span className="inline-flex rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700 ring-1 ring-inset ring-amber-200">
                            Por revisar
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => setSelected(row)}
                          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#232D5C] transition hover:border-[#232D5C]/30 hover:bg-[#232D5C]/5"
                        >
                          Ver ficha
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

      {/* Modal de Ficha de Calibración */}
      {selected ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#E81C23]/80">
                  Ficha de calibración Nine Box
                </p>
                <h3 className="mt-1 text-lg font-bold text-[#232D5C]">
                  {selected.colaborador?.nombres_apellidos ?? "Colaborador"}
                </h3>
                <p className="text-xs text-slate-500">
                  {selected.colaborador?.puesto_actual ?? "Sin puesto"} ·{" "}
                  {selected.colaborador?.agencia_sede ?? "Sin sede"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="Cerrar ficha"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>

            <dl className="mt-5 grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-lg bg-slate-50 p-3">
                <dt className="text-xs text-slate-500">Puesto objetivo</dt>
                <dd className="mt-1 font-semibold text-[#3F3F3F]">
                  {selected.puesto_objetivo}
                </dd>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <dt className="text-xs text-slate-500">Cuadrante Nine Box</dt>
                <dd className="mt-1 font-semibold text-[#3F3F3F]">
                  {selected.cuadrante_nine_box ?? "Por calibrar"}
                </dd>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <dt className="text-xs text-slate-500">Potencial</dt>
                <dd className="mt-1 font-semibold text-[#3F3F3F]">
                  {selected.potencial_pct !== null
                    ? `${selected.potencial_pct}%`
                    : "—"}
                </dd>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <dt className="text-xs text-slate-500">Desempeño</dt>
                <dd className="mt-1 font-semibold text-[#3F3F3F]">
                  {selected.desempeno_pct !== null
                    ? `${selected.desempeno_pct}%`
                    : "—"}
                </dd>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <dt className="text-xs text-slate-500">Readiness</dt>
                <dd className="mt-1">
                  <ReadinessBadge value={selected.readiness} />
                </dd>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <dt className="text-xs text-slate-500">Brecha</dt>
                <dd className="mt-1">
                  <BrechaBadge value={selected.brecha} />
                </dd>
              </div>
            </dl>

            {selected.ajustado_manual ? (
              <div className="mt-4 rounded-xl border border-[#232D5C]/20 bg-[#232D5C]/5 p-3.5 text-xs">
                <p className="font-semibold text-[#232D5C]">
                  Calibración ajustada manualmente por Administrador
                </p>
                <p className="mt-1 text-[#3F3F3F]/85">
                  {selected.justificacion_ajuste}
                </p>
              </div>
            ) : null}

            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="rounded-lg bg-[#232D5C] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1b2349]"
              >
                Cerrar ficha
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
