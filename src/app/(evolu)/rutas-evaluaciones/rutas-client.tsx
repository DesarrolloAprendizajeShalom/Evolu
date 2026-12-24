"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { PlusIcon, SearchIcon, XIcon } from "@/components/icons";
import { EmptyTableRow, KpiCard } from "@/components/ui/primitives";
import type {
  CatalogoPosicionPadron,
  RolUsuario,
  RutaCarrera,
} from "@/lib/supabase/database.types";
import {
  deleteRutaAction,
  saveRutasLoteAction,
  toggleRutaActivaAction,
  updateRutaCriteriosAction,
  type RutaActionResult,
} from "./actions";

interface DeptGroup {
  departamento: string;
  totalActivosDept: number;
  posiciones: CatalogoPosicionPadron[];
}

export function RutasClient({
  catalogo,
  rutas,
  rol,
  onVerMatrizDestino,
}: {
  catalogo: CatalogoPosicionPadron[];
  rutas: RutaCarrera[];
  rol: RolUsuario;
  onVerMatrizDestino?: (puestoDestino: string) => void;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  // Mapeo global de activos por nombre normalizado de puesto (para no descartar por desorden de dptos)
  const activosPorPuestoMap = useMemo(() => {
    const map = new Map<string, { label: string; activos: number }>();
    for (const row of catalogo) {
      const norm = row.puesto_actual.trim().toUpperCase();
      if (!map.has(norm)) {
        map.set(norm, {
          label: row.puesto_actual.trim(),
          activos: row.activos_globales_puesto,
        });
      }
    }
    return map;
  }, [catalogo]);

  const puestosDestinoSugeridos = useMemo(() => {
    const merged = new Map<string, { label: string; activos: number }>();
    for (const [norm, info] of activosPorPuestoMap.entries()) {
      merged.set(norm, info);
    }
    for (const r of rutas) {
      const norm = r.puesto_destino.trim().toUpperCase();
      if (!merged.has(norm)) {
        merged.set(norm, { label: r.puesto_destino.trim(), activos: 0 });
      }
    }
    return Array.from(merged.values()).sort((a, b) => {
      const priorityA = /ENCARGADO DE AGENCIA/i.test(a.label) ? 0 : 1;
      const priorityB = /ENCARGADO DE AGENCIA/i.test(b.label) ? 0 : 1;
      if (priorityA !== priorityB) return priorityA - priorityB;
      if (b.activos !== a.activos) return b.activos - a.activos;
      return a.label.localeCompare(b.label, "es");
    });
  }, [activosPorPuestoMap, rutas]);

  const [modoDestino, setModoDestino] = useState<"catalogo" | "nuevo">(
    puestosDestinoSugeridos.length > 0 ? "catalogo" : "nuevo",
  );
  const [destinoSelect, setDestinoSelect] = useState<string>(
    () =>
      puestosDestinoSugeridos.find(
        (p) => p.label.toUpperCase() === "ENCARGADO DE AGENCIA",
      )?.label ??
      puestosDestinoSugeridos[0]?.label ??
      "",
  );
  const [destinoNuevo, setDestinoNuevo] = useState("");
  const [antiguedadMin, setAntiguedadMin] = useState("12");
  const [edadMin, setEdadMin] = useState("20");
  const [edadMax, setEdadMax] = useState("40");
  const [sinMemoGrave, setSinMemoGrave] = useState(true);
  const [sinMemoLeve6m, setSinMemoLeve6m] = useState(true);

  const [selectedOrigenes, setSelectedOrigenes] = useState<string[]>([]);
  const [searchArbol, setSearchArbol] = useState("");
  const [soloActivos, setSoloActivos] = useState(true);
  const [openDepts, setOpenDepts] = useState<Record<string, boolean>>({});

  const [searchMatriz, setSearchMatriz] = useState("");
  const [filtroDestinoMatriz, setFiltroDestinoMatriz] = useState("");
  const [editingRuta, setEditingRuta] = useState<RutaCarrera | null>(null);
  const [feedback, setFeedback] = useState<RutaActionResult | null>(null);

  const activeDestino = (
    modoDestino === "nuevo" ? destinoNuevo : destinoSelect
  ).trim();

  // Agrupación ordenada por Departamento
  const departamentos = useMemo<DeptGroup[]>(() => {
    const q = searchArbol.trim().toLowerCase();
    const groupsMap = new Map<string, DeptGroup>();

    for (const row of catalogo) {
      if (soloActivos && row.activos_globales_puesto === 0) continue;
      if (
        q &&
        !row.departamento.toLowerCase().includes(q) &&
        !row.puesto_actual.toLowerCase().includes(q)
      ) {
        continue;
      }

      if (!groupsMap.has(row.departamento)) {
        groupsMap.set(row.departamento, {
          departamento: row.departamento,
          totalActivosDept: 0,
          posiciones: [],
        });
      }
      const g = groupsMap.get(row.departamento)!;
      g.totalActivosDept += row.activos;
      g.posiciones.push(row);
    }

    return Array.from(groupsMap.values()).sort((a, b) =>
      a.departamento.localeCompare(b.departamento, "es"),
    );
  }, [catalogo, soloActivos, searchArbol]);

  const selectedNormSet = useMemo(
    () => new Set(selectedOrigenes.map((p) => p.trim().toUpperCase())),
    [selectedOrigenes],
  );

  const activosHabilitadosPreview = useMemo(() => {
    let total = 0;
    for (const norm of selectedNormSet) {
      total += activosPorPuestoMap.get(norm)?.activos ?? 0;
    }
    return total;
  }, [selectedNormSet, activosPorPuestoMap]);

  const togglePosicion = (puestoLabel: string) => {
    const norm = puestoLabel.trim().toUpperCase();
    setSelectedOrigenes((prev) => {
      const exists = prev.some((p) => p.trim().toUpperCase() === norm);
      if (exists) {
        return prev.filter((p) => p.trim().toUpperCase() !== norm);
      }
      return [...prev, puestoLabel.trim()];
    });
  };

  const toggleTodoDepartamento = (dept: DeptGroup) => {
    const deptNorms = dept.posiciones.map((p) =>
      p.puesto_actual.trim().toUpperCase(),
    );
    const allSelected =
      deptNorms.length > 0 && deptNorms.every((n) => selectedNormSet.has(n));

    setSelectedOrigenes((prev) => {
      if (allSelected) {
        const removeSet = new Set(deptNorms);
        return prev.filter((p) => !removeSet.has(p.trim().toUpperCase()));
      }
      const next = [...prev];
      const existing = new Set(prev.map((p) => p.trim().toUpperCase()));
      for (const pos of dept.posiciones) {
        const n = pos.puesto_actual.trim().toUpperCase();
        if (!existing.has(n)) {
          existing.add(n);
          next.push(pos.puesto_actual.trim());
        }
      }
      return next;
    });
  };

  const handleSaveLote = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await saveRutasLoteAction({
        puestoDestino: activeDestino,
        puestosOrigen: selectedOrigenes,
        antiguedadMinMeses: Number.parseInt(antiguedadMin || "0", 10),
        edadMin: Number.parseInt(edadMin || "18", 10),
        edadMax: Number.parseInt(edadMax || "65", 10),
        requiereSinMemoGrave: sinMemoGrave,
        requiereSinMemoLeve6m: sinMemoLeve6m,
      });
      setFeedback(res);
      if (res.ok) {
        setSelectedOrigenes([]);
        if (modoDestino === "nuevo") {
          setDestinoSelect(activeDestino);
          setModoDestino("catalogo");
          setDestinoNuevo("");
        }
        router.refresh();
      }
    });
  };

  const handleToggleActiva = (ruta: RutaCarrera) => {
    startTransition(async () => {
      const res = await toggleRutaActivaAction(ruta.id, !ruta.activa);
      setFeedback(res);
      router.refresh();
    });
  };

  const handleDeleteRuta = (ruta: RutaCarrera) => {
    if (
      !window.confirm(
        `¿Eliminar la ruta "${ruta.puesto_origen} → ${ruta.puesto_destino}"?`,
      )
    ) {
      return;
    }
    startTransition(async () => {
      const res = await deleteRutaAction(ruta.id);
      setFeedback(res);
      router.refresh();
    });
  };

  const handleSaveEditCriterios = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRuta) return;
    startTransition(async () => {
      const res = await updateRutaCriteriosAction(editingRuta.id, {
        antiguedadMinMeses: editingRuta.antiguedad_min_meses,
        edadMin: editingRuta.edad_min,
        edadMax: editingRuta.edad_max,
        requiereSinMemoGrave: editingRuta.requiere_sin_memo_grave,
        requiereSinMemoLeve6m: editingRuta.requiere_sin_memo_leve_6m,
      });
      setFeedback(res);
      if (res.ok) {
        setEditingRuta(null);
        router.refresh();
      }
    });
  };

  const stats = useMemo(() => {
    const totalDepts = new Set(catalogo.map((c) => c.departamento)).size;
    const totalPuestosUnicos = activosPorPuestoMap.size;
    let totalActivosEmpresa = 0;
    for (const v of activosPorPuestoMap.values()) {
      totalActivosEmpresa += v.activos;
    }
    const rutasActivas = rutas.filter((r) => r.activa).length;
    return {
      totalDepts,
      totalPuestosUnicos,
      totalActivosEmpresa,
      rutasActivas,
    };
  }, [catalogo, activosPorPuestoMap, rutas]);

  const destinosEnMatriz = useMemo(() => {
    return Array.from(
      new Set(rutas.map((r) => r.puesto_destino.trim())),
    ).sort((a, b) => a.localeCompare(b, "es"));
  }, [rutas]);

  const rutasFiltradas = useMemo(() => {
    const q = searchMatriz.trim().toLowerCase();
    return rutas.filter((r) => {
      if (
        filtroDestinoMatriz &&
        r.puesto_destino.trim() !== filtroDestinoMatriz
      ) {
        return false;
      }
      if (
        q &&
        !r.puesto_origen.toLowerCase().includes(q) &&
        !r.puesto_destino.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [rutas, searchMatriz, filtroDestinoMatriz]);

  return (
    <div className="space-y-6">
      {/* KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Departamentos en padrón"
          value={stats.totalDepts}
          helper={`${stats.totalPuestosUnicos} puestos únicos sincronizados`}
          tone="blue"
        />
        <KpiCard
          label="Colaboradores activos"
          value={stats.totalActivosEmpresa.toLocaleString("es-PE")}
          helper="Base elegible según asignación de puesto"
          tone="emerald"
        />
        <KpiCard
          label="Rutas activas"
          value={stats.rutasActivas}
          helper={`${rutas.length} reglas registradas en total`}
          tone="indigo"
        />
        <KpiCard
          label="Puestos destino con ruta"
          value={destinosEnMatriz.length}
          helper="Convocatorias habilitables por perfil"
          tone="amber"
        />
      </div>

      {feedback ? (
        <div
          role="status"
          className={`flex items-center justify-between rounded-xl border px-4 py-3 text-sm font-medium ${
            feedback.ok
              ? "border-emerald-200 bg-emerald-50/80 text-emerald-900"
              : "border-[#E81C23]/50 bg-[#E81C23]/15 text-[#3F3F3F]"
          }`}
        >
          <span>{feedback.ok ? feedback.message : feedback.error}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="rounded p-1 hover:bg-white/60"
            aria-label="Cerrar aviso"
          >
            <XIcon className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      {/* Constructor de rutas: Puesto destino + Árbol por departamento */}
      <form
        onSubmit={handleSaveLote}
        className="space-y-5 rounded-xl border border-slate-200 bg-white p-5 shadow-2xs"
      >
        <div className="border-b border-slate-100 pb-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#E81C23]/80">
            Paso 1 · Definir quién puede postular a qué puesto
          </p>
          <h2 className="mt-1 text-base font-bold text-[#232D5C]">
            Configurador de rutas por puesto (catálogo ERP agrupado por
            departamento)
          </h2>
          <p className="mt-1 text-xs text-[#3F3F3F]/80">
            Los puestos aparecen organizados por su departamento para explorarlos
            fácilmente, pero la autorización se guarda{" "}
            <strong>por nombre de puesto en toda la empresa</strong> para no
            dejar fuera colaboradores por diferencias de departamento en planilla.
          </p>
        </div>

        {/* Paso A: Puesto Destino + Criterios */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="space-y-2 lg:col-span-5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold uppercase tracking-wide text-[#232D5C]">
                Puesto Destino (Objetivo)
              </label>
              <button
                type="button"
                onClick={() =>
                  setModoDestino((m) => (m === "catalogo" ? "nuevo" : "catalogo"))
                }
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#232D5C] hover:underline"
              >
                <PlusIcon className="h-3.5 w-3.5" />
                {modoDestino === "catalogo"
                  ? "Crear puesto destino nuevo"
                  : "Elegir del padrón"}
              </button>
            </div>

            {modoDestino === "catalogo" ? (
              <select
                value={destinoSelect}
                onChange={(e) => setDestinoSelect(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#3F3F3F] outline-none focus:border-[#232D5C]"
              >
                {puestosDestinoSugeridos.map((p) => (
                  <option key={p.label} value={p.label}>
                    {p.label} ({p.activos.toLocaleString("es-PE")} activos)
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="text"
                value={destinoNuevo}
                onChange={(e) => setDestinoNuevo(e.target.value.toUpperCase())}
                placeholder="Ej. ENCARGADO DE AGENCIA REGIONAL"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#3F3F3F] outline-none focus:border-[#232D5C]"
              />
            )}
          </div>

          <div className="lg:col-span-2">
            <label
              htmlFor="antiguedad_min"
              className="block text-xs font-semibold uppercase tracking-wide text-[#232D5C]"
            >
              Antigüedad (meses)
            </label>
            <input
              id="antiguedad_min"
              type="number"
              min={0}
              max={240}
              value={antiguedadMin}
              onChange={(e) => setAntiguedadMin(e.target.value)}
              className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#3F3F3F] outline-none focus:border-[#232D5C]"
            />
          </div>

          <div className="lg:col-span-2">
            <label
              htmlFor="edad_min"
              className="block text-xs font-semibold uppercase tracking-wide text-[#232D5C]"
            >
              Edad mín.
            </label>
            <input
              id="edad_min"
              type="number"
              min={18}
              max={80}
              value={edadMin}
              onChange={(e) => setEdadMin(e.target.value)}
              className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#3F3F3F] outline-none focus:border-[#232D5C]"
            />
          </div>

          <div className="lg:col-span-3">
            <label
              htmlFor="edad_max"
              className="block text-xs font-semibold uppercase tracking-wide text-[#232D5C]"
            >
              Edad máx. y disciplina
            </label>
            <div className="mt-2 flex items-center gap-3">
              <input
                id="edad_max"
                type="number"
                min={18}
                max={90}
                value={edadMax}
                onChange={(e) => setEdadMax(e.target.value)}
                className="w-24 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#3F3F3F] outline-none focus:border-[#232D5C]"
              />
              <div className="space-y-1 text-xs text-[#3F3F3F]">
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={sinMemoGrave}
                    onChange={(e) => setSinMemoGrave(e.target.checked)}
                    className="rounded border-slate-300 accent-[#232D5C]"
                  />
                  Sin memo grave
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={sinMemoLeve6m}
                    onChange={(e) => setSinMemoLeve6m(e.target.checked)}
                    className="rounded border-slate-300 accent-[#232D5C]"
                  />
                  Sin memo leve &lt;6m
                </label>
              </div>
            </div>
          </div>
        </div>

        {/* Paso B: Buscador + Árbol por Departamento */}
        <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1">
              <SearchIcon className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchArbol}
                onChange={(e) => setSearchArbol(e.target.value)}
                placeholder="Buscar departamento o puesto (ej. COUNTER, ENCARGADO, Supervisión)..."
                className="w-full rounded-lg border border-slate-200 bg-white py-2 pr-3 pl-9 text-sm text-[#3F3F3F] outline-none focus:border-[#232D5C]"
              />
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[#3F3F3F]">
              <input
                type="checkbox"
                checked={soloActivos}
                onChange={(e) => setSoloActivos(e.target.checked)}
                className="rounded border-slate-300 accent-[#232D5C]"
              />
              Mostrar solo puestos con personal activo
            </label>
          </div>

          <div className="max-h-96 space-y-2 overflow-y-auto pr-1">
            {departamentos.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-300 bg-white p-6 text-center text-xs text-slate-500">
                No se encontraron posiciones con ese filtro en el padrón.
              </p>
            ) : (
              departamentos.map((dept) => {
                const isOpen =
                  Boolean(searchArbol.trim()) ||
                  Boolean(openDepts[dept.departamento]);
                const allDeptChecked =
                  dept.posiciones.length > 0 &&
                  dept.posiciones.every((p) =>
                    selectedNormSet.has(p.puesto_actual.trim().toUpperCase()),
                  );

                return (
                  <div
                    key={dept.departamento}
                    className="overflow-hidden rounded-lg border border-slate-200 bg-white"
                  >
                    <div className="flex items-center justify-between gap-3 bg-slate-50/80 px-3.5 py-2.5">
                      <button
                        type="button"
                        onClick={() =>
                          setOpenDepts((prev) => ({
                            ...prev,
                            [dept.departamento]: !isOpen,
                          }))
                        }
                        className="flex min-w-0 flex-1 items-center gap-2 text-left"
                      >
                        <span className="text-xs font-bold text-[#232D5C]">
                          {isOpen ? "▾" : "▸"}
                        </span>
                        <span className="truncate text-xs font-semibold text-[#232D5C]">
                          {dept.departamento}
                        </span>
                        <span className="shrink-0 rounded-full bg-slate-200/70 px-2 py-0.5 text-[11px] font-medium text-[#3F3F3F]">
                          {dept.posiciones.length} puestos ·{" "}
                          {dept.totalActivosDept.toLocaleString("es-PE")} activos
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => toggleTodoDepartamento(dept)}
                        className="shrink-0 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#232D5C] hover:bg-slate-50"
                      >
                        {allDeptChecked ? "Desmarcar dpto." : "Marcar dpto."}
                      </button>
                    </div>

                    {isOpen ? (
                      <div className="grid grid-cols-1 gap-1.5 p-3 sm:grid-cols-2 lg:grid-cols-3">
                        {dept.posiciones.map((pos) => {
                          const norm = pos.puesto_actual.trim().toUpperCase();
                          const checked = selectedNormSet.has(norm);
                          const yaExisteRuta =
                            activeDestino &&
                            rutas.some(
                              (r) =>
                                r.puesto_origen.trim().toUpperCase() === norm &&
                                r.puesto_destino.trim().toUpperCase() ===
                                  activeDestino.toUpperCase() &&
                                r.activa,
                            );

                          return (
                            <label
                              key={`${dept.departamento}::${pos.puesto_actual}`}
                              className={`flex cursor-pointer items-start gap-2 rounded-lg border px-2.5 py-2 text-xs transition ${
                                checked
                                  ? "border-[#232D5C] bg-[#232D5C]/6"
                                  : "border-slate-200 bg-white hover:border-slate-300"
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => togglePosicion(pos.puesto_actual)}
                                className="mt-0.5 rounded border-slate-300 accent-[#232D5C]"
                              />
                              <span className="min-w-0 flex-1">
                                <span className="block truncate font-medium text-[#3F3F3F]">
                                  {pos.puesto_actual}
                                </span>
                                <span className="block text-[11px] text-slate-500">
                                  {pos.activos.toLocaleString("es-PE")} en dpto.
                                  {pos.activos_globales_puesto !== pos.activos
                                    ? ` · ${pos.activos_globales_puesto.toLocaleString("es-PE")} globales`
                                    : ""}
                                  {yaExisteRuta ? (
                                    <span className="ml-1.5 font-semibold text-emerald-700">
                                      · Ya habilitado
                                    </span>
                                  ) : null}
                                </span>
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    ) : null}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Barra de impacto y guardado */}
        <div className="flex flex-col gap-3 rounded-xl border border-[#232D5C]/20 bg-[#232D5C]/4 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 flex-1 space-y-2">
            <p className="text-xs text-[#3F3F3F]">
              Seleccionados:{" "}
              <strong className="text-[#232D5C]">
                {selectedOrigenes.length} puesto(s)
              </strong>{" "}
              → habilita hoy a{" "}
              <strong className="text-[#232D5C]">
                {activosHabilitadosPreview.toLocaleString("es-PE")} colaboradores
                activos
              </strong>{" "}
              para postular a{" "}
              <strong className="text-[#232D5C]">
                {activeDestino || "(elige un puesto destino)"}
              </strong>
              .
            </p>
            {selectedOrigenes.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {selectedOrigenes.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => togglePosicion(p)}
                    className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#232D5C] ring-1 ring-[#232D5C]/25 hover:bg-slate-50"
                  >
                    {p}
                    <XIcon className="h-3 w-3" />
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <button
            type="submit"
            disabled={
              isPending || !activeDestino || selectedOrigenes.length === 0
            }
            className="shrink-0 rounded-lg bg-[#232D5C] px-5 py-2.5 text-sm font-semibold text-white shadow-2xs transition hover:bg-[#1b2349] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isPending ? "Guardando..." : "Habilitar rutas seleccionadas"}
          </button>
        </div>
      </form>

      {/* Panel 2: Matriz de rutas guardadas */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-bold text-[#232D5C]">
              Matriz activa: quién puede postular a qué puesto
            </h2>
            <p className="text-xs text-[#3F3F3F]/75">
              Todas las reglas configuradas y su cobertura real en la planilla
              vigente.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchMatriz}
                onChange={(e) => setSearchMatriz(e.target.value)}
                placeholder="Filtrar origen o destino..."
                className="rounded-lg border border-slate-200 bg-white py-1.5 pr-3 pl-8 text-xs text-[#3F3F3F] outline-none focus:border-[#232D5C]"
              />
            </div>

            <select
              value={filtroDestinoMatriz}
              onChange={(e) => setFiltroDestinoMatriz(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-[#3F3F3F]"
            >
              <option value="">Todos los puestos destino</option>
              {destinosEnMatriz.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-[#3F3F3F]/75">
              <tr>
                <th className="px-4 py-3">Puesto Origen (puede postular)</th>
                <th className="px-4 py-3">Puesto Destino (objetivo)</th>
                <th className="px-4 py-3">Activos hoy</th>
                <th className="px-4 py-3">Criterios mínimos</th>
                <th className="px-4 py-3">Estado</th>
                <th className="px-4 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {rutasFiltradas.length === 0 ? (
                <EmptyTableRow
                  colSpan={6}
                  title="Aún no hay rutas de postulación configuradas"
                  description="Usa el configurador superior para elegir un puesto destino (ej. ENCARGADO DE AGENCIA) y marcar qué puestos del padrón pueden postular."
                />
              ) : (
                rutasFiltradas.map((r) => {
                  const activosCount =
                    activosPorPuestoMap.get(
                      r.puesto_origen.trim().toUpperCase(),
                    )?.activos ?? 0;

                  return (
                    <tr key={r.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-medium text-[#232D5C]">
                        {r.puesto_origen}
                      </td>
                      <td className="px-4 py-3 font-semibold text-[#3F3F3F]">
                        {r.puesto_destino}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#3F3F3F]">
                        {activosCount.toLocaleString("es-PE")} colaboradores
                      </td>
                      <td className="px-4 py-3 text-xs text-[#3F3F3F]/80">
                        <p>
                          ≥ {r.antiguedad_min_meses} meses · {r.edad_min}–
                          {r.edad_max} años
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {r.requiere_sin_memo_grave ? "Sin memo grave" : "Permite memo grave"}
                          {" · "}
                          {r.requiere_sin_memo_leve_6m
                            ? "Sin memo leve <6m"
                            : "Permite memo leve"}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${
                            r.activa
                              ? "bg-emerald-50 text-emerald-800 ring-emerald-200"
                              : "bg-slate-100 text-slate-600 ring-slate-200"
                          }`}
                        >
                          {r.activa ? "Activa" : "Pausada"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right text-xs font-semibold whitespace-nowrap">
                        {onVerMatrizDestino ? (
                          <>
                            <button
                              type="button"
                              onClick={() => onVerMatrizDestino(r.puesto_destino)}
                              className="text-[#232D5C] hover:underline"
                            >
                              Ver matriz →
                            </button>
                            <span className="mx-2 text-slate-300">·</span>
                          </>
                        ) : null}
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => setEditingRuta({ ...r })}
                          className="text-[#232D5C] hover:underline"
                        >
                          Criterios
                        </button>
                        <span className="mx-2 text-slate-300">·</span>
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleToggleActiva(r)}
                          className="text-[#3F3F3F]/80 hover:text-[#232D5C]"
                        >
                          {r.activa ? "Pausar" : "Activar"}
                        </button>
                        {rol === "admin" ? (
                          <>
                            <span className="mx-2 text-slate-300">·</span>
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => handleDeleteRuta(r)}
                              className="text-[#E81C23] hover:underline"
                            >
                              Eliminar
                            </button>
                          </>
                        ) : null}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Modal edición rápida de criterios */}
      {editingRuta ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#E81C23]">
                  Editar criterios
                </p>
                <h3 className="mt-1 text-base font-bold text-[#232D5C]">
                  {editingRuta.puesto_origen} → {editingRuta.puesto_destino}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingRuta(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEditCriterios} className="mt-4 space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#3F3F3F]">
                    Meses mín.
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editingRuta.antiguedad_min_meses}
                    onChange={(e) =>
                      setEditingRuta({
                        ...editingRuta,
                        antiguedad_min_meses: Number(e.target.value || 0),
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3F3F3F]">
                    Edad mín.
                  </label>
                  <input
                    type="number"
                    min={18}
                    value={editingRuta.edad_min}
                    onChange={(e) =>
                      setEditingRuta({
                        ...editingRuta,
                        edad_min: Number(e.target.value || 18),
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3F3F3F]">
                    Edad máx.
                  </label>
                  <input
                    type="number"
                    min={18}
                    value={editingRuta.edad_max}
                    onChange={(e) =>
                      setEditingRuta({
                        ...editingRuta,
                        edad_max: Number(e.target.value || 65),
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="space-y-2 text-xs text-[#3F3F3F]">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={editingRuta.requiere_sin_memo_grave}
                    onChange={(e) =>
                      setEditingRuta({
                        ...editingRuta,
                        requiere_sin_memo_grave: e.target.checked,
                      })
                    }
                    className="accent-[#232D5C]"
                  />
                  Exigir no tener memorándum grave vigente
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={editingRuta.requiere_sin_memo_leve_6m}
                    onChange={(e) =>
                      setEditingRuta({
                        ...editingRuta,
                        requiere_sin_memo_leve_6m: e.target.checked,
                      })
                    }
                    className="accent-[#232D5C]"
                  />
                  Exigir no tener memorándum leve en últimos 6 meses
                </label>
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setEditingRuta(null)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-[#3F3F3F]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="rounded-lg bg-[#232D5C] px-4 py-2 text-xs font-semibold text-white"
                >
                  {isPending ? "Guardando..." : "Guardar cambios"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
