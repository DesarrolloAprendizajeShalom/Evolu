"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangleIcon } from "@/components/icons";
import type { OrdenRubrica } from "@/lib/evaluaciones/config";
import { ordenarAlternativas } from "@/lib/evaluaciones/scoring";
import type { RolUsuario } from "@/lib/supabase/database.types";
import type { EvaluacionEjecucionData } from "@/lib/supabase/queries";
import {
  enviarEvaluacionAction,
  iniciarEvaluacionAction,
} from "@/app/(evolu)/evaluaciones/actions";

function formatMMSS(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

const RUBRICA_BTN_STYLES: Record<number, { idle: string; selected: string }> = {
  0: {
    idle: "border-rose-200 bg-rose-50/40 text-rose-800 hover:bg-rose-50",
    selected: "border-[#E81C23] bg-[#E81C23] text-white shadow-xs",
  },
  1: {
    idle: "border-amber-200 bg-amber-50/40 text-amber-900 hover:bg-amber-50",
    selected: "border-amber-600 bg-amber-600 text-white shadow-xs",
  },
  2: {
    idle: "border-blue-200 bg-blue-50/40 text-[#232D5C] hover:bg-blue-50",
    selected: "border-[#232D5C] bg-[#232D5C] text-white shadow-xs",
  },
  3: {
    idle: "border-emerald-200 bg-emerald-50/40 text-emerald-800 hover:bg-emerald-50",
    selected: "border-emerald-700 bg-emerald-700 text-white shadow-xs",
  },
};

export function EvaluationRunner({
  data,
  rol,
  usuarioId,
  backHref,
}: {
  data: EvaluacionEjecucionData;
  rol: RolUsuario;
  usuarioId: string;
  backHref: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const { asignacion, preguntas, respuestasGuardadas, ordenRubrica } = data;
  const instrumento = asignacion.instrumento;
  const codigoEva = (instrumento?.codigo ?? "EVA").toUpperCase();
  const isCompleted = asignacion.estado === "completada";
  const isStaff = rol === "admin" || rol === "desarrollador";
  const isPostulante = rol === "postulante";
  const isInterviewMode =
    isStaff &&
    (codigoEva === "EVA-004" ||
      codigoEva === "EVA-007" ||
      instrumento?.tipo === "competencias");
  const showNotesPerItem = isStaff || rol === "evaluador";
  const duracionMin = instrumento?.duracion_minutos ?? null;
  const draftKey = `evolu:eval-draft:${usuarioId}:${asignacion.id}`;

  // Estado inicial desde respuestas guardadas
  const [seleccion, setSeleccion] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    for (const r of respuestasGuardadas) {
      map[r.pregunta_id] = r.alternativa_id;
    }
    return map;
  });
  const [notasPorItem, setNotasPorItem] = useState<Record<string, string>>(
    () => {
      const map: Record<string, string> = {};
      for (const r of respuestasGuardadas) {
        if (r.notas_evidencia) map[r.pregunta_id] = r.notas_evidencia;
      }
      return map;
    },
  );
  const [notasGenerales, setNotasGenerales] = useState(
    asignacion.notas_evidencia ?? "",
  );
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);
  const [draftRecoveredAt, setDraftRecoveredAt] = useState<string | null>(null);
  const [draftHydrated, setDraftHydrated] = useState(false);

  // Recuperar borrador local tras recarga o pérdida de señal en agencia
  useEffect(() => {
    if (isCompleted) {
      try {
        window.localStorage.removeItem(draftKey);
      } catch {
        // ignore storage errors
      }
      return;
    }
    try {
      const raw = window.localStorage.getItem(draftKey);
      if (raw) {
        const parsed = JSON.parse(raw) as {
          seleccion?: Record<string, string>;
          notasPorItem?: Record<string, string>;
          notasGenerales?: string;
          savedAt?: string;
        };
        const validAltsByPreg = new Map(
          preguntas.map((p) => [
            p.id,
            new Set(p.alternativas.filter((a) => a.estado === "ACTIVA").map((a) => a.id)),
          ]),
        );
        let recoveredAny = false;
        if (parsed.seleccion && typeof parsed.seleccion === "object") {
          const cleanSel: Record<string, string> = {};
          for (const [pId, aId] of Object.entries(parsed.seleccion)) {
            if (validAltsByPreg.get(pId)?.has(aId)) {
              cleanSel[pId] = aId;
              recoveredAny = true;
            }
          }
          if (Object.keys(cleanSel).length > 0) {
            // eslint-disable-next-line react-hooks/set-state-in-effect
            setSeleccion((prev) => ({ ...cleanSel, ...prev }));
          }
        }
        if (parsed.notasPorItem && typeof parsed.notasPorItem === "object") {
          const cleanNotas: Record<string, string> = {};
          for (const [pId, txt] of Object.entries(parsed.notasPorItem)) {
            if (validAltsByPreg.has(pId) && typeof txt === "string" && txt.trim()) {
              cleanNotas[pId] = txt;
              recoveredAny = true;
            }
          }
          if (Object.keys(cleanNotas).length > 0) {
            setNotasPorItem((prev) => ({ ...cleanNotas, ...prev }));
          }
        }
        if (typeof parsed.notasGenerales === "string" && parsed.notasGenerales.trim()) {
          setNotasGenerales((prev) => prev || parsed.notasGenerales || "");
          recoveredAny = true;
        }
        if (recoveredAny) {
          setDraftRecoveredAt(
            typeof parsed.savedAt === "string" ? parsed.savedAt : new Date().toISOString(),
          );
        }
      }
    } catch {
      // ignore corrupted draft
    } finally {
      setDraftHydrated(true);
    }
  }, [draftKey, isCompleted, preguntas]);

  // Autosave en localStorage mientras no esté completada
  useEffect(() => {
    if (!draftHydrated || isCompleted) return;
    const hasData =
      Object.keys(seleccion).length > 0 ||
      Object.values(notasPorItem).some((v) => v.trim().length > 0) ||
      notasGenerales.trim().length > 0;
    if (!hasData) return;
    try {
      window.localStorage.setItem(
        draftKey,
        JSON.stringify({
          seleccion,
          notasPorItem,
          notasGenerales,
          savedAt: new Date().toISOString(),
        }),
      );
    } catch {
      // ignore quota/private mode errors
    }
  }, [draftHydrated, isCompleted, draftKey, seleccion, notasPorItem, notasGenerales]);

  // Cronómetro persistente (solo si duracion_minutos > 0 y no está completada)
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(() => {
    if (!duracionMin || isCompleted) return null;
    if (!data.iniciadoAt) return duracionMin * 60;
    const elapsedSec = Math.floor(
      (data.serverNowMs - new Date(data.iniciadoAt).getTime()) / 1000,
    );
    return Math.max(0, duracionMin * 60 - Math.max(0, elapsedSec));
  });

  useEffect(() => {
    if (!duracionMin || isCompleted) return;
    if (!data.iniciadoAt) {
      void iniciarEvaluacionAction(asignacion.id);
    }
    const interval = window.setInterval(() => {
      setRemainingSeconds((prev) =>
        prev === null ? null : Math.max(0, prev - 1),
      );
    }, 1000);
    return () => window.clearInterval(interval);
  }, [duracionMin, isCompleted, data.iniciadoAt, asignacion.id]);

  const orderedPreguntas = useMemo(() => {
    const modo = (
      isInterviewMode || codigoEva === "EVA-006" ? ordenRubrica : "orden_excel"
    ) as OrdenRubrica;
    return preguntas.map((p) => {
      const activas = p.alternativas.filter((a) => a.estado === "ACTIVA");
      if (isPostulante || activas.some((a) => a.puntaje === null)) {
        return {
          ...p,
          alternativasOrdenadas: [...activas].sort(
            (a, b) =>
              a.orden - b.orden ||
              a.id_alternativa.localeCompare(b.id_alternativa),
          ),
        };
      }
      return {
        ...p,
        alternativasOrdenadas: ordenarAlternativas(
          activas.map((a) => ({ ...a, puntaje: Number(a.puntaje ?? 0) })),
          modo,
        ),
      };
    });
  }, [preguntas, ordenRubrica, isInterviewMode, codigoEva, isPostulante]);

  const respondidasCount = orderedPreguntas.filter((p) =>
    Boolean(seleccion[p.id]),
  ).length;
  const totalCount = orderedPreguntas.length;
  const pctProgreso =
    totalCount > 0 ? Math.round((respondidasCount / totalCount) * 100) : 0;

  const resumenScoring = (asignacion.resumen_scoring ?? {}) as {
    semaforo?: string;
    esLecturaRiesgo?: boolean;
    porDimension?: Array<{
      clave: string;
      etiqueta: string;
      porcentajeAplicado: number;
      puntajeObtenido: number;
      minPosible: number;
      maxPosible: number;
      semaforo: string;
    }>;
    itemsEnAlerta?: Array<{
      idPregunta: string;
      puntaje: number;
      alternativa: string;
    }>;
    control?: {
      itemsTotal: number;
      incluidoEnPuntajePrincipal: boolean;
      puntajeObtenido: number;
      minPosible: number;
      maxPosible: number;
      porcentajeBruto: number;
    };
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const faltantes = orderedPreguntas.filter((p) => !seleccion[p.id]);
    if (faltantes.length > 0) {
      setSubmitError(
        `Aún faltan ${faltantes.length} pregunta(s) por responder antes de enviar.`,
      );
      return;
    }

    startTransition(async () => {
      const payloadRespuestas = orderedPreguntas.map((p) => {
        const altId = seleccion[p.id];
        const altObj = p.alternativas.find((a) => a.id === altId);
        return {
          preguntaId: p.id,
          idPregunta: p.id_pregunta,
          alternativaId: altId,
          idAlternativa: altObj?.id_alternativa ?? "",
          notasEvidencia: notasPorItem[p.id] ?? "",
        };
      });

      const res = await enviarEvaluacionAction({
        asignacionId: asignacion.id,
        respuestas: payloadRespuestas,
        notasGenerales,
      });

      if (!res.ok) {
        setSubmitError(res.error ?? "No se pudo registrar la evaluación.");
        return;
      }

      try {
        window.localStorage.removeItem(draftKey);
      } catch {
        // ignore storage errors
      }
      setDraftRecoveredAt(null);
      setSubmitSuccess(res.message ?? "Evaluación enviada correctamente.");
      router.refresh();
    });
  };

  const timerTone =
    remainingSeconds === null
      ? ""
      : remainingSeconds <= 120
        ? "border-[#E81C23] bg-rose-50 text-[#E81C23]"
        : remainingSeconds <= 300
          ? "border-amber-300 bg-amber-50 text-amber-900"
          : "border-[#232D5C]/25 bg-white text-[#232D5C]";

  return (
    <div className="space-y-6">
      {/* Barra superior fija de contexto y cronómetro (debajo del header móvil z-30) */}
      <section className="sticky top-16 z-20 rounded-xl border border-slate-200 bg-white/95 p-4 shadow-sm backdrop-blur-xs lg:top-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={backHref}
                className="text-xs font-semibold text-[#232D5C] hover:underline"
              >
                ← Volver
              </Link>
              <span className="text-slate-300">|</span>
              <span className="font-mono text-xs font-bold text-[#E81C23]">
                {codigoEva}
              </span>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold uppercase text-slate-700">
                {asignacion.estado}
              </span>
              {isInterviewMode ? (
                <span className="rounded-full bg-[#232D5C]/10 px-2 py-0.5 text-[11px] font-semibold text-[#232D5C]">
                  Modo entrevista · Rúbrica cerrada 0–3
                </span>
              ) : null}
            </div>
            <h1 className="mt-1 truncate text-lg font-bold text-[#232D5C]">
              {instrumento?.nombre ?? "Evaluación"}
            </h1>
            <p className="text-xs text-slate-500">
              Colaborador:{" "}
              <strong className="text-[#3F3F3F]">
                {asignacion.colaborador?.nombres_apellidos ?? "—"}
              </strong>
              {" · "}
              {asignacion.postulacion?.agencia_snapshot ??
                asignacion.colaborador?.agencia_sede ??
                "Sin agencia"}
              {asignacion.postulacion?.oportunidad?.puesto_objetivo
                ? ` · Objetivo: ${asignacion.postulacion.oportunidad.puesto_objetivo}`
                : ""}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {remainingSeconds !== null && !isCompleted ? (
              <div
                className={`rounded-xl border px-4 py-2 text-center font-mono ${timerTone}`}
              >
                <p className="text-[10px] font-semibold uppercase">
                  Tiempo restante
                </p>
                <p className="text-lg font-black leading-tight">
                  {formatMMSS(remainingSeconds)}
                </p>
              </div>
            ) : null}

            <div className="min-w-[140px]">
              <div className="flex items-center justify-between text-[11px] font-semibold text-[#3F3F3F]">
                <span>Avance</span>
                <span>
                  {respondidasCount}/{totalCount} ({pctProgreso}%)
                </span>
              </div>
              <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full rounded-full bg-[#232D5C] transition-all"
                  style={{ width: `${pctProgreso}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {submitSuccess ? (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-5 py-4 text-sm font-semibold text-emerald-900"
        >
          {submitSuccess}
        </div>
      ) : null}

      {submitError ? (
        <div
          role="alert"
          className="rounded-xl border border-[#E81C23]/50 bg-[#E81C23]/15 px-5 py-3 text-sm font-medium text-[#3F3F3F]"
        >
          {submitError}
        </div>
      ) : null}

      {draftRecoveredAt && !isCompleted ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#232D5C]/25 bg-[#232D5C]/[0.04] px-4 py-2.5 text-xs text-[#232D5C]"
        >
          <p>
            Se recuperó un borrador guardado localmente el{" "}
            <strong>
              {new Date(draftRecoveredAt).toLocaleString("es-PE")}
            </strong>
            . Tus respuestas aún no se han enviado al servidor.
          </p>
          <button
            type="button"
            onClick={() => setDraftRecoveredAt(null)}
            className="font-semibold underline hover:no-underline"
          >
            Ocultar aviso
          </button>
        </div>
      ) : null}

      {remainingSeconds === 0 && !isCompleted ? (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
          <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <p>
            El tiempo sugerido de {duracionMin} minutos ha finalizado. Tus
            respuestas seleccionadas siguen intactas y puedes enviar la
            evaluación; el exceso de tiempo quedará registrado como contexto
            para Desarrollo y Aprendizaje.
          </p>
        </div>
      ) : null}

      {/* Resumen de resultado para evaluación completada */}
      {isCompleted ? (
        isPostulante ? (
          <section className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-6 text-center">
            <h2 className="text-lg font-bold text-emerald-950">
              Evaluación completada y registrada
            </h2>
            <p className="mt-1 text-sm text-emerald-900">
              Gracias por completar {instrumento?.nombre}. Desarrollo y
              Aprendizaje revisará el consolidado integral de tu proceso.
            </p>
            <div className="mt-4">
              <Link
                href={backHref}
                className="inline-flex rounded-lg bg-[#232D5C] px-4 py-2 text-xs font-semibold text-white"
              >
                Volver a Mis evaluaciones
              </Link>
            </div>
          </section>
        ) : (
          <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[#232D5C]">
                  {isPostulante
                    ? `Evaluación enviada (${codigoEva})`
                    : `Resultado consolidado (${codigoEva})`}
                </h2>
                <p className="text-xs text-slate-500">
                  Completado el{" "}
                  {asignacion.completado_at
                    ? new Date(asignacion.completado_at).toLocaleString("es-PE")
                    : "—"}
                </p>
              </div>
              {!isPostulante ? (
                <div className="text-right">
                  <p className="text-2xl font-black text-[#232D5C]">
                    {asignacion.puntaje_porcentaje ?? 0}%
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {asignacion.puntaje_bruto_obtenido ?? 0} pts (rango{" "}
                    {asignacion.min_posible ?? 0}–{asignacion.max_posible ?? 0})
                  </p>
                </div>
              ) : (
                <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800">
                  Registrada
                </span>
              )}
            </div>

            {isStaff ? (
              <>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                    <p className="text-slate-500">% Bruto</p>
                    <p className="mt-0.5 text-base font-bold text-[#3F3F3F]">
                      {asignacion.puntaje_bruto_pct ?? 0}%
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                    <p className="text-slate-500">% Normalizado</p>
                    <p className="mt-0.5 text-base font-bold text-[#3F3F3F]">
                      {asignacion.puntaje_normalizado_pct ?? 0}%
                    </p>
                  </div>
                  {resumenScoring.esLecturaRiesgo ? (
                    <>
                      <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs">
                        <p className="text-amber-800">% Riesgo Barrera</p>
                        <p className="mt-0.5 text-base font-bold text-amber-950">
                          {asignacion.puntaje_riesgo_pct ?? 0}%
                        </p>
                      </div>
                      <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs">
                        <p className="text-emerald-800">% Favorable</p>
                        <p className="mt-0.5 text-base font-bold text-emerald-950">
                          {asignacion.puntaje_favorable_pct ?? 0}%
                        </p>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                        <p className="text-slate-500">Semáforo</p>
                        <p className="mt-0.5 text-base font-bold uppercase text-[#232D5C]">
                          {resumenScoring.semaforo ?? "—"}
                        </p>
                      </div>
                      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                        <p className="text-slate-500">Alertas críticas</p>
                        <p
                          className={`mt-0.5 text-base font-bold ${
                            asignacion.tiene_alerta_critica
                              ? "text-[#E81C23]"
                              : "text-emerald-700"
                          }`}
                        >
                          {resumenScoring.itemsEnAlerta?.length ?? 0}
                        </p>
                      </div>
                    </>
                  )}
                </div>

                {resumenScoring.control && resumenScoring.control.itemsTotal > 0 ? (
                  <div className="rounded-lg border border-indigo-200 bg-indigo-50/70 p-3 text-xs text-indigo-950">
                    <strong>
                      Ítems de control ({resumenScoring.control.itemsTotal}):
                    </strong>{" "}
                    {resumenScoring.control.puntajeObtenido} pts (rango{" "}
                    {resumenScoring.control.minPosible}–
                    {resumenScoring.control.maxPosible}) ·{" "}
                    {resumenScoring.control.incluidoEnPuntajePrincipal
                      ? "Incluidos en puntaje principal"
                      : "Evaluados aparte del puntaje base"}
                    .
                  </div>
                ) : null}

                {resumenScoring.itemsEnAlerta &&
                resumenScoring.itemsEnAlerta.length > 0 ? (
                  <div className="rounded-lg border border-[#E81C23]/40 bg-rose-50 p-3 text-xs text-[#E81C23]">
                    <strong>Ítems en alerta crítica:</strong>{" "}
                    {resumenScoring.itemsEnAlerta
                      .map((a) => `${a.idPregunta} (${a.alternativa} = ${a.puntaje})`)
                      .join(" · ")}
                  </div>
                ) : null}

                {resumenScoring.porDimension &&
                resumenScoring.porDimension.length > 0 ? (
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {resumenScoring.porDimension.map((d) => (
                      <div
                        key={d.clave}
                        className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs"
                      >
                        <span className="truncate pr-2 font-medium text-[#3F3F3F]">
                          {d.etiqueta}
                        </span>
                        <span className="shrink-0 font-mono font-bold text-[#232D5C]">
                          {d.porcentajeAplicado}%
                        </span>
                      </div>
                    ))}
                  </div>
                ) : null}
              </>
            ) : null}
          </section>
        )
      ) : null}

      {/* Si no hay preguntas cargadas aún */}
      {totalCount === 0 ? (
        <section className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <h2 className="text-base font-bold text-[#232D5C]">
            Banco de preguntas aún vacío para {codigoEva}
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            El administrador debe importar el archivo Excel de 2 hojas en{" "}
            <strong>Rutas y Evaluaciones → 3. Importador Excel</strong> antes de
            responder este instrumento.
          </p>
        </section>
      ) : !isCompleted || !isPostulante ? (
        <form onSubmit={handleSubmit} className="space-y-4">
          {orderedPreguntas.map((p, idx) => {
            const selectedAltId = seleccion[p.id] ?? "";
            const isRubricGrid =
              isInterviewMode ||
              codigoEva === "EVA-006" ||
              codigoEva === "EVA-003" ||
              codigoEva === "EVA-005";

            return (
              <article
                key={p.id}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-md bg-[#232D5C] px-1.5 font-mono text-[11px] font-bold text-white">
                      {p.orden ?? idx + 1}
                    </span>
                    {!isPostulante ? (
                      <span className="font-mono text-[11px] font-semibold text-slate-500">
                        {p.id_pregunta}
                      </span>
                    ) : null}
                    {p.dimension ? (
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-[#3F3F3F]">
                        {p.dimension}
                        {p.subdimension ? ` · ${p.subdimension}` : ""}
                      </span>
                    ) : null}
                    {isStaff && p.es_critica ? (
                      <span className="rounded bg-[#E81C23]/15 px-2 py-0.5 text-[10px] font-bold text-[#E81C23]">
                        CRÍTICA
                      </span>
                    ) : null}
                    {isStaff && p.es_control ? (
                      <span className="rounded bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                        CONTROL
                      </span>
                    ) : null}
                  </div>
                </div>

                {/* Enunciado preservando saltos de línea (EVA-007) */}
                <p className="mt-3 text-sm leading-6 whitespace-pre-line font-medium text-[#232D5C]">
                  {p.pregunta}
                </p>

                {/* Opciones de calificación */}
                {isRubricGrid ? (
                  <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                    {p.alternativasOrdenadas.map((alt) => {
                      const active = selectedAltId === alt.id;
                      const ptInt = Math.round(Number(alt.puntaje));
                      const palette =
                        RUBRICA_BTN_STYLES[ptInt] ?? RUBRICA_BTN_STYLES[2];

                      return (
                        <button
                          key={alt.id}
                          type="button"
                          disabled={isCompleted}
                          onClick={() =>
                            setSeleccion((prev) => ({
                              ...prev,
                              [p.id]: alt.id,
                            }))
                          }
                          className={`rounded-xl border px-3.5 py-3 text-left text-xs font-semibold transition disabled:cursor-default ${
                            active ? palette.selected : palette.idle
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span>{alt.alternativa}</span>
                            {!isPostulante && alt.puntaje !== null ? (
                              <span className="font-mono text-sm font-black">
                                {alt.puntaje}
                              </span>
                            ) : null}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="mt-4 space-y-2">
                    {p.alternativasOrdenadas.map((alt) => {
                      const active = selectedAltId === alt.id;
                      return (
                        <label
                          key={alt.id}
                          className={`flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 text-sm transition ${
                            active
                              ? "border-[#232D5C] bg-[#232D5C]/6 text-[#232D5C]"
                              : "border-slate-200 bg-white text-[#3F3F3F] hover:border-slate-300 hover:bg-slate-50"
                          }`}
                        >
                          <input
                            type="radio"
                            name={`preg-${p.id}`}
                            disabled={isCompleted}
                            checked={active}
                            onChange={() =>
                              setSeleccion((prev) => ({
                                ...prev,
                                [p.id]: alt.id,
                              }))
                            }
                            className="mt-0.5 accent-[#232D5C]"
                          />
                          <span className="leading-5">{alt.alternativa}</span>
                        </label>
                      );
                    })}
                  </div>
                )}

                {/* Campo opcional de notas/evidencia (entrevista EVA-004/EVA-007 y evaluador) */}
                {showNotesPerItem ? (
                  <div className="mt-3">
                    <label className="block text-[11px] font-medium text-slate-500">
                      Notas / evidencia observable (opcional)
                    </label>
                    <textarea
                      rows={2}
                      disabled={isCompleted}
                      value={notasPorItem[p.id] ?? ""}
                      onChange={(e) =>
                        setNotasPorItem((prev) => ({
                          ...prev,
                          [p.id]: e.target.value,
                        }))
                      }
                      placeholder="Registra ejemplos concretos o evidencia de la respuesta..."
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs text-[#3F3F3F] outline-none focus:border-[#232D5C] focus:bg-white disabled:opacity-75"
                    />
                  </div>
                ) : null}
              </article>
            );
          })}

          {!isCompleted ? (
            <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
              {showNotesPerItem ? (
                <div>
                  <label className="block text-xs font-semibold text-[#3F3F3F]">
                    Conclusión / observaciones generales (opcional)
                  </label>
                  <textarea
                    rows={2}
                    value={notasGenerales}
                    onChange={(e) => setNotasGenerales(e.target.value)}
                    placeholder="Comentarios finales de esta evaluación..."
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#3F3F3F] outline-none focus:border-[#232D5C]"
                  />
                </div>
              ) : null}

              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-slate-500">
                  Has respondido <strong>{respondidasCount}</strong> de{" "}
                  <strong>{totalCount}</strong> preguntas. Al enviar, el cálculo
                  se ejecuta en el servidor con las reglas configuradas en EVOLU.
                </p>
                <button
                  type="submit"
                  disabled={isPending}
                  className="rounded-lg bg-[#232D5C] px-6 py-2.5 text-sm font-semibold text-white shadow-2xs transition hover:bg-[#1b2349] disabled:opacity-60"
                >
                  {isPending
                    ? "Registrando evaluación..."
                    : "Finalizar y enviar evaluación"}
                </button>
              </div>
            </section>
          ) : null}
        </form>
      ) : null}
    </div>
  );
}
