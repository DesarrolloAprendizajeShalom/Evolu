"use client";

import { useMemo, useState } from "react";
import {
  CUADRANTES_NINE_BOX,
  ESTADO_COMPLETITUD_LABELS,
  READINESS_LABELS,
} from "@/lib/nine-box/constants";
import { calcularNineBoxParticipante } from "@/lib/nine-box/engine";
import type {
  KpiOperativoInput,
  ResultadoInstrumentoInput,
} from "@/lib/nine-box/types";
import type {
  CompetenciaDimensionMapeo,
  CompetenciaMaestra,
  PerfilObjetivoCompetencia,
} from "@/lib/supabase/database.types";
import {
  draftToMotorConfig,
  parseOptionalNum,
  type ConfigEditorDraft,
} from "./form-helpers";

interface SimRowState {
  puntaje: string;
  omitir: boolean;
  alertaCritica: boolean;
}

export function SubTabSimuladorBorrador({
  draft,
  competencias,
  mapeos,
  perfilesObjetivo,
}: {
  draft: ConfigEditorDraft;
  competencias: CompetenciaMaestra[];
  mapeos: CompetenciaDimensionMapeo[];
  perfilesObjetivo: PerfilObjetivoCompetencia[];
}) {
  const [simInputs, setSimInputs] = useState<Record<string, SimRowState>>({});
  const [kpiValor, setKpiValor] = useState("");
  const [kpiNombre, setKpiNombre] = useState("Cumplimiento de meta agencia");

  const getRow = (codigo: string): SimRowState =>
    simInputs[codigo] ?? { puntaje: "", omitir: false, alertaCritica: false };

  const patchRow = (codigo: string, patch: Partial<SimRowState>) => {
    setSimInputs((prev) => ({
      ...prev,
      [codigo]: { ...getRow(codigo), ...patch },
    }));
  };

  const resultado = useMemo(() => {
    const { config, instrumentosConfig } = draftToMotorConfig(draft);
    const formula = config.formula_escala ?? "normalizado";

    const resultados: ResultadoInstrumentoInput[] = [];
    for (const row of draft.instrumentos) {
      const cod = row.codigo.toUpperCase();
      const s = getRow(cod);
      if (s.omitir) continue;
      const num = parseOptionalNum(s.puntaje);
      if (num === null || !Number.isFinite(num)) continue;

      if (row.es_lectura_riesgo) {
        resultados.push({
          instrumento_id: row.instrumento_id,
          codigo: row.codigo,
          es_lectura_riesgo: true,
          estado: "completada",
          puntaje_riesgo_pct: num,
          tiene_alerta_critica: s.alertaCritica,
        });
      } else {
        resultados.push({
          instrumento_id: row.instrumento_id,
          codigo: row.codigo,
          es_lectura_riesgo: false,
          estado: "completada",
          puntaje_bruto_pct: formula === "bruto" ? num : null,
          puntaje_normalizado_pct: formula === "normalizado" ? num : null,
          tiene_alerta_critica: s.alertaCritica,
        });
      }
    }

    const kpiNum = parseOptionalNum(kpiValor);
    const kpis: KpiOperativoInput[] =
      kpiNum !== null && Number.isFinite(kpiNum) && kpiNum >= 0
        ? [
            {
              codigo_kpi: "cumplimiento",
              nombre_kpi: kpiNombre.trim() || "KPI externo",
              porcentaje_cumplimiento: kpiNum,
              porcentaje_normalizado: null,
            },
          ]
        : [];

    const perfilesPrograma = perfilesObjetivo.filter(
      (p) => p.programa_id === draft.programaId,
    );

    return calcularNineBoxParticipante({
      programa_id: draft.programaId,
      colaborador_id: "simulador-borrador",
      config,
      instrumentos_config: instrumentosConfig,
      resultados,
      kpis_operativos: kpis,
      competencias_maestras: competencias,
      mapeos_competencias: mapeos,
      perfil_objetivo: perfilesPrograma,
      simulacion: true,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, simInputs, kpiValor, kpiNombre, competencias, mapeos, perfilesObjetivo]);

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-[#232D5C]/20 bg-[#232D5C]/[0.03] px-4 py-3 text-xs text-[#3F3F3F]">
        <p className="font-semibold text-[#232D5C]">
          Simulador en vivo sobre el borrador actual (sin escrituras en Supabase)
        </p>
        <p className="mt-0.5 text-[#3F3F3F]/80">
          Ejecuta directamente <code className="font-mono">calcularNineBoxParticipante({`{ ..., simulacion: true }`})</code> con los pesos, cortes y reglas que ves en las pestañas anteriores.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        {/* Entradas hipotéticas */}
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 lg:col-span-5">
          <h3 className="text-sm font-semibold text-[#232D5C]">
            Escenario hipotético
          </h3>
          <div className="space-y-2">
            {draft.instrumentos.map((row) => {
              const cod = row.codigo.toUpperCase();
              const s = getRow(cod);
              return (
                <div
                  key={row.instrumento_id}
                  className="rounded-lg border border-slate-200 bg-slate-50/50 p-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="font-mono text-xs font-semibold text-[#232D5C]">
                        {row.codigo}
                      </span>
                      <span className="ml-1.5 text-[11px] text-[#3F3F3F]/75">
                        {row.rol_en_modelo}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 text-[11px]">
                      <label className="inline-flex items-center gap-1">
                        <input
                          type="checkbox"
                          checked={s.omitir}
                          onChange={(e) =>
                            patchRow(cod, { omitir: e.target.checked })
                          }
                          className="h-3.5 w-3.5 rounded border-slate-300"
                        />
                        Faltante
                      </label>
                      {!row.es_lectura_riesgo ? (
                        <label className="inline-flex items-center gap-1 text-[#E81C23]">
                          <input
                            type="checkbox"
                            checked={s.alertaCritica}
                            onChange={(e) =>
                              patchRow(cod, { alertaCritica: e.target.checked })
                            }
                            className="h-3.5 w-3.5 rounded border-slate-300"
                          />
                          Alerta crítica
                        </label>
                      ) : null}
                    </div>
                  </div>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    max="100"
                    disabled={s.omitir}
                    value={s.puntaje}
                    onChange={(e) => patchRow(cod, { puntaje: e.target.value })}
                    placeholder={
                      row.es_lectura_riesgo
                        ? "Riesgo literal % (ej. 25)"
                        : "Puntaje % hipotético (0–100)"
                    }
                    className="mt-1.5 w-full rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs disabled:bg-slate-100"
                  />
                </div>
              );
            })}

            <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-2.5">
              <p className="text-xs font-semibold text-[#232D5C]">
                KPI externo opcional (admite sobrecumplimiento ej. 135.50%)
              </p>
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={kpiNombre}
                  onChange={(e) => setKpiNombre(e.target.value)}
                  className="rounded border border-slate-200 bg-white px-2 py-1.5 text-xs"
                />
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={kpiValor}
                  onChange={(e) => setKpiValor(e.target.value)}
                  placeholder="Ej. 135.50"
                  className="rounded border border-slate-200 bg-white px-2 py-1.5 text-xs"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Salida en vivo */}
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[#232D5C]">
              Resultado simulado
            </h3>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-[#3F3F3F] ring-1 ring-slate-200">
              {resultado.estado_calculo.toUpperCase()}
            </span>
          </div>

          {resultado.razones_pendientes.length > 0 ? (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <p className="font-semibold">Razones pendientes en esta configuración</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4">
                {resultado.razones_pendientes.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg border border-slate-200 p-3">
              <p className="text-[10px] font-semibold uppercase text-[#3F3F3F]/70">
                Eje X (Desempeño)
              </p>
              <p className="mt-1 text-lg font-bold text-[#232D5C]">
                {resultado.desempeno_pct !== null ? `${resultado.desempeno_pct}%` : "—"}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 p-3">
              <p className="text-[10px] font-semibold uppercase text-[#3F3F3F]/70">
                Eje Y (Potencial)
              </p>
              <p className="mt-1 text-lg font-bold text-[#232D5C]">
                {resultado.potencial_pct !== null ? `${resultado.potencial_pct}%` : "—"}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 p-3">
              <p className="text-[10px] font-semibold uppercase text-[#3F3F3F]/70">
                Riesgo / Favorable
              </p>
              <p className="mt-1 text-sm font-bold text-[#3F3F3F]">
                {resultado.riesgo_barreras_pct !== null
                  ? `${resultado.riesgo_barreras_pct}% / ${resultado.barreras_favorable_pct}%`
                  : "—"}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 p-3">
              <p className="text-[10px] font-semibold uppercase text-[#3F3F3F]/70">
                Confianza
              </p>
              <p className="mt-1 text-lg font-bold text-[#3F3F3F]">
                {resultado.confianza_evidencia_pct}%
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 text-xs">
            <span className="rounded-full bg-[#232D5C]/10 px-2.5 py-1 font-medium text-[#232D5C]">
              Cuadrante: {resultado.cuadrante_etiqueta ?? "Sin ubicar"}
            </span>
            <span className="rounded-full bg-slate-100 px-2.5 py-1 font-medium text-[#3F3F3F]">
              Readiness: {READINESS_LABELS[resultado.readiness_calculado]}
            </span>
            <span className="rounded-full bg-slate-100 px-2.5 py-1 font-medium text-[#3F3F3F]">
              Completitud: {ESTADO_COMPLETITUD_LABELS[resultado.estado_completitud]}
            </span>
          </div>

          {/* Mini matriz canónica 3x3 */}
          <div className="grid grid-cols-3 gap-1.5">
            {CUADRANTES_NINE_BOX.map((c) => {
              const active = resultado.cuadrante_calculado === c.codigo;
              return (
                <div
                  key={c.codigo}
                  className={`rounded-lg border p-2 text-center text-[11px] transition-colors ${
                    active
                      ? "border-[#232D5C] bg-[#232D5C] font-semibold text-white"
                      : "border-slate-200 bg-slate-50/70 text-[#3F3F3F]/80"
                  }`}
                >
                  {c.etiqueta}
                </div>
              );
            })}
          </div>

          {resultado.banderas.length > 0 ? (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-[#3F3F3F]">
              <p className="font-semibold text-[#232D5C]">Banderas del motor</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4">
                {resultado.banderas.map((b, i) => (
                  <li key={`${b}-${i}`}>{b}</li>
                ))}
              </ul>
            </div>
          ) : null}

          {resultado.brechas_competencias.length > 0 ? (
            <div className="rounded-lg border border-slate-200 bg-white p-3 text-xs">
              <p className="font-semibold text-[#232D5C]">
                Brechas frente al perfil objetivo
              </p>
              <ul className="mt-1 space-y-1">
                {resultado.brechas_competencias.map((b) => (
                  <li key={b.competencia_id} className="flex justify-between gap-2">
                    <span>{b.codigo_competencia ?? b.competencia_id}</span>
                    <span className="font-mono text-[#3F3F3F]/80">
                      {b.brecha_pct !== null ? `${b.brecha_pct}%` : b.estado} ({b.severidad})
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
