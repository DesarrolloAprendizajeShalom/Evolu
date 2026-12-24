"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  deleteCompetenciaMaestraAction,
  deleteCompetenciaMapeoAction,
  deletePerfilObjetivoAction,
  upsertCompetenciaMaestraAction,
  upsertCompetenciaMapeoAction,
  upsertPerfilObjetivoAction,
} from "@/app/(evolu)/nine-box/config-actions";
import type {
  CategoriaCompetencia,
  CompetenciaDimensionMapeo,
  CompetenciaMaestra,
  EvaluacionInstrumento,
  PerfilObjetivoCompetencia,
  PrioridadCompetenciaObjetivo,
  RolAporteCompetencia,
} from "@/lib/supabase/database.types";
import type { DimensionBancoSugerencia } from "@/lib/supabase/queries";
import { parseOptionalNum } from "./form-helpers";

export function SubTabCompetenciasPerfil({
  programaId,
  programaNombre,
  competencias,
  mapeos,
  perfilesObjetivo,
  instrumentos,
  preguntasBancoCount,
  dimensionesSugeridas,
  onFeedback,
}: {
  programaId: string;
  programaNombre: string;
  competencias: CompetenciaMaestra[];
  mapeos: CompetenciaDimensionMapeo[];
  perfilesObjetivo: PerfilObjetivoCompetencia[];
  instrumentos: EvaluacionInstrumento[];
  preguntasBancoCount: number;
  dimensionesSugeridas: DimensionBancoSugerencia[];
  onFeedback: (fb: { ok: boolean; text: string }) => void;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  // Form: Competencia maestra
  const [compCodigo, setCompCodigo] = useState("");
  const [compNombre, setCompNombre] = useState("");
  const [compCategoria, setCompCategoria] = useState<CategoriaCompetencia>("potencial");
  const [compDesc, setCompDesc] = useState("");

  // Form: Mapeo dimensión -> competencia
  const [mapCompId, setMapCompId] = useState("");
  const [mapInstId, setMapInstId] = useState("");
  const [mapDim, setMapDim] = useState("");
  const [mapSub, setMapSub] = useState("");
  const [mapPeso, setMapPeso] = useState("");
  const [mapRol, setMapRol] = useState<RolAporteCompetencia>("brecha_pdi");

  // Form: Perfil objetivo
  const [perfCompId, setPerfCompId] = useState("");
  const [perfNivel, setPerfNivel] = useState("");
  const [perfPrioridad, setPerfPrioridad] = useState<PrioridadCompetenciaObjetivo>("alta");
  const [perfCritica, setPerfCritica] = useState(false);

  const compById = useMemo(
    () => new Map(competencias.map((c) => [c.id, c])),
    [competencias],
  );
  const instById = useMemo(
    () => new Map(instrumentos.map((i) => [i.id, i])),
    [instrumentos],
  );

  const sugerenciasParaInst = useMemo(
    () =>
      dimensionesSugeridas.filter(
        (d) => !mapInstId || d.instrumento_id === mapInstId,
      ),
    [dimensionesSugeridas, mapInstId],
  );

  const perfilesPrograma = useMemo(
    () => perfilesObjetivo.filter((p) => p.programa_id === programaId),
    [perfilesObjetivo, programaId],
  );

  const runAction = (
    fn: () => Promise<{ ok: boolean; message?: string; error?: string }>,
    onSuccess?: () => void,
  ) => {
    startTransition(async () => {
      const res = await fn();
      if (res.ok) {
        onFeedback({ ok: true, text: res.message ?? "Guardado correctamente." });
        onSuccess?.();
        router.refresh();
      } else {
        onFeedback({ ok: false, text: res.error ?? "No se pudo completar la acción." });
      }
    });
  };

  return (
    <div className="space-y-4">
      {preguntasBancoCount === 0 ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <p className="font-semibold">Banco Excel pendiente de importación</p>
          <p className="mt-0.5">
            Actualmente <code className="font-mono">evaluaciones_preguntas</code> tiene 0 filas activas. Puedes crear competencias y mapeos manualmente (dejando dimensión vacía para EVA-005 o subdimensión vacía para Rigidez al Cambio).
          </p>
        </div>
      ) : null}

      {/* 1. Competencias maestras */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
        <h3 className="text-sm font-semibold text-[#232D5C]">
          1. Diccionario de Competencias Maestras ({competencias.length})
        </h3>
        <div className="grid gap-2 md:grid-cols-5">
          <input
            type="text"
            value={compCodigo}
            onChange={(e) => setCompCodigo(e.target.value)}
            placeholder="Código (ej. COMP-LID)"
            className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
          />
          <input
            type="text"
            value={compNombre}
            onChange={(e) => setCompNombre(e.target.value)}
            placeholder="Nombre de la competencia"
            className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs md:col-span-2"
          />
          <select
            value={compCategoria}
            onChange={(e) => setCompCategoria(e.target.value as CategoriaCompetencia)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
          >
            <option value="potencial">Potencial</option>
            <option value="conductual">Conductual</option>
            <option value="tecnica">Técnica</option>
            <option value="barrera">Barrera</option>
            <option value="desempeno">Desempeño</option>
          </select>
          <button
            type="button"
            disabled={isPending}
            onClick={() =>
              runAction(
                () =>
                  upsertCompetenciaMaestraAction({
                    codigo: compCodigo,
                    nombre: compNombre,
                    descripcion: compDesc || null,
                    categoria: compCategoria,
                    activa: true,
                  }),
                () => {
                  setCompCodigo("");
                  setCompNombre("");
                  setCompDesc("");
                },
              )
            }
            className="rounded-lg bg-[#232D5C] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1a2247] disabled:opacity-60"
          >
            Agregar competencia
          </button>
        </div>
        <input
          type="text"
          value={compDesc}
          onChange={(e) => setCompDesc(e.target.value)}
          placeholder="Descripción opcional"
          className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
        />

        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="min-w-full divide-y divide-slate-200 text-xs">
            <thead className="bg-slate-50 text-left text-[11px] font-semibold uppercase text-[#3F3F3F]/70">
              <tr>
                <th className="px-3 py-2">Código</th>
                <th className="px-3 py-2">Nombre</th>
                <th className="px-3 py-2">Categoría</th>
                <th className="px-3 py-2 text-right">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {competencias.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-3 py-4 text-center text-[#3F3F3F]/70">
                    Sin competencias maestras registradas aún.
                  </td>
                </tr>
              ) : (
                competencias.map((c) => (
                  <tr key={c.id}>
                    <td className="px-3 py-2 font-mono font-medium text-[#232D5C]">{c.codigo}</td>
                    <td className="px-3 py-2 text-[#3F3F3F]">
                      {c.nombre}
                      {c.descripcion ? (
                        <span className="block text-[11px] text-[#3F3F3F]/65">{c.descripcion}</span>
                      ) : null}
                    </td>
                    <td className="px-3 py-2 uppercase text-[#3F3F3F]/80">{c.categoria}</td>
                    <td className="px-3 py-2 text-right">
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => runAction(() => deleteCompetenciaMaestraAction(c.id))}
                        className="text-xs font-medium text-[#E81C23] hover:underline disabled:opacity-50"
                      >
                        Eliminar
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* 2. Mapeo anti-duplicación */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
        <h3 className="text-sm font-semibold text-[#232D5C]">
          2. Mapeo de Dimensiones a Competencias Maestras ({mapeos.length})
        </h3>
        <div className="grid gap-2 md:grid-cols-6">
          <select
            value={mapCompId}
            onChange={(e) => setMapCompId(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
          >
            <option value="">Competencia...</option>
            {competencias.map((c) => (
              <option key={c.id} value={c.id}>
                {c.codigo} · {c.nombre}
              </option>
            ))}
          </select>
          <select
            value={mapInstId}
            onChange={(e) => setMapInstId(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
          >
            <option value="">Instrumento...</option>
            {instrumentos.map((i) => (
              <option key={i.id} value={i.id}>
                {i.codigo} · {i.nombre}
              </option>
            ))}
          </select>
          <input
            list="nb-dim-sugerencias"
            type="text"
            value={mapDim}
            onChange={(e) => setMapDim(e.target.value)}
            placeholder="Dimensión (vacío = NULL)"
            className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
          />
          <datalist id="nb-dim-sugerencias">
            {sugerenciasParaInst
              .filter((d) => d.dimension_normalizada)
              .map((d) => (
                <option
                  key={`${d.instrumento_id}-${d.dimension_normalizada}-${d.subdimension_normalizada ?? "null"}`}
                  value={d.dimension_normalizada ?? ""}
                />
              ))}
          </datalist>
          <input
            type="text"
            value={mapSub}
            onChange={(e) => setMapSub(e.target.value)}
            placeholder="Subdimensión (vacío = NULL)"
            className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
          />
          <select
            value={mapRol}
            onChange={(e) => setMapRol(e.target.value as RolAporteCompetencia)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
          >
            <option value="eje_x">eje_x</option>
            <option value="eje_y">eje_y</option>
            <option value="brecha_pdi">brecha_pdi</option>
            <option value="control_riesgo">control_riesgo</option>
            <option value="informativo">informativo</option>
          </select>
          <div className="flex gap-2">
            <input
              type="number"
              step="any"
              min="0"
              value={mapPeso}
              onChange={(e) => setMapPeso(e.target.value)}
              placeholder="Peso"
              className="w-20 rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
            />
            <button
              type="button"
              disabled={isPending}
              onClick={() => {
                const parsedPeso = parseOptionalNum(mapPeso);
                if (parsedPeso !== null && Number.isNaN(parsedPeso)) {
                  onFeedback({ ok: false, text: "El peso del mapeo debe ser numérico." });
                  return;
                }
                runAction(
                  () =>
                    upsertCompetenciaMapeoAction({
                      competencia_id: mapCompId,
                      instrumento_id: mapInstId,
                      dimension_normalizada: mapDim || null,
                      subdimension_normalizada: mapSub || null,
                      peso_en_competencia: parsedPeso,
                      rol_aporte: mapRol,
                      activo: true,
                    }),
                  () => {
                    setMapDim("");
                    setMapSub("");
                    setMapPeso("");
                  },
                );
              }}
              className="flex-1 rounded-lg bg-[#232D5C] px-2.5 py-1.5 text-xs font-medium text-white hover:bg-[#1a2247] disabled:opacity-60"
            >
              Mapear
            </button>
          </div>
        </div>

        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="min-w-full divide-y divide-slate-200 text-xs">
            <thead className="bg-slate-50 text-left text-[11px] font-semibold uppercase text-[#3F3F3F]/70">
              <tr>
                <th className="px-3 py-2">Competencia</th>
                <th className="px-3 py-2">Instrumento</th>
                <th className="px-3 py-2">Dimensión / Subdimensión</th>
                <th className="px-3 py-2">Rol aporte</th>
                <th className="px-3 py-2">Peso</th>
                <th className="px-3 py-2 text-right">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {mapeos.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-3 py-4 text-center text-[#3F3F3F]/70">
                    Sin mapeos registrados aún.
                  </td>
                </tr>
              ) : (
                mapeos.map((m) => (
                  <tr key={m.id}>
                    <td className="px-3 py-2 font-medium text-[#232D5C]">
                      {compById.get(m.competencia_id)?.codigo ?? m.competencia_id}
                    </td>
                    <td className="px-3 py-2 font-mono">
                      {instById.get(m.instrumento_id)?.codigo ?? m.instrumento_id}
                    </td>
                    <td className="px-3 py-2 text-[#3F3F3F]/85">
                      {m.dimension_normalizada ?? <span className="italic text-slate-400">NULL (nivel instrumento)</span>}
                      {" / "}
                      {m.subdimension_normalizada ?? <span className="italic text-slate-400">NULL</span>}
                    </td>
                    <td className="px-3 py-2 font-mono text-[11px]">{m.rol_aporte}</td>
                    <td className="px-3 py-2">{m.peso_en_competencia ?? "NULL"}</td>
                    <td className="px-3 py-2 text-right">
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => runAction(() => deleteCompetenciaMapeoAction(m.id))}
                        className="text-xs font-medium text-[#E81C23] hover:underline disabled:opacity-50"
                      >
                        Eliminar
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* 3. Perfil objetivo del programa activo */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
        <h3 className="text-sm font-semibold text-[#232D5C]">
          3. Perfil Objetivo — {programaNombre} ({perfilesPrograma.length})
        </h3>
        <div className="grid gap-2 md:grid-cols-5">
          <select
            value={perfCompId}
            onChange={(e) => setPerfCompId(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs md:col-span-2"
          >
            <option value="">Selecciona competencia...</option>
            {competencias.map((c) => (
              <option key={c.id} value={c.id}>
                {c.codigo} · {c.nombre}
              </option>
            ))}
          </select>
          <input
            type="number"
            step="any"
            min="0"
            max="100"
            value={perfNivel}
            onChange={(e) => setPerfNivel(e.target.value)}
            placeholder="Esperado % (vacío = NULL)"
            className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
          />
          <div className="flex items-center gap-2">
            <select
              value={perfPrioridad}
              onChange={(e) => setPerfPrioridad(e.target.value as PrioridadCompetenciaObjetivo)}
              className="flex-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
            >
              <option value="alta">Alta</option>
              <option value="media">Media</option>
              <option value="baja">Baja</option>
            </select>
            <label className="inline-flex items-center gap-1 text-xs">
              <input
                type="checkbox"
                checked={perfCritica}
                onChange={(e) => setPerfCritica(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 text-[#232D5C]"
              />
              Crítica
            </label>
          </div>
          <button
            type="button"
            disabled={isPending}
            onClick={() => {
              const nivelParsed = parseOptionalNum(perfNivel);
              if (nivelParsed !== null && Number.isNaN(nivelParsed)) {
                onFeedback({ ok: false, text: "nivel_esperado_pct debe ser numérico." });
                return;
              }
              runAction(
                () =>
                  upsertPerfilObjetivoAction({
                    programa_id: programaId,
                    competencia_id: perfCompId,
                    nivel_esperado_pct: nivelParsed,
                    es_critica: perfCritica,
                    prioridad: perfPrioridad,
                    activo: true,
                  }),
                () => {
                  setPerfCompId("");
                  setPerfNivel("");
                  setPerfCritica(false);
                },
              );
            }}
            className="rounded-lg bg-[#232D5C] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1a2247] disabled:opacity-60"
          >
            Guardar en perfil
          </button>
        </div>

        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="min-w-full divide-y divide-slate-200 text-xs">
            <thead className="bg-slate-50 text-left text-[11px] font-semibold uppercase text-[#3F3F3F]/70">
              <tr>
                <th className="px-3 py-2">Competencia</th>
                <th className="px-3 py-2">Nivel esperado (%)</th>
                <th className="px-3 py-2">Prioridad</th>
                <th className="px-3 py-2">Crítica</th>
                <th className="px-3 py-2 text-right">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {perfilesPrograma.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-3 py-4 text-center text-[#3F3F3F]/70">
                    Este programa aún no tiene competencias en su perfil objetivo.
                  </td>
                </tr>
              ) : (
                perfilesPrograma.map((p) => (
                  <tr key={p.id}>
                    <td className="px-3 py-2 font-medium text-[#232D5C]">
                      {compById.get(p.competencia_id)?.codigo ?? p.competencia_id}
                      {" · "}
                      {compById.get(p.competencia_id)?.nombre ?? ""}
                    </td>
                    <td className="px-3 py-2">
                      {p.nivel_esperado_pct !== null ? (
                        `${p.nivel_esperado_pct}%`
                      ) : (
                        <span className="italic text-amber-800">Pendiente (NULL)</span>
                      )}
                    </td>
                    <td className="px-3 py-2 uppercase">{p.prioridad}</td>
                    <td className="px-3 py-2">{p.es_critica ? "Sí" : "No"}</td>
                    <td className="px-3 py-2 text-right">
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => runAction(() => deletePerfilObjetivoAction(p.id))}
                        className="text-xs font-medium text-[#E81C23] hover:underline disabled:opacity-50"
                      >
                        Eliminar
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
