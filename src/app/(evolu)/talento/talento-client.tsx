"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { SearchIcon } from "@/components/icons";
import { resolveCuadranteDef } from "@/components/nine-box/NineBoxGrid3x3";
import {
  BrechaBadge,
  EmptyTableRow,
  ReadinessBadge,
} from "@/components/ui/primitives";
import {
  CUADRANTES_NINE_BOX,
  ESTADO_COMPLETITUD_LABELS,
  READINESS_LABELS,
} from "@/lib/nine-box/constants";
import type {
  EstadoCompletitudSnapshot,
  NivelBrecha,
  Readiness,
  RolUsuario,
} from "@/lib/supabase/database.types";
import type { TalentoUnificadoRow } from "@/lib/supabase/queries";

function csvCell(value: unknown): string {
  const raw = String(value ?? "");
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function TalentoClient({
  initialRows,
  rol,
}: {
  initialRows: TalentoUnificadoRow[];
  rol: RolUsuario;
}) {
  const router = useRouter();
  const [isRefreshing, startTransition] = useTransition();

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
    return Array.from(set).sort((a, b) => a.localeCompare(b, "es"));
  }, [initialRows]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return initialRows.filter((row) => {
      const nombre = row.nombre_completo.toLowerCase();
      const dni = row.dni.toLowerCase();
      const agencia = row.agencia_sede.toLowerCase();
      const puestoActual = row.puesto_actual.toLowerCase();
      const destino = row.puesto_objetivo.toLowerCase();

      if (
        query &&
        !nombre.includes(query) &&
        !dni.includes(query) &&
        !agencia.includes(query) &&
        !puestoActual.includes(query) &&
        !destino.includes(query)
      ) {
        return false;
      }
      if (puestoObjetivo && row.puesto_objetivo !== puestoObjetivo) {
        return false;
      }
      if (nineBox) {
        const def = resolveCuadranteDef(row.cuadrante);
        if (!def || def.codigo !== nineBox) return false;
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

  const handleRefresh = () => {
    startTransition(() => {
      router.refresh();
    });
  };

  const handleExportCsv = () => {
    const headers = [
      "Colaborador",
      "DNI",
      "Agencia / Sede",
      "Puesto actual",
      "Puesto objetivo",
      "Potencial (%)",
      "Desempeño (%)",
      "Riesgo EVA-002 (%)",
      "Cuadrante Nine Box",
      "Readiness",
      "Brecha",
      "Completitud",
      "Ajuste manual",
      "Fuente",
    ];
    const lines = [
      headers.map(csvCell).join(";"),
      ...filtered.map((row) => {
        const cuadLabel = resolveCuadranteDef(row.cuadrante)?.etiqueta ?? row.cuadrante ?? "";
        const readLabel = row.readiness
          ? READINESS_LABELS[row.readiness as Readiness] ?? row.readiness
          : "";
        const compLabel = row.estado_completitud
          ? ESTADO_COMPLETITUD_LABELS[row.estado_completitud as EstadoCompletitudSnapshot] ?? row.estado_completitud
          : "";
        return [
          row.nombre_completo,
          row.dni,
          row.agencia_sede,
          row.puesto_actual,
          row.puesto_objetivo,
          row.potencial_pct ?? "",
          row.desempeno_pct ?? "",
          row.riesgo_barreras_pct ?? "",
          cuadLabel,
          readLabel,
          row.brecha ?? "",
          compLabel,
          row.ajustado_manual ? "Sí" : "No",
          row.origen,
        ]
          .map(csvCell)
          .join(";");
      }),
    ];

    const blob = new Blob([`\uFEFF${lines.join("\r\n")}`], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `evolu-talento-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {/* Acciones conectadas */}
      <div className="flex flex-wrap items-center justify-end gap-2.5">
        <button
          type="button"
          onClick={handleExportCsv}
          disabled={filtered.length === 0}
          className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-[#0B1D3A] shadow-xs transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Exportar vista ({filtered.length})
        </button>
        <button
          type="button"
          onClick={handleRefresh}
          disabled={isRefreshing}
          className="rounded-xl bg-[#E81C23] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#C8161C] disabled:opacity-60"
        >
          {isRefreshing ? "Actualizando..." : "Actualizar lectura"}
        </button>
      </div>

      {/* Barra de filtros */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-1">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar colaborador, DNI o agencia..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2 pr-3 pl-9 text-sm text-[#0B1D3A] outline-none transition focus:border-[#0B1D3A] focus:bg-white"
            />
          </div>

          <select
            value={puestoObjetivo}
            onChange={(e) => setPuestoObjetivo(e.target.value)}
            aria-label="Filtrar por puesto objetivo"
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-[#0B1D3A] outline-none focus:border-[#0B1D3A]"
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
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-[#0B1D3A] outline-none focus:border-[#0B1D3A]"
          >
            <option value="">Nine Box (Todos)</option>
            {CUADRANTES_NINE_BOX.map((box) => (
              <option key={box.codigo} value={box.codigo}>
                {box.etiqueta}
              </option>
            ))}
          </select>

          <select
            value={readiness}
            onChange={(e) => setReadiness(e.target.value as "" | Readiness)}
            aria-label="Filtrar por Readiness"
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-[#0B1D3A] outline-none focus:border-[#0B1D3A]"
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

          <select
            value={brecha}
            onChange={(e) => setBrecha(e.target.value as "" | NivelBrecha)}
            aria-label="Filtrar por Brecha"
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-[#0B1D3A] outline-none focus:border-[#0B1D3A]"
          >
            <option value="">Brecha (Todas)</option>
            <option value="sin_brecha">Sin brecha</option>
            <option value="moderada">Moderada</option>
            <option value="critica">Crítica</option>
          </select>
        </div>

        <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
          <span>
            Mostrando <strong className="text-[#0B1D3A]">{filtered.length}</strong>{" "}
            de {initialRows.length} colaborador(es)
            {rol === "evaluador" ? " en tu agencia" : ""}
          </span>
          {hasFilters ? (
            <button
              type="button"
              onClick={resetFilters}
              className="font-semibold text-[#E81C23] hover:text-[#C8161C]"
            >
              Limpiar filtros
            </button>
          ) : null}
        </div>
      </section>

      {/* Tabla principal */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-[#0B1D3A] text-xs font-semibold text-white">
              <tr>
                <th className="px-5 py-3.5">Colaborador</th>
                <th className="px-4 py-3.5">Puesto actual</th>
                <th className="px-4 py-3.5">Puesto objetivo</th>
                <th className="px-4 py-3.5 text-right">Potencial (%)</th>
                <th className="px-4 py-3.5 text-right">Desempeño (%)</th>
                <th className="px-4 py-3.5">Nine Box</th>
                <th className="px-4 py-3.5">Readiness</th>
                <th className="px-4 py-3.5">Brecha</th>
                <th className="px-4 py-3.5 text-right">Ficha</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {filtered.length === 0 ? (
                <EmptyTableRow
                  colSpan={9}
                  title={
                    initialRows.length === 0
                      ? "Sin resultados de talento registrados todavía"
                      : "Ningún colaborador coincide con los filtros"
                  }
                  description={
                    initialRows.length === 0
                      ? "Cuando existan snapshots en nine_box_snapshots o resultados consolidados, aparecerán automáticamente en esta vista."
                      : "Ajusta o limpia los filtros de búsqueda para ver otros resultados."
                  }
                />
              ) : (
                filtered.map((row) => {
                  const cuadLabel = resolveCuadranteDef(row.cuadrante)?.etiqueta;
                  return (
                    <tr
                      key={`${row.origen}-${row.id}`}
                      className="transition-colors hover:bg-slate-50/70"
                    >
                      <td className="px-5 py-3.5">
                        <Link
                          href={`/talento/${row.colaborador_id}`}
                          className="font-semibold text-[#232D5C] hover:underline"
                        >
                          {row.nombre_completo}
                        </Link>
                        <p className="text-xs text-slate-500">
                          {row.agencia_sede}
                          {row.ajustado_manual ? " · Ajustado" : ""}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-[#3F3F3F]/80">
                        {row.puesto_actual}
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
                        {cuadLabel ?? (
                          <span className="text-slate-400">Por calibrar</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <ReadinessBadge value={row.readiness as Readiness | null} />
                      </td>
                      <td className="px-4 py-3.5">
                        <BrechaBadge value={row.brecha as NivelBrecha | null} />
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <Link
                          href={`/talento/${row.colaborador_id}`}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-[#232D5C] hover:bg-slate-50"
                        >
                          Ver ficha
                        </Link>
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
