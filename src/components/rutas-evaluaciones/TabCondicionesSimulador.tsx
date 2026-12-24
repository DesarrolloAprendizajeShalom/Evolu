"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  parsePlazosYAlertas,
  parseReglasCalificacion,
  type FormulaScoring,
  type OrdenRubrica,
} from "@/lib/evaluaciones/config";
import {
  calcularPuntajeEvaluacion,
  ordenarAlternativas,
  type ScoringPregunta,
} from "@/lib/evaluaciones/scoring";
import type {
  ConfiguracionModelo,
  EvaluacionInstrumento,
  EvaluacionPreguntaConAlternativas,
  RolUsuario,
} from "@/lib/supabase/database.types";
import {
  guardarReglasCalificacionAction,
  type RutaActionResult,
} from "@/app/(evolu)/rutas-evaluaciones/actions";

const SEMAFORO_BADGE = {
  verde: "bg-emerald-100 text-emerald-800 border-emerald-300",
  ambar: "bg-amber-100 text-amber-900 border-amber-300",
  rojo: "bg-rose-100 text-[#E81C23] border-[#E81C23]/40",
} as const;

export function TabCondicionesSimulador({
  instrumentos,
  preguntas,
  configuraciones,
  rol,
  onFeedback,
}: {
  instrumentos: EvaluacionInstrumento[];
  preguntas: EvaluacionPreguntaConAlternativas[];
  configuraciones: ConfiguracionModelo[];
  rol: RolUsuario;
  onFeedback: (res: RutaActionResult) => void;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const rawReglas = configuraciones.find(
    (c) => c.clave === "reglas_calificacion",
  )?.valor;
  const rawPlazos = configuraciones.find(
    (c) => c.clave === "plazos_y_alertas",
  )?.valor;

  const initReglas = parseReglasCalificacion(rawReglas);
  const initPlazos = parsePlazosYAlertas(rawPlazos);

  const [formula, setFormula] = useState<FormulaScoring>(initReglas.formula);
  const [incluirControl, setIncluirControl] = useState(
    initReglas.incluir_control_eva001,
  );
  const [ordenRubrica, setOrdenRubrica] = useState<OrdenRubrica>(
    initReglas.orden_rubrica,
  );
  const [verdeMin, setVerdeMin] = useState(
    String(initReglas.semaforo_normal.verde_min),
  );
  const [ambarMin, setAmbarMin] = useState(
    String(initReglas.semaforo_normal.ambar_min),
  );
  const [riesgoVerdeMax, setRiesgoVerdeMax] = useState(
    String(initReglas.semaforo_riesgo_eva002.verde_max),
  );
  const [riesgoAmbarMax, setRiesgoAmbarMax] = useState(
    String(initReglas.semaforo_riesgo_eva002.ambar_max),
  );
  const [alertasPorEva, setAlertasPorEva] = useState<Record<string, string>>(
    () => {
      const map: Record<string, string> = {};
      for (const inst of instrumentos) {
        const fromCfg = initReglas.alerta_critica_por_instrumento[inst.codigo];
        const fallback = inst.alerta_critica_umbral;
        const val = fromCfg !== undefined ? fromCfg : fallback;
        map[inst.codigo] =
          val === null || val === undefined ? "" : String(val);
      }
      return map;
    },
  );

  const [diasDefault, setDiasDefault] = useState(
    String(initPlazos.dias_respuesta_default),
  );
  const [alertaHoras, setAlertaHoras] = useState(
    String(initPlazos.alerta_solicitud_horas),
  );
  const [alertaVencDias, setAlertaVencDias] = useState(
    String(initPlazos.alerta_vencimiento_dias),
  );

  // Simulador en vivo
  const [simEvalCode, setSimEvalCode] = useState(
    instrumentos[0]?.codigo ?? "EVA-001",
  );
  const [simPreset, setSimPreset] = useState<"min" | "mid" | "max" | "alerta">(
    "mid",
  );

  const canEdit = rol === "admin";

  const handleGuardar = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const alertasJson: Record<string, number | null> = {};
      for (const [code, val] of Object.entries(alertasPorEva)) {
        alertasJson[code] = val.trim() === "" ? null : Number(val);
      }

      const res = await guardarReglasCalificacionAction({
        reglas: {
          formula,
          incluir_control_eva001: incluirControl,
          orden_rubrica: ordenRubrica,
          semaforo_normal: {
            verde_min: Number(verdeMin || 80),
            ambar_min: Number(ambarMin || 60),
          },
          semaforo_riesgo_eva002: {
            verde_max: Number(riesgoVerdeMax || 35),
            ambar_max: Number(riesgoAmbarMax || 60),
          },
          alerta_critica_por_instrumento: alertasJson,
        },
        plazos: {
          dias_respuesta_default: Math.max(1, Number(diasDefault || 7)),
          alerta_solicitud_horas: Math.max(1, Number(alertaHoras || 48)),
          alerta_vencimiento_dias: Math.max(0, Number(alertaVencDias || 2)),
        },
      });
      onFeedback(res);
      if (res.ok) router.refresh();
    });
  };

  const simInstrumento = instrumentos.find((i) => i.codigo === simEvalCode);
  const simPreguntasBanco = useMemo<ScoringPregunta[]>(() => {
    return preguntas
      .filter(
        (p) =>
          p.estado === "ACTIVA" &&
          p.id_evaluacion.toUpperCase() === simEvalCode.toUpperCase(),
      )
      .map((p) => ({
        idPregunta: p.id_pregunta,
        idEvaluacion: p.id_evaluacion,
        orden: p.orden,
        dimension: p.dimension,
        dimensionNormalizada: p.dimension_normalizada,
        subdimension: p.subdimension,
        pregunta: p.pregunta,
        esCritica: p.es_critica,
        esControl: p.es_control,
        estado: p.estado,
        direccionItem: p.direccion_item,
        alternativas: p.alternativas.map((a) => ({
          idAlternativa: a.id_alternativa,
          idPregunta: a.id_pregunta,
          orden: a.orden,
          alternativa: a.alternativa,
          puntaje: Number(a.puntaje),
          estado: a.estado,
        })),
      }));
  }, [preguntas, simEvalCode]);

  const simResult = useMemo(() => {
    if (simPreguntasBanco.length === 0) return null;

    const respuestas = simPreguntasBanco.map((p, idx) => {
      const sorted = ordenarAlternativas(
        p.alternativas.filter((a) => a.estado !== "INACTIVA"),
        "puntaje_asc",
      );
      if (sorted.length === 0) {
        return { idPregunta: p.idPregunta, idAlternativa: "" };
      }
      let chosen = sorted[Math.floor(sorted.length / 2)];
      if (simPreset === "min") chosen = sorted[0];
      if (simPreset === "max") chosen = sorted[sorted.length - 1];
      if (simPreset === "alerta") {
        chosen = p.esCritica || idx === 0 ? sorted[0] : sorted[sorted.length - 1];
      }
      return {
        idPregunta: p.idPregunta,
        idAlternativa: chosen.idAlternativa,
      };
    });

    const parsedAlertas: Record<string, number | null> = {};
    for (const [k, v] of Object.entries(alertasPorEva)) {
      parsedAlertas[k] = v.trim() === "" ? null : Number(v);
    }

    return calcularPuntajeEvaluacion({
      instrumento: {
        codigo: simEvalCode,
        nombre: simInstrumento?.nombre,
        esLecturaRiesgo:
          Boolean(simInstrumento?.es_lectura_riesgo) ||
          simEvalCode === "EVA-002",
        alertaCriticaUmbral: simInstrumento?.alerta_critica_umbral ?? null,
      },
      preguntas: simPreguntasBanco,
      respuestas,
      config: {
        formula,
        incluirControl,
        semaforoNormal: {
          verdeMin: Number(verdeMin || 80),
          ambarMin: Number(ambarMin || 60),
        },
        semaforoRiesgo: {
          verdeMax: Number(riesgoVerdeMax || 35),
          ambarMax: Number(riesgoAmbarMax || 60),
        },
        alertaCriticaPorInstrumento: parsedAlertas,
      },
    });
  }, [
    simPreguntasBanco,
    simPreset,
    simEvalCode,
    simInstrumento,
    formula,
    incluirControl,
    verdeMin,
    ambarMin,
    riesgoVerdeMax,
    riesgoAmbarMax,
    alertasPorEva,
  ]);

  return (
    <div className="grid gap-6 xl:grid-cols-5">
      {/* Condiciones de calificación editables */}
      <form
        onSubmit={handleGuardar}
        className="space-y-5 rounded-xl border border-slate-200 bg-white p-5 shadow-2xs xl:col-span-3"
      >
        <div className="border-b border-slate-100 pb-3">
          <h2 className="text-base font-bold text-[#232D5C]">
            Condiciones de Calificación y Plazos
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Todos estos parámetros viven en{" "}
            <code className="font-mono">configuracion_modelo</code> y rigen
            instantáneamente el motor <code className="font-mono">scoring.ts</code>.
            {!canEdit
              ? " (Solo el perfil Administrador puede guardar cambios globales)."
              : ""}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-[#3F3F3F]">
              Fórmula porcentual principal
            </label>
            <select
              disabled={!canEdit}
              value={formula}
              onChange={(e) => setFormula(e.target.value as FormulaScoring)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="normalizado">
                Normalizado (obtenido - mín) / (máx - mín)
              </option>
              <option value="bruto">Bruto (obtenido / máx) × 100</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#3F3F3F]">
              Orden visual de rúbrica (EVA-004 / EVA-007)
            </label>
            <select
              disabled={!canEdit}
              value={ordenRubrica}
              onChange={(e) => setOrdenRubrica(e.target.value as OrdenRubrica)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="puntaje_asc">Por puntaje ascendente (0 → 3)</option>
              <option value="orden_excel">Orden original del Excel (1 → 4)</option>
            </select>
          </div>
        </div>

        <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-medium text-[#3F3F3F]">
          <input
            type="checkbox"
            disabled={!canEdit}
            checked={incluirControl}
            onChange={(e) => setIncluirControl(e.target.checked)}
            className="accent-[#232D5C]"
          />
          Incluir ítems <code className="font-mono">ES_CONTROL</code> (ej.
          POT-026 a POT-030 en EVA-001) en el puntaje principal
        </label>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-3 rounded-xl border border-slate-200 p-3.5">
            <p className="text-xs font-bold text-[#232D5C]">
              Semáforo estándar (mayor es mejor)
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-medium text-emerald-700">
                  Verde ≥ (%)
                </label>
                <input
                  type="number"
                  disabled={!canEdit}
                  value={verdeMin}
                  onChange={(e) => setVerdeMin(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="text-[11px] font-medium text-amber-700">
                  Ámbar ≥ (%)
                </label>
                <input
                  type="number"
                  disabled={!canEdit}
                  value={ambarMin}
                  onChange={(e) => setAmbarMin(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                />
              </div>
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-slate-200 p-3.5">
            <p className="text-xs font-bold text-[#232D5C]">
              Semáforo riesgo EVA-002 (menor es mejor)
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-medium text-emerald-700">
                  Verde ≤ (% riesgo)
                </label>
                <input
                  type="number"
                  disabled={!canEdit}
                  value={riesgoVerdeMax}
                  onChange={(e) => setRiesgoVerdeMax(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="text-[11px] font-medium text-amber-700">
                  Ámbar ≤ (% riesgo)
                </label>
                <input
                  type="number"
                  disabled={!canEdit}
                  value={riesgoAmbarMax}
                  onChange={(e) => setRiesgoAmbarMax(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-2.5 rounded-xl border border-slate-200 p-3.5">
          <p className="text-xs font-bold text-[#232D5C]">
            Umbral de alerta crítica por instrumento (puntaje ≤ umbral)
          </p>
          <p className="text-[11px] text-slate-500">
            Deja vacío para usar automáticamente el puntaje mínimo real del
            ítem. Ej. <code>EVA-003 = 0</code> y <code>EVA-006 = 1</code>.
          </p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {instrumentos.map((inst) => (
              <div key={inst.id}>
                <label className="block font-mono text-[11px] font-semibold text-[#3F3F3F]">
                  {inst.codigo}
                </label>
                <input
                  type="number"
                  step="0.5"
                  disabled={!canEdit}
                  value={alertasPorEva[inst.codigo] ?? ""}
                  onChange={(e) =>
                    setAlertasPorEva((prev) => ({
                      ...prev,
                      [inst.codigo]: e.target.value,
                    }))
                  }
                  placeholder="Auto"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                />
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-2.5 rounded-xl border border-slate-200 p-3.5">
          <p className="text-xs font-bold text-[#232D5C]">
            Plazos y alertas operativas globales
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="text-[11px] font-medium text-slate-600">
                Días base para responder
              </label>
              <input
                type="number"
                min={1}
                disabled={!canEdit}
                value={diasDefault}
                onChange={(e) => setDiasDefault(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="text-[11px] font-medium text-slate-600">
                Alerta solicitud atrasada (horas)
              </label>
              <input
                type="number"
                min={1}
                disabled={!canEdit}
                value={alertaHoras}
                onChange={(e) => setAlertaHoras(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="text-[11px] font-medium text-slate-600">
                Aviso previo vencimiento (días)
              </label>
              <input
                type="number"
                min={0}
                disabled={!canEdit}
                value={alertaVencDias}
                onChange={(e) => setAlertaVencDias(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
              />
            </div>
          </div>
        </div>

        {canEdit ? (
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isPending}
              className="rounded-lg bg-[#232D5C] px-5 py-2 text-sm font-semibold text-white shadow-2xs transition hover:bg-[#1b2349] disabled:opacity-60"
            >
              {isPending ? "Guardando..." : "Guardar condiciones"}
            </button>
          </div>
        ) : null}
      </form>

      {/* Simulador en vivo */}
      <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-2xs xl:col-span-2">
        <div className="border-b border-slate-100 pb-3">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#E81C23]/85">
            Motor scoring.ts
          </p>
          <h3 className="text-base font-bold text-[#232D5C]">
            Simulador en vivo
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            Prueba al instante cómo reaccionan los rangos reales de la base de
            datos ante los cambios de configuración.
          </p>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#3F3F3F]">
            Instrumento a simular
          </label>
          <select
            value={simEvalCode}
            onChange={(e) => setSimEvalCode(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
          >
            {instrumentos.map((i) => (
              <option key={i.id} value={i.codigo}>
                {i.codigo} · {i.nombre}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {(
            [
              ["min", "Mínimo"],
              ["mid", "Medio"],
              ["max", "Máximo"],
              ["alerta", "Con alerta"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setSimPreset(key)}
              className={`rounded-lg border px-2 py-1.5 text-xs font-semibold transition ${
                simPreset === key
                  ? "border-[#232D5C] bg-[#232D5C] text-white"
                  : "border-slate-200 bg-white text-[#3F3F3F] hover:bg-slate-50"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {!simResult ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-xs text-slate-500">
            Aún no hay preguntas activas cargadas para{" "}
            <strong className="font-mono">{simEvalCode}</strong>. Importa el
            archivo Excel de 2 hojas en la Pestaña 3 para simular con sus rangos
            reales.
          </div>
        ) : (
          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <div>
                <p className="text-[11px] text-slate-500">
                  Puntaje ({simResult.formulaAplicada})
                </p>
                <p className="text-2xl font-black text-[#232D5C]">
                  {simResult.porcentajeAplicado}%
                </p>
                <p className="text-[11px] text-slate-500">
                  {simResult.puntajeObtenido} pts en rango{" "}
                  <strong>
                    {simResult.minPosible}–{simResult.maxPosible}
                  </strong>
                </p>
              </div>
              <span
                className={`rounded-full border px-3 py-1 text-xs font-bold uppercase ${SEMAFORO_BADGE[simResult.semaforo]}`}
              >
                {simResult.semaforo}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="text-[10px] uppercase text-slate-500">
                  % Bruto
                </p>
                <p className="mt-0.5 text-base font-bold text-[#3F3F3F]">
                  {simResult.porcentajeBruto}%
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="text-[10px] uppercase text-slate-500">
                  % Normalizado
                </p>
                <p className="mt-0.5 text-base font-bold text-[#3F3F3F]">
                  {simResult.porcentajeNormalizado}%
                </p>
              </div>
            </div>

            {simResult.esLecturaRiesgo ? (
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
                  <p className="text-[10px] uppercase text-amber-800">
                    % Riesgo Barrera
                  </p>
                  <p className="mt-0.5 text-base font-bold text-amber-950">
                    {simResult.porcentajeRiesgo}%
                  </p>
                </div>
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3">
                  <p className="text-[10px] uppercase text-emerald-800">
                    % Favorable
                  </p>
                  <p className="mt-0.5 text-base font-bold text-emerald-950">
                    {simResult.porcentajeFavorable}%
                  </p>
                </div>
              </div>
            ) : null}

            {simResult.control.itemsTotal > 0 ? (
              <div className="rounded-lg border border-indigo-200 bg-indigo-50/60 p-3 text-indigo-950">
                <p className="font-semibold">
                  Ítems ES_CONTROL ({simResult.control.itemsTotal}) —{" "}
                  {simResult.control.incluidoEnPuntajePrincipal
                    ? "Incluidos en puntaje principal"
                    : "Separados del puntaje base"}
                </p>
                <p className="mt-0.5 text-[11px]">
                  {simResult.control.puntajeObtenido} pts (rango{" "}
                  {simResult.control.minPosible}–{simResult.control.maxPosible})
                  · Bruto {simResult.control.porcentajeBruto}%
                </p>
              </div>
            ) : null}

            <div
              className={`rounded-lg border p-3 ${
                simResult.tieneAlertaCritica
                  ? "border-[#E81C23]/40 bg-rose-50 text-[#E81C23]"
                  : "border-emerald-200 bg-emerald-50 text-emerald-800"
              }`}
            >
              {simResult.tieneAlertaCritica
                ? `⚠ ${simResult.itemsEnAlerta.length} alerta(s) crítica(s) detectada(s): ${simResult.itemsEnAlerta
                    .slice(0, 5)
                    .map((a) => `${a.idPregunta}=${a.puntaje}`)
                    .join(", ")}`
                : "Sin alertas críticas con este escenario y umbral."}
            </div>

            {simResult.porDimension.length > 0 ? (
              <div className="space-y-1.5 pt-1">
                <p className="font-semibold text-[#232D5C]">
                  Desglose por dimensión ({simResult.porDimension.length})
                </p>
                <div className="max-h-40 space-y-1 overflow-y-auto pr-1">
                  {simResult.porDimension.map((d) => (
                    <div
                      key={d.clave}
                      className="flex items-center justify-between rounded border border-slate-100 bg-slate-50 px-2.5 py-1.5"
                    >
                      <span className="truncate pr-2 text-[#3F3F3F]">
                        {d.etiqueta}
                      </span>
                      <span className="shrink-0 font-mono font-semibold text-[#232D5C]">
                        {d.porcentajeAplicado}%
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        )}
      </section>
    </div>
  );
}
