"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { PlusIcon } from "@/components/icons";
import { EmptyTableRow } from "@/components/ui/primitives";
import { normalizarTextoClave } from "@/lib/evaluaciones/dimensions";
import type {
  EvaluacionInstrumento,
  EvaluacionPreguntaConAlternativas,
  EvaluacionPuestoConfigDetalle,
  RolUsuario,
  RutaCarrera,
} from "@/lib/supabase/database.types";
import {
  eliminarEvaluacionPuestoAction,
  type RutaActionResult,
} from "@/app/(evolu)/rutas-evaluaciones/actions";
import { ModalEvaluacionPuesto } from "./ModalEvaluacionPuesto";

const ROL_LABEL: Record<string, string> = {
  postulante: "POSTULANTE",
  evaluador: "EVALUADOR",
  desarrollador: "DESARROLLADOR",
};

function calcularRangoReal(
  codigoEva: string,
  preguntas: EvaluacionPreguntaConAlternativas[],
): string {
  const act = preguntas.filter(
    (p) =>
      p.estado === "ACTIVA" &&
      p.id_evaluacion.toUpperCase() === codigoEva.toUpperCase(),
  );
  if (act.length === 0) return "Sin preguntas cargadas";

  let minBase = 0;
  let maxBase = 0;
  let minTotal = 0;
  let maxTotal = 0;
  let itemMin = Number.POSITIVE_INFINITY;
  let itemMax = Number.NEGATIVE_INFINITY;
  let controlCount = 0;

  for (const p of act) {
    const alts = p.alternativas.filter((a) => a.estado === "ACTIVA");
    if (alts.length === 0) continue;
    const pts = alts.map((a) => Number(a.puntaje));
    const mn = Math.min(...pts);
    const mx = Math.max(...pts);
    if (mn < itemMin) itemMin = mn;
    if (mx > itemMax) itemMax = mx;
    minTotal += mn;
    maxTotal += mx;
    if (p.es_control) {
      controlCount += 1;
    } else {
      minBase += mn;
      maxBase += mx;
    }
  }

  const escalaItem =
    Number.isFinite(itemMin) && Number.isFinite(itemMax)
      ? `${itemMin}–${itemMax} pts/ítem`
      : "—";

  if (controlCount > 0) {
    return `${escalaItem} · Base ${minBase}–${maxBase} (Total ${minTotal}–${maxTotal})`;
  }
  return `${escalaItem} · ${minTotal}–${maxTotal} pts (${act.length} ítems)`;
}

