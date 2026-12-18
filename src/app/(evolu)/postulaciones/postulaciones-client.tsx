"use client";

import { useMemo, useState } from "react";
import { SearchIcon } from "@/components/icons";
import {
  EmptyTableRow,
  KpiCard,
  PostulacionStatusBadge,
} from "@/components/ui/primitives";
import type {
  EstadoPostulacion,
  PostulacionDetalle,
} from "@/lib/supabase/database.types";

const TABS = [
  { id: "solicitudes", label: "Solicitudes D&A" },
  { id: "expedientes", label: "Expedientes" },
  { id: "control", label: "Control de evaluaciones" },
  { id: "alertas", label: "Alertas y seguimiento" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export function PostulacionesClient({
  postulaciones,
}: {
  postulaciones: PostulacionDetalle[];
}) {
  const [activeTab, setActiveTab] = useState<TabId>("solicitudes");
  const [search, setSearch] = useState("");
  const [estadoFiltro, setEstadoFiltro] = useState<"" | EstadoPostulacion>("");

  const metrics = useMemo(() => {
    const pendientes = postulaciones.filter(
      (p) => p.estado === "pendiente_validacion",
    ).length;
    const aprobadas = postulaciones.filter((p) => p.estado === "aprobada").length;
    const rechazadas = postulaciones.filter(
      (p) => p.estado === "rechazada",
    ).length;
    const vigentes = pendientes + aprobadas;

    return { pendientes, aprobadas, rechazadas, vigentes };
  }, [postulaciones]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return postulaciones.filter((row) => {
      const codigo = row.codigo_solicitud.toLowerCase();
      const colab = row.colaborador?.nombres_apellidos?.toLowerCase() ?? "";
      const vacante = row.oportunidad?.titulo?.toLowerCase() ?? "";
      const codVac = row.oportunidad?.codigo_vacante?.toLowerCase() ?? "";

      if (
        query &&
        !codigo.includes(query) &&
        !colab.includes(query) &&
        !vacante.includes(query) &&
        !codVac.includes(query)
      ) {
        return false;
      }

      if (estadoFiltro && row.estado !== estadoFiltro) {
        return false;
      }

      return true;
    });
  }, [postulaciones, search, estadoFiltro]);

  return (
    <div className="space-y-6">
      {/* Pestañas */}
      <div className="border-b border-slate-200">
        <nav
          aria-label="Secciones de Postulaciones"
          className="-mb-px flex gap-1 overflow-x-auto"
        >
          {TABS.map((tab) => {
            const active = tab.id === activeTab;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-medium transition ${
                  active
                    ? "border-[#232D5C] text-[#232D5C]"
                    : "border-transparent text-[#3F3F3F]/65 hover:border-slate-300 hover:text-[#3F3F3F]"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>
      </div>

      {/* 4 KPIs */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Solicitudes pendientes"
          value={metrics.pendientes}
          tone="amber"
        />
        <KpiCard label="Aprobadas" value={metrics.aprobadas} tone="emerald" />
        <KpiCard label="Rechazadas" value={metrics.rechazadas} tone="rose" />
        <KpiCard
          label="Postulaciones vigentes"
          value={metrics.vigentes}
          tone="blue"
        />
      </section>

      {/* Filtros + Tabla de solicitudes */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-md">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por SOL-, colaborador o vacante..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50/50 py-2 pr-3 pl-9 text-sm text-[#3F3F3F] outline-none focus:border-[#232D5C] focus:bg-white"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={estadoFiltro}
              onChange={(e) =>
                setEstadoFiltro(e.target.value as "" | EstadoPostulacion)
              }
              aria-label="Filtrar por estado de postulación"
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#3F3F3F] outline-none focus:border-[#232D5C]"
            >
              <option value="">Estado (Todos)</option>
              <option value="pendiente_validacion">PENDIENTE_VALIDACION</option>
              <option value="aprobada">APROBADA</option>
              <option value="rechazada">RECHAZADA</option>
            </select>

            <span className="rounded-lg bg-slate-100 px-3 py-2 text-xs font-medium text-slate-600">
              Vista: {TABS.find((t) => t.id === activeTab)?.label}
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3.5">Solicitud</th>
                <th className="px-4 py-3.5">Colaborador</th>
                <th className="px-4 py-3.5">Oportunidad interna</th>
                <th className="px-4 py-3.5">Estado</th>
                <th className="px-4 py-3.5">Observación D&amp;A</th>
                <th className="px-4 py-3.5 text-right">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {filtered.length === 0 ? (
                <EmptyTableRow
                  colSpan={6}
                  title="Sin solicitudes registradas"
                  description="Las postulaciones de public.postulaciones aparecerán aquí con su estado (PENDIENTE_VALIDACION, APROBADA o RECHAZADA) y acciones de revisión."
                />
              ) : (
                filtered.map((row) => (
                  <tr
                    key={row.id}
                    className="transition-colors hover:bg-slate-50/70"
                  >
                    <td className="px-5 py-3.5">
                      <p className="font-mono text-xs font-semibold text-[#232D5C]">
                        {row.codigo_solicitud}
                      </p>
                      <p className="text-xs text-slate-500">
                        {new Date(row.created_at).toLocaleDateString("es-PE")}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-semibold text-[#3F3F3F]">
                        {row.colaborador?.nombres_apellidos ?? "Colaborador"}
                      </p>
                      <p className="text-xs text-slate-500">
                        {row.colaborador?.agencia_sede ?? "Sin sede"} ·{" "}
                        {row.colaborador?.puesto_actual ?? "Sin puesto"}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-medium text-[#3F3F3F]">
                        {row.oportunidad?.titulo ?? "Convocatoria"}
                      </p>
                      <p className="font-mono text-xs text-slate-500">
                        {row.oportunidad?.codigo_vacante ?? "—"}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <PostulacionStatusBadge value={row.estado} />
                    </td>
                    <td className="max-w-xs truncate px-4 py-3.5 text-xs text-slate-600">
                      {row.observacion_da ?? row.motivo_descarte ?? "—"}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      {row.estado === "pendiente_validacion" ? (
                        <button
                          type="button"
                          className="rounded-lg bg-[#232D5C] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#1b2349]"
                        >
                          Revisar solicitud
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                        >
                          Ver registro
                        </button>
                      )}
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
