"use client";

import {
  CLAVE_KPI_EXTERNOS_EJE_X,
  ROL_INSTRUMENTO_NINE_BOX_LABELS,
} from "@/lib/nine-box/constants";
import type { RolInstrumentoNineBox } from "@/lib/nine-box/types";
import type { ConfigEditorDraft, InstrumentoDraftRow } from "./form-helpers";

const ROLES_OPCIONES: RolInstrumentoNineBox[] = [
  "eje_x",
  "eje_y",
  "solo_brechas_pdi",
  "alerta_riesgo",
  "excluido",
];

export function SubTabInstrumentosEjes({
  draft,
  programaCodigo,
  disabled,
  onChangeRow,
  onChangeKpiPeso,
}: {
  draft: ConfigEditorDraft;
  programaCodigo: string;
  disabled: boolean;
  onChangeRow: (
    instrumentoId: string,
    patch: Partial<InstrumentoDraftRow>,
  ) => void;
  onChangeKpiPeso: (valor: string) => void;
}) {
  const advertenciasPrograma: string[] = [];
  for (const row of draft.instrumentos) {
    const cod = row.codigo.toUpperCase();
    if (
      programaCodigo === "COUNTER_A_ENCARGADO" &&
      cod === "EVA-007" &&
      row.rol_en_modelo !== "excluido"
    ) {
      advertenciasPrograma.push(
        "EVA-007 (Competencias - Supervisor de Zona) está activo en COUNTER_A_ENCARGADO. Verifica si realmente corresponde a este programa.",
      );
    }
    if (
      programaCodigo === "ENCARGADO_A_SUPERVISOR" &&
      cod === "EVA-004" &&
      row.rol_en_modelo !== "excluido"
    ) {
      advertenciasPrograma.push(
        "EVA-004 (Competencias - Encargado de Agencia) está activo en ENCARGADO_A_SUPERVISOR. Verifica si realmente corresponde a este programa.",
      );
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-[#232D5C]/20 bg-[#232D5C]/[0.03] px-4 py-3 text-xs text-[#3F3F3F]">
        <p className="font-semibold text-[#232D5C]">
          Frontera de responsabilidades
        </p>
        <p className="mt-0.5 text-[#3F3F3F]/80">
          La tabla operativa <code className="rounded bg-white px-1 py-0.5 font-mono text-[11px] ring-1 ring-slate-200">evaluaciones_puesto_config</code>{" "}
          gobierna asignación, orden, plazos y responsable en el flujo de postulación. Esta matriz gobierna{" "}
          <span className="font-medium">exclusivamente</span> el rol analítico de cada instrumento en el cálculo Nine Box.
        </p>
      </div>

      {advertenciasPrograma.length > 0 ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <p className="font-semibold">Advertencia de correspondencia por programa</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4">
            {advertenciasPrograma.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50/80 text-left text-[11px] font-semibold uppercase tracking-wider text-[#3F3F3F]/70">
            <tr>
              <th className="px-4 py-3">Instrumento</th>
              <th className="px-4 py-3">Rol en el modelo</th>
              <th className="px-4 py-3">Peso</th>
              <th className="px-4 py-3 text-center">Obligatorio para ubicar</th>
              <th className="px-4 py-3">Notas metodológicas</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {draft.instrumentos.length === 0 ? (
              <tr>
                <td
                  colSpan={5}
                  className="px-4 py-8 text-center text-sm text-[#3F3F3F]/70"
                >
                  No se encontraron instrumentos registrados en el catálogo.
                </td>
              </tr>
            ) : (
              draft.instrumentos.map((row) => {
                const permitePeso =
                  row.rol_en_modelo === "eje_x" || row.rol_en_modelo === "eje_y";
                return (
                  <tr key={row.instrumento_id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3 align-top">
                      <p className="font-semibold text-[#232D5C]">{row.codigo}</p>
                      <p className="text-xs text-[#3F3F3F]/75">{row.nombre}</p>
                      {row.es_lectura_riesgo ? (
                        <span className="mt-1 inline-flex rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 ring-1 ring-inset ring-amber-200">
                          Lectura de riesgo literal
                        </span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 align-top">
                      <select
                        disabled={disabled}
                        value={row.rol_en_modelo}
                        onChange={(e) =>
                          onChangeRow(row.instrumento_id, {
                            rol_en_modelo: e.target.value as RolInstrumentoNineBox,
                          })
                        }
                        className="w-full min-w-[200px] rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-[#3F3F3F] focus:border-[#232D5C] focus:outline-none disabled:bg-slate-50 disabled:text-[#3F3F3F]/60"
                      >
                        {ROLES_OPCIONES.map((rolOpt) => (
                          <option key={rolOpt} value={rolOpt}>
                            {ROL_INSTRUMENTO_NINE_BOX_LABELS[rolOpt]}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3 align-top">
                      <input
                        type="number"
                        step="any"
                        min="0"
                        disabled={disabled || !permitePeso}
                        value={row.peso}
                        placeholder={permitePeso ? "Pendiente" : "No aplica"}
                        onChange={(e) =>
                          onChangeRow(row.instrumento_id, { peso: e.target.value })
                        }
                        className="w-28 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-[#3F3F3F] placeholder:text-slate-400 focus:border-[#232D5C] focus:outline-none disabled:bg-slate-50 disabled:text-[#3F3F3F]/50"
                      />
                    </td>
                    <td className="px-4 py-3 text-center align-top">
                      <input
                        type="checkbox"
                        disabled={disabled || row.rol_en_modelo === "excluido"}
                        checked={row.obligatorio_para_ubicar}
                        onChange={(e) =>
                          onChangeRow(row.instrumento_id, {
                            obligatorio_para_ubicar: e.target.checked,
                          })
                        }
                        className="mt-1.5 h-4 w-4 rounded border-slate-300 text-[#232D5C] focus:ring-[#232D5C] disabled:opacity-50"
                        aria-label={`Obligatorio para ubicar ${row.codigo}`}
                      />
                    </td>
                    <td className="px-4 py-3 align-top">
                      <input
                        type="text"
                        disabled={disabled}
                        value={row.notas}
                        placeholder="Observación para el comité D&A"
                        onChange={(e) =>
                          onChangeRow(row.instrumento_id, { notas: e.target.value })
                        }
                        className="w-full min-w-[200px] rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-[#3F3F3F] placeholder:text-slate-400 focus:border-[#232D5C] focus:outline-none disabled:bg-slate-50 disabled:text-[#3F3F3F]/60"
                      />
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-[#232D5C]">
              Peso opcional de KPIs externos en Eje X
            </p>
            <p className="mt-0.5 text-xs text-[#3F3F3F]/75">
              Clave en <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px]">pesos_eje_x</code>:{" "}
              <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px]">{CLAVE_KPI_EXTERNOS_EJE_X}</code>.
              Si se deja vacío o no existen KPIs cargados en el ciclo, Eje X se calcula con EVA-006 y muestra bandera explícita.
            </p>
          </div>
          <div className="shrink-0">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#3F3F3F]/70">
              Peso KPIs externos
            </label>
            <input
              type="number"
              step="any"
              min="0"
              disabled={disabled}
              value={draft.peso_kpis_externos_eje_x}
              placeholder="Sin peso (NULL)"
              onChange={(e) => onChangeKpiPeso(e.target.value)}
              className="mt-1 w-36 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-[#3F3F3F] placeholder:text-slate-400 focus:border-[#232D5C] focus:outline-none disabled:bg-slate-50"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
