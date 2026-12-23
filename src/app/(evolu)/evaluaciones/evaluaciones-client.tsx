"use client";

import { useState } from "react";
import { PlusIcon } from "@/components/icons";
import { EmptyTableRow, KpiCard } from "@/components/ui/primitives";
import type {
  EvaluacionAsignacion,
  EvaluacionInstrumento,
} from "@/lib/supabase/database.types";

const STEPS = [
  { id: 1, code: "01", label: "Instrumentos y preguntas" },
  { id: 2, code: "02", label: "Perfiles y competencias" },
  { id: 3, code: "03", label: "Matriz y rutas" },
  { id: 4, code: "04", label: "Programación" },
  { id: 5, code: "05", label: "Resultados EVA-006" },
];

const TIPO_LABELS: Record<EvaluacionInstrumento["tipo"], string> = {
  potencial: "Potencial",
  barreras: "Barreras",
  comportamientos: "Comportamientos",
  competencias: "Competencias",
  conocimiento: "Conocimiento",
  desempeno: "Desempeño",
};

const FINALIDAD_LABELS: Record<EvaluacionInstrumento["finalidad"], string> = {
  actual: "Puesto actual",
  destino: "Puesto destino",
};

const RESPONSABLE_LABELS: Record<
  EvaluacionInstrumento["responsable_rol"],
  string
> = {
  postulante: "Postulante",
  evaluador: "Encargado de Agencia",
  desarrollador: "Equipo D&A",
  sistema: "Sistema",
};

export function EvaluacionesClient({
  instrumentos,
  asignaciones,
}: {
  instrumentos: EvaluacionInstrumento[];
  asignaciones: EvaluacionAsignacion[];
}) {
  const [activeStep, setActiveStep] = useState(1);

  const activos = instrumentos.filter((i) => i.activo).length;
  const totalAsignaciones = asignaciones.length;
  const completadas = asignaciones.filter((a) => a.estado === "completada").length;
  const vencidas = asignaciones.filter((a) => a.estado === "vencida").length;
  const cumplimiento =
    totalAsignaciones > 0
      ? `${Math.round((completadas / totalAsignaciones) * 100)}%`
      : "0%";

  return (
    <div className="space-y-6">
      {/* Stepper de 5 pasos */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
        <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          {STEPS.map((step) => {
            const isActive = step.id === activeStep;
            const isPast = step.id < activeStep;
            return (
              <li key={step.id}>
                <button
                  type="button"
                  onClick={() => setActiveStep(step.id)}
                  className={`flex w-full items-center gap-3 rounded-lg border px-3.5 py-3 text-left transition ${
                    isActive
                      ? "border-[#232D5C] bg-[#232D5C]/6 text-[#232D5C] shadow-2xs"
                      : isPast
                        ? "border-emerald-200 bg-emerald-50/40 text-[#3F3F3F] hover:bg-emerald-50"
                        : "border-slate-200 bg-white text-[#3F3F3F]/75 hover:bg-slate-50"
                  }`}
                >
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-xs font-bold ${
                      isActive
                        ? "bg-[#232D5C] text-white"
                        : isPast
                          ? "bg-emerald-700 text-white"
                          : "bg-slate-100 text-[#3F3F3F]/75"
                    }`}
                  >
                    {step.code}
                  </span>
                  <span className="text-xs font-semibold leading-snug">
                    {step.label}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </section>

      {/* Bloque Salud del sistema de evaluación */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#232D5C]">
              Salud del sistema de evaluación
            </h2>
            <p className="text-xs text-slate-500">
              Monitoreo en tiempo real del catálogo EVA-001 a EVA-006 y
              asignaciones activas.
            </p>
          </div>
          <span className="inline-flex w-fit items-center rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
            Paso activo: {STEPS[activeStep - 1].code}{" "}
            {STEPS[activeStep - 1].label}
          </span>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard
            label="Instrumentos activos"
            value={`${activos} / ${instrumentos.length || 6}`}
            tone="blue"
          />
          <KpiCard
            label="Asignaciones totales"
            value={totalAsignaciones}
            tone="indigo"
          />
          <KpiCard
            label="Cumplimiento global"
            value={cumplimiento}
            tone="emerald"
          />
          <KpiCard
            label="Evaluaciones vencidas"
            value={vencidas}
            tone="rose"
          />
        </div>
      </section>

      {/* Banco de evaluaciones */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#232D5C]">
              Banco de evaluaciones
            </h2>
            <p className="text-xs text-slate-500">
              Instrumentos configurados en{" "}
              <code className="font-mono">evaluaciones_instrumentos</code>{" "}
              (EVA-001 a EVA-006).
            </p>
          </div>

          <button
            type="button"
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#232D5C] px-4 py-2 text-sm font-semibold text-white shadow-2xs transition hover:bg-[#1b2349]"
          >
            <PlusIcon className="h-4 w-4" />
            Crear instrumento
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3.5">Código</th>
                <th className="px-4 py-3.5">Nombre del instrumento</th>
                <th className="px-4 py-3.5">Tipo</th>
                <th className="px-4 py-3.5">Responsable</th>
                <th className="px-4 py-3.5">Finalidad</th>
                <th className="px-4 py-3.5">Límite</th>
                <th className="px-4 py-3.5">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {instrumentos.length === 0 ? (
                <EmptyTableRow
                  colSpan={7}
                  title="Banco de evaluaciones sin instrumentos cargados"
                  description="Ejecuta supabase/schema.sql en Supabase para poblar automáticamente los 6 instrumentos base (EVA-001 a EVA-006)."
                />
              ) : (
                instrumentos.map((inst) => (
                  <tr
                    key={inst.id}
                    className="transition-colors hover:bg-slate-50/70"
                  >
                    <td className="px-5 py-3.5 font-mono text-xs font-semibold text-[#232D5C]">
                      {inst.codigo}
                    </td>
                    <td className="px-4 py-3.5 font-medium text-[#3F3F3F]">
                      {inst.nombre}
                    </td>
                    <td className="px-4 py-3.5 text-slate-700">
                      {TIPO_LABELS[inst.tipo]}
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="inline-flex rounded-md bg-[#232D5C]/8 px-2 py-0.5 text-xs font-medium text-[#232D5C]">
                        {RESPONSABLE_LABELS[inst.responsable_rol]}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-slate-700">
                      {FINALIDAD_LABELS[inst.finalidad]}
                    </td>
                    <td className="px-4 py-3.5 text-xs font-medium text-slate-600">
                      {inst.duracion_minutos
                        ? `${inst.duracion_minutos} min`
                        : "Sin límite"}
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${
                          inst.activo
                            ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                            : "bg-slate-100 text-slate-600 ring-slate-200"
                        }`}
                      >
                        {inst.activo ? "Activo" : "Inactivo"}
                      </span>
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
