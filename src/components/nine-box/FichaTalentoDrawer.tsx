"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { PlusIcon, XIcon } from "@/components/icons";
import { crearPdiAccionAction } from "@/app/(evolu)/desarrollo/actions";
import {
  ajustarSnapshotAction,
  obtenerFichaTalentoAction,
} from "@/app/(evolu)/talento/talento-actions";
import { extractControlResumen } from "@/lib/evaluaciones/types";
import {
  CUADRANTES_NINE_BOX,
  ESTADO_COMPLETITUD_LABELS,
  READINESS_LABELS,
} from "@/lib/nine-box/constants";
import { compararSnapshots } from "@/lib/nine-box/engine";
import type {
  CategoriaPdi702010,
  Readiness,
} from "@/lib/supabase/database.types";
import type { FichaTalentoData } from "@/lib/supabase/queries";
import { resolveCuadranteDef } from "./NineBoxGrid3x3";

interface CompNivelRaw {
  competencia_id?: string;
  codigo_competencia?: string | null;
  nombre_competencia?: string | null;
  nivel_actual_pct?: number | null;
}

export function FichaTalentoContent({
  data,
  showFullPageLink = false,
  onMutated,
}: {
  data: FichaTalentoData;
  showFullPageLink?: boolean;
  onMutated?: () => void;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(
    null,
  );

  const canWrite = data.rol === "admin" || data.rol === "desarrollador";
  const snap = data.snapshotActivo;
  const cicloCerrado = snap?.ciclo?.estado === "cerrado";

  // Estado formulario ajuste manual auditado
  const [editCuad, setEditCuad] = useState(
    snap?.cuadrante_ajustado ?? snap?.cuadrante_calculado ?? "",
  );
  const [editReadiness, setEditReadiness] = useState<"" | Readiness>(
    (snap?.readiness_ajustado ?? snap?.readiness_calculado ?? "") as
      | ""
      | Readiness,
  );
  const [editJustificacion, setEditJustificacion] = useState(
    snap?.justificacion_ajuste ?? "",
  );

  // Estado mini-modal Crear acción PDI
  const [pdiOpen, setPdiOpen] = useState(false);
  const [pdiCompId, setPdiCompId] = useState("");
  const [pdiBrecha, setPdiBrecha] = useState("");
  const [pdiCat, setPdiCat] = useState<CategoriaPdi702010>("70");
  const [pdiObj, setPdiObj] = useState("");
  const [pdiAccion, setPdiAccion] = useState("");
  const [pdiMentor, setPdiMentor] = useState("");
  const [pdiIni, setPdiIni] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [pdiFin, setPdiFin] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [pdiIndicador, setPdiIndicador] = useState("");

  const abrirCrearPdi = (preset?: {
    competenciaId?: string;
    brecha?: string;
  }) => {
    setPdiCompId(preset?.competenciaId ?? "");
    setPdiBrecha(preset?.brecha ?? "");
    setPdiOpen(true);
    setFeedback(null);
  };

  // Comparativa con perfil objetivo
  const brechasComparativa = useMemo(() => {
    const det = (snap?.detalle_por_competencia ?? {}) as Record<
      string,
      CompNivelRaw
    >;
    const compMap = new Map(data.competencias.map((c) => [c.id, c]));
    const rows: Array<{
      competencia_id: string;
      codigo: string;
      nombre: string;
      actual: number | null;
      esperado: number | null;
      delta: number | null;
      esCritica: boolean;
      prioridad: string;
    }> = [];

    const seen = new Set<string>();
    for (const perf of data.perfilesObjetivo) {
      seen.add(perf.competencia_id);
      const raw = det[perf.competencia_id];
      const meta = compMap.get(perf.competencia_id);
      const actual =
        raw?.nivel_actual_pct !== undefined && raw?.nivel_actual_pct !== null
          ? Number(raw.nivel_actual_pct)
          : null;
      const esperado =
        perf.nivel_esperado_pct !== null && perf.nivel_esperado_pct !== undefined
          ? Number(perf.nivel_esperado_pct)
          : null;
      const delta =
        actual !== null && esperado !== null
          ? Math.round((esperado - actual) * 100) / 100
          : null;

      rows.push({
        competencia_id: perf.competencia_id,
        codigo: raw?.codigo_competencia ?? meta?.codigo ?? "COMP",
        nombre: raw?.nombre_competencia ?? meta?.nombre ?? "Competencia",
        actual,
        esperado,
        delta,
        esCritica: perf.es_critica,
        prioridad: perf.prioridad,
      });
    }

    for (const [compId, raw] of Object.entries(det)) {
      if (seen.has(compId)) continue;
      const meta = compMap.get(compId);
      rows.push({
        competencia_id: compId,
        codigo: raw?.codigo_competencia ?? meta?.codigo ?? "COMP",
        nombre: raw?.nombre_competencia ?? meta?.nombre ?? "Competencia",
        actual:
          raw?.nivel_actual_pct !== undefined && raw?.nivel_actual_pct !== null
            ? Number(raw.nivel_actual_pct)
            : null,
        esperado: null,
        delta: null,
        esCritica: false,
        prioridad: "media",
      });
    }

    return rows;
  }, [snap, data.perfilesObjetivo, data.competencias]);

  const prioritarias = useMemo(
    () =>
      brechasComparativa
        .filter((r) => (r.delta !== null && r.delta > 0) || r.esCritica)
        .sort((a, b) => {
          if (a.esCritica !== b.esCritica) return a.esCritica ? -1 : 1;
          return (b.delta ?? -999) - (a.delta ?? -999);
        }),
    [brechasComparativa],
  );

  // Historial comparativo entre ciclos (más reciente vs anterior)
  const historialComparativo = useMemo(() => {
    const ordered = [...data.snapshots].sort((a, b) =>
      a.created_at.localeCompare(b.created_at),
    );
    return ordered.map((item, idx) => {
      const prev = idx > 0 ? ordered[idx - 1] : null;
      const cmp = prev ? compararSnapshots(prev, item) : null;
      return { item, cmp };
    });
  }, [data.snapshots]);

  const todasAccionesPdi = useMemo(
    () => data.planes.flatMap((p) => p.acciones),
    [data.planes],
  );

  const cuadDef = resolveCuadranteDef(
    snap?.cuadrante_ajustado ??
      snap?.cuadrante_calculado ??
      data.resultadoLegacy?.cuadrante_nine_box,
  );
  const cuadCalcDef = resolveCuadranteDef(snap?.cuadrante_calculado);
  const cuadAjDef = resolveCuadranteDef(snap?.cuadrante_ajustado);
  const readinessEfectivo =
    snap?.readiness_ajustado ??
    snap?.readiness_calculado ??
    data.resultadoLegacy?.readiness ??
    null;

  const handleAjustar = (e: React.FormEvent) => {
    e.preventDefault();
    if (!snap) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await ajustarSnapshotAction({
        snapshotId: snap.id,
        cuadranteAjustado: editCuad || null,
        readinessAjustado: editReadiness || null,
        justificacionAjuste: editJustificacion,
      });
      if (res.ok) {
        setFeedback({ ok: true, text: res.message ?? "Ajuste guardado." });
        router.refresh();
        onMutated?.();
      } else {
        setFeedback({
          ok: false,
          text: res.error ?? "No se pudo guardar el ajuste.",
        });
      }
    });
  };

  const handleCrearAccionPdi = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await crearPdiAccionAction({
        colaboradorId: data.colaborador.id,
        snapshotOrigenId: snap?.id ?? null,
        competenciaId: pdiCompId || null,
        brechaDetectada: pdiBrecha,
        categoria702010: pdiCat,
        objetivoDesarrollo: pdiObj,
        accionConcreta: pdiAccion,
        responsableMentor: pdiMentor,
        fechaInicio: pdiIni,
        fechaObjetivo: pdiFin,
        indicadorCumplimiento: pdiIndicador,
      });
      if (res.ok) {
        setFeedback({ ok: true, text: res.message ?? "Acción PDI creada." });
        setPdiOpen(false);
        setPdiObj("");
        setPdiAccion("");
        setPdiIndicador("");
        router.refresh();
        onMutated?.();
      } else {
        setFeedback({ ok: false, text: res.error ?? "No se pudo crear la acción PDI." });
      }
    });
  };

  return (
    <div className="space-y-5">
      {/* Encabezado colaborador */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#232D5C]/70">
            Ficha de Talento Individual
          </p>
          <h2 className="mt-0.5 text-xl font-bold text-[#232D5C]">
            {data.colaborador.nombres_apellidos}
          </h2>
          <p className="text-xs text-[#3F3F3F]/75">
            DNI: <span className="font-mono">{data.colaborador.dni}</span> ·{" "}
            {data.colaborador.puesto_actual} · {data.colaborador.agencia_sede}
            {snap?.programa ? ` → ${snap.programa.puesto_destino}` : ""}
          </p>
        </div>
        {showFullPageLink ? (
          <Link
            href={`/talento/${data.colaborador.id}`}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#232D5C] hover:bg-slate-50"
          >
            Abrir vista completa →
          </Link>
        ) : null}
      </div>

      {feedback ? (
        <div
          className={`rounded-lg border px-3.5 py-2.5 text-xs font-medium ${
            feedback.ok
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-[#E81C23]/30 bg-[#E81C23]/5 text-[#991b1b]"
          }`}
        >
          {feedback.text}
        </div>
      ) : null}

      {/* 1. Resumen ejecutivo */}
      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
        <h3 className="text-sm font-bold text-[#232D5C]">
          1. Resumen ejecutivo
        </h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
            <p className="text-[10px] font-semibold uppercase text-[#3F3F3F]/70">
              Desempeño (Eje X)
            </p>
            <p className="mt-1 text-lg font-bold text-[#232D5C]">
              {snap?.desempeno_pct ?? data.resultadoLegacy?.desempeno_pct ?? "—"}
              {(snap?.desempeno_pct ?? data.resultadoLegacy?.desempeno_pct) !==
                null &&
              (snap?.desempeno_pct ?? data.resultadoLegacy?.desempeno_pct) !==
                undefined
                ? "%"
                : ""}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
            <p className="text-[10px] font-semibold uppercase text-[#3F3F3F]/70">
              Potencial (Eje Y)
            </p>
            <p className="mt-1 text-lg font-bold text-[#232D5C]">
              {snap?.potencial_pct ?? data.resultadoLegacy?.potencial_pct ?? "—"}
              {(snap?.potencial_pct ?? data.resultadoLegacy?.potencial_pct) !==
                null &&
              (snap?.potencial_pct ?? data.resultadoLegacy?.potencial_pct) !==
                undefined
                ? "%"
                : ""}
            </p>
          </div>
          <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-3">
            <p className="text-[10px] font-semibold uppercase text-amber-800">
              Riesgo EVA-002 / Fav.
            </p>
            <p className="mt-1 text-sm font-bold text-amber-950">
              {snap?.riesgo_barreras_pct !== null &&
              snap?.riesgo_barreras_pct !== undefined
                ? `${snap.riesgo_barreras_pct}% / ${snap.barreras_favorable_pct ?? 100 - snap.riesgo_barreras_pct}%`
                : data.resultadoLegacy?.riesgo_barreras_pct !== null &&
                    data.resultadoLegacy?.riesgo_barreras_pct !== undefined
                  ? `${data.resultadoLegacy.riesgo_barreras_pct}%`
                  : "—"}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
            <p className="text-[10px] font-semibold uppercase text-[#3F3F3F]/70">
              Ubicación Nine Box
            </p>
            <p className="mt-1 text-xs font-bold text-[#232D5C]">
              {cuadDef?.etiqueta ?? "Sin ubicar"}
            </p>
            {snap ? (
              <p className="mt-0.5 text-[10px] text-[#3F3F3F]/70">
                Auto: {cuadCalcDef?.etiqueta ?? "—"}
                {cuadAjDef ? ` · Ajustado: ${cuadAjDef.etiqueta}` : ""}
              </p>
            ) : null}
          </div>
          <div className="rounded-lg border border-[#232D5C]/25 bg-[#232D5C]/[0.04] p-3">
            <p className="text-[10px] font-semibold uppercase text-[#232D5C]">
              Readiness (separado de Pot.)
            </p>
            <p className="mt-1 text-xs font-bold text-[#232D5C]">
              {readinessEfectivo
                ? READINESS_LABELS[readinessEfectivo]
                : "Pendiente de definición"}
            </p>
            {snap ? (
              <p className="mt-0.5 text-[10px] text-[#3F3F3F]/75">
                {ESTADO_COMPLETITUD_LABELS[snap.estado_completitud]} ·{" "}
                {snap.confianza_evidencia_pct ?? 0}%
              </p>
            ) : null}
          </div>
        </div>

        {snap?.justificacion_ajuste ? (
          <div className="rounded-lg border border-[#232D5C]/20 bg-[#232D5C]/[0.03] px-3.5 py-2.5 text-xs text-[#3F3F3F]">
            <p className="font-semibold text-[#232D5C]">
              Ajuste manual registrado
              {snap.ajustado_por_nombre ? ` por ${snap.ajustado_por_nombre}` : ""}
              {snap.ajustado_at
                ? ` · ${new Date(snap.ajustado_at).toLocaleString("es-PE")}`
                : ""}
            </p>
            <p className="mt-0.5">{snap.justificacion_ajuste}</p>
          </div>
        ) : null}

        {/* Ajuste manual auditado (admin / desarrollador) */}
        {canWrite && snap ? (
          <form
            onSubmit={handleAjustar}
            className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#232D5C]">
                Ajuste manual auditado del snapshot
              </p>
              {cicloCerrado ? (
                <span className="rounded bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
                  Ciclo cerrado (inmutable)
                </span>
              ) : null}
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <select
                disabled={cicloCerrado || isPending}
                value={editCuad}
                onChange={(e) => setEditCuad(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs disabled:bg-slate-100"
              >
                <option value="">Cuadrante ajustado...</option>
                {CUADRANTES_NINE_BOX.map((c) => (
                  <option key={c.codigo} value={c.codigo}>
                    {c.etiqueta}
                  </option>
                ))}
              </select>
              <select
                disabled={cicloCerrado || isPending}
                value={editReadiness}
                onChange={(e) =>
                  setEditReadiness(e.target.value as "" | Readiness)
                }
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs disabled:bg-slate-100"
              >
                <option value="">Readiness ajustado...</option>
                {(
                  ["ready_now", "ready_soon", "ready_later", "not_ready"] as const
                ).map((r) => (
                  <option key={r} value={r}>
                    {READINESS_LABELS[r]}
                  </option>
                ))}
              </select>
            </div>
            <textarea
              rows={2}
              required
              disabled={cicloCerrado || isPending}
              value={editJustificacion}
              onChange={(e) => setEditJustificacion(e.target.value)}
              placeholder="Justificación obligatoria del ajuste..."
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs disabled:bg-slate-100"
            />
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={cicloCerrado || isPending}
                className="rounded-lg bg-[#232D5C] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#1b2349] disabled:opacity-50"
              >
                {isPending ? "Guardando..." : "Guardar ajuste"}
              </button>
            </div>
          </form>
        ) : null}
      </section>

      {/* 2. Resultados por evaluación y dimensión */}
      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
        <h3 className="text-sm font-bold text-[#232D5C]">
          2. Resultados por evaluación y dimensión ({data.asignaciones.length})
        </h3>
        {data.asignaciones.length === 0 ? (
          <p className="text-xs text-[#3F3F3F]/65">
            Sin evaluaciones asignadas registradas para este colaborador.
          </p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {data.asignaciones.map((asig) => {
              const controlObj = extractControlResumen(asig.resumen_scoring);
              return (
                <div
                  key={asig.id}
                  className="rounded-lg border border-slate-200 bg-slate-50/50 p-3 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-mono font-bold text-[#232D5C]">
                        {asig.codigo}
                      </span>
                      <span className="ml-1.5 font-medium text-[#3F3F3F]">
                        {asig.nombre}
                      </span>
                    </div>
                    <span className="rounded bg-white px-1.5 py-0.5 text-[10px] uppercase text-[#3F3F3F]/75 ring-1 ring-slate-200">
                      {asig.estado}
                    </span>
                  </div>
                  <div className="mt-2 grid grid-cols-3 gap-2 text-[11px]">
                    <div>
                      <span className="text-[#3F3F3F]/65">Bruto</span>
                      <p className="font-mono font-semibold">
                        {asig.puntaje_bruto_pct !== null
                          ? `${asig.puntaje_bruto_pct}%`
                          : "—"}
                      </p>
                    </div>
                    <div>
                      <span className="text-[#3F3F3F]/65">Normalizado</span>
                      <p className="font-mono font-semibold">
                        {asig.puntaje_normalizado_pct !== null
                          ? `${asig.puntaje_normalizado_pct}%`
                          : "—"}
                      </p>
                    </div>
                    <div>
                      <span className="text-[#3F3F3F]/65">Rango real</span>
                      <p className="font-mono">
                        {asig.puntaje_bruto_obtenido ?? "—"} ({asig.min_posible ?? "—"}–
                        {asig.max_posible ?? "—"})
                      </p>
                    </div>
                  </div>
                  {asig.puntaje_riesgo_pct !== null ? (
                    <p className="mt-1.5 text-[11px] text-amber-900">
                      Riesgo literal: <strong>{asig.puntaje_riesgo_pct}%</strong> ·
                      Favorable: <strong>{asig.puntaje_favorable_pct ?? "—"}%</strong>
                    </p>
                  ) : null}
                  {controlObj ? (
                    <p className="mt-1 text-[11px] text-[#3F3F3F]/75">
                      ES_CONTROL aparte ({controlObj.itemsRespondidos}/
                      {controlObj.itemsTotal} ítems):{" "}
                      {controlObj.porcentajeNormalizado}% norm. ·{" "}
                      {controlObj.porcentajeBruto}% bruto
                      {controlObj.incluidoEnPuntajePrincipal
                        ? " (incluido en eje)"
                        : ""}
                    </p>
                  ) : null}
                  {asig.tiene_alerta_critica ? (
                    <p className="mt-1 inline-flex rounded bg-[#E81C23]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[#E81C23]">
                      Alerta crítica detectada
                    </p>
                  ) : null}
                  {asig.notas_evidencia ? (
                    <p className="mt-2 rounded border border-slate-200 bg-white p-2 text-[11px] text-[#3F3F3F]/85">
                      <span className="font-semibold text-[#232D5C]">
                        Evidencia general:
                      </span>{" "}
                      {asig.notas_evidencia}
                    </p>
                  ) : null}
                  {asig.notasPorItem && asig.notasPorItem.length > 0 ? (
                    <div className="mt-2 space-y-1 rounded border border-slate-200 bg-white p-2 text-[11px]">
                      <p className="font-semibold text-[#232D5C]">
                        Evidencia por ítem ({asig.notasPorItem.length})
                      </p>
                      {asig.notasPorItem.map((ni) => (
                        <div
                          key={`${asig.id}-${ni.id_pregunta}`}
                          className="border-t border-slate-100 pt-1 text-[#3F3F3F]/85"
                        >
                          <span className="font-mono font-semibold text-[#232D5C]">
                            {ni.id_pregunta}
                          </span>
                          {ni.dimension ? (
                            <span className="text-slate-500">
                              {" "}
                              ({ni.dimension})
                            </span>
                          ) : null}
                          {ni.es_alerta_critica ? (
                            <span className="ml-1 rounded bg-[#E81C23]/10 px-1 py-0.5 text-[9px] font-bold text-[#E81C23]">
                              CRÍTICA
                            </span>
                          ) : null}
                          <p className="mt-0.5 whitespace-pre-line">
                            {ni.notas_evidencia}
                          </p>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 3 y 4. Fortalezas, Brechas y Competencias prioritarias */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-4">
          <h3 className="text-sm font-bold text-[#232D5C]">
            3. Fortalezas y Brechas vs perfil objetivo
          </h3>
          {brechasComparativa.length === 0 ? (
            <p className="mt-2 text-xs text-[#3F3F3F]/65">
              Sin perfil objetivo o competencias mapeadas aún para este snapshot.
            </p>
          ) : (
            <ul className="mt-3 space-y-2 text-xs">
              {brechasComparativa.map((row) => (
                <li
                  key={row.competencia_id}
                  className="rounded-lg border border-slate-200 bg-slate-50/50 p-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#232D5C]">
                      {row.codigo} · {row.nombre}
                    </span>
                    <span className="font-mono text-[11px]">
                      {row.actual ?? "—"}% / {row.esperado ?? "—"}%
                    </span>
                  </div>
                  {row.delta !== null ? (
                    <p
                      className={`mt-0.5 text-[11px] font-medium ${
                        row.delta > 0 ? "text-amber-800" : "text-emerald-800"
                      }`}
                    >
                      {row.delta > 0
                        ? `Brecha por cerrar: ${row.delta}%`
                        : `Fortaleza / sobre meta (${Math.abs(row.delta)}%)`}
                    </p>
                  ) : (
                    <p className="mt-0.5 text-[11px] italic text-[#3F3F3F]/60">
                      Perfil esperado o evidencia pendiente
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-4">
          <h3 className="text-sm font-bold text-[#232D5C]">
            4. Competencias prioritarias ({prioritarias.length})
          </h3>
          {prioritarias.length === 0 ? (
            <p className="mt-2 text-xs text-[#3F3F3F]/65">
              No se identifican brechas críticas o moderadas prioritarias.
            </p>
          ) : (
            <ul className="mt-3 space-y-2 text-xs">
              {prioritarias.map((item) => (
                <li
                  key={`prio-${item.competencia_id}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/40 p-2.5"
                >
                  <div>
                    <p className="font-semibold text-[#232D5C]">
                      {item.codigo} · {item.nombre}
                    </p>
                    <p className="text-[11px] text-[#3F3F3F]/75">
                      {item.esCritica ? "Crítica · " : ""}Prioridad {item.prioridad}
                      {item.delta !== null ? ` · Brecha ${item.delta}%` : ""}
                    </p>
                  </div>
                  {canWrite ? (
                    <button
                      type="button"
                      onClick={() =>
                        abrirCrearPdi({
                          competenciaId: item.competencia_id,
                          brecha: `${item.nombre} (${item.codigo})`,
                        })
                      }
                      className="rounded-lg bg-[#232D5C] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#1b2349]"
                    >
                      + Crear acción PDI
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* 5. Acciones PDI activas */}
      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-[#232D5C]">
            5. Acciones PDI recomendadas / activas ({todasAccionesPdi.length})
          </h3>
          {canWrite ? (
            <button
              type="button"
              onClick={() => abrirCrearPdi()}
              className="inline-flex items-center gap-1 rounded-lg bg-[#232D5C] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1b2349]"
            >
              <PlusIcon className="h-3.5 w-3.5" /> Crear acción PDI
            </button>
          ) : null}
        </div>

        {todasAccionesPdi.length === 0 ? (
          <p className="text-xs text-[#3F3F3F]/65">
            Aún no existen acciones estructuradas en <code className="font-mono">pdi_acciones</code> para este colaborador.
          </p>
        ) : (
          <ul className="space-y-2 text-xs">
            {todasAccionesPdi.map((acc) => (
              <li
                key={acc.id}
                className="rounded-lg border border-slate-200 bg-slate-50/60 p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-[#232D5C]">
                    [{acc.categoria_70_20_10}%] {acc.accion_concreta}
                  </span>
                  <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold uppercase text-[#3F3F3F] ring-1 ring-slate-200">
                    {acc.estado_accion}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-[#3F3F3F]/80">
                  Brecha: {acc.brecha_detectada} · Mentor: {acc.responsable_mentor} ·{" "}
                  {acc.fecha_inicio} → {acc.fecha_objetivo}
                </p>
              </li>
            ))}
          </ul>
        )}

        {pdiOpen && canWrite ? (
          <form
            onSubmit={handleCrearAccionPdi}
            className="space-y-2.5 rounded-xl border border-[#232D5C]/25 bg-[#232D5C]/[0.03] p-4"
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-[#232D5C]">
                Nueva acción PDI vinculada al snapshot
              </p>
              <button
                type="button"
                onClick={() => setPdiOpen(false)}
                className="text-xs text-[#3F3F3F]/70 hover:underline"
              >
                Cerrar
              </button>
            </div>
            <div className="grid gap-2 sm:grid-cols-3">
              <select
                value={pdiCompId}
                onChange={(e) => setPdiCompId(e.target.value)}
                className="rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="">Competencia (opcional)...</option>
                {data.competencias.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.codigo} · {c.nombre}
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                value={pdiBrecha}
                onChange={(e) => setPdiBrecha(e.target.value)}
                placeholder="Brecha detectada *"
                className="rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              />
              <select
                value={pdiCat}
                onChange={(e) =>
                  setPdiCat(e.target.value as CategoriaPdi702010)
                }
                className="rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="70">70% Experiencia</option>
                <option value="20">20% Mentoring</option>
                <option value="10">10% Formación</option>
              </select>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <input
                type="text"
                required
                value={pdiObj}
                onChange={(e) => setPdiObj(e.target.value)}
                placeholder="Objetivo de desarrollo *"
                className="rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              />
              <input
                type="text"
                required
                value={pdiAccion}
                onChange={(e) => setPdiAccion(e.target.value)}
                placeholder="Acción concreta *"
                className="rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              />
            </div>
            <div className="grid gap-2 sm:grid-cols-4">
              <input
                type="text"
                required
                value={pdiMentor}
                onChange={(e) => setPdiMentor(e.target.value)}
                placeholder="Responsable / mentor *"
                className="rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              />
              <input
                type="text"
                required
                value={pdiIndicador}
                onChange={(e) => setPdiIndicador(e.target.value)}
                placeholder="Indicador cumplimiento *"
                className="rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              />
              <input
                type="date"
                required
                value={pdiIni}
                onChange={(e) => setPdiIni(e.target.value)}
                className="rounded border border-slate-200 bg-white px-2 py-1.5 text-xs"
              />
              <input
                type="date"
                required
                value={pdiFin}
                onChange={(e) => setPdiFin(e.target.value)}
                className="rounded border border-slate-200 bg-white px-2 py-1.5 text-xs"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={isPending}
                className="rounded-lg bg-[#232D5C] px-3.5 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
              >
                {isPending ? "Guardando..." : "Guardar acción PDI"}
              </button>
            </div>
          </form>
        ) : null}
      </section>

      {/* 6. Historial comparativo de reevaluaciones */}
      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
        <h3 className="text-sm font-bold text-[#232D5C]">
          6. Historial comparativo de reevaluaciones ({historialComparativo.length})
        </h3>
        {historialComparativo.length === 0 ? (
          <p className="text-xs text-[#3F3F3F]/65">
            Sin snapshots históricos registrados todavía para comparar evolución.
          </p>
        ) : (
          <ol className="space-y-2 text-xs">
            {historialComparativo.map(({ item, cmp }) => {
              const def = resolveCuadranteDef(
                item.cuadrante_ajustado ?? item.cuadrante_calculado,
              );
              const readVal =
                item.readiness_ajustado ?? item.readiness_calculado;
              return (
                <li
                  key={item.id}
                  className="rounded-lg border border-slate-200 bg-slate-50/50 p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold text-[#232D5C]">
                      {item.ciclo?.codigo ?? "Ciclo"} ·{" "}
                      {item.ciclo?.nombre ?? ""}
                      {item.es_vigente ? (
                        <span className="ml-2 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] text-emerald-800 ring-1 ring-emerald-200">
                          Vigente
                        </span>
                      ) : null}
                    </p>
                    <span className="text-[11px] text-[#3F3F3F]/65">
                      {new Date(item.created_at).toLocaleDateString("es-PE")}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-[#3F3F3F]">
                    Desempeño: <strong>{item.desempeno_pct ?? "—"}%</strong> ·
                    Potencial: <strong>{item.potencial_pct ?? "—"}%</strong> ·
                    Riesgo: <strong>{item.riesgo_barreras_pct ?? "—"}%</strong> ·{" "}
                    {def?.etiqueta ?? "Sin ubicar"} ·{" "}
                    {readVal ? READINESS_LABELS[readVal] : "Pendiente"}
                  </p>
                  {cmp ? (
                    <p className="mt-1 font-mono text-[11px] text-[#232D5C]">
                      Delta vs ciclo anterior → ΔDes:{" "}
                      {cmp.delta_desempeno_pct !== null
                        ? `${cmp.delta_desempeno_pct >= 0 ? "+" : ""}${cmp.delta_desempeno_pct}%`
                        : "—"}
                      {" | "}ΔPot:{" "}
                      {cmp.delta_potencial_pct !== null
                        ? `${cmp.delta_potencial_pct >= 0 ? "+" : ""}${cmp.delta_potencial_pct}%`
                        : "—"}
                      {" | "}ΔRiesgo:{" "}
                      {cmp.delta_riesgo_barreras_pct !== null
                        ? `${cmp.delta_riesgo_barreras_pct >= 0 ? "+" : ""}${cmp.delta_riesgo_barreras_pct}%`
                        : "—"}
                      {cmp.cambio_cuadrante ? " · Cambió cuadrante" : ""}
                      {cmp.cambio_readiness ? " · Cambió Readiness" : ""}
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </div>
  );
}

export function FichaTalentoDrawer({
  colaboradorId,
  onClose,
  onMutated,
}: {
  colaboradorId: string | null;
  onClose: () => void;
  onMutated?: () => void;
}) {
  const [reloadTick, setReloadTick] = useState(0);
  const [result, setResult] = useState<{
    key: string;
    data: FichaTalentoData | null;
    error: string | null;
  } | null>(null);

  const requestKey = colaboradorId ? `${colaboradorId}:${reloadTick}` : null;

  useEffect(() => {
    if (!colaboradorId || !requestKey) return;
    let active = true;
    obtenerFichaTalentoAction(colaboradorId)
      .then((res) => {
        if (!active) return;
        if (res.status === "ok") {
          setResult({ key: requestKey, data: res.data, error: null });
        } else if (res.status === "forbidden") {
          setResult({
            key: requestKey,
            data: null,
            error: "No tienes permisos para consultar esta Ficha de Talento.",
          });
        } else {
          setResult({
            key: requestKey,
            data: null,
            error: "Colaborador no encontrado dentro de tu alcance autorizado.",
          });
        }
      })
      .catch(() => {
        if (!active) return;
        setResult({
          key: requestKey,
          data: null,
          error: "Error al cargar la Ficha de Talento.",
        });
      });

    return () => {
      active = false;
    };
  }, [colaboradorId, requestKey]);

  if (!colaboradorId || !requestKey) return null;

  const isCurrent = result?.key === requestKey;
  const loading = !isCurrent;
  const data = isCurrent ? result.data : null;
  const error = isCurrent ? result.error : null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/45"
      role="dialog"
      aria-modal="true"
      aria-label="Ficha de Talento"
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      <div className="flex h-full w-full max-w-3xl flex-col bg-[#f8fafc] shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 bg-white px-5 py-3.5">
          <span className="text-xs font-bold uppercase tracking-wider text-[#232D5C]">
            Inspección rápida · Ficha de Talento
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ficha"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <XIcon className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {loading ? (
            <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white" />
          ) : error ? (
            <div className="rounded-xl border border-[#E81C23]/30 bg-[#E81C23]/5 p-5 text-sm text-[#991b1b]">
              {error}
            </div>
          ) : data ? (
            <FichaTalentoContent
              data={data}
              showFullPageLink
              onMutated={() => {
                setReloadTick((t) => t + 1);
                onMutated?.();
              }}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}
