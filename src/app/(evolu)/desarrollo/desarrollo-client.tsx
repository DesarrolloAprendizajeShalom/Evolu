"use client";

import { useMemo, useState } from "react";
import { ArrowRightIcon } from "@/components/icons";
import { EmptyTableRow, KpiCard } from "@/components/ui/primitives";
import type {
  EstadoPdi,
  PlanDesarrolloConColaborador,
} from "@/lib/supabase/database.types";

const TABS = [
  { id: "dashboard", label: "Dashboard" },
  { id: "planes", label: "Planes de Desarrollo" },
  { id: "seguimientos", label: "Seguimientos" },
  { id: "reevaluaciones", label: "Reevaluaciones" },
  { id: "control", label: "Control de PDI" },
] as const;

type TabId = (typeof TABS)[number]["id"];

const FLOW_STEPS = [
  {
    step: "01",
    title: "Diagnóstico",
    subtitle: "Brechas EVA y Readiness",
  },
  {
    step: "02",
    title: "PDI",
    subtitle: "Acciones 70 / 20 / 10",
  },
  {
    step: "03",
    title: "Seguimiento",
    subtitle: "Hitos y evidencias",
  },
  {
    step: "04",
    title: "Reevaluación",
    subtitle: "Cierre de brechas",
  },
];

const ESTADO_PDI_META: Record<EstadoPdi, { label: string; className: string }> =
  {
    pendiente: {
      label: "Pendiente",
      className: "bg-slate-100 text-slate-700 ring-slate-200",
    },
    activo: {
      label: "Activo",
      className: "bg-[#232D5C]/10 text-[#232D5C] ring-[#232D5C]/25",
    },
    en_riesgo: {
      label: "En riesgo",
      className: "bg-[#E81C23]/20 text-[#3F3F3F] ring-[#E81C23]/50",
    },
    cerrado: {
      label: "Cerrado",
      className: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    },
  };

export function DesarrolloClient({
  planes,
}: {
  planes: PlanDesarrolloConColaborador[];
}) {
  const [activeTab, setActiveTab] = useState<TabId>("dashboard");

  const metrics = useMemo(() => {
    const total = planes.length;
    const activos = planes.filter((p) => p.estado === "activo").length;
    const pendientes = planes.filter((p) => p.estado === "pendiente").length;
    const enRiesgo = planes.filter((p) => p.estado === "en_riesgo").length;
    const cerrados = planes.filter((p) => p.estado === "cerrado").length;
    const avanceGlobal =
      total > 0
        ? Math.round(
            planes.reduce((acc, p) => acc + Number(p.avance_pct ?? 0), 0) /
              total,
          )
        : 0;

    return { total, activos, pendientes, enRiesgo, cerrados, avanceGlobal };
  }, [planes]);

  return (
    <div className="space-y-6">
      {/* Pestañas */}
      <div className="border-b border-slate-200">
        <nav
          aria-label="Secciones de Desarrollo"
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

      {/* 6 KPIs */}
      <section className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-6">
        <KpiCard label="TOTAL PDI" value={metrics.total} tone="blue" />
        <KpiCard label="ACTIVOS" value={metrics.activos} tone="indigo" />
        <KpiCard label="PENDIENTES" value={metrics.pendientes} tone="slate" />
        <KpiCard label="EN RIESGO" value={metrics.enRiesgo} tone="rose" />
        <KpiCard
          label="BRECHAS CERRADAS"
          value={metrics.cerrados}
          tone="emerald"
        />
        <KpiCard
          label="AVANCE GLOBAL"
          value={`${metrics.avanceGlobal}%`}
          tone="blue"
        />
      </section>

      {/* Stepper visual del flujo */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
        <h2 className="text-sm font-semibold text-[#232D5C]">
          Flujo del modelo de desarrollo 70/20/10
        </h2>
        <div className="mt-4 grid gap-3 md:grid-cols-4">
          {FLOW_STEPS.map((item, idx) => (
            <div key={item.step} className="flex items-center gap-3">
              <div className="flex flex-1 items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#232D5C] text-xs font-bold text-white">
                  {item.step}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#3F3F3F]">
                    {item.title}
                  </p>
                  <p className="truncate text-xs text-slate-500">
                    {item.subtitle}
                  </p>
                </div>
              </div>
              {idx < FLOW_STEPS.length - 1 ? (
                <ArrowRightIcon className="hidden h-4 w-4 shrink-0 text-slate-400 md:block" />
              ) : null}
            </div>
          ))}
        </div>
      </section>

      {/* Tabla de PDI */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs">
        <div className="flex flex-col gap-1 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#232D5C]">
              {TABS.find((t) => t.id === activeTab)?.label}
            </h2>
            <p className="text-xs text-slate-500">
              Registros conectados a{" "}
              <code className="font-mono">public.planes_desarrollo</code>.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3.5">Colaborador</th>
                <th className="px-4 py-3.5">Puesto actual</th>
                <th className="px-4 py-3.5">Estado</th>
                <th className="px-4 py-3.5">Avance</th>
                <th className="px-4 py-3.5">Vigencia</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {planes.length === 0 ? (
                <EmptyTableRow
                  colSpan={5}
                  title="Aún no hay Planes de Desarrollo registrados"
                  description="Los PDI creados en public.planes_desarrollo aparecerán aquí con su porcentaje de avance, vigencia y alertas de riesgo."
                />
              ) : (
                planes.map((plan) => {
                  const badge = ESTADO_PDI_META[plan.estado];
                  const avance = Number(plan.avance_pct ?? 0);
                  return (
                    <tr
                      key={plan.id}
                      className="transition-colors hover:bg-slate-50/70"
                    >
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-[#3F3F3F]">
                          {plan.colaborador?.nombres_apellidos ?? "Colaborador"}
                        </p>
                        <p className="text-xs text-slate-500">
                          {plan.colaborador?.agencia_sede ?? "Sin sede"}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-slate-700">
                        {plan.colaborador?.puesto_actual ?? "—"}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full bg-[#232D5C]"
                              style={{ width: `${Math.min(100, avance)}%` }}
                            />
                          </div>
                          <span className="text-xs font-semibold text-slate-700">
                            {avance}%
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600">
                        {plan.fecha_inicio ?? "—"} → {plan.fecha_fin ?? "—"}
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
