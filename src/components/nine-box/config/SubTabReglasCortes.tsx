"use client";

import {
  POLITICA_DATOS_FALTANTES_LABELS,
  TRATAMIENTO_EVA002_LABELS,
} from "@/lib/nine-box/constants";
import type {
  FormulaEscalaNineBox,
  PoliticaDatosFaltantes,
  TratamientoEva002,
} from "@/lib/nine-box/types";
import type { Readiness } from "@/lib/supabase/database.types";
import type { ConfigEditorDraft } from "./form-helpers";

const TRATAMIENTOS: TratamientoEva002[] = [
  "solo_alerta",
  "modificador_riesgo",
  "complemento_en_potencial",
];

const POLITICAS: PoliticaDatosFaltantes[] = [
  "no_ubicar",
  "ubicar_con_bandera",
  "renormalizar_si_minimo",
];

export function SubTabReglasCortes({
  draft,
  disabled,
  onPatchDraft,
}: {
  draft: ConfigEditorDraft;
  disabled: boolean;
  onPatchDraft: (patch: Partial<ConfigEditorDraft>) => void;
}) {
  const showMinCompletitud =
    draft.politica_datos_faltantes === "renormalizar_si_minimo";
  const evaCodes = draft.instrumentos.map((i) => i.codigo.toUpperCase());

  const toggleInstrumentoReq = (codigo: string) => {
    const prev = draft.readiness.instrumentosRequeridos;
    const next = prev.includes(codigo)
      ? prev.filter((c) => c !== codigo)
      : [...prev, codigo];
    onPatchDraft({
      readiness: { ...draft.readiness, instrumentosRequeridos: next },
    });
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        {/* Escala y control */}
        <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-4">
          <h3 className="text-sm font-semibold text-[#232D5C]">
            Escala porcentual y control EVA-001
          </h3>
          <div>
            <label className="block text-xs font-medium text-[#3F3F3F]">
              Fórmula porcentual rectora (<code className="font-mono text-[11px]">formula_escala</code>)
            </label>
            <select
              disabled={disabled}
              value={draft.formula_escala}
              onChange={(e) =>
                onPatchDraft({
                  formula_escala: e.target.value as FormulaEscalaNineBox | "",
                })
              }
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-[#3F3F3F] focus:border-[#232D5C] focus:outline-none disabled:bg-slate-50"
            >
              <option value="">Pendiente de definición (NULL)</option>
              <option value="normalizado">
                Normalizado 0–100% — ((obtenido - min) / (max - min)) × 100
              </option>
              <option value="bruto">
                Bruto — (obtenido / max) × 100
              </option>
            </select>
            <p className="mt-1 text-[11px] text-[#3F3F3F]/70">
              En escalas con piso mayor a 0 (ej. EVA-001 rango 50–100, EVA-006 rango 4–12), el modo normalizado evita inflar artificialmente el puntaje base. Nunca se mezclan fórmulas en un mismo eje.
            </p>
          </div>

          <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs text-[#3F3F3F]">
            <input
              type="checkbox"
              disabled={disabled}
              checked={draft.incluir_control_eva001}
              onChange={(e) =>
                onPatchDraft({ incluir_control_eva001: e.target.checked })
              }
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#232D5C] focus:ring-[#232D5C]"
            />
            <span>
              <span className="font-semibold text-[#232D5C]">
                Incluir ítems ES_CONTROL en EVA-001 (<code className="font-mono text-[11px]">POT-026..POT-030</code>)
              </span>
              <span className="mt-0.5 block text-[11px] text-[#3F3F3F]/75">
                Desactivado por defecto. Aun cuando se desactive, el resumen de consistencia se calcula y reporta aparte.
              </span>
            </span>
          </label>
        </section>

        {/* EVA-002 y Política de faltantes */}
        <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-4">
          <h3 className="text-sm font-semibold text-[#232D5C]">
            Tratamiento de EVA-002 y datos faltantes
          </h3>
          <div>
            <label className="block text-xs font-medium text-[#3F3F3F]">
              Tratamiento de EVA-002 (<code className="font-mono text-[11px]">tratamiento_eva002</code>)
            </label>
            <select
              disabled={disabled}
              value={draft.tratamiento_eva002}
              onChange={(e) =>
                onPatchDraft({
                  tratamiento_eva002: e.target.value as TratamientoEva002 | "",
                })
              }
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-[#3F3F3F] focus:border-[#232D5C] focus:outline-none disabled:bg-slate-50"
            >
              <option value="">Pendiente de definición (NULL)</option>
              {TRATAMIENTOS.map((t) => (
                <option key={t} value={t}>
                  {TRATAMIENTO_EVA002_LABELS[t]}
                </option>
              ))}
            </select>
            <p className="mt-1 text-[11px] text-[#3F3F3F]/70">
              Regla crítica: los puntajes de Alternativas en EVA-002 ya vienen codificados en sentido de riesgo (sin re-invertir INVERSA). Si se integra al Eje Y, el motor usa únicamente <code className="font-mono">barreras_favorable_pct = 100 - % riesgo</code> y exige rol <code className="font-mono">eje_y</code> con peso positivo.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className={showMinCompletitud ? "" : "sm:col-span-2"}>
              <label className="block text-xs font-medium text-[#3F3F3F]">
                Política ante datos faltantes
              </label>
              <select
                disabled={disabled}
                value={draft.politica_datos_faltantes}
                onChange={(e) =>
                  onPatchDraft({
                    politica_datos_faltantes: e.target.value as PoliticaDatosFaltantes | "",
                  })
                }
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-[#3F3F3F] focus:border-[#232D5C] focus:outline-none disabled:bg-slate-50"
              >
                <option value="">Pendiente de definición (NULL)</option>
                {POLITICAS.map((p) => (
                  <option key={p} value={p}>
                    {POLITICA_DATOS_FALTANTES_LABELS[p]}
                  </option>
                ))}
              </select>
            </div>

            {showMinCompletitud ? (
              <div>
                <label className="block text-xs font-medium text-[#3F3F3F]">
                  Completitud mínima (%)
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  max="100"
                  disabled={disabled}
                  value={draft.min_completitud_eje_pct}
                  placeholder="Ej. > 0 y <= 100"
                  onChange={(e) =>
                    onPatchDraft({ min_completitud_eje_pct: e.target.value })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-[#3F3F3F] placeholder:text-slate-400 focus:border-[#232D5C] focus:outline-none disabled:bg-slate-50"
                />
              </div>
            ) : null}
          </div>
        </section>
      </div>

      {/* Cortes Eje X y Eje Y */}
      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <h3 className="text-sm font-semibold text-[#232D5C]">
          Cortes Bajo / Medio / Alto (vacíos = pendiente de definición)
        </h3>
        <p className="mt-0.5 text-xs text-[#3F3F3F]/75">
          Para validar oficialmente se exige <code className="font-mono">0 &lt; bajo_max &lt; medio_max &lt; 100</code> en ambos ejes.
        </p>
        <div className="mt-3 grid gap-4 md:grid-cols-2">
          <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3">
            <p className="text-xs font-semibold text-[#232D5C]">
              Eje X — Desempeño actual
            </p>
            <div className="mt-2 grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-[#3F3F3F]/75">bajo_max (%)</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  max="100"
                  disabled={disabled}
                  value={draft.corteXBajo}
                  placeholder="Sin definir"
                  onChange={(e) => onPatchDraft({ corteXBajo: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-[#3F3F3F] placeholder:text-slate-400 focus:border-[#232D5C] focus:outline-none disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#3F3F3F]/75">medio_max (%)</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  max="100"
                  disabled={disabled}
                  value={draft.corteXMedio}
                  placeholder="Sin definir"
                  onChange={(e) => onPatchDraft({ corteXMedio: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-[#3F3F3F] placeholder:text-slate-400 focus:border-[#232D5C] focus:outline-none disabled:bg-slate-50"
                />
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3">
            <p className="text-xs font-semibold text-[#232D5C]">
              Eje Y — Potencial
            </p>
            <div className="mt-2 grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-[#3F3F3F]/75">bajo_max (%)</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  max="100"
                  disabled={disabled}
                  value={draft.corteYBajo}
                  placeholder="Sin definir"
                  onChange={(e) => onPatchDraft({ corteYBajo: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-[#3F3F3F] placeholder:text-slate-400 focus:border-[#232D5C] focus:outline-none disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#3F3F3F]/75">medio_max (%)</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  max="100"
                  disabled={disabled}
                  value={draft.corteYMedio}
                  placeholder="Sin definir"
                  onChange={(e) => onPatchDraft({ corteYMedio: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-[#3F3F3F] placeholder:text-slate-400 focus:border-[#232D5C] focus:outline-none disabled:bg-slate-50"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Reglas Readiness */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[#232D5C]">
              Reglas de Readiness (independiente de Potencial)
            </h3>
            <p className="text-xs text-[#3F3F3F]/75">
              Mantén en NULL si el comité aún no aprueba las compuertas de preparación.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-medium text-[#3F3F3F]">
            <input
              type="checkbox"
              disabled={disabled}
              checked={!draft.readiness.habilitado}
              onChange={(e) =>
                onPatchDraft({
                  readiness: {
                    ...draft.readiness,
                    habilitado: !e.target.checked,
                  },
                })
              }
              className="h-4 w-4 rounded border-slate-300 text-[#232D5C] focus:ring-[#232D5C]"
            />
            Pendiente de definición (NULL)
          </label>
        </div>

        {draft.readiness.habilitado ? (
          <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/50 p-3">
            <div className="grid gap-3 md:grid-cols-3">
              {[
                { key: "readyNow", label: "Ready Now (obligatorio)", pKey: "readyNowPot" as const, dKey: "readyNowDes" as const },
                { key: "readySoon", label: "Ready Soon (opcional)", pKey: "readySoonPot" as const, dKey: "readySoonDes" as const },
                { key: "readyLater", label: "Ready Later (opcional)", pKey: "readyLaterPot" as const, dKey: "readyLaterDes" as const },
              ].map((tier) => (
                <div key={tier.key} className="rounded-lg border border-slate-200 bg-white p-2.5">
                  <p className="text-[11px] font-semibold text-[#232D5C]">{tier.label}</p>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      step="any"
                      min="0"
                      max="100"
                      disabled={disabled}
                      placeholder="Pot. mín %"
                      value={draft.readiness[tier.pKey]}
                      onChange={(e) =>
                        onPatchDraft({
                          readiness: { ...draft.readiness, [tier.pKey]: e.target.value },
                        })
                      }
                      className="rounded border border-slate-200 px-2 py-1 text-xs"
                    />
                    <input
                      type="number"
                      step="any"
                      min="0"
                      max="100"
                      disabled={disabled}
                      placeholder="Des. mín %"
                      value={draft.readiness[tier.dKey]}
                      onChange={(e) =>
                        onPatchDraft({
                          readiness: { ...draft.readiness, [tier.dKey]: e.target.value },
                        })
                      }
                      className="rounded border border-slate-200 px-2 py-1 text-xs"
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="grid gap-3 md:grid-cols-3">
              <label className="flex items-center gap-2 text-xs text-[#3F3F3F]">
                <input
                  type="checkbox"
                  disabled={disabled}
                  checked={draft.readiness.alertasCriticasBloquean}
                  onChange={(e) =>
                    onPatchDraft({
                      readiness: {
                        ...draft.readiness,
                        alertasCriticasBloquean: e.target.checked,
                      },
                    })
                  }
                  className="h-4 w-4 rounded border-slate-300 text-[#232D5C]"
                />
                Alertas críticas bloquean Ready Now
              </label>

              <div>
                <label className="block text-[11px] text-[#3F3F3F]/75">
                  Riesgo máx. EVA-002 (%) para Ready Now
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  max="100"
                  disabled={disabled}
                  placeholder="Opcional"
                  value={draft.readiness.maxRiesgoBarreras}
                  onChange={(e) =>
                    onPatchDraft({
                      readiness: { ...draft.readiness, maxRiesgoBarreras: e.target.value },
                    })
                  }
                  className="mt-1 w-full rounded border border-slate-200 bg-white px-2.5 py-1 text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] text-[#3F3F3F]/75">
                  Clasificación si alerta crítica bloquea
                </label>
                <select
                  disabled={disabled}
                  value={draft.readiness.readinessSiAlerta}
                  onChange={(e) =>
                    onPatchDraft({
                      readiness: {
                        ...draft.readiness,
                        readinessSiAlerta: e.target.value as Readiness,
                      },
                    })
                  }
                  className="mt-1 w-full rounded border border-slate-200 bg-white px-2.5 py-1 text-xs"
                >
                  <option value="not_ready">Not Ready</option>
                  <option value="ready_later">Ready Later</option>
                  <option value="ready_soon">Ready Soon</option>
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <span className="font-medium text-[#3F3F3F]">
                  Instrumentos requeridos para Ready Now:
                </span>
                {evaCodes.map((cod) => (
                  <label key={cod} className="inline-flex items-center gap-1">
                    <input
                      type="checkbox"
                      disabled={disabled}
                      checked={draft.readiness.instrumentosRequeridos.includes(cod)}
                      onChange={() => toggleInstrumentoReq(cod)}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-[#232D5C]"
                    />
                    <span className="font-mono text-[11px]">{cod}</span>
                  </label>
                ))}
                <label className="inline-flex items-center gap-1">
                  <input
                    type="checkbox"
                    disabled={disabled}
                    checked={draft.readiness.exigirEva002}
                    onChange={(e) =>
                      onPatchDraft({
                        readiness: {
                          ...draft.readiness,
                          exigirEva002: e.target.checked,
                        },
                      })
                    }
                    className="h-3.5 w-3.5 rounded border-slate-300 text-[#232D5C]"
                  />
                  <span>Exigir EVA-002 presente</span>
                </label>
              </div>

              <div className="grid gap-2 sm:grid-cols-4 md:grid-cols-7">
                {evaCodes.map((cod) => (
                  <div key={`min-${cod}`}>
                    <label className="block font-mono text-[10px] text-[#3F3F3F]/70">
                      Mín. {cod} %
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      max="100"
                      disabled={disabled}
                      value={draft.readiness.minPorInstrumento[cod] ?? ""}
                      placeholder="-"
                      onChange={(e) =>
                        onPatchDraft({
                          readiness: {
                            ...draft.readiness,
                            minPorInstrumento: {
                              ...draft.readiness.minPorInstrumento,
                              [cod]: e.target.value,
                            },
                          },
                        })
                      }
                      className="mt-0.5 w-full rounded border border-slate-200 bg-white px-2 py-1 text-xs"
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : null}
      </section>

      {/* Reglas Brechas + Notas comité */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[#232D5C]">
              Reglas de severidad de Brecha
            </h3>
            <label className="inline-flex items-center gap-2 text-xs font-medium text-[#3F3F3F]">
              <input
                type="checkbox"
                disabled={disabled}
                checked={!draft.brecha.habilitado}
                onChange={(e) =>
                  onPatchDraft({
                    brecha: { ...draft.brecha, habilitado: !e.target.checked },
                  })
                }
                className="h-4 w-4 rounded border-slate-300 text-[#232D5C]"
              />
              Pendiente de definición (NULL)
            </label>
          </div>
          {draft.brecha.habilitado ? (
            <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-slate-50/50 p-3">
              <div>
                <label className="block text-[11px] text-[#3F3F3F]/75">
                  sin_brecha_max_pct (esperado - actual)
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  disabled={disabled}
                  value={draft.brecha.sinBrechaMax}
                  placeholder="Sin definir"
                  onChange={(e) =>
                    onPatchDraft({
                      brecha: { ...draft.brecha, sinBrechaMax: e.target.value },
                    })
                  }
                  className="mt-1 w-full rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#3F3F3F]/75">
                  moderada_max_pct (mayor = crítica)
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  disabled={disabled}
                  value={draft.brecha.moderadaMax}
                  placeholder="Sin definir"
                  onChange={(e) =>
                    onPatchDraft({
                      brecha: { ...draft.brecha, moderadaMax: e.target.value },
                    })
                  }
                  className="mt-1 w-full rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>
          ) : null}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-4">
          <label className="block text-sm font-semibold text-[#232D5C]">
            Notas del comité D&A
          </label>
          <textarea
            rows={3}
            disabled={disabled}
            value={draft.notas_comite}
            placeholder="Registra acuerdos, supuestos o justificaciones de la versión."
            onChange={(e) => onPatchDraft({ notas_comite: e.target.value })}
            className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-[#3F3F3F] placeholder:text-slate-400 focus:border-[#232D5C] focus:outline-none disabled:bg-slate-50"
          />
        </section>
      </div>
    </div>
  );
}
