"use client";

import { useState, useTransition } from "react";
import { XIcon } from "@/components/icons";
import type {
  EvaluacionInstrumento,
  EvaluacionPuestoConfigDetalle,
} from "@/lib/supabase/database.types";
import {
  guardarEvaluacionPuestoAction,
  type RutaActionResult,
} from "@/app/(evolu)/rutas-evaluaciones/actions";

export function ModalEvaluacionPuesto({
  config,
  puestoInicial,
  instrumentos,
  defaultOrden,
  onClose,
  onSaved,
}: {
  config: EvaluacionPuestoConfigDetalle | null;
  puestoInicial: string;
  instrumentos: EvaluacionInstrumento[];
  defaultOrden: number;
  onClose: () => void;
  onSaved: (res: RutaActionResult) => void;
}) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const [puestoObjetivo, setPuestoObjetivo] = useState(
    config?.puesto_objetivo ?? puestoInicial,
  );
  const [instrumentoId, setInstrumentoId] = useState(
    config?.instrumento_id ?? instrumentos[0]?.id ?? "",
  );
  const [responsableRol, setResponsableRol] = useState<
    "postulante" | "evaluador" | "desarrollador"
  >(
    config?.responsable_rol ??
      (instrumentos[0]?.responsable_rol === "postulante" ||
      instrumentos[0]?.responsable_rol === "evaluador" ||
      instrumentos[0]?.responsable_rol === "desarrollador"
        ? instrumentos[0].responsable_rol
        : "evaluador"),
  );
  const [orden, setOrden] = useState(String(config?.orden ?? defaultOrden));
  const [diasParaResponder, setDiasParaResponder] = useState(
    String(
      config?.dias_para_responder ??
        instrumentos.find((i) => i.id === (config?.instrumento_id ?? instrumentos[0]?.id))
          ?.dias_respuesta_default ??
        7,
    ),
  );
  const [obligatoria, setObligatoria] = useState<"SI" | "NO">(
    config ? (config.obligatoria ? "SI" : "NO") : "SI",
  );
  const [activa, setActiva] = useState<"SI" | "NO">(
    config ? (config.activa ? "SI" : "NO") : "SI",
  );

  const selectedInst = instrumentos.find((i) => i.id === instrumentoId);
  const esExterna = Boolean(config?.es_externa || selectedInst?.es_externa);

  const handleInstrumentoChange = (nextId: string) => {
    setInstrumentoId(nextId);
    if (!config) {
      const inst = instrumentos.find((i) => i.id === nextId);
      if (inst) {
        if (
          inst.responsable_rol === "postulante" ||
          inst.responsable_rol === "evaluador" ||
          inst.responsable_rol === "desarrollador"
        ) {
          setResponsableRol(inst.responsable_rol);
        }
        if (inst.dias_respuesta_default) {
          setDiasParaResponder(String(inst.dias_respuesta_default));
        }
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await guardarEvaluacionPuestoAction({
        id: config?.id ?? null,
        puestoObjetivo,
        instrumentoId,
        responsableRol,
        orden: Number.parseInt(orden || "1", 10),
        diasParaResponder: Number.parseInt(diasParaResponder || "7", 10),
        obligatoria: obligatoria === "SI",
        activa: activa === "SI",
        esExterna,
      });
      if (!res.ok) {
        setError(res.error ?? "No se pudo guardar la configuración.");
        return;
      }
      onSaved(res);
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4"
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-eval-puesto-title"
        className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <h2
            id="modal-eval-puesto-title"
            className="text-lg font-bold text-[#232D5C]"
          >
            {config
              ? "Editar evaluación del puesto"
              : "Agregar evaluación al puesto"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-[#3F3F3F]"
          >
            <XIcon className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {error ? (
            <div
              role="alert"
              className="rounded-lg border border-[#E81C23]/50 bg-[#E81C23]/15 px-3.5 py-2.5 text-xs font-medium text-[#3F3F3F]"
            >
              {error}
            </div>
          ) : null}

          {/* Ancho completo: Puesto objetivo * */}
          <div>
            <label
              htmlFor="eval-puesto-objetivo"
              className="block text-xs font-semibold text-[#3F3F3F]"
            >
              Puesto objetivo *
            </label>
            <input
              id="eval-puesto-objetivo"
              type="text"
              required
              value={puestoObjetivo}
              onChange={(e) => setPuestoObjetivo(e.target.value.toUpperCase())}
              placeholder="ENCARGADO DE AGENCIA"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-[#3F3F3F] outline-none focus:border-[#232D5C] focus:ring-2 focus:ring-[#232D5C]/15"
            />
          </div>

          {/* Fila 2 columnas: Evaluación | Quién responde */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="eval-puesto-inst"
                className="block text-xs font-semibold text-[#3F3F3F]"
              >
                Evaluación
              </label>
              <select
                id="eval-puesto-inst"
                value={instrumentoId}
                onChange={(e) => handleInstrumentoChange(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#3F3F3F] outline-none focus:border-[#232D5C]"
              >
                {instrumentos.map((inst) => (
                  <option key={inst.id} value={inst.id}>
                    {inst.codigo} · {inst.nombre}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="eval-puesto-rol"
                className="block text-xs font-semibold text-[#3F3F3F]"
              >
                Quién responde
              </label>
              <select
                id="eval-puesto-rol"
                value={responsableRol}
                onChange={(e) =>
                  setResponsableRol(
                    e.target.value as
                      | "postulante"
                      | "evaluador"
                      | "desarrollador",
                  )
                }
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#3F3F3F] outline-none focus:border-[#232D5C]"
              >
                <option value="postulante">POSTULANTE</option>
                <option value="evaluador">EVALUADOR</option>
                <option value="desarrollador">DESARROLLADOR</option>
              </select>
            </div>
          </div>

          {/* Fila 2 columnas: Orden | Días para responder */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="eval-puesto-orden"
                className="block text-xs font-semibold text-[#3F3F3F]"
              >
                Orden
              </label>
              <input
                id="eval-puesto-orden"
                type="number"
                min={1}
                required
                value={orden}
                onChange={(e) => setOrden(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-[#3F3F3F] outline-none focus:border-[#232D5C]"
              />
            </div>

            <div>
              <label
                htmlFor="eval-puesto-dias"
                className="block text-xs font-semibold text-[#3F3F3F]"
              >
                Días para responder
              </label>
              <input
                id="eval-puesto-dias"
                type="number"
                min={1}
                required
                value={diasParaResponder}
                onChange={(e) => setDiasParaResponder(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-[#3F3F3F] outline-none focus:border-[#232D5C]"
              />
            </div>
          </div>

          {/* Fila 2 columnas: Obligatoria para asignar | Activa */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="eval-puesto-obligatoria"
                className="block text-xs font-semibold text-[#3F3F3F]"
              >
                Obligatoria para asignar
              </label>
              <select
                id="eval-puesto-obligatoria"
                value={obligatoria}
                onChange={(e) => setObligatoria(e.target.value as "SI" | "NO")}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#3F3F3F] outline-none focus:border-[#232D5C]"
              >
                <option value="SI">SI</option>
                <option value="NO">NO</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="eval-puesto-activa"
                className="block text-xs font-semibold text-[#3F3F3F]"
              >
                Activa
              </label>
              <select
                id="eval-puesto-activa"
                value={activa}
                onChange={(e) => setActiva(e.target.value as "SI" | "NO")}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#3F3F3F] outline-none focus:border-[#232D5C]"
              >
                <option value="SI">SI</option>
                <option value="NO">NO</option>
              </select>
            </div>
          </div>

          {/* Callout informativo exacto */}
          <div className="rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs leading-5 text-[#232D5C]">
            {esExterna
              ? "Evaluación externa o personalizada. Su asignación respeta el plazo y rol configurados aquí; el registro de resultados se gestiona según la integración externa."
              : "Evaluación interna. Mantiene el flujo estándar de EVOLU según su integración al motor."}
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-[#3F3F3F] transition hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="rounded-lg bg-[#232D5C] px-5 py-2 text-sm font-semibold text-white shadow-2xs transition hover:bg-[#1b2349] disabled:opacity-60"
            >
              {isPending ? "Guardando..." : "Guardar configuración"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