export function TabMatrizPuesto({
  puestoConfigs,
  instrumentos,
  preguntas,
  rutas,
  rol,
  puestoSeleccionado,
  onPuestoChange,
  onFeedback,
}: {
  puestoConfigs: EvaluacionPuestoConfigDetalle[];
  instrumentos: EvaluacionInstrumento[];
  preguntas: EvaluacionPreguntaConAlternativas[];
  rutas: RutaCarrera[];
  rol: RolUsuario;
  puestoSeleccionado: string;
  onPuestoChange: (puesto: string) => void;
  onFeedback: (res: RutaActionResult) => void;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingCfg, setEditingCfg] =
    useState<EvaluacionPuestoConfigDetalle | null>(null);
  const [nuevoPuestoDraft, setNuevoPuestoDraft] = useState("");

  const puestosDisponibles = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of puestoConfigs) {
      const k = normalizarTextoClave(c.puesto_objetivo);
      if (k && !map.has(k)) map.set(k, c.puesto_objetivo);
    }
    for (const r of rutas) {
      const k = normalizarTextoClave(r.puesto_destino);
      if (k && !map.has(k)) map.set(k, r.puesto_destino);
    }
    if (puestoSeleccionado) {
      const k = normalizarTextoClave(puestoSeleccionado);
      if (k && !map.has(k)) map.set(k, puestoSeleccionado);
    }
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b, "es"));
  }, [puestoConfigs, rutas, puestoSeleccionado]);

  const rows = useMemo(() => {
    const norm = normalizarTextoClave(puestoSeleccionado);
    return puestoConfigs
      .filter((c) => c.puesto_objetivo_norm === norm)
      .sort((a, b) => a.orden - b.orden);
  }, [puestoConfigs, puestoSeleccionado]);

  const nextOrden = useMemo(() => {
    if (rows.length === 0) return 1;
    return Math.max(...rows.map((r) => r.orden)) + 1;
  }, [rows]);

  const handleOpenCreate = () => {
    setEditingCfg(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (cfg: EvaluacionPuestoConfigDetalle) => {
    setEditingCfg(cfg);
    setModalOpen(true);
  };

  const handleDelete = (cfg: EvaluacionPuestoConfigDetalle) => {
    if (
      !window.confirm(
        `¿Quitar ${cfg.instrumento?.codigo ?? "evaluación"} de la matriz de "${cfg.puesto_objetivo}"?`,
      )
    ) {
      return;
    }
    startTransition(async () => {
      const res = await eliminarEvaluacionPuestoAction(cfg.id);
      onFeedback(res);
      router.refresh();
    });
  };

  const handleAgregarNuevoPuesto = () => {
    const clean = nuevoPuestoDraft.trim().toUpperCase();
    if (!clean) return;
    onPuestoChange(clean);
    setNuevoPuestoDraft("");
    setEditingCfg(null);
    setModalOpen(true);
  };

  return (
    <div className="space-y-5">
      {/* Selector de puesto objetivo + botón agregar */}
      <section className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-2xs lg:flex-row lg:items-end lg:justify-between">
        <div className="flex flex-1 flex-wrap items-end gap-3">
          <div className="min-w-[260px] flex-1 sm:max-w-sm">
            <label
              htmlFor="select-puesto-matriz"
              className="block text-xs font-semibold uppercase tracking-wide text-[#232D5C]"
            >
              Puesto objetivo
            </label>
            <select
              id="select-puesto-matriz"
              value={puestoSeleccionado}
              onChange={(e) => onPuestoChange(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-[#3F3F3F] outline-none focus:border-[#232D5C]"
            >
              {puestosDisponibles.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-end gap-2">
            <div>
              <label
                htmlFor="nuevo-puesto-matriz"
                className="block text-[11px] font-medium text-slate-500"
              >
                O configurar otro puesto
              </label>
              <input
                id="nuevo-puesto-matriz"
                type="text"
                value={nuevoPuestoDraft}
                onChange={(e) =>
                  setNuevoPuestoDraft(e.target.value.toUpperCase())
                }
                placeholder="Ej. JEFE DE AGENCIA"
                className="mt-1 w-48 rounded-lg border border-slate-200 px-3 py-2 text-xs text-[#3F3F3F] outline-none focus:border-[#232D5C]"
              />
            </div>
            <button
              type="button"
              disabled={!nuevoPuestoDraft.trim()}
              onClick={handleAgregarNuevoPuesto}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#232D5C] hover:bg-slate-50 disabled:opacity-45"
            >
              Configurar
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={handleOpenCreate}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-[#232D5C] px-4 py-2 text-sm font-semibold text-white shadow-2xs transition hover:bg-[#1b2349]"
        >
          <PlusIcon className="h-4 w-4" />
          Agregar evaluación al puesto
        </button>
      </section>

      {/* Tabla de matriz */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5">
          <div>
            <h2 className="text-sm font-bold text-[#232D5C]">
              Matriz de evaluaciones · {puestoSeleccionado}
            </h2>
            <p className="text-xs text-slate-500">
              Al aprobar una solicitud para este puesto, EVOLU programa
              automáticamente las filas activas y obligatorias con estos plazos
              y responsables.
            </p>
          </div>
          <span className="rounded-full bg-[#232D5C]/8 px-2.5 py-1 text-xs font-semibold text-[#232D5C]">
            {rows.filter((r) => r.activa && r.obligatoria).length} obligatorias
            activas
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3 text-center">Orden</th>
                <th className="px-4 py-3">Evaluación</th>
                <th className="px-4 py-3">Quién responde</th>
                <th className="px-4 py-3 text-center">Días para responder</th>
                <th className="px-4 py-3 text-center">Obligatoria</th>
                <th className="px-4 py-3 text-center">Activa</th>
                <th className="px-4 py-3">Escala / Rango real</th>
                <th className="px-5 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {rows.length === 0 ? (
                <EmptyTableRow
                  colSpan={8}
                  title={`Sin evaluaciones configuradas para "${puestoSeleccionado}"`}
                  description="Haz clic en '+ Agregar evaluación al puesto' para definir la matriz específica de este cargo."
                />
              ) : (
                rows.map((cfg) => {
                  const codigo = cfg.instrumento?.codigo ?? "EVA";
                  const rango = calcularRangoReal(codigo, preguntas);
                  return (
                    <tr
                      key={cfg.id}
                      className="transition-colors hover:bg-slate-50/70"
                    >
                      <td className="px-4 py-3 text-center font-mono text-xs font-bold text-[#232D5C]">
                        {cfg.orden}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#232D5C]">
                          <span className="font-mono">{codigo}</span> ·{" "}
                          {cfg.instrumento?.nombre ?? "Instrumento"}
                        </p>
                        {cfg.instrumento?.es_lectura_riesgo ? (
                          <span className="mt-0.5 inline-flex rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                            Lectura de riesgo inversa
                          </span>
                        ) : null}
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex rounded-md bg-[#232D5C]/8 px-2 py-0.5 text-xs font-semibold text-[#232D5C]">
                          {ROL_LABEL[cfg.responsable_rol] ?? cfg.responsable_rol}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center font-semibold text-[#3F3F3F]">
                        {cfg.dias_para_responder} días
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            cfg.obligatoria
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {cfg.obligatoria ? "SI" : "NO"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            cfg.activa
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-rose-50 text-[#E81C23]"
                          }`}
                        >
                          {cfg.activa ? "SI" : "NO"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {rango}
                      </td>
                      <td className="px-5 py-3 text-right text-xs font-semibold whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(cfg)}
                          className="text-[#232D5C] hover:underline"
                        >
                          Editar
                        </button>
                        {rol === "admin" ? (
                          <>
                            <span className="mx-2 text-slate-300">·</span>
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => handleDelete(cfg)}
                              className="text-[#E81C23] hover:underline"
                            >
                              Quitar
                            </button>
                          </>
                        ) : null}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {modalOpen ? (
        <ModalEvaluacionPuesto
          config={editingCfg}
          puestoInicial={puestoSeleccionado}
          instrumentos={instrumentos}
          defaultOrden={nextOrden}
          onClose={() => setModalOpen(false)}
          onSaved={(res) => {
            onFeedback(res);
            setModalOpen(false);
            router.refresh();
          }}
        />
      ) : null}
    </div>
  );
}
