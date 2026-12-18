"use client";

import { useMemo, useState } from "react";
import { SearchIcon } from "@/components/icons";
import {
  BrechaBadge,
  EmptyTableRow,
  ReadinessBadge,
} from "@/components/ui/primitives";
import type {
  NivelBrecha,
  Readiness,
  ResultadoTalentoConColaborador,
} from "@/lib/supabase/database.types";

const NINE_BOX_OPTIONS = [
  "Alto Potencial / Alto Desempeño",
  "Alto Potencial / Desempeño Medio",
  "Potencial Medio / Alto Desempeño",
  "Potencial Medio / Desempeño Medio",
  "En Desarrollo",
];

export function TalentoClient({
  initialRows,
}: {
  initialRows: ResultadoTalentoConColaborador[];
}) {
  const [search, setSearch] = useState("");
  const [puestoObjetivo, setPuestoObjetivo] = useState("");
  const [nineBox, setNineBox] = useState("");
  const [readiness, setReadiness] = useState<"" | Readiness>("");
  const [brecha, setBrecha] = useState<"" | NivelBrecha>("");

  const puestosObjetivo = useMemo(() => {
    const set = new Set<string>();
    initialRows.forEach((row) => {
      if (row.puesto_objetivo) set.add(row.puesto_objetivo);
    });
    return Array.from(set).sort();
  }, [initialRows]);

  const nineBoxValues = useMemo(() => {
    const set = new Set<string>(NINE_BOX_OPTIONS);
    initialRows.forEach((row) => {
      if (row.cuadrante_nine_box) set.add(row.cuadrante_nine_box);
    });
    return Array.from(set);
  }, [initialRows]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return initialRows.filter((row) => {
      const nombre = row.colaborador?.nombres_apellidos?.toLowerCase() ?? "";
      const agencia = row.colaborador?.agencia_sede?.toLowerCase() ?? "";
      const puestoActual = row.colaborador?.puesto_actual?.toLowerCase() ?? "";
      const destino = row.puesto_objetivo.toLowerCase();

      if (
        query &&
        !nombre.includes(query) &&
        !agencia.includes(query) &&
        !puestoActual.includes(query) &&
        !destino.includes(query)
      ) {
        return false;
      }
      if (puestoObjetivo && row.puesto_objetivo !== puestoObjetivo) {
        return false;
      }
      if (nineBox && row.cuadrante_nine_box !== nineBox) {
        return false;
      }
      if (readiness && row.readiness !== readiness) {
        return false;
      }
      if (brecha && row.brecha !== brecha) {
        return false;
      }
      return true;
    });
  }, [initialRows, search, puestoObjetivo, nineBox, readiness, brecha]);

  const hasFilters = Boolean(
    search || puestoObjetivo || nineBox || readiness || brecha,
  );

  const resetFilters = () => {
    setSearch("");
    setPuestoObjetivo("");
    setNineBox("");
    setReadiness("");
    setBrecha("");
  };

  return (
    <div className="space-y-4">
      {/* Barra de filtros */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-1">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar colaborador o agencia..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50/50 py-2 pr-3 pl-9 text-sm text-[#3F3F3F] outline-none transition focus:border-[#232D5C] focus:bg-white"
            />
          </div>

          <select
            value={puestoObjetivo}
            onChange={(e) => setPuestoObjetivo(e.target.value)}
            aria-label="Filtrar por puesto objetivo"
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#3F3F3F] outline-none focus:border-[#232D5C]"
          >
            <option value="">Puesto objetivo (Todos)</option>
            {puestosObjetivo.map((puesto) => (
              <option key={puesto} value={puesto}>
                {puesto}
              </option>
            ))}
          </select>

          <select
            value={nineBox}
            onChange={(e) => setNineBox(e.target.value)}
            aria-label="Filtrar por cuadrante Nine Box"
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#3F3F3F] outline-none focus:border-[#232D5C]"
          >
            <option value="">Nine Box (Todos)</option>
            {nineBoxValues.map((box) => (
              <option key={box} value={box}>
                {box}
              </option>
            ))}
          </select>

          <select
            value={readiness}
            onChange={(e) => setReadiness(e.target.value as "" | Readiness)}
            aria-label="Filtrar por Readiness"
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#3F3F3F] outline-none focus:border-[#232D5C]"
          >
            <option value="">Readiness (Todos)</option>
            <option value="ready_now">Ready Now</option>
            <option value="ready_soon">Ready Soon</option>
            <option value="ready_later">Ready Later</option>
            <option value="not_ready">Not Ready</option>
          </select>

          <select
            value={brecha}
            onChange={(e) => setBrecha(e.target.value as "" | NivelBrecha)}
            aria-label="Filtrar por Brecha"
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#3F3F3F] outline-none focus:border-[#232D5C]"
          >
            <option value="">Brecha (Todas)</option>
            <option value="sin_brecha">Sin brecha</option>
            <option value="moderada">Moderada</option>
            <option value="critica">Crítica</option>
          </select>
        </div>

        <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
          <span>
            Mostrando <strong className="text-slate-800">{filtered.length}</strong>{" "}
            de {initialRows.length} registros en{" "}
            <code className="font-mono">resultados_talento</code>
          </span>
          {hasFilters ? (
            <button
              type="button"
              onClick={resetFilters}
              className="font-medium text-[#232D5C] hover:text-[#1b2349]"
            >
              Limpiar filtros
            </button>
          ) : null}
        </div>
      </section>

      {/* Tabla principal */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3.5">Colaborador</th>
                <th className="px-4 py-3.5">Puesto actual</th>
                <th className="px-4 py-3.5">Puesto objetivo</th>
                <th className="px-4 py-3.5 text-right">Potencial (%)</th>
                <th className="px-4 py-3.5 text-right">Desempeño (%)</th>
                <th className="px-4 py-3.5">Nine Box</th>
                <th className="px-4 py-3.5">Readiness</th>
                <th className="px-4 py-3.5">Brecha</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {filtered.length === 0 ? (
                <EmptyTableRow
                  colSpan={8}
                  title={
                    initialRows.length === 0
                      ? "Sin resultados de talento registrados todavía"
                      : "Ningún colaborador coincide con los filtros"
                  }
                  description={
                    initialRows.length === 0
                      ? "Cuando ejecutes supabase/schema.sql y cargues resultados en public.resultados_talento, aparecerán automáticamente en esta vista."
                      : "Ajusta o limpia los filtros de búsqueda para ver otros resultados."
                  }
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
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-[#3F3F3F]/80">
                      {row.colaborador?.puesto_actual ?? "—"}
                    </td>
                    <td className="px-4 py-3.5 font-medium text-[#232D5C]">
                      {row.puesto_objetivo}
                    </td>
                    <td className="px-4 py-3.5 text-right font-semibold text-[#3F3F3F]">
                      {row.potencial_pct !== null
                        ? `${Number(row.potencial_pct).toFixed(0)}%`
                        : "—"}
                    </td>
                    <td className="px-4 py-3.5 text-right font-semibold text-[#3F3F3F]">
                      {row.desempeno_pct !== null
                        ? `${Number(row.desempeno_pct).toFixed(0)}%`
                        : "—"}
                    </td>
                    <td className="px-4 py-3.5 text-slate-700">
                      {row.cuadrante_nine_box ?? (
                        <span className="text-slate-400">Por calibrar</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <ReadinessBadge value={row.readiness} />
                    </td>
                    <td className="px-4 py-3.5">
                      <BrechaBadge value={row.brecha} />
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
