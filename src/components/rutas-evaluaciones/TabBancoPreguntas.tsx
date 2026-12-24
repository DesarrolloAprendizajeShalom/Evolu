"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { PlusIcon, SearchIcon } from "@/components/icons";
import { EmptyTableRow } from "@/components/ui/primitives";
import type {
  EvaluacionInstrumento,
  EvaluacionPreguntaConAlternativas,
} from "@/lib/supabase/database.types";
import {
  toggleEstadoPreguntaAction,
  type RutaActionResult,
} from "@/app/(evolu)/rutas-evaluaciones/actions";
import { ModalPregunta } from "./ModalPregunta";

export function TabBancoPreguntas({
  preguntas,
  instrumentos,
  onFeedback,
}: {
  preguntas: EvaluacionPreguntaConAlternativas[];
  instrumentos: EvaluacionInstrumento[];
  onFeedback: (res: RutaActionResult) => void;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [search, setSearch] = useState("");
  const [evalFiltro, setEvalFiltro] = useState("");
  const [dimFiltro, setDimFiltro] = useState("");
  const [dirFiltro, setDirFiltro] = useState<"" | "DIRECTA" | "INVERSA" | "N/A">("");
  const [soloCriticas, setSoloCriticas] = useState(false);
  const [soloControl, setSoloControl] = useState(false);
  const [mostrarInactivas, setMostrarInactivas] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingPregunta, setEditingPregunta] =
    useState<EvaluacionPreguntaConAlternativas | null>(null);

  const dimensionesDisponibles = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of preguntas) {
      if (evalFiltro && p.id_evaluacion !== evalFiltro) continue;
      if (p.dimension_normalizada && p.dimension) {
        if (!map.has(p.dimension_normalizada)) {
          map.set(p.dimension_normalizada, p.dimension);
        }
      }
    }
    return Array.from(map.entries()).sort((a, b) =>
      a[1].localeCompare(b[1], "es"),
    );
  }, [preguntas, evalFiltro]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return preguntas.filter((p) => {
      if (!mostrarInactivas && p.estado === "INACTIVA") return false;
      if (evalFiltro && p.id_evaluacion !== evalFiltro) return false;
      if (dimFiltro && p.dimension_normalizada !== dimFiltro) return false;
      if (dirFiltro && p.direccion_item !== dirFiltro) return false;
      if (soloCriticas && !p.es_critica) return false;
      if (soloControl && !p.es_control) return false;
      if (q) {
        const hitId = p.id_pregunta.toLowerCase().includes(q);
        const hitText = p.pregunta.toLowerCase().includes(q);
        const hitDim = (p.dimension ?? "").toLowerCase().includes(q);
        const hitSub = (p.subdimension ?? "").toLowerCase().includes(q);
        if (!hitId && !hitText && !hitDim && !hitSub) return false;
      }
      return true;
    });
  }, [
    preguntas,
    mostrarInactivas,
    evalFiltro,
    dimFiltro,
    dirFiltro,
    soloCriticas,
    soloControl,
    search,
  ]);

  const handleToggleEstado = (p: EvaluacionPreguntaConAlternativas) => {
    const next = p.estado === "ACTIVA" ? "INACTIVA" : "ACTIVA";
    startTransition(async () => {
      const res = await toggleEstadoPreguntaAction(p.id, next);
      onFeedback(res);
      router.refresh();
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-bold text-[#232D5C]">
            Banco de Preguntas y Alternativas
          </h2>
          <p className="text-xs text-slate-500">
            Mostrando {filtered.length} de {preguntas.length} pregunta(s). Los
            saltos de línea en enunciados (`EVA-007`) y puntajes literales se
            conservan intactos.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditingPregunta(null);
            setModalOpen(true);
          }}
          className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-[#232D5C] px-4 py-2 text-xs font-semibold text-white shadow-2xs transition hover:bg-[#1b2349]"
        >
          <PlusIcon className="h-4 w-4" />
          Nueva pregunta
        </button>
      </div>

      {/* Filtros */}
      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar ID, enunciado o dimensión..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50/50 py-2 pr-3 pl-9 text-xs outline-none focus:border-[#232D5C] focus:bg-white"
            />
          </div>

          <select
            value={evalFiltro}
            onChange={(e) => {
              setEvalFiltro(e.target.value);
              setDimFiltro("");
            }}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs"
          >
            <option value="">Evaluación (Todas)</option>
            {instrumentos.map((i) => (
              <option key={i.id} value={i.codigo}>
                {i.codigo} · {i.nombre}
              </option>
            ))}
          </select>

          <select
            value={dimFiltro}
            onChange={(e) => setDimFiltro(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs"
          >
            <option value="">Dimensión normalizada (Todas)</option>
            {dimensionesDisponibles.map(([norm, label]) => (
              <option key={norm} value={norm}>
                {label}
              </option>
            ))}
          </select>

          <select
            value={dirFiltro}
            onChange={(e) =>
              setDirFiltro(e.target.value as "" | "DIRECTA" | "INVERSA" | "N/A")
            }
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs"
          >
            <option value="">Dirección: Todas</option>
            <option value="DIRECTA">DIRECTA</option>
            <option value="INVERSA">INVERSA</option>
            <option value="N/A">N/A</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs text-[#3F3F3F]">
          <label className="flex cursor-pointer items-center gap-2 font-medium">
            <input
              type="checkbox"
              checked={soloCriticas}
              onChange={(e) => setSoloCriticas(e.target.checked)}
              className="accent-[#E81C23]"
            />
            Solo críticas
          </label>
          <label className="flex cursor-pointer items-center gap-2 font-medium">
            <input
              type="checkbox"
              checked={soloControl}
              onChange={(e) => setSoloControl(e.target.checked)}
              className="accent-[#232D5C]"
            />
            Solo control
          </label>
          <label className="flex cursor-pointer items-center gap-2 font-medium">
            <input
              type="checkbox"
              checked={mostrarInactivas}
              onChange={(e) => setMostrarInactivas(e.target.checked)}
              className="accent-[#232D5C]"
            />
            Incluir inactivas
          </label>
        </div>
      </section>

      {/* Tabla */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">ID / Eval</th>
                <th className="px-3 py-3 text-center">Orden</th>
                <th className="px-4 py-3">Enunciado</th>
                <th className="px-4 py-3">Dimensión / Subdimensión</th>
                <th className="px-4 py-3">Dirección / Flags</th>
                <th className="px-4 py-3 text-center">Rango real</th>
                <th className="px-4 py-3 text-center">Alts.</th>
                <th className="px-4 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white align-top">
              {filtered.length === 0 ? (
                <EmptyTableRow
                  colSpan={8}
                  title="Sin preguntas cargadas para estos filtros"
                  description="Usa la Pestaña 3 'Importador Excel' para cargar tus 130 preguntas activas y 553 alternativas vinculadas, o crea una nueva manualmente."
                />
              ) : (
                filtered.map((p) => {
                  const altsActivas = p.alternativas.filter(
                    (a) => a.estado === "ACTIVA",
                  );
                  const pts = altsActivas.map((a) => Number(a.puntaje));
                  const rango =
                    pts.length > 0
                      ? `${Math.min(...pts)}–${Math.max(...pts)}`
                      : "—";

                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <p className="font-mono text-xs font-bold text-[#232D5C]">
                          {p.id_pregunta}
                        </p>
                        <p className="font-mono text-[11px] text-slate-500">
                          {p.id_evaluacion}
                        </p>
                      </td>
                      <td className="px-3 py-3 text-center font-mono text-xs text-slate-600">
                        {p.orden ?? "—"}
                      </td>
                      <td className="max-w-md px-4 py-3 text-xs leading-5 whitespace-pre-line text-[#3F3F3F]">
                        {p.pregunta}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <p className="font-medium text-[#3F3F3F]">
                          {p.dimension ?? "Sin dimensión"}
                        </p>
                        {p.subdimension ? (
                          <p className="text-[11px] text-slate-500">
                            {p.subdimension}
                          </p>
                        ) : (
                          <p className="text-[11px] text-slate-400">—</p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                              p.direccion_item === "INVERSA"
                                ? "bg-indigo-50 text-indigo-800"
                                : p.direccion_item === "DIRECTA"
                                  ? "bg-blue-50 text-[#232D5C]"
                                  : "bg-slate-100 text-slate-500"
                            }`}
                          >
                            {p.direccion_item}
                          </span>
                          {p.es_critica ? (
                            <span className="rounded bg-[#E81C23]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#E81C23]">
                              CRÍTICA
                            </span>
                          ) : null}
                          {p.es_control ? (
                            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                              CONTROL
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-center font-mono text-xs font-semibold text-[#232D5C]">
                        {rango}
                      </td>
                      <td className="px-4 py-3 text-center text-xs text-slate-600">
                        {altsActivas.length}
                      </td>
                      <td className="px-4 py-3 text-right text-xs font-semibold whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingPregunta(p);
                            setModalOpen(true);
                          }}
                          className="text-[#232D5C] hover:underline"
                        >
                          Editar
                        </button>
                        <span className="mx-2 text-slate-300">·</span>
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleToggleEstado(p)}
                          className="text-slate-600 hover:text-[#232D5C]"
                        >
                          {p.estado === "ACTIVA" ? "Desactivar" : "Activar"}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {modalOpen ? (
        <ModalPregunta
          pregunta={editingPregunta}
          instrumentos={instrumentos}
          defaultEvalCode={evalFiltro || instrumentos[0]?.codigo || "EVA-001"}
          onClose={() => setModalOpen(false)}
          onSaved={(res) => {
            onFeedback(res);
            setModalOpen(false);
            router.refresh();
          }}
        />
      ) : null}
    </div>
  );
}
