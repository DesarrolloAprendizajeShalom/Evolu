"use client";

import { SearchIcon } from "@/components/icons";
import { ESTADO_COMPLETITUD_LABELS, READINESS_LABELS } from "@/lib/nine-box/constants";
import type { EstadoCompletitudSnapshot, Readiness } from "@/lib/supabase/database.types";

export interface NineBoxFilterState {
  search: string;
  programaId: string;
  cicloId: string;
  agencia: string;
  evaluador: string;
  completitud: "" | EstadoCompletitudSnapshot;
  readiness: "" | Readiness;
  soloVigentes: boolean;
}

export function NineBoxFiltersBar({
  filters,
  programas,
  ciclos,
  agencias,
  evaluadores,
  onChange,
  onReset,
  totalMostrados,
  totalGeneral,
}: {
  filters: NineBoxFilterState;
  programas: Array<{ id: string; codigo: string; nombre: string }>;
  ciclos: Array<{ id: string; programa_id: string; codigo: string; nombre: string; estado: string }>;
  agencias: string[];
  evaluadores: string[];
  onChange: (patch: Partial<NineBoxFilterState>) => void;
  onReset: () => void;
  totalMostrados: number;
  totalGeneral: number;
}) {
  const ciclosVisibles = filters.programaId
    ? ciclos.filter((c) => c.programa_id === filters.programaId)
    : ciclos;

  const hasFilters = Boolean(
    filters.search ||
      filters.programaId ||
      filters.cicloId ||
      filters.agencia ||
      filters.evaluador ||
      filters.completitud ||
      filters.readiness ||
      !filters.soloVigentes,
  );

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative sm:col-span-2 lg:col-span-2">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={filters.search}
            onChange={(e) => onChange({ search: e.target.value })}
            placeholder="Buscar por nombre o DNI..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50/50 py-2 pr-3 pl-9 text-xs text-[#3F3F3F] outline-none focus:border-[#232D5C] focus:bg-white"
          />
        </div>

        <select
          value={filters.programaId}
          onChange={(e) => onChange({ programaId: e.target.value, cicloId: "" })}
          aria-label="Filtrar por programa"
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-[#3F3F3F] focus:border-[#232D5C] focus:outline-none"
        >
          <option value="">Programa (Todos)</option>
          {programas.map((p) => (
            <option key={p.id} value={p.id}>
              {p.codigo} · {p.nombre}
            </option>
          ))}
        </select>

        <select
          value={filters.cicloId}
          onChange={(e) => onChange({ cicloId: e.target.value })}
          aria-label="Filtrar por ciclo"
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-[#3F3F3F] focus:border-[#232D5C] focus:outline-none"
        >
          <option value="">Ciclo (Todos)</option>
          {ciclosVisibles.map((c) => (
            <option key={c.id} value={c.id}>
              {c.codigo} · {c.nombre} ({c.estado})
            </option>
          ))}
        </select>

        <select
          value={filters.agencia}
          onChange={(e) => onChange({ agencia: e.target.value })}
          aria-label="Filtrar por agencia o sede"
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-[#3F3F3F] focus:border-[#232D5C] focus:outline-none"
        >
          <option value="">Agencia / Sede (Todas)</option>
          {agencias.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>

        <select
          value={filters.evaluador}
          onChange={(e) => onChange({ evaluador: e.target.value })}
          aria-label="Filtrar por evaluador"
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-[#3F3F3F] focus:border-[#232D5C] focus:outline-none"
        >
          <option value="">Evaluador (Todos)</option>
          {evaluadores.map((ev) => (
            <option key={ev} value={ev}>
              {ev}
            </option>
          ))}
        </select>

        <select
          value={filters.completitud}
          onChange={(e) =>
            onChange({
              completitud: e.target.value as "" | EstadoCompletitudSnapshot,
            })
          }
          aria-label="Filtrar por estado de completitud"
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-[#3F3F3F] focus:border-[#232D5C] focus:outline-none"
        >
          <option value="">Completitud (Todas)</option>
          {(["completo", "incompleto", "sin_datos"] as const).map((k) => (
            <option key={k} value={k}>
              {ESTADO_COMPLETITUD_LABELS[k]}
            </option>
          ))}
        </select>

        <select
          value={filters.readiness}
          onChange={(e) =>
            onChange({ readiness: e.target.value as "" | Readiness })
          }
          aria-label="Filtrar por Readiness"
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-[#3F3F3F] focus:border-[#232D5C] focus:outline-none"
        >
          <option value="">Readiness (Todos)</option>
          {(["ready_now", "ready_soon", "ready_later", "not_ready"] as const).map(
            (r) => (
              <option key={r} value={r}>
                {READINESS_LABELS[r]}
              </option>
            ),
          )}
        </select>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-[#3F3F3F]/75">
        <div className="flex flex-wrap items-center gap-4">
          <span>
            Mostrando <strong className="text-[#232D5C]">{totalMostrados}</strong> de{" "}
            {totalGeneral} snapshot(s)
          </span>
          <label className="inline-flex items-center gap-1.5 text-xs text-[#3F3F3F]">
            <input
              type="checkbox"
              checked={filters.soloVigentes}
              onChange={(e) => onChange({ soloVigentes: e.target.checked })}
              className="h-3.5 w-3.5 rounded border-slate-300 text-[#232D5C]"
            />
            Solo vigentes
          </label>
        </div>
        {hasFilters ? (
          <button
            type="button"
            onClick={onReset}
            className="font-semibold text-[#232D5C] hover:underline"
          >
            Limpiar filtros
          </button>
        ) : null}
      </div>
    </section>
  );
}
