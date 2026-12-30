"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { KpiCard } from "@/components/ui/primitives";
import type {
  NineBoxEstadoProgramaResumen,
  NineBoxWorkspaceData,
} from "@/lib/supabase/queries";
import { NineBoxBandejaIncompletos } from "./NineBoxBandejaIncompletos";
import {
  NineBoxFiltersBar,
  type NineBoxFilterState,
} from "./NineBoxFiltersBar";
import { NineBoxGrid3x3, resolveCuadranteDef } from "./NineBoxGrid3x3";

const FichaTalentoDrawer = dynamic(
  () => import("./FichaTalentoDrawer").then((m) => m.FichaTalentoDrawer),
  { ssr: false },
);

const INITIAL_FILTERS: NineBoxFilterState = {
  search: "",
  programaId: "",
  cicloId: "",
  agencia: "",
  evaluador: "",
  completitud: "",
  readiness: "",
  soloVigentes: true,
};

export function NineBoxWorkspace({
  data,
  estadoResumen,
}: {
  data: NineBoxWorkspaceData;
  estadoResumen: NineBoxEstadoProgramaResumen[];
}) {
  const router = useRouter();
  const [filters, setFilters] = useState<NineBoxFilterState>(INITIAL_FILTERS);
  const [selectedColaboradorId, setSelectedColaboradorId] = useState<
    string | null
  >(null);

  const agencias = useMemo(() => {
    const set = new Set<string>();
    for (const s of data.snapshots) {
      const ag = s.agencia_snapshot ?? s.colaborador?.agencia_sede;
      if (ag) set.add(ag);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "es"));
  }, [data.snapshots]);

  const evaluadores = useMemo(() => {
    const set = new Set<string>();
    for (const s of data.snapshots) {
      if (s.evaluador_nombre) set.add(s.evaluador_nombre);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "es"));
  }, [data.snapshots]);

  const filtrados = useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    return data.snapshots.filter((s) => {
      if (filters.soloVigentes && !s.es_vigente) return false;
      if (filters.programaId && s.programa_id !== filters.programaId) {
        return false;
      }
      if (filters.cicloId && s.ciclo_id !== filters.cicloId) return false;
      const ag = s.agencia_snapshot ?? s.colaborador?.agencia_sede ?? "";
      if (filters.agencia && ag !== filters.agencia) return false;
      if (filters.evaluador && s.evaluador_nombre !== filters.evaluador) {
        return false;
      }
      if (filters.completitud && s.estado_completitud !== filters.completitud) {
        return false;
      }
      const readinessEf = s.readiness_ajustado ?? s.readiness_calculado;
      if (filters.readiness && readinessEf !== filters.readiness) return false;
      if (q) {
        const nombre = s.colaborador?.nombres_apellidos?.toLowerCase() ?? "";
        const dni = s.colaborador?.dni?.toLowerCase() ?? "";
        if (!nombre.includes(q) && !dni.includes(q)) return false;
      }
      return true;
    });
  }, [data.snapshots, filters]);

  const { ubicados, bandejaIncompletos } = useMemo(() => {
    const u = [];
    const inc = [];
    for (const s of filtrados) {
      const def = resolveCuadranteDef(
        s.cuadrante_ajustado ?? s.cuadrante_calculado,
      );
      if (def && s.estado_completitud === "completo") {
        u.push(s);
      } else if (def && s.estado_completitud === "incompleto" && s.cuadrante_ajustado) {
        u.push(s);
      } else {
        inc.push(s);
      }
    }
    return { ubicados: u, bandejaIncompletos: inc };
  }, [filtrados]);

  const hayConfigPendiente = estadoResumen.some(
    (e) =>
      e.estado_definicion === "pendiente_definicion" ||
      e.estado_definicion === "borrador",
  );

  return (
    <div className="space-y-4">
      {/* Banner informativo para estados vacíos reales */}
      {data.snapshots.length === 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <div>
            <p className="font-semibold">
              {hayConfigPendiente
                ? "Configuración metodológica pendiente de validación por D&A"
                : "Aún no existen snapshots evaluados en nine_box_snapshots"}
            </p>
            <p className="mt-0.5 text-amber-900/85">
              {hayConfigPendiente
                ? "La matriz 3×3 canónica se muestra vacía hasta validar pesos/cortes y ejecutar un ciclo de evaluación."
                : "Cuando se ejecute el primer ciclo con configuración validada, los participantes aparecerán ubicados aquí."}
            </p>
          </div>
          {data.rol === "admin" ? (
            <Link
              href="/nine-box?vista=config"
              className="shrink-0 rounded-lg bg-[#232D5C] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1b2349]"
            >
              Ir a Configuración Metodológica
            </Link>
          ) : null}
        </div>
      ) : null}

      {/* KPIs rápidos */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard label="Snapshots filtrados" value={filtrados.length} tone="blue" compact />
        <KpiCard label="Ubicados en matriz" value={ubicados.length} tone="emerald" compact />
        <KpiCard
          label="Incompletos / Sin datos"
          value={bandejaIncompletos.length}
          tone="amber"
          compact
        />
        <KpiCard
          label="Con alerta crítica"
          value={filtrados.filter((s) => s.tiene_alerta_critica).length}
          tone="rose"
          compact
        />
      </div>

      {/* Filtros */}
      <NineBoxFiltersBar
        filters={filters}
        programas={data.programas}
        ciclos={data.ciclos}
        agencias={agencias}
        evaluadores={evaluadores}
        onChange={(patch) => setFilters((prev) => ({ ...prev, ...patch }))}
        onReset={() => setFilters(INITIAL_FILTERS)}
        totalMostrados={filtrados.length}
        totalGeneral={data.snapshots.length}
      />

      {/* Matriz 3x3 + Bandeja lateral fuera de grilla */}
      <div className="grid gap-4 xl:grid-cols-12">
        <div className="xl:col-span-9">
          <NineBoxGrid3x3
            snapshots={ubicados}
            onSelectColaborador={setSelectedColaboradorId}
          />
        </div>
        <div className="xl:col-span-3">
          <NineBoxBandejaIncompletos
            items={bandejaIncompletos}
            onSelectColaborador={setSelectedColaboradorId}
          />
        </div>
      </div>

      <FichaTalentoDrawer
        colaboradorId={selectedColaboradorId}
        onClose={() => setSelectedColaboradorId(null)}
        onMutated={() => router.refresh()}
      />
    </div>
  );
}
