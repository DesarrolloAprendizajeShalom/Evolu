"use client";

import { useState } from "react";
import {
  CUADRANTES_NINE_BOX,
  CUADRANTES_POR_EJES,
  READINESS_LABELS,
} from "@/lib/nine-box/constants";
import type {
  CodigoCuadranteNineBox,
  CuadranteNineBoxDef,
} from "@/lib/nine-box/types";
import type { NineBoxSnapshotConDetalle } from "@/lib/supabase/queries";

const CELL_TONES: Record<string, string> = {
  indigo: "border-indigo-200 bg-indigo-50/55",
  emerald_soft: "border-emerald-200 bg-emerald-50/55",
  emerald: "border-emerald-300 bg-emerald-100/60",
  amber: "border-amber-200 bg-amber-50/55",
  navy: "border-[#232D5C]/25 bg-[#232D5C]/[0.05]",
  emerald_light: "border-emerald-200 bg-emerald-50/40",
  crimson: "border-[#E81C23]/25 bg-[#E81C23]/[0.05]",
  slate: "border-slate-200 bg-slate-50/80",
  blue: "border-sky-200 bg-sky-50/50",
};

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function resolveCuadranteDef(
  raw: string | null | undefined,
): CuadranteNineBoxDef | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  const byCode = CUADRANTES_NINE_BOX.find((c) => c.codigo === trimmed);
  if (byCode) return byCode;
  const lower = trimmed.toLowerCase();
  return (
    CUADRANTES_NINE_BOX.find((c) => c.etiqueta.toLowerCase() === lower) ?? null
  );
}

const EJE_Y_ROWS: Array<{
  nivel: "alto" | "medio" | "bajo";
  label: string;
}> = [
  { nivel: "alto", label: "Potencial Alto" },
  { nivel: "medio", label: "Potencial Medio" },
  { nivel: "bajo", label: "Potencial Bajo" },
];

const EJE_X_COLS: Array<{
  nivel: "bajo" | "medio" | "alto";
  label: string;
}> = [
  { nivel: "bajo", label: "Desempeño Bajo" },
  { nivel: "medio", label: "Desempeño Medio" },
  { nivel: "alto", label: "Desempeño Alto" },
];

