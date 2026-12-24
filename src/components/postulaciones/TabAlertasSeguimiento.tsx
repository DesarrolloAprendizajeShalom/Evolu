"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangleIcon } from "@/components/icons";
import type {
  EvaluacionAsignacion,
  EvaluacionInstrumento,
  EvaluacionPuestoConfig,
  PlazosYAlertasData,
  PostulacionDetalle,
} from "@/lib/supabase/database.types";
import {
  computeEvalSummary,
  findExpedienteActivoMismoPuesto,
  formatDateShortEs,
  getAgenciaNombre,
  getDiasTranscurridos,
  getPuestoObjetivo,
} from "./helpers";

export function TabAlertasSeguimiento({
  postulaciones,
  instrumentos,
  puestoConfigs,
  plazosYAlertas,
  asignaciones,
  referenceNowMs,
  onAbrirFichaDA,
  onGestionarExpediente,
}: {
  postulaciones: PostulacionDetalle[];
  instrumentos: EvaluacionInstrumento[];
  puestoConfigs: EvaluacionPuestoConfig[];
  plazosYAlertas: PlazosYAlertasData;
  asignaciones: EvaluacionAsignacion[];
  referenceNowMs: number;
  onAbrirFichaDA: (row: PostulacionDetalle) => void;
  onGestionarExpediente: (row: PostulacionDetalle) => void;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [subTab, setSubTab] = useState<"alertas_da" | "seguimiento_exp">(
    "alertas_da",
  );

  const solicitudesPendientes = useMemo(
    () => postulaciones.filter((p) => p.estado === "pendiente_validacion"),
    [postulaciones],
  );

  const alertasAntecedentes = useMemo(() => {
    return solicitudesPendientes
      .map((sol) => ({
        solicitud: sol,
        previo: findExpedienteActivoMismoPuesto(sol, postulaciones),
      }))
      .filter(
        (item): item is { solicitud: PostulacionDetalle; previo: PostulacionDetalle } =>
          Boolean(item.previo),
      );
  }, [solicitudesPendientes, postulaciones]);

  const expedientesSeguimiento = useMemo(() => {
    return postulaciones
      .filter(
        (p) =>
          p.estado === "aprobada" &&
          p.estado_expediente !== "anulada" &&
          p.estado_expediente !== "promovida",
      )
      .map((exp) => ({
        expediente: exp,
        evalSummary: computeEvalSummary(
          exp.id,
          asignaciones,
          instrumentos,
          getPuestoObjetivo(exp),
          puestoConfigs,
        ),
        dias: getDiasTranscurridos(exp.updated_at, referenceNowMs),
      }))
      .filter(
        (item) =>
          item.evalSummary.vencidas > 0 ||
          item.evalSummary.sinAsignar > 0 ||
          item.dias >= plazosYAlertas.dias_respuesta_default,
      );
  }, [postulaciones, asignaciones, instrumentos, puestoConfigs, plazosYAlertas, referenceNowMs]);

  return (
    <div className="space-y-5">
      {/* Cabecera */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-bold text-[#232D5C]">
            Alertas y seguimiento
          </h2>
          <p className="text-xs text-[#3F3F3F]/75">
            Prioriza solicitudes pendientes de D&amp;A, duplicidad de
            postulaciones y expedientes con evaluaciones atrasadas.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isPending}
            onClick={() => startTransition(() => router.refresh())}
            className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#3F3F3F] shadow-2xs transition hover:bg-slate-50"
          >
            {isPending ? "Actualizando..." : "Actualizar alertas"}
          </button>

          <Link
            href="/dashboard-postulaciones"
            className="rounded-lg bg-[#232D5C] px-3.5 py-2 text-xs font-semibold text-white shadow-2xs transition hover:bg-[#1b2349]"
          >
            Ver dashboard
          </Link>
        </div>
      </div>

      {/* Banner de advertencia ámbar */}
      <div className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
        <AlertTriangleIcon className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
        <div>
          <p className="font-semibold">
            {alertasAntecedentes.length === 0
              ? "0 solicitudes pendientes presentan postulación vigente al mismo puesto"
              : `${alertasAntecedentes.length} solicitud(es) pendiente(s) ya cuentan con una postulación vigente al mismo puesto bajo otra convocatoria`}
          </p>
          <p className="mt-1 leading-5 text-amber-900">
            Regla de control interno: EVOLU bloquea automáticamente la
            aprobación de un segundo expediente activo hacia el mismo puesto
            objetivo para evitar duplicidad de evaluaciones y procesos paralelos.
          </p>
        </div>
      </div>

      {/* Sub-pestañas */}
      <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1">
        <button
          type="button"
          onClick={() => setSubTab("alertas_da")}
          className={`rounded-lg px-4 py-1.5 text-xs font-semibold transition ${
            subTab === "alertas_da"
              ? "bg-white text-[#232D5C] shadow-2xs"
              : "text-[#3F3F3F]/75 hover:text-[#3F3F3F]"
          }`}
        >
          Alertas de D&amp;A ({solicitudesPendientes.length + alertasAntecedentes.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab("seguimiento_exp")}
          className={`rounded-lg px-4 py-1.5 text-xs font-semibold transition ${
            subTab === "seguimiento_exp"
              ? "bg-white text-[#232D5C] shadow-2xs"
              : "text-[#3F3F3F]/75 hover:text-[#3F3F3F]"
          }`}
        >
          Seguimiento de expedientes ({expedientesSeguimiento.length})
        </button>
      </div>

      {subTab === "alertas_da" ? (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Columna izquierda: Solicitudes por atender */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#232D5C]">
                Solicitudes por atender
              </h3>
              <span className="rounded-full bg-[#E81C23]/15 px-2.5 py-0.5 text-xs font-semibold text-[#E81C23]">
                {solicitudesPendientes.length}
              </span>
            </div>

            {solicitudesPendientes.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
                No hay solicitudes pendientes de validación en este momento.
              </div>
            ) : (
              <div className="space-y-3">
                {solicitudesPendientes.map((sol) => {
                  const dias = getDiasTranscurridos(
                    sol.created_at,
                    referenceNowMs,
                  );
                  const horas = Math.max(
                    0,
                    Math.floor(
                      (referenceNowMs - new Date(sol.created_at).getTime()) /
                        3600000,
                    ),
                  );
                  const superaUmbral =
                    horas >= plazosYAlertas.alerta_solicitud_horas;
                  const supera7Dias = dias >= 7;

                  return (
                    <article
                      key={sol.id}
                      className="rounded-xl border border-[#E81C23]/30 bg-rose-50/40 p-4 shadow-2xs"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold text-[#232D5C]">
                            {sol.colaborador?.nombres_apellidos ??
                              "Colaborador"}
                          </p>
                          <p className="mt-0.5 text-xs text-[#3F3F3F]/80">
                            {sol.oportunidad?.titulo ?? "Convocatoria"} (
                            <span className="font-mono">
                              {sol.oportunidad?.codigo_vacante ?? "—"}
                            </span>
                            )
                          </p>
                        </div>

                        {supera7Dias ? (
                          <span className="rounded-full bg-[#E81C23]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#E81C23]">
                            7 días o más ({dias}d)
                          </span>
                        ) : superaUmbral ? (
                          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                            Más de {plazosYAlertas.alerta_solicitud_horas} h ({horas} h)
                          </span>
                        ) : (
                          <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-medium text-slate-600 ring-1 ring-slate-200">
                            Hace {dias} día(s)
                          </span>
                        )}
                      </div>

                      <div className="mt-3 flex items-center justify-between text-xs">
                        <span className="text-slate-500">
                          Registro: {formatDateShortEs(sol.created_at)} ·{" "}
                          {getAgenciaNombre(sol)}
                        </span>
                        <button
                          type="button"
                          onClick={() => onAbrirFichaDA(sol)}
                          className="font-semibold text-[#232D5C] hover:underline"
                        >
                          Abrir ficha D&amp;A →
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Columna derecha: Alertas de antecedentes */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#232D5C]">
                Alertas de antecedentes
              </h3>
              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                {alertasAntecedentes.length}
              </span>
            </div>

            {alertasAntecedentes.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
                Sin conflictos de expedientes activos al mismo puesto objetivo.
              </div>
            ) : (
              <div className="space-y-3">
                {alertasAntecedentes.map(({ solicitud, previo }) => (
                  <article
                    key={solicitud.id}
                    className="rounded-xl border border-amber-300 bg-amber-50/70 p-4 shadow-2xs"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <span className="inline-flex rounded bg-amber-200/70 px-2 py-0.5 text-[11px] font-semibold text-amber-950">
                          Postulación vigente al mismo puesto
                        </span>
                        <p className="mt-1.5 font-semibold text-[#232D5C]">
                          {solicitud.colaborador?.nombres_apellidos ??
                            "Colaborador"}
                        </p>
                        <p className="mt-0.5 text-xs text-[#3F3F3F]/85">
                          Puesto objetivo:{" "}
                          <strong>{getPuestoObjetivo(solicitud)}</strong> ·
                          Expediente previo:{" "}
                          <span className="font-mono font-semibold">
                            {previo.codigo_expediente ??
                              previo.codigo_solicitud}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 flex items-center justify-between text-xs">
                      <span className="text-amber-900">
                        Solicitud nueva: {solicitud.codigo_solicitud}
                      </span>
                      <button
                        type="button"
                        onClick={() => onAbrirFichaDA(solicitud)}
                        className="font-semibold text-[#232D5C] hover:underline"
                      >
                        Revisar solicitud →
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : (
        <section className="space-y-3">
          {expedientesSeguimiento.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
              Todos los expedientes activos se encuentran al día en evaluaciones
              y plazos.
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {expedientesSeguimiento.map(
                ({ expediente, evalSummary, dias }) => (
                  <article
                    key={expediente.id}
                    className="flex items-start justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-2xs"
                  >
                    <div>
                      <p className="font-mono text-xs font-semibold text-[#232D5C]">
                        {expediente.codigo_expediente ??
                          expediente.codigo_solicitud}
                      </p>
                      <p className="mt-0.5 font-semibold text-[#3F3F3F]">
                        {expediente.colaborador?.nombres_apellidos ??
                          "Colaborador"}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {getPuestoObjetivo(expediente)} · {evalSummary.completadas}
                        /{evalSummary.totalObligatorias} evals ·{" "}
                        {evalSummary.vencidas} vencidas · Sin movimiento{" "}
                        {dias}d
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => onGestionarExpediente(expediente)}
                      className="shrink-0 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#232D5C] hover:bg-slate-50"
                    >
                      Gestionar →
                    </button>
                  </article>
                ),
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
