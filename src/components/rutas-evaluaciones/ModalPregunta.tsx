"use client";

import { useState, useTransition } from "react";
import { PlusIcon, XIcon } from "@/components/icons";
import type {
  EvaluacionInstrumento,
  EvaluacionPreguntaConAlternativas,
} from "@/lib/supabase/database.types";
import {
  guardarPreguntaYAlternativasAction,
  type RutaActionResult,
} from "@/app/(evolu)/rutas-evaluaciones/actions";

interface AltDraft {
  id?: string | null;
  idAlternativa: string;
  orden: number;
  alternativa: string;
  puntaje: string;
  estado: "ACTIVA" | "INACTIVA";
}

export function ModalPregunta({
  pregunta,
  instrumentos,
  defaultEvalCode,
  onClose,
  onSaved,
}: {
  pregunta: EvaluacionPreguntaConAlternativas | null;
  instrumentos: EvaluacionInstrumento[];
  defaultEvalCode: string;
  onClose: () => void;
  onSaved: (res: RutaActionResult) => void;
}) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const [idPregunta, setIdPregunta] = useState(pregunta?.id_pregunta ?? "");
  const [idEvaluacion, setIdEvaluacion] = useState(
    pregunta?.id_evaluacion ?? defaultEvalCode ?? instrumentos[0]?.codigo ?? "EVA-001",
  );
  const [orden, setOrden] = useState(
    pregunta?.orden !== null && pregunta?.orden !== undefined
      ? String(pregunta.orden)
      : "",
  );
  const [dimension, setDimension] = useState(pregunta?.dimension ?? "");
  const [subdimension, setSubdimension] = useState(pregunta?.subdimension ?? "");
  const [texto, setTexto] = useState(pregunta?.pregunta ?? "");
  const [tipoRespuesta, setTipoRespuesta] = useState(
    pregunta?.tipo_respuesta ?? "seleccion_unica",
  );
  const [direccionItem, setDireccionItem] = useState<
    "DIRECTA" | "INVERSA" | "N/A"
  >(pregunta?.direccion_item ?? "N/A");
  const [esCritica, setEsCritica] = useState(Boolean(pregunta?.es_critica));
  const [esControl, setEsControl] = useState(Boolean(pregunta?.es_control));
  const [estado, setEstado] = useState<"ACTIVA" | "INACTIVA">(
    pregunta?.estado ?? "ACTIVA",
  );

  const [alternativas, setAlternativas] = useState<AltDraft[]>(() => {
    if (pregunta && pregunta.alternativas.length > 0) {
      return pregunta.alternativas.map((a) => ({
        id: a.id,
        idAlternativa: a.id_alternativa,
        orden: a.orden,
        alternativa: a.alternativa,
        puntaje: String(a.puntaje),
        estado: a.estado,
      }));
    }
    return [
      { idAlternativa: "", orden: 1, alternativa: "", puntaje: "0", estado: "ACTIVA" },
      { idAlternativa: "", orden: 2, alternativa: "", puntaje: "1", estado: "ACTIVA" },
      { idAlternativa: "", orden: 3, alternativa: "", puntaje: "2", estado: "ACTIVA" },
    ];
  });

  const addAlt = () => {
    setAlternativas((prev) => [
      ...prev,
      {
        idAlternativa: "",
        orden: prev.length + 1,
        alternativa: "",
        puntaje: "0",
        estado: "ACTIVA",
      },
    ]);
  };

  const updateAlt = (idx: number, patch: Partial<AltDraft>) => {
    setAlternativas((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, ...patch } : row)),
    );
  };

  const removeAlt = (idx: number) => {
    setAlternativas((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await guardarPreguntaYAlternativasAction({
        id: pregunta?.id ?? null,
        idPregunta,
        idEvaluacion,
        orden: orden.trim() === "" ? null : Number.parseInt(orden, 10),
        dimension,
        subdimension,
        pregunta: texto,
        tipoRespuesta,
        direccionItem,
        esCritica,
        esControl,
        estado,
        alternativas: alternativas
          .filter((a) => a.alternativa.trim().length > 0)
          .map((a) => ({
            id: a.id,
            idAlternativa: a.idAlternativa,
            orden: Number(a.orden) || 1,
            alternativa: a.alternativa,
            puntaje: Number(a.puntaje),
            estado: a.estado,
          })),
      });

      if (!res.ok) {
        setError(res.error ?? "No se pudo guardar la pregunta.");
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
        className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-6 py-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#E81C23]/85">
              Banco de preguntas · Puntajes literales
            </p>
            <h2 className="mt-1 text-lg font-bold text-[#232D5C]">
              {pregunta
                ? `Editar pregunta ${pregunta.id_pregunta}`
                : "Nueva pregunta"}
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

        <form
          onSubmit={handleSubmit}
          className="flex flex-1 flex-col overflow-hidden"
        >
          <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
            {error ? (
              <div
                role="alert"
                className="rounded-lg border border-[#E81C23]/50 bg-[#E81C23]/15 px-3.5 py-2.5 text-xs font-medium text-[#3F3F3F]"
              >
                {error}
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <div>
                <label className="block text-xs font-semibold text-[#3F3F3F]">
                  ID_PREGUNTA *
                </label>
                <input
                  type="text"
                  required
                  value={idPregunta}
                  onChange={(e) => setIdPregunta(e.target.value.toUpperCase())}
                  placeholder="POT-001"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#3F3F3F]">
                  Evaluación *
                </label>
                <select
                  value={idEvaluacion}
                  onChange={(e) => setIdEvaluacion(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
                >
                  {instrumentos.map((i) => (
                    <option key={i.id} value={i.codigo}>
                      {i.codigo} · {i.nombre}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#3F3F3F]">
                  Orden (opcional)
                </label>
                <input
                  type="number"
                  value={orden}
                  onChange={(e) => setOrden(e.target.value)}
                  placeholder="Vacío"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#3F3F3F]">
                  Estado
                </label>
                <select
                  value={estado}
                  onChange={(e) =>
                    setEstado(e.target.value as "ACTIVA" | "INACTIVA")
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
                >
                  <option value="ACTIVA">ACTIVA</option>
                  <option value="INACTIVA">INACTIVA</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-semibold text-[#3F3F3F]">
                  Dimensión
                </label>
                <input
                  type="text"
                  value={dimension}
                  onChange={(e) => setDimension(e.target.value)}
                  placeholder="Conserva texto original"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#3F3F3F]">
                  Subdimensión
                </label>
                <input
                  type="text"
                  value={subdimension}
                  onChange={(e) => setSubdimension(e.target.value)}
                  placeholder="Opcional"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#3F3F3F]">
                  Dirección ítem
                </label>
                <select
                  value={direccionItem}
                  onChange={(e) =>
                    setDireccionItem(
                      e.target.value as "DIRECTA" | "INVERSA" | "N/A",
                    )
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
                >
                  <option value="N/A">N/A</option>
                  <option value="DIRECTA">DIRECTA</option>
                  <option value="INVERSA">INVERSA (informativo)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#3F3F3F]">
                Enunciado * (preserva saltos de línea para EVA-007)
              </label>
              <textarea
                required
                rows={4}
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                placeholder={"1. Primera pregunta guía...\n2. Segunda pregunta de repregunta..."}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm leading-6 text-[#3F3F3F]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-5 text-xs text-[#3F3F3F]">
              <div>
                <label className="mr-2 font-semibold">Tipo respuesta:</label>
                <input
                  type="text"
                  value={tipoRespuesta}
                  onChange={(e) => setTipoRespuesta(e.target.value)}
                  className="w-40 rounded-lg border border-slate-300 px-2.5 py-1 text-xs"
                />
              </div>
              <label className="flex items-center gap-2 font-medium">
                <input
                  type="checkbox"
                  checked={esCritica}
                  onChange={(e) => setEsCritica(e.target.checked)}
                  className="accent-[#E81C23]"
                />
                ES_CRITICA
              </label>
              <label className="flex items-center gap-2 font-medium">
                <input
                  type="checkbox"
                  checked={esControl}
                  onChange={(e) => setEsControl(e.target.checked)}
                  className="accent-[#232D5C]"
                />
                ES_CONTROL
              </label>
            </div>

            {/* Alternativas */}
            <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wide text-[#232D5C]">
                    Alternativas ({alternativas.length})
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    El valor de PUNTAJE se guarda literalmente sin invertir.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={addAlt}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-[#232D5C] hover:bg-slate-50"
                >
                  <PlusIcon className="h-3.5 w-3.5" />
                  Alternativa
                </button>
              </div>

              <div className="space-y-2">
                {alternativas.map((alt, idx) => (
                  <div
                    key={`${alt.idAlternativa}-${idx}`}
                    className="grid grid-cols-12 items-center gap-2 rounded-lg border border-slate-200 bg-white p-2"
                  >
                    <input
                      type="text"
                      value={alt.idAlternativa}
                      onChange={(e) =>
                        updateAlt(idx, {
                          idAlternativa: e.target.value.toUpperCase(),
                        })
                      }
                      placeholder="ID alt."
                      className="col-span-2 rounded border border-slate-200 px-2 py-1.5 font-mono text-[11px]"
                    />
                    <input
                      type="number"
                      value={alt.orden}
                      onChange={(e) =>
                        updateAlt(idx, { orden: Number(e.target.value) || 1 })
                      }
                      aria-label="Orden alternativa"
                      className="col-span-1 rounded border border-slate-200 px-2 py-1.5 text-center text-xs"
                    />
                    <input
                      type="text"
                      value={alt.alternativa}
                      onChange={(e) =>
                        updateAlt(idx, { alternativa: e.target.value })
                      }
                      placeholder="Texto de la opción"
                      className="col-span-5 rounded border border-slate-200 px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="number"
                      step="0.5"
                      value={alt.puntaje}
                      onChange={(e) =>
                        updateAlt(idx, { puntaje: e.target.value })
                      }
                      aria-label="Puntaje literal"
                      placeholder="Pts"
                      className="col-span-2 rounded border border-slate-200 px-2 py-1.5 text-center font-mono text-xs font-semibold text-[#232D5C]"
                    />
                    <select
                      value={alt.estado}
                      onChange={(e) =>
                        updateAlt(idx, {
                          estado: e.target.value as "ACTIVA" | "INACTIVA",
                        })
                      }
                      className="col-span-1 rounded border border-slate-200 px-1 py-1.5 text-[10px]"
                    >
                      <option value="ACTIVA">ACT</option>
                      <option value="INACTIVA">INA</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => removeAlt(idx)}
                      aria-label="Quitar alternativa"
                      className="col-span-1 flex justify-center text-slate-400 hover:text-[#E81C23]"
                    >
                      <XIcon className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-6 py-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-[#3F3F3F]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="rounded-lg bg-[#232D5C] px-5 py-2 text-sm font-semibold text-white disabled:opacity-60"
            >
              {isPending ? "Guardando..." : "Guardar pregunta"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
