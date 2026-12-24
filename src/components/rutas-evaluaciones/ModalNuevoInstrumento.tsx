"use client";

import { useState, useTransition } from "react";
import { XIcon } from "@/components/icons";
import type {
  FinalidadInstrumento,
  TipoInstrumento,
} from "@/lib/supabase/database.types";
import {
  crearInstrumentoAction,
  type RutaActionResult,
} from "@/app/(evolu)/rutas-evaluaciones/actions";

export function ModalNuevoInstrumento({
  suggestedCodigo,
  onClose,
  onCreated,
}: {
  suggestedCodigo: string;
  onClose: () => void;
  onCreated: (res: RutaActionResult) => void;
}) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const [codigo, setCodigo] = useState(suggestedCodigo);
  const [nombre, setNombre] = useState("");
  const [tipo, setTipo] = useState<TipoInstrumento>("competencias");
  const [responsableRol, setResponsableRol] = useState<
    "postulante" | "evaluador" | "desarrollador"
  >("desarrollador");
  const [finalidad, setFinalidad] = useState<FinalidadInstrumento>("destino");
  const [duracionMinutos, setDuracionMinutos] = useState("");
  const [diasDefault, setDiasDefault] = useState("7");
  const [alertaUmbral, setAlertaUmbral] = useState("");
  const [esLecturaRiesgo, setEsLecturaRiesgo] = useState(false);
  const [esExterna, setEsExterna] = useState(false);
  const [descripcion, setDescripcion] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await crearInstrumentoAction({
        codigo,
        nombre,
        tipo,
        responsableRol,
        finalidad,
        duracionMinutos: duracionMinutos ? Number(duracionMinutos) : null,
        diasRespuestaDefault: Number(diasDefault || 7),
        alertaCriticaUmbral: alertaUmbral === "" ? null : Number(alertaUmbral),
        esLecturaRiesgo,
        esExterna,
        descripcion,
      });
      if (!res.ok) {
        setError(res.error ?? "No se pudo crear la evaluación.");
        return;
      }
      onCreated(res);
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
        className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#E81C23]/85">
              Catálogo extensible (EVA-008+)
            </p>
            <h2 className="mt-1 text-lg font-bold text-[#232D5C]">
              Nueva evaluación
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
          >
            <XIcon className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {error ? (
            <div
              role="alert"
              className="rounded-lg border border-[#E81C23]/50 bg-[#E81C23]/15 px-3.5 py-2.5 text-xs font-medium text-[#3F3F3F]"
            >
              {error}
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-[#3F3F3F]">
                Código *
              </label>
              <input
                type="text"
                required
                value={codigo}
                onChange={(e) => setCodigo(e.target.value.toUpperCase())}
                placeholder="EVA-008"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#3F3F3F]">
                Nombre *
              </label>
              <input
                type="text"
                required
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                placeholder="Ej. Competencias - Jefe Comercial"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-[#3F3F3F]">
                Tipo
              </label>
              <select
                value={tipo}
                onChange={(e) => setTipo(e.target.value as TipoInstrumento)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="potencial">Potencial</option>
                <option value="barreras">Barreras</option>
                <option value="comportamientos">Comportamientos</option>
                <option value="competencias">Competencias</option>
                <option value="conocimiento">Conocimiento</option>
                <option value="desempeno">Desempeño</option>
                <option value="externa">Externa</option>
                <option value="otro">Otro</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#3F3F3F]">
                Quién responde
              </label>
              <select
                value={responsableRol}
                onChange={(e) =>
                  setResponsableRol(
                    e.target.value as
                      | "postulante"
                      | "evaluador"
                      | "desarrollador",
                  )
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="postulante">POSTULANTE</option>
                <option value="evaluador">EVALUADOR</option>
                <option value="desarrollador">DESARROLLADOR</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#3F3F3F]">
                Finalidad
              </label>
              <select
                value={finalidad}
                onChange={(e) =>
                  setFinalidad(e.target.value as FinalidadInstrumento)
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="destino">Puesto destino</option>
                <option value="actual">Puesto actual</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-[#3F3F3F]">
                Límite (min, opcional)
              </label>
              <input
                type="number"
                min={1}
                value={duracionMinutos}
                onChange={(e) => setDuracionMinutos(e.target.value)}
                placeholder="Sin límite"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#3F3F3F]">
                Días base para responder
              </label>
              <input
                type="number"
                min={1}
                required
                value={diasDefault}
                onChange={(e) => setDiasDefault(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#3F3F3F]">
                Umbral alerta crítica
              </label>
              <input
                type="number"
                step="0.5"
                value={alertaUmbral}
                onChange={(e) => setAlertaUmbral(e.target.value)}
                placeholder="Auto (mín. ítem)"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-4 text-xs text-[#3F3F3F]">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={esLecturaRiesgo}
                onChange={(e) => setEsLecturaRiesgo(e.target.checked)}
                className="accent-[#232D5C]"
              />
              Lectura de riesgo inversa (menor es mejor, tipo EVA-002)
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={esExterna}
                onChange={(e) => setEsExterna(e.target.checked)}
                className="accent-[#232D5C]"
              />
              Evaluación externa
            </label>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#3F3F3F]">
              Descripción (opcional)
            </label>
            <textarea
              rows={2}
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-[#3F3F3F]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="rounded-lg bg-[#232D5C] px-5 py-2 text-sm font-semibold text-white disabled:opacity-60"
            >
              {isPending ? "Creando..." : "Crear evaluación"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
