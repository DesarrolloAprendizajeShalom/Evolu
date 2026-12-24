"use client";

import { ESTADO_COMPLETITUD_LABELS } from "@/lib/nine-box/constants";
import type { NineBoxSnapshotConDetalle } from "@/lib/supabase/queries";

export function NineBoxBandejaIncompletos({
  items,
  onSelectColaborador,
}: {
  items: NineBoxSnapshotConDetalle[];
  onSelectColaborador: (colaboradorId: string) => void;
}) {
  return (
    <aside className="flex flex-col rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
      <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
        <div>
          <h3 className="text-sm font-bold text-[#232D5C]">
            Sin datos suficientes / Incompletos
          </h3>
          <p className="mt-0.5 text-[11px] text-[#3F3F3F]/75">
            Se muestran fuera de la grilla 3×3 para no distorsionar los cuadrantes.
          </p>
        </div>
        <span className="shrink-0 rounded-full bg-amber-50 px-2 py-0.5 font-mono text-xs font-bold text-amber-800 ring-1 ring-inset ring-amber-200">
          {items.length}
        </span>
      </div>

      {items.length === 0 ? (
        <div className="mt-4 rounded-lg border border-dashed border-slate-200 bg-slate-50/70 p-4 text-center text-xs text-[#3F3F3F]/65">
          No hay evaluaciones incompletas ni participantes sin ubicar en esta selección.
        </div>
      ) : (
        <ul className="mt-3 space-y-2.5 overflow-y-auto pr-0.5 lg:max-h-[500px]">
          {items.map((snap) => {
            const faltantes = Array.isArray(snap.faltantes)
              ? snap.faltantes.map((f) => String(f))
              : [];
            const confianza =
              snap.confianza_evidencia_pct !== null
                ? Number(snap.confianza_evidencia_pct)
                : 0;
            return (
              <li
                key={snap.id}
                className="rounded-lg border border-amber-200/80 bg-amber-50/35 p-3 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-[#232D5C]">
                      {snap.colaborador?.nombres_apellidos ?? "Colaborador"}
                    </p>
                    <p className="text-[11px] text-[#3F3F3F]/70">
                      {snap.agencia_snapshot ??
                        snap.colaborador?.agencia_sede ??
                        "Sin agencia"}
                    </p>
                  </div>
                  <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 ring-1 ring-amber-200">
                    {ESTADO_COMPLETITUD_LABELS[snap.estado_completitud]}
                  </span>
                </div>

                <div className="mt-2">
                  <div className="flex justify-between text-[10px] text-[#3F3F3F]/75">
                    <span>Confianza de evidencia</span>
                    <span className="font-mono font-semibold">{confianza}%</span>
                  </div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full rounded-full bg-[#232D5C]"
                      style={{ width: `${Math.min(100, Math.max(0, confianza))}%` }}
                    />
                  </div>
                </div>

                {faltantes.length > 0 ? (
                  <p className="mt-2 text-[11px] text-[#3F3F3F]/80">
                    <span className="font-semibold">Faltantes:</span>{" "}
                    {faltantes.join(", ")}
                  </p>
                ) : null}

                <button
                  type="button"
                  onClick={() => onSelectColaborador(snap.colaborador_id)}
                  className="mt-2.5 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#232D5C] hover:bg-slate-50"
                >
                  Ver ficha
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </aside>
  );
}
