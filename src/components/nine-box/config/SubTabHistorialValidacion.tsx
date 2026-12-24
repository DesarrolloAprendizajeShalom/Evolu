"use client";

import { useState } from "react";
import type { NineBoxConfiguracion } from "@/lib/supabase/database.types";
import { ESTADO_CONFIG_BADGE } from "./form-helpers";

export function SubTabHistorialValidacion({
  versiones,
  selectedConfigId,
  snapshotsPorConfig,
  snapshotsCicloAbiertoPorConfig,
  usuariosMapa,
  isPending,
  onSelectVersion,
  onClonar,
  onValidar,
  onArchivar,
}: {
  versiones: NineBoxConfiguracion[];
  selectedConfigId: string;
  snapshotsPorConfig: Record<string, number>;
  snapshotsCicloAbiertoPorConfig: Record<string, number>;
  usuariosMapa: Record<string, string>;
  isPending: boolean;
  onSelectVersion: (configId: string) => void;
  onClonar: (configId: string) => void;
  onValidar: (configId: string) => void;
  onArchivar: (configId: string) => void;
}) {
  const [confirmValidarId, setConfirmValidarId] = useState<string | null>(null);
  const confirmTarget = versiones.find((v) => v.id === confirmValidarId) ?? null;

  return (
    <div className="space-y-4">
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="min-w-full divide-y divide-slate-200 text-xs">
          <thead className="bg-slate-50/80 text-left text-[11px] font-semibold uppercase tracking-wider text-[#3F3F3F]/70">
            <tr>
              <th className="px-4 py-3">Versión</th>
              <th className="px-4 py-3">Estado</th>
              <th className="px-4 py-3">Validación</th>
              <th className="px-4 py-3 text-center">Snapshots</th>
              <th className="px-4 py-3">Notas comité</th>
              <th className="px-4 py-3 text-right">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {versiones.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-[#3F3F3F]/70">
                  No hay versiones registradas para este programa.
                </td>
              </tr>
            ) : (
              versiones.map((v) => {
                const badge = ESTADO_CONFIG_BADGE[v.estado_definicion];
                const snapTotal = snapshotsPorConfig[v.id] ?? 0;
                const snapAbiertos = snapshotsCicloAbiertoPorConfig[v.id] ?? 0;
                const selected = v.id === selectedConfigId;
                const validador = v.validado_por
                  ? usuariosMapa[v.validado_por] ?? v.validado_por
                  : null;
                return (
                  <tr
                    key={v.id}
                    className={selected ? "bg-[#232D5C]/[0.03]" : "hover:bg-slate-50/60"}
                  >
                    <td className="px-4 py-3 font-semibold text-[#232D5C]">
                      <button
                        type="button"
                        onClick={() => onSelectVersion(v.id)}
                        className="hover:underline"
                      >
                        v{v.version}
                      </button>
                      {selected ? (
                        <span className="ml-2 rounded bg-[#232D5C]/10 px-1.5 py-0.5 text-[10px] font-medium text-[#232D5C]">
                          Activa en editor
                        </span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[#3F3F3F]/80">
                      {validador ? (
                        <div>
                          <p className="font-medium text-[#3F3F3F]">{validador}</p>
                          <p className="text-[11px] text-[#3F3F3F]/65">
                            {v.validado_at
                              ? new Date(v.validado_at).toLocaleString("es-PE")
                              : ""}
                          </p>
                        </div>
                      ) : (
                        <span className="text-[#3F3F3F]/55">Sin validar</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span className="font-semibold text-[#3F3F3F]">{snapTotal}</span>
                      {snapAbiertos > 0 ? (
                        <span className="block text-[10px] text-amber-800">
                          {snapAbiertos} ciclo abierto
                        </span>
                      ) : null}
                    </td>
                    <td className="max-w-xs px-4 py-3 text-[#3F3F3F]/80">
                      {v.notas_comite ?? "—"}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex flex-wrap justify-end gap-2">
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => onClonar(v.id)}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-[#3F3F3F] hover:bg-slate-50 disabled:opacity-50"
                        >
                          Clonar a borrador
                        </button>
                        {v.estado_definicion === "borrador" ||
                        v.estado_definicion === "pendiente_definicion" ? (
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => setConfirmValidarId(v.id)}
                            className="rounded-lg bg-[#232D5C] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#1a2247] disabled:opacity-50"
                          >
                            Validar versión
                          </button>
                        ) : null}
                        {v.estado_definicion !== "archivado" ? (
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => onArchivar(v.id)}
                            className="rounded-lg border border-[#E81C23]/30 bg-white px-2.5 py-1 text-[11px] font-medium text-[#E81C23] hover:bg-[#E81C23]/5 disabled:opacity-50"
                          >
                            Archivar
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Modal de confirmación para validar versión */}
      {confirmTarget ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-validar-titulo"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl">
            <h4
              id="modal-validar-titulo"
              className="text-base font-bold text-[#232D5C]"
            >
              Validar oficialmente versión v{confirmTarget.version}
            </h4>
            <p className="mt-2 text-xs text-[#3F3F3F]/80">
              El servidor verificará fórmula de escala, tratamiento de EVA-002, política de datos faltantes, pesos positivos en Eje X / Eje Y y cortes estrictos (<code className="font-mono">0 &lt; bajo_max &lt; medio_max &lt; 100</code>). Si existe otra versión validada en este programa, quedará archivada automáticamente.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmValidarId(null)}
                className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-[#3F3F3F] hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={() => {
                  const id = confirmTarget.id;
                  setConfirmValidarId(null);
                  onValidar(id);
                }}
                className="rounded-lg bg-[#232D5C] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#1a2247] disabled:opacity-60"
              >
                Confirmar validación
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
