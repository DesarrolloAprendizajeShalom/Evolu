"use client";

import { useActionState, useState } from "react";
import { AlertTriangleIcon, XIcon } from "@/components/icons";
import { PostulacionStatusBadge } from "@/components/ui/primitives";
import {
  MOTIVO_DESCARTE_LABELS,
  type MotivoDescarte,
  type MotivoDescarteCatalogItem,
  type PostulacionDetalle,
} from "@/lib/supabase/database.types";
import {
  revisarPostulacionAction,
  type PostulacionActionResult,
} from "@/app/(evolu)/postulaciones/actions";
import {
  extractCriteriosAuto,
  findExpedienteActivoMismoPuesto,
  getAgenciaNombre,
  getPuestoObjetivo,
  maskDni,
} from "./helpers";

const INITIAL_ACTION: PostulacionActionResult = { ok: false };

export function ModalRevisarSolicitud({
  solicitud,
  todasPostulaciones,
  motivosDescarte,
  diasPlazoDefault,
  canReview,
  onClose,
  onCompleted,
}: {
  solicitud: PostulacionDetalle;
  todasPostulaciones: PostulacionDetalle[];
  motivosDescarte: MotivoDescarteCatalogItem[];
  diasPlazoDefault: number;
  canReview: boolean;
  onClose: () => void;
  onCompleted: (result: PostulacionActionResult) => void;
}) {
  const [decisionMode, setDecisionMode] = useState<"aprobar" | "rechazar">(
    solicitud.cumple_criterios_auto ? "aprobar" : "rechazar",
  );
  const [motivoDescarte, setMotivoDescarte] = useState<MotivoDescarte | "">(
    solicitud.motivo_descarte ?? "",
  );
  const [observacionDa, setObservacionDa] = useState(
    solicitud.observacion_da ?? "",
  );

  const [reviewState, reviewAction, isReviewing] = useActionState(
    async (prev: PostulacionActionResult, formData: FormData) => {
      const res = await revisarPostulacionAction(prev, formData);
      if (res.ok) {
        onCompleted(res);
      }
      return res;
    },
    INITIAL_ACTION,
  );

  const expedienteDuplicado = findExpedienteActivoMismoPuesto(
    solicitud,
    todasPostulaciones,
  );
  const criterios = extractCriteriosAuto(solicitud);
  const agencia = getAgenciaNombre(solicitud);
  const puestoObjetivo = getPuestoObjetivo(solicitud);
  const respuestasFiltro = Array.isArray(solicitud.respuestas_filtro)
    ? (solicitud.respuestas_filtro as Array<{ pregunta?: unknown; respuesta?: unknown }>).filter(
        (r) =>
          r &&
          typeof r === "object" &&
          (String(r.pregunta ?? "").trim() || String(r.respuesta ?? "").trim()),
      )
    : [];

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
        className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#E81C23]/85">
              {solicitud.codigo_solicitud} ·{" "}
              {solicitud.oportunidad?.codigo_vacante ?? "Sin convocatoria"}
              {solicitud.codigo_expediente
                ? ` · ${solicitud.codigo_expediente}`
                : ""}
            </p>
            <h2 className="mt-1 text-lg font-bold text-[#232D5C]">
              {solicitud.colaborador?.nombres_apellidos ?? "Colaborador"}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              DNI {maskDni(solicitud.colaborador?.dni)} · {agencia} · Puesto
              objetivo: <strong className="text-[#3F3F3F]">{puestoObjetivo}</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-[#3F3F3F]"
          >
            <XIcon className="h-4 w-4" />
          </button>
        </div>

        {/* Agencia y encargado detectado + Estado */}
        <div className="mt-4 grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs sm:grid-cols-3">
          <div>
            <span className="text-slate-500">Agencia detectada</span>
            <p className="mt-0.5 font-semibold text-[#232D5C]">{agencia}</p>
          </div>
          <div>
            <span className="text-slate-500">Encargado asignado</span>
            <p className="mt-0.5 font-semibold text-[#232D5C]">
              {solicitud.encargado?.nombre_completo ?? "Por asignar"}
            </p>
          </div>
          <div>
            <span className="text-slate-500">Estado actual</span>
            <div className="mt-0.5">
              <PostulacionStatusBadge value={solicitud.estado} />
            </div>
          </div>
        </div>

        {/* Advertencia de expediente duplicado vigente */}
        {expedienteDuplicado ? (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950">
            <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div>
              <p className="font-semibold">
                Alerta de antecedentes: ya existe un expediente activo al mismo
                puesto
              </p>
              <p className="mt-0.5 leading-5">
                El colaborador ya tiene el expediente vigente{" "}
                <strong className="font-mono">
                  {expedienteDuplicado.codigo_expediente ??
                    expedienteDuplicado.codigo_solicitud}
                </strong>{" "}
                ({expedienteDuplicado.oportunidad?.codigo_vacante ?? "Histórico"})
                para <strong>{puestoObjetivo}</strong>. No se permite aprobar un
                segundo expediente activo al mismo puesto objetivo.
              </p>
            </div>
          </div>
        ) : null}

        {/* Criterios automáticos */}
        <div className="mt-4 space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[#232D5C]">
              Validación automática de criterios ERP
            </h3>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                solicitud.cumple_criterios_auto
                  ? "bg-emerald-50 text-emerald-800"
                  : "bg-[#E81C23]/15 text-[#E81C23]"
              }`}
            >
              {solicitud.cumple_criterios_auto
                ? "Cumple criterios"
                : "No cumple criterios"}
            </span>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            {criterios.map((item) => (
              <div
                key={item.clave}
                className="flex items-start justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
              >
                <div>
                  <p className="font-semibold text-[#3F3F3F]">{item.label}</p>
                  <p className="text-[11px] text-slate-500">{item.detalle}</p>
                </div>
                <span
                  className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                    item.cumple === true
                      ? "bg-emerald-50 text-emerald-700"
                      : item.cumple === false
                        ? "bg-[#E81C23]/15 text-[#E81C23]"
                        : "bg-slate-100 text-slate-500"
                  }`}
                >
                  {item.cumple === true
                    ? "OK"
                    : item.cumple === false
                      ? "Observado"
                      : "N/D"}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Respuestas a preguntas filtro */}
        {respuestasFiltro.length > 0 ? (
          <div className="mt-4 space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[#232D5C]">
              Respuestas filtro de la convocatoria ({respuestasFiltro.length})
            </h3>
            <div className="space-y-2">
              {respuestasFiltro.map((item, idx) => (
                <div
                  key={`${String(item.pregunta ?? "")}-${idx}`}
                  className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs"
                >
                  <p className="font-semibold text-[#232D5C]">
                    {String(item.pregunta ?? `Pregunta ${idx + 1}`)}
                  </p>
                  <p className="mt-0.5 whitespace-pre-line text-[#3F3F3F]">
                    {String(item.respuesta ?? "").trim() || "Sin respuesta"}
                  </p>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {/* Formulario de decisión D&A */}
        {solicitud.estado === "pendiente_validacion" && canReview ? (
          <form action={reviewAction} className="mt-5 space-y-4 border-t border-slate-100 pt-4">
            <input type="hidden" name="postulacion_id" value={solicitud.id} />
            <input type="hidden" name="decision" value={decisionMode} />

            {reviewState.error ? (
              <div
                role="alert"
                className="rounded-lg border border-[#E81C23]/50 bg-[#E81C23]/15 px-3.5 py-2.5 text-xs font-medium text-[#3F3F3F]"
              >
                {reviewState.error}
              </div>
            ) : null}

            <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setDecisionMode("aprobar")}
                className={`rounded-md py-2 text-xs font-semibold transition ${
                  decisionMode === "aprobar"
                    ? "bg-white text-[#232D5C] shadow-2xs"
                    : "text-slate-600 hover:text-[#3F3F3F]"
                }`}
              >
                Aprobar y generar POS-
              </button>
              <button
                type="button"
                onClick={() => setDecisionMode("rechazar")}
                className={`rounded-md py-2 text-xs font-semibold transition ${
                  decisionMode === "rechazar"
                    ? "bg-[#E81C23]/85 text-white shadow-2xs"
                    : "text-slate-600 hover:text-[#3F3F3F]"
                }`}
              >
                Rechazar solicitud
              </button>
            </div>

            {decisionMode === "aprobar" ? (
              <p className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-900">
                Al aprobar se generará el código de expediente{" "}
                <strong>POS-XXXXXXXX</strong>, cambiará a etapa{" "}
                <strong>Evaluaciones</strong> y se programarán automáticamente
                las evaluaciones activas y obligatorias configuradas en la
                matriz de <strong>{puestoObjetivo}</strong> (plazo base{" "}
                {diasPlazoDefault} días o el definido por instrumento).
              </p>
            ) : (
              <div>
                <label
                  htmlFor="motivo_descarte"
                  className="block text-xs font-semibold text-[#3F3F3F]"
                >
                  Motivo de descarte estandarizado *
                </label>
                <select
                  id="motivo_descarte"
                  name="motivo_descarte"
                  required
                  value={motivoDescarte}
                  onChange={(e) =>
                    setMotivoDescarte(e.target.value as MotivoDescarte | "")
                  }
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#3F3F3F] outline-none focus:border-[#232D5C]"
                >
                  <option value="">Selecciona un motivo...</option>
                  {motivosDescarte.map((item) => (
                    <option key={item.codigo} value={item.codigo}>
                      {item.etiqueta}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label
                htmlFor="observacion_da"
                className="block text-xs font-semibold text-[#3F3F3F]"
              >
                Observación D&amp;A{" "}
                {decisionMode === "rechazar" ? (
                  <span className="text-[#E81C23]">*</span>
                ) : (
                  <span className="font-normal text-slate-400">(opcional)</span>
                )}
              </label>
              <textarea
                id="observacion_da"
                name="observacion_da"
                rows={2}
                required={decisionMode === "rechazar"}
                value={observacionDa}
                onChange={(e) => setObservacionDa(e.target.value)}
                placeholder={
                  decisionMode === "rechazar"
                    ? "Obligatorio: indica el sustento de rechazo..."
                    : "Comentario interno de D&A sobre esta validación..."
                }
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#3F3F3F] outline-none focus:border-[#232D5C]"
              />
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-[#3F3F3F] hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={
                  isReviewing ||
                  (decisionMode === "aprobar" && Boolean(expedienteDuplicado))
                }
                className={`rounded-lg px-4 py-2 text-xs font-semibold text-white transition disabled:cursor-not-allowed disabled:opacity-55 ${
                  decisionMode === "aprobar"
                    ? "bg-[#232D5C] hover:bg-[#1b2349]"
                    : "bg-[#E81C23]/90 hover:bg-[#E81C23]"
                }`}
              >
                {isReviewing
                  ? "Procesando..."
                  : decisionMode === "aprobar"
                    ? "Aprobar y abrir expediente"
                    : "Confirmar rechazo"}
              </button>
            </div>
          </form>
        ) : (
          <div className="mt-5 space-y-2 border-t border-slate-100 pt-4 text-xs text-slate-600">
            {solicitud.motivo_descarte ? (
              <p>
                <strong>Motivo de descarte:</strong>{" "}
                {MOTIVO_DESCARTE_LABELS[solicitud.motivo_descarte]}
              </p>
            ) : null}
            <p>
              <strong>Observación D&amp;A:</strong>{" "}
              {solicitud.observacion_da ?? "Sin observaciones registradas."}
            </p>
            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-[#3F3F3F] hover:bg-slate-50"
              >
                Cerrar
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
