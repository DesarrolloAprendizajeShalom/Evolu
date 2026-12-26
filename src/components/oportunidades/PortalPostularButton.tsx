"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangleIcon, XIcon } from "@/components/icons";
import { postularOportunidadAction } from "@/app/(evolu)/oportunidades/actions";

export interface PreguntaFiltroItem {
  pregunta: string;
  requerida: boolean;
}

function normalizePreguntas(raw: unknown): PreguntaFiltroItem[] {
  if (!Array.isArray(raw)) return [];
  const items: PreguntaFiltroItem[] = [];
  for (const item of raw) {
    if (typeof item === "string" && item.trim()) {
      items.push({ pregunta: item.trim(), requerida: true });
      continue;
    }
    if (item && typeof item === "object" && "pregunta" in item) {
      const p = String((item as { pregunta: unknown }).pregunta ?? "").trim();
      if (!p) continue;
      items.push({
        pregunta: p,
        requerida: Boolean((item as { requerida?: unknown }).requerida ?? true),
      });
    }
  }
  return items;
}

export function PortalPostularButton({
  oportunidadId,
  titulo,
  puestoObjetivo,
  codigoVacante,
  elegibleCriterios,
  motivosObservacion,
  preguntasFiltro,
  portalRecepcionHabilitado,
  vigenteHoy,
  canPostular = true,
  miPostulacion,
}: {
  oportunidadId: string;
  titulo: string;
  puestoObjetivo: string;
  codigoVacante: string;
  elegibleCriterios: boolean;
  motivosObservacion: string[];
  preguntasFiltro: unknown[];
  portalRecepcionHabilitado: boolean;
  vigenteHoy: boolean;
  canPostular?: boolean;
  miPostulacion: {
    id: string;
    codigo_solicitud: string;
    codigo_expediente: string | null;
    estado: string;
    etapa_actual: string;
  } | null;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const preguntas = normalizePreguntas(preguntasFiltro);
  const [respuestas, setRespuestas] = useState<Record<number, string>>({});

  if (miPostulacion) {
    const labelEstado =
      miPostulacion.estado === "aprobada"
        ? `Aprobada · ${miPostulacion.codigo_expediente ?? miPostulacion.codigo_solicitud}`
        : miPostulacion.estado === "rechazada"
          ? `Observada · ${miPostulacion.codigo_solicitud}`
          : `En revisión · ${miPostulacion.codigo_solicitud}`;
    const style =
      miPostulacion.estado === "aprobada"
        ? "bg-emerald-50 text-emerald-800 ring-emerald-200"
        : miPostulacion.estado === "rechazada"
          ? "bg-rose-50 text-[#E81C23] ring-[#E81C23]/30"
          : "bg-blue-50 text-[#232D5C] ring-blue-200";

    return (
      <span
        className={`inline-flex items-center rounded-lg px-3 py-1.5 text-xs font-semibold ring-1 ring-inset ${style}`}
      >
        {labelEstado}
      </span>
    );
  }

  if (successMsg) {
    return (
      <span className="inline-flex items-center rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-200 ring-inset">
        Solicitud enviada
      </span>
    );
  }

  if (!canPostular) {
    return (
      <span className="inline-flex items-center rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-600">
        Solo lectura (Evaluador)
      </span>
    );
  }

  if (!portalRecepcionHabilitado) {
    return (
      <span className="inline-flex items-center rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-600">
        Recepción pausada
      </span>
    );
  }

  if (!vigenteHoy) {
    return (
      <span className="inline-flex items-center rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-600">
        Fuera de vigencia
      </span>
    );
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const payloadRespuestas = preguntas.map((p, idx) => ({
        pregunta: p.pregunta,
        respuesta: (respuestas[idx] ?? "").trim(),
      }));
      const res = await postularOportunidadAction({
        oportunidadId,
        respuestasFiltro: payloadRespuestas,
      });
      if (!res.ok) {
        setError(res.error ?? "No se pudo enviar tu postulación.");
        return;
      }
      setSuccessMsg(res.message ?? "Solicitud enviada.");
      setOpen(false);
      router.refresh();
    });
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
        className="inline-flex items-center rounded-lg bg-[#232D5C] px-3.5 py-2 text-xs font-semibold text-white shadow-2xs transition hover:bg-[#1b2349]"
      >
        Postular ahora
      </button>

      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4"
          onKeyDown={(e) => {
            if (e.key === "Escape") setOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <p className="font-mono text-xs font-semibold text-[#E81C23]/85">
                  {codigoVacante}
                </p>
                <h3 className="mt-1 text-lg font-bold text-[#232D5C]">
                  Confirmar postulación
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  {titulo} · Objetivo:{" "}
                  <strong className="text-[#3F3F3F]">{puestoObjetivo}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Cerrar modal"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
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

              {!elegibleCriterios && motivosObservacion.length > 0 ? (
                <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
                  <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <div>
                    <p className="font-semibold">
                      Se registrarán observaciones automáticas para revisión D&amp;A
                    </p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-4">
                      {motivosObservacion.map((m) => (
                        <li key={m}>{m}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              ) : (
                <p className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-900">
                  Tu perfil cumple los criterios base de antigüedad, puesto,
                  edad e historial disciplinario según el padrón ERP vigente.
                </p>
              )}

              {preguntas.length > 0 ? (
                <div className="space-y-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[#232D5C]">
                    Preguntas filtro de la convocatoria
                  </p>
                  {preguntas.map((p, idx) => (
                    <div key={`${p.pregunta}-${idx}`}>
                      <label className="block text-xs font-medium text-[#3F3F3F]">
                        {p.pregunta} {p.requerida ? "*" : "(opcional)"}
                      </label>
                      <textarea
                        rows={2}
                        required={p.requerida}
                        value={respuestas[idx] ?? ""}
                        onChange={(e) =>
                          setRespuestas((prev) => ({
                            ...prev,
                            [idx]: e.target.value,
                          }))
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-[#3F3F3F] outline-none focus:border-[#232D5C]"
                      />
                    </div>
                  ))}
                </div>
              ) : null}

              <p className="text-[11px] leading-5 text-slate-500">
                Al confirmar, Desarrollo y Aprendizaje recibirá tu solicitud
                con los datos vigentes de tu agencia y encargado asignado.
              </p>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-[#3F3F3F] hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="rounded-lg bg-[#232D5C] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#1b2349] disabled:opacity-60"
                >
                  {isPending ? "Enviando..." : "Confirmar y postular"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </>
  );
}
