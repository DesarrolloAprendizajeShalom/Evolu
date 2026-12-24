"use client";

import { useState } from "react";

export function ExportReportePanel({
  convocatorias,
  agencias,
  puestos,
}: {
  convocatorias: Array<{ codigo: string; titulo: string }>;
  agencias: string[];
  puestos: string[];
}) {
  const [convocatoria, setConvocatoria] = useState("");
  const [agencia, setAgencia] = useState("");
  const [puesto, setPuesto] = useState("");
  const [estado, setEstado] = useState("");

  const buildUrl = (formato: "xlsx" | "csv") => {
    const params = new URLSearchParams();
    params.set("formato", formato);
    if (convocatoria) params.set("convocatoria", convocatoria);
    if (agencia) params.set("agencia", agencia);
    if (puesto) params.set("puesto", puesto);
    if (estado) params.set("estado", estado);
    return `/api/reportes/gerencial?${params.toString()}`;
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div className="grid flex-1 grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600">
              Convocatoria
            </label>
            <select
              value={convocatoria}
              onChange={(e) => setConvocatoria(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs"
            >
              <option value="">Todas</option>
              {convocatorias.map((c) => (
                <option key={c.codigo} value={c.codigo}>
                  {c.codigo} · {c.titulo}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600">
              Agencia
            </label>
            <select
              value={agencia}
              onChange={(e) => setAgencia(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs"
            >
              <option value="">Todas</option>
              {agencias.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600">
              Puesto destino
            </label>
            <select
              value={puesto}
              onChange={(e) => setPuesto(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs"
            >
              <option value="">Todos</option>
              {puestos.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600">
              Estado
            </label>
            <select
              value={estado}
              onChange={(e) => setEstado(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs"
            >
              <option value="">Todos</option>
              <option value="pendiente_validacion">Pendiente validación</option>
              <option value="aprobada">Aprobada</option>
              <option value="rechazada">Rechazada</option>
            </select>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <a
            href={buildUrl("xlsx")}
            className="inline-flex items-center rounded-lg bg-[#232D5C] px-4 py-2 text-xs font-semibold text-white shadow-2xs transition hover:bg-[#1b2349]"
          >
            Exportar Excel (.xlsx)
          </a>
          <a
            href={buildUrl("csv")}
            className="inline-flex items-center rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#3F3F3F] hover:bg-slate-50"
          >
            CSV
          </a>
        </div>
      </div>
    </section>
  );
}
