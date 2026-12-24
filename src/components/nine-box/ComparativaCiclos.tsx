"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { SearchIcon } from "@/components/icons";
import { KpiCard } from "@/components/ui/primitives";
import { READINESS_LABELS } from "@/lib/nine-box/constants";
import { compararSnapshots } from "@/lib/nine-box/engine";
import type { NineBoxWorkspaceData } from "@/lib/supabase/queries";
import { resolveCuadranteDef } from "./NineBoxGrid3x3";

function fmtDelta(v: number | null): string {
  if (v === null) return "—";
  return `${v > 0 ? "+" : ""}${v}%`;
}

export function ComparativaCiclos({
  data,
}: {
  data: NineBoxWorkspaceData;
}) {
  const [programaId, setProgramaId] = useState(data.programas[0]?.id ?? "");

  const ciclosPrograma = useMemo(
    () => data.ciclos.filter((c) => !programaId || c.programa_id === programaId),
    [data.ciclos, programaId],
  );

  const [cicloBaseId, setCicloBaseId] = useState<string>(
    ciclosPrograma[1]?.id ?? "",
  );
  const [cicloActualId, setCicloActualId] = useState<string>(
    ciclosPrograma[0]?.id ?? "",
  );
  const [agencia, setAgencia] = useState("");
  const [search, setSearch] = useState("");

  const agencias = useMemo(() => {
    const set = new Set<string>();
    for (const s of data.snapshots) {
      const ag = s.agencia_snapshot ?? s.colaborador?.agencia_sede;
      if (ag) set.add(ag);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "es"));
  }, [data.snapshots]);

  const comparados = useMemo(() => {
    if (!cicloActualId) return [];

    const q = search.trim().toLowerCase();
    const baseMap = new Map(
      data.snapshots
        .filter(
          (s) =>
            (!programaId || s.programa_id === programaId) &&
            s.ciclo_id === cicloBaseId,
        )
        .map((s) => [s.colaborador_id, s]),
    );

    const actuales = data.snapshots.filter(
      (s) =>
        (!programaId || s.programa_id === programaId) &&
        s.ciclo_id === cicloActualId,
    );

    return actuales
      .map((actual) => {
        const anterior = cicloBaseId ? baseMap.get(actual.colaborador_id) ?? null : null;
        const cmp = anterior ? compararSnapshots(anterior, actual) : null;
        return { actual, anterior, cmp };
      })
      .filter(({ actual }) => {
        const ag =
          actual.agencia_snapshot ?? actual.colaborador?.agencia_sede ?? "";
        if (agencia && ag !== agencia) return false;
        if (q) {
          const nombre =
            actual.colaborador?.nombres_apellidos?.toLowerCase() ?? "";
          const dni = actual.colaborador?.dni?.toLowerCase() ?? "";
          if (!nombre.includes(q) && !dni.includes(q)) return false;
        }
        return true;
      });
  }, [data.snapshots, programaId, cicloBaseId, cicloActualId, agencia, search]);

  const metrics = useMemo(() => {
    const conBase = comparados.filter((x) => x.cmp !== null);
    const mejoras = conBase.filter(
      (x) => x.cmp?.direccion_progreso === "mejora",
    ).length;
    const estables = conBase.filter(
      (x) => x.cmp?.direccion_progreso === "estable",
    ).length;
    const retrocesos = conBase.filter(
      (x) => x.cmp?.direccion_progreso === "retroceso",
    ).length;
    const nuevos = comparados.length - conBase.length;
    const cambiosReadiness = conBase.filter(
      (x) => x.cmp?.cambio_readiness,
    ).length;
    return {
      totalComparados: conBase.length,
      mejoras,
      estables,
      retrocesos,
      nuevos,
      cambiosReadiness,
    };
  }, [comparados]);

  return (
    <div className="space-y-4">
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <select
            value={programaId}
            onChange={(e) => {
              const pid = e.target.value;
              setProgramaId(pid);
              const cList = data.ciclos.filter((c) => !pid || c.programa_id === pid);
              setCicloActualId(cList[0]?.id ?? "");
              setCicloBaseId(cList[1]?.id ?? "");
            }}
            aria-label="Programa"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-[#3F3F3F]"
          >
            {data.programas.map((p) => (
              <option key={p.id} value={p.id}>
                {p.codigo} · {p.nombre}
              </option>
            ))}
          </select>

          <select
            value={cicloBaseId}
            onChange={(e) => setCicloBaseId(e.target.value)}
            aria-label="Ciclo base (anterior)"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-[#3F3F3F]"
          >
            <option value="">Ciclo base (anterior)...</option>
            {ciclosPrograma.map((c) => (
              <option key={c.id} value={c.id}>
                {c.codigo} · {c.nombre}
              </option>
            ))}
          </select>

          <select
            value={cicloActualId}
            onChange={(e) => setCicloActualId(e.target.value)}
            aria-label="Ciclo comparado (actual)"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-[#3F3F3F]"
          >
            <option value="">Ciclo comparado (actual)...</option>
            {ciclosPrograma.map((c) => (
              <option key={c.id} value={c.id}>
                {c.codigo} · {c.nombre}
              </option>
            ))}
          </select>

          <select
            value={agencia}
            onChange={(e) => setAgencia(e.target.value)}
            aria-label="Filtrar por agencia"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-[#3F3F3F]"
          >
            <option value="">Agencia (Todas)</option>
            {agencias.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>

          <div className="relative">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar colaborador o DNI..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50/50 py-2 pr-3 pl-9 text-xs"
            />
          </div>
        </div>
      </section>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <KpiCard label="Comparados" value={metrics.totalComparados} tone="blue" compact />
        <KpiCard label="Mejora" value={metrics.mejoras} tone="emerald" compact />
        <KpiCard label="Sin cambio" value={metrics.estables} tone="slate" compact />
        <KpiCard label="Retroceso" value={metrics.retrocesos} tone="rose" compact />
        <KpiCard label="Nuevos sin base" value={metrics.nuevos} tone="amber" compact />
        <KpiCard label="Cambio Readiness" value={metrics.cambiosReadiness} tone="indigo" compact />
      </div>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Colaborador / Agencia</th>
                <th className="px-3 py-3 text-right">Δ Desempeño</th>
                <th className="px-3 py-3 text-right">Δ Potencial</th>
                <th className="px-3 py-3 text-right">Δ Riesgo EVA-002</th>
                <th className="px-3 py-3 text-right">Δ Confianza</th>
                <th className="px-3 py-3">Cuadrante (Base → Actual)</th>
                <th className="px-3 py-3">Readiness</th>
                <th className="px-4 py-3 text-right">Ficha</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {comparados.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-[#3F3F3F]/65">
                    {ciclosPrograma.length < 2
                      ? "Crea y emite al menos dos ciclos para comparar evolución entre reevaluaciones."
                      : "Sin snapshots para los filtros seleccionados."}
                  </td>
                </tr>
              ) : (
                comparados.map(({ actual, cmp }) => {
                  const cuadAnt = resolveCuadranteDef(cmp?.cuadrante_anterior)?.etiqueta ?? "—";
                  const cuadAct =
                    resolveCuadranteDef(
                      actual.cuadrante_ajustado ?? actual.cuadrante_calculado,
                    )?.etiqueta ?? "Sin ubicar";
                  const readAnt = cmp?.readiness_anterior
                    ? READINESS_LABELS[cmp.readiness_anterior]
                    : "—";
                  const readAct =
                    actual.readiness_ajustado ?? actual.readiness_calculado;
                  return (
                    <tr key={actual.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#232D5C]">
                          {actual.colaborador?.nombres_apellidos ?? "Colaborador"}
                        </p>
                        <p className="text-[11px] text-[#3F3F3F]/70">
                          {actual.agencia_snapshot ??
                            actual.colaborador?.agencia_sede ??
                            "Sin agencia"}
                        </p>
                      </td>
                      <td className="px-3 py-3 text-right font-mono font-semibold">
                        {cmp ? fmtDelta(cmp.delta_desempeno_pct) : "Nuevo"}
                      </td>
                      <td className="px-3 py-3 text-right font-mono font-semibold">
                        {cmp ? fmtDelta(cmp.delta_potencial_pct) : "Nuevo"}
                      </td>
                      <td className="px-3 py-3 text-right font-mono">
                        {cmp ? fmtDelta(cmp.delta_riesgo_barreras_pct) : "—"}
                      </td>
                      <td className="px-3 py-3 text-right font-mono">
                        {cmp ? fmtDelta(cmp.delta_confianza_evidencia_pct) : "—"}
                      </td>
                      <td className="px-3 py-3">
                        {cmp ? `${cuadAnt} → ` : ""}
                        <strong className="text-[#232D5C]">{cuadAct}</strong>
                      </td>
                      <td className="px-3 py-3">
                        {cmp ? `${readAnt} → ` : ""}
                        {readAct ? READINESS_LABELS[readAct] : "Pendiente"}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Link
                          href={`/talento/${actual.colaborador_id}`}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#232D5C] hover:bg-slate-50"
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