export function NineBoxGrid3x3({
  snapshots,
  onSelectColaborador,
}: {
  snapshots: NineBoxSnapshotConDetalle[];
  onSelectColaborador: (colaboradorId: string) => void;
}) {
  const [expandedCells, setExpandedCells] = useState<Set<CodigoCuadranteNineBox>>(
    () => new Set(),
  );

  // Agrupación determinística por código canónico de cuadrante (sin Math.random)
  const porCuadrante = new Map<CodigoCuadranteNineBox, NineBoxSnapshotConDetalle[]>();
  for (const c of CUADRANTES_NINE_BOX) {
    porCuadrante.set(c.codigo, []);
  }
  for (const s of snapshots) {
    const def = resolveCuadranteDef(s.cuadrante_ajustado ?? s.cuadrante_calculado);
    if (!def) continue;
    const list = porCuadrante.get(def.codigo) ?? [];
    list.push(s);
    porCuadrante.set(def.codigo, list);
  }
  // Orden determinístico alfabético por nombre + id dentro de cada celda
  for (const list of porCuadrante.values()) {
    list.sort((a, b) => {
      const na = a.colaborador?.nombres_apellidos ?? "";
      const nb = b.colaborador?.nombres_apellidos ?? "";
      const cmp = na.localeCompare(nb, "es");
      return cmp !== 0 ? cmp : a.id.localeCompare(b.id);
    });
  }

  const toggleExpand = (codigo: CodigoCuadranteNineBox) => {
    setExpandedCells((prev) => {
      const next = new Set(prev);
      if (next.has(codigo)) next.delete(codigo);
      else next.add(codigo);
      return next;
    });
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-[#232D5C]">
            Matriz Nine Box 3×3
          </h2>
          <p className="text-xs text-[#3F3F3F]/75">
            Eje Y: Potencial (Alto → Bajo) · Eje X: Desempeño (Bajo → Alto). Selecciona un participante para abrir su Ficha de Talento.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#3F3F3F]/75">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-[#232D5C]" /> Ajustado
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-[#E81C23]" /> Alerta crítica
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-amber-600" /> Riesgo EVA-002
          </span>
        </div>
      </div>

      <div className="overflow-x-auto">
        <div className="min-w-[680px]">
          <div className="grid grid-cols-[110px_1fr_1fr_1fr] gap-2">
            {EJE_Y_ROWS.map((row) => (
              <div key={row.nivel} className="contents">
                {/* Etiqueta Eje Y */}
                <div className="flex items-center justify-center rounded-lg border border-slate-100 bg-slate-50 px-2 py-3 text-center text-[11px] font-semibold uppercase tracking-wide text-[#232D5C]/80">
                  {row.label}
                </div>

                {/* 3 Celdas X */}
                {EJE_X_COLS.map((col) => {
                  const def = CUADRANTES_POR_EJES[row.nivel][col.nivel];
                  const items = porCuadrante.get(def.codigo) ?? [];
                  const expanded = expandedCells.has(def.codigo);
                  const maxVisible = 3;
                  const visibles = expanded ? items : items.slice(0, maxVisible);
                  const ocultos = Math.max(0, items.length - visibles.length);

                  return (
                    <div
                      key={def.codigo}
                      className={`flex min-h-[146px] flex-col rounded-xl border p-2.5 ${CELL_TONES[def.color_token] ?? "border-slate-200 bg-slate-50"}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-xs font-bold text-[#232D5C]">
                            {def.etiqueta}
                          </p>
                          <p className="mt-0.5 line-clamp-1 text-[10px] text-[#3F3F3F]/65">
                            {def.descripcion_corta}
                          </p>
                        </div>
                        <span className="shrink-0 rounded-full bg-white px-2 py-0.5 font-mono text-[11px] font-bold text-[#232D5C] ring-1 ring-slate-200">
                          {items.length}
                        </span>
                      </div>

                      <div className="mt-2.5 flex flex-1 flex-wrap content-start gap-1.5">
                        {items.length === 0 ? (
                          <span className="text-[11px] italic text-[#3F3F3F]/45">
                            Sin participantes
                          </span>
                        ) : (
                          <>
                            {visibles.map((snap) => {
                              const nombre =
                                snap.colaborador?.nombres_apellidos ??
                                "Colaborador";
                              const esAjustado = Boolean(
                                snap.cuadrante_ajustado ||
                                  snap.readiness_ajustado,
                              );
                              const riesgoAlto =
                                snap.riesgo_barreras_pct !== null &&
                                snap.riesgo_barreras_pct >= 60;
                              const readinessActual =
                                snap.readiness_ajustado ??
                                snap.readiness_calculado;
                              const tooltip = [
                                nombre,
                                `Agencia: ${snap.agencia_snapshot ?? snap.colaborador?.agencia_sede ?? "—"}`,
                                `Potencial: ${snap.potencial_pct ?? "—"}% | Desempeño: ${snap.desempeno_pct ?? "—"}%`,
                                `Riesgo EVA-002: ${snap.riesgo_barreras_pct ?? "—"}%`,
                                `Readiness: ${readinessActual ? READINESS_LABELS[readinessActual] : "Pendiente"}`,
                                esAjustado ? "Ajustado manualmente" : null,
                                snap.tiene_alerta_critica
                                  ? "Con alerta crítica"
                                  : null,
                              ]
                                .filter(Boolean)
                                .join("\n");

                              return (
                                <button
                                  key={snap.id}
                                  type="button"
                                  title={tooltip}
                                  onClick={() =>
                                    onSelectColaborador(snap.colaborador_id)
                                  }
                                  className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-[#3F3F3F] shadow-2xs transition hover:border-[#232D5C] hover:bg-[#232D5C]/5"
                                >
                                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#232D5C] text-[9px] font-bold text-white">
                                    {getInitials(nombre)}
                                  </span>
                                  <span className="max-w-[110px] truncate">
                                    {nombre}
                                  </span>
                                  {esAjustado ? (
                                    <span className="rounded bg-[#232D5C]/10 px-1 text-[9px] font-semibold text-[#232D5C]">
                                      Aj.
                                    </span>
                                  ) : null}
                                  {snap.tiene_alerta_critica ? (
                                    <span
                                      className="h-2 w-2 shrink-0 rounded-full bg-[#E81C23]"
                                      aria-label="Alerta crítica"
                                    />
                                  ) : null}
                                  {riesgoAlto ? (
                                    <span
                                      className="h-2 w-2 shrink-0 rounded-full bg-amber-600"
                                      aria-label="Riesgo EVA-002 elevado"
                                    />
                                  ) : null}
                                </button>
                              );
                            })}

                            {ocultos > 0 ? (
                              <button
                                type="button"
                                onClick={() => toggleExpand(def.codigo)}
                                className="inline-flex items-center rounded-full border border-[#232D5C]/30 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#232D5C] hover:bg-[#232D5C]/10"
                              >
                                +{ocultos} más
                              </button>
                            ) : expanded && items.length > maxVisible ? (
                              <button
                                type="button"
                                onClick={() => toggleExpand(def.codigo)}
                                className="inline-flex items-center rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-[#3F3F3F] hover:bg-slate-50"
                              >
                                Contraer
                              </button>
                            ) : null}
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}

            {/* Fila de etiquetas Eje X */}
            <div />
            {EJE_X_COLS.map((col) => (
              <div
                key={`x-${col.nivel}`}
                className="rounded-lg border border-slate-100 bg-slate-50 px-2 py-2 text-center text-[11px] font-semibold uppercase tracking-wide text-[#232D5C]/80"
              >
                {col.label}
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
