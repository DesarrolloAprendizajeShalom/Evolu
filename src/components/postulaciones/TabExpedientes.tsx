"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { PlusIcon, SearchIcon, XIcon } from "@/components/icons";
import { EmptyTableRow, KpiCard } from "@/components/ui/primitives";
import {
  ESTADO_EXPEDIENTE_LABELS,
  ETAPA_POSTULACION_LABELS,
  type EstadoExpediente,
  type EtapaPostulacion,
  type OportunidadInterna,
  type PostulacionDetalle,
  type RolUsuario,
} from "@/lib/supabase/database.types";
import {
  anularExpedienteAction,
  crearPostulacionManualAction,
  eliminarExpedienteAction,
  sincronizarExpedientesAction,
  type PostulacionActionResult,
} from "@/app/(evolu)/postulaciones/actions";
import {
  formatDateShortEs,
  formatMesLabel,
  getAgenciaNombre,
  getMesKey,
  getPuestoObjetivo,
} from "./helpers";

const ESTADO_EXP_BADGE: Record<EstadoExpediente, string> = {
  activa: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  en_desarrollo: "bg-blue-50 text-[#232D5C] ring-blue-200",
  aprobada: "bg-indigo-50 text-indigo-800 ring-indigo-200",
  promovida: "bg-teal-50 text-teal-800 ring-teal-200",
  anulada: "bg-[#E81C23]/15 text-[#E81C23] ring-[#E81C23]/30",
};

export function TabExpedientes({
  postulaciones,
  oportunidades,
  rol,
  onIrControlPendientes,
  onGestionarExpediente,
  onFeedback,
}: {
  postulaciones: PostulacionDetalle[];
  oportunidades: OportunidadInterna[];
  rol: RolUsuario;
  onIrControlPendientes: () => void;
  onGestionarExpediente: (row: PostulacionDetalle) => void;
  onFeedback: (res: PostulacionActionResult) => void;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [search, setSearch] = useState("");
  const [convocatoriaFiltro, setConvocatoriaFiltro] = useState("");
  const [estadoFiltro, setEstadoFiltro] = useState<"" | EstadoExpediente>("");
  const [etapaFiltro, setEtapaFiltro] = useState<"" | EtapaPostulacion>("");
  const [mesFiltro, setMesFiltro] = useState("");
  const [agenciaFiltro, setAgenciaFiltro] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const [modalNuevaOpen, setModalNuevaOpen] = useState(false);
  const [nuevoDni, setNuevoDni] = useState("");
  const [nuevoOportunidadId, setNuevoOportunidadId] = useState(
    oportunidades[0]?.id ?? "",
  );
  const [nuevoHistorico, setNuevoHistorico] = useState(false);
  const [nuevoPuestoHist, setNuevoPuestoHist] = useState("ENCARGADO DE AGENCIA");
  const [nuevoObs, setNuevoObs] = useState("");
  const [nuevoHabilitarEvas, setNuevoHabilitarEvas] = useState(true);

  const expedientes = useMemo(
    () =>
      postulaciones.filter(
        (p) => p.estado === "aprobada" || Boolean(p.codigo_expediente),
      ),
    [postulaciones],
  );

  const metrics = useMemo(() => {
    const vigentes = expedientes.filter(
      (e) => e.estado_expediente !== "anulada" && e.etapa_actual !== "anulada",
    ).length;
    const activas = expedientes.filter(
      (e) => (e.estado_expediente ?? "activa") === "activa",
    ).length;
    const enDesarrollo = expedientes.filter(
      (e) =>
        e.estado_expediente === "en_desarrollo" ||
        e.etapa_actual === "desarrollo",
    ).length;
    const aprobadas = expedientes.filter(
      (e) => e.estado_expediente === "aprobada",
    ).length;
    const promovidas = expedientes.filter(
      (e) =>
        e.estado_expediente === "promovida" || e.etapa_actual === "promovida",
    ).length;

    return { vigentes, activas, enDesarrollo, aprobadas, promovidas };
  }, [expedientes]);

  const mesesDisponibles = useMemo(() => {
    const set = new Set<string>();
    expedientes.forEach((e) => set.add(getMesKey(e.created_at)));
    return Array.from(set).sort().reverse();
  }, [expedientes]);

  const agenciasDisponibles = useMemo(() => {
    const set = new Set<string>();
    expedientes.forEach((e) => set.add(getAgenciaNombre(e)));
    return Array.from(set).sort((a, b) => a.localeCompare(b, "es"));
  }, [expedientes]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return expedientes.filter((row) => {
      if (convocatoriaFiltro && row.oportunidad_id !== convocatoriaFiltro) {
        return false;
      }
      const estadoExp = row.estado_expediente ?? "activa";
      if (estadoFiltro && estadoExp !== estadoFiltro) return false;
      if (etapaFiltro && row.etapa_actual !== etapaFiltro) return false;
      if (mesFiltro && getMesKey(row.created_at) !== mesFiltro) return false;
      if (agenciaFiltro && getAgenciaNombre(row) !== agenciaFiltro) {
        return false;
      }

      if (q) {
        const nombre = row.colaborador?.nombres_apellidos?.toLowerCase() ?? "";
        const dni = row.colaborador?.dni?.toLowerCase() ?? "";
        const pos = row.codigo_expediente?.toLowerCase() ?? "";
        const origen = row.colaborador?.puesto_actual?.toLowerCase() ?? "";
        const destino = getPuestoObjetivo(row).toLowerCase();
        if (
          !nombre.includes(q) &&
          !dni.includes(q) &&
          !pos.includes(q) &&
          !origen.includes(q) &&
          !destino.includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [
    expedientes,
    convocatoriaFiltro,
    estadoFiltro,
    etapaFiltro,
    mesFiltro,
    agenciaFiltro,
    search,
  ]);

  const allFilteredSelected =
    filtered.length > 0 && filtered.every((r) => selectedIds.includes(r.id));

  const toggleAll = () => {
    if (allFilteredSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filtered.map((r) => r.id));
    }
  };

  const toggleOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleSincronizar = () => {
    startTransition(async () => {
      const res = await sincronizarExpedientesAction();
      onFeedback(res);
      router.refresh();
    });
  };

  const handleAnular = (row: PostulacionDetalle) => {
    if (
      !window.confirm(
        `¿Anular el expediente ${row.codigo_expediente ?? row.codigo_solicitud}?`,
      )
    ) {
      return;
    }
    startTransition(async () => {
      const res = await anularExpedienteAction(row.id);
      onFeedback(res);
      router.refresh();
    });
  };

  const handleEliminar = (row: PostulacionDetalle) => {
    if (
      !window.confirm(
        `¿Eliminar definitivamente el expediente ${row.codigo_expediente ?? row.codigo_solicitud}? Esta acción no se puede deshacer.`,
      )
    ) {
      return;
    }
    startTransition(async () => {
      const res = await eliminarExpedienteAction(row.id);
      onFeedback(res);
      router.refresh();
    });
  };

  const handleCreateManual = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await crearPostulacionManualAction({
        dni: nuevoDni,
        oportunidadId: nuevoOportunidadId,
        esHistorico: nuevoHistorico,
        puestoObjetivoHistorico: nuevoPuestoHist,
        observacionDa: nuevoObs,
        habilitarEvaluaciones: nuevoHabilitarEvas,
      });
      onFeedback(res);
      if (res.ok) {
        setModalNuevaOpen(false);
        setNuevoDni("");
        setNuevoObs("");
        router.refresh();
      }
    });
  };

  return (
    <div className="space-y-5">
      {/* Cabecera */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-base font-bold text-[#232D5C]">
            Expedientes de postulación
          </h2>
          <p className="text-xs text-[#3F3F3F]/75">
            Gestiona expedientes aprobados (`POS-...`), etapa operativa y
            avance de evaluaciones.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isPending}
            onClick={handleSincronizar}
            className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#3F3F3F] shadow-2xs transition hover:bg-slate-50 disabled:opacity-60"
          >
            {isPending ? "Sincronizando..." : "Sincronizar"}
          </button>

          <button
            type="button"
            onClick={() => setModalNuevaOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#232D5C] px-3.5 py-2 text-xs font-semibold text-white shadow-2xs transition hover:bg-[#1b2349]"
          >
            <PlusIcon className="h-3.5 w-3.5" />
            Nueva postulación
          </button>

          <button
            type="button"
            onClick={onIrControlPendientes}
            className="rounded-lg border border-[#232D5C]/25 bg-[#232D5C]/5 px-3.5 py-2 text-xs font-semibold text-[#232D5C] transition hover:bg-[#232D5C]/10"
          >
            Ver todos los pendientes de evaluaciones →
          </button>
        </div>
      </div>

      {/* 5 KPIs */}
      <section className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-5">
        <KpiCard compact label="TOTAL VIGENTE" value={metrics.vigentes} tone="blue" />
        <KpiCard compact label="ACTIVAS" value={metrics.activas} tone="emerald" />
        <KpiCard
          compact
          label="EN DESARROLLO"
          value={metrics.enDesarrollo}
          tone="indigo"
        />
        <KpiCard compact label="APROBADAS" value={metrics.aprobadas} tone="slate" />
        <KpiCard compact label="PROMOVIDAS" value={metrics.promovidas} tone="amber" />
      </section>

      {/* Filtros + Tabla */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs">
        <div className="grid grid-cols-1 gap-2.5 border-b border-slate-200 p-4 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Nombre, DNI, POS-... o puesto..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50/50 py-2 pr-3 pl-9 text-xs text-[#3F3F3F] outline-none focus:border-[#232D5C] focus:bg-white"
            />
          </div>

          <select
            value={convocatoriaFiltro}
            onChange={(e) => setConvocatoriaFiltro(e.target.value)}
            aria-label="Filtrar por convocatoria"
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-[#3F3F3F]"
          >
            <option value="">Convocatoria (Todas)</option>
            {oportunidades.map((op) => (
              <option key={op.id} value={op.id}>
                {op.codigo_vacante}
              </option>
            ))}
          </select>

          <select
            value={estadoFiltro}
            onChange={(e) =>
              setEstadoFiltro(e.target.value as "" | EstadoExpediente)
            }
            aria-label="Filtrar por estado vigente"
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-[#3F3F3F]"
          >
            <option value="">Estado vigente (Todos)</option>
            {(
              Object.entries(ESTADO_EXPEDIENTE_LABELS) as [
                EstadoExpediente,
                string,
              ][]
            ).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>

          <select
            value={etapaFiltro}
            onChange={(e) =>
              setEtapaFiltro(e.target.value as "" | EtapaPostulacion)
            }
            aria-label="Filtrar por etapa"
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-[#3F3F3F]"
          >
            <option value="">Etapa (Todas)</option>
            {(
              Object.entries(ETAPA_POSTULACION_LABELS) as [
                EtapaPostulacion,
                string,
              ][]
            ).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>

          <div className="flex gap-2">
            <select
              value={mesFiltro}
              onChange={(e) => setMesFiltro(e.target.value)}
              aria-label="Filtrar por mes"
              className="w-1/2 rounded-lg border border-slate-200 bg-white px-2 py-2 text-xs text-[#3F3F3F]"
            >
              <option value="">Mes</option>
              {mesesDisponibles.map((m) => (
                <option key={m} value={m}>
                  {formatMesLabel(m)}
                </option>
              ))}
            </select>

            <select
              value={agenciaFiltro}
              onChange={(e) => setAgenciaFiltro(e.target.value)}
              aria-label="Filtrar por agencia"
              className="w-1/2 rounded-lg border border-slate-200 bg-white px-2 py-2 text-xs text-[#3F3F3F]"
            >
              <option value="">Agencia</option>
              {agenciasDisponibles.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="w-10 px-4 py-3.5">
                  <input
                    type="checkbox"
                    aria-label="Seleccionar todos"
                    checked={allFilteredSelected}
                    onChange={toggleAll}
                    className="rounded border-slate-300 accent-[#232D5C]"
                  />
                </th>
                <th className="px-4 py-3.5">Colaborador</th>
                <th className="px-4 py-3.5">Ruta</th>
                <th className="px-4 py-3.5">Etapa</th>
                <th className="px-4 py-3.5">Estado</th>
                <th className="px-4 py-3.5">Avance</th>
                <th className="px-4 py-3.5">Actualización</th>
                <th className="px-5 py-3.5 text-right">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {filtered.length === 0 ? (
                <EmptyTableRow
                  colSpan={8}
                  title="Sin expedientes registrados"
                  description="Aprueba una solicitud en 'Solicitudes D&A' o registra una '+ Nueva postulación' para generar su expediente POS-."
                />
              ) : (
                filtered.map((row) => {
                  const estadoExp = (row.estado_expediente ??
                    "activa") as EstadoExpediente;
                  const avance = Math.max(
                    0,
                    Math.min(100, Math.round(Number(row.avance_pct ?? 0))),
                  );

                  return (
                    <tr
                      key={row.id}
                      className="transition-colors hover:bg-slate-50/70"
                    >
                      <td className="px-4 py-3.5">
                        <input
                          type="checkbox"
                          aria-label={`Seleccionar ${row.codigo_expediente ?? row.codigo_solicitud}`}
                          checked={selectedIds.includes(row.id)}
                          onChange={() => toggleOne(row.id)}
                          className="rounded border-slate-300 accent-[#232D5C]"
                        />
                      </td>

                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-[#232D5C]">
                          {row.colaborador?.nombres_apellidos ??
                            "Sin nombre vinculado"}
                        </p>
                        <p className="mt-0.5 font-mono text-xs text-slate-500">
                          {row.codigo_expediente ?? row.codigo_solicitud}
                        </p>
                      </td>

                      <td className="px-4 py-3.5">
                        <p className="text-xs font-medium text-[#3F3F3F]">
                          {row.colaborador?.puesto_actual ?? "Sin puesto"} →{" "}
                          {getPuestoObjetivo(row)}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          Convocatoria:{" "}
                          {row.oportunidad?.codigo_vacante ??
                            "Histórico sin convocatoria"}
                        </p>
                      </td>

                      <td className="px-4 py-3.5 text-xs font-medium text-[#3F3F3F] whitespace-nowrap">
                        {ETAPA_POSTULACION_LABELS[row.etapa_actual] ??
                          row.etapa_actual}
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${
                            ESTADO_EXP_BADGE[estadoExp] ??
                            ESTADO_EXP_BADGE.activa
                          }`}
                        >
                          {ESTADO_EXPEDIENTE_LABELS[estadoExp] ?? estadoExp}
                        </span>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2">
                          <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-200">
                            <div
                              className="h-full rounded-full bg-[#1e293b] transition-all"
                              style={{ width: `${avance}%` }}
                            />
                          </div>
                          <span className="font-mono text-xs font-semibold text-[#3F3F3F]">
                            {avance}%
                          </span>
                        </div>
                      </td>

                      <td className="px-4 py-3.5 text-xs text-slate-600 whitespace-nowrap">
                        {formatDateShortEs(row.updated_at)}
                      </td>

                      <td className="px-5 py-3.5 text-right text-xs font-semibold whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onGestionarExpediente(row)}
                          className="text-[#232D5C] hover:underline"
                        >
                          Gestionar →
                        </button>
                        {estadoExp !== "anulada" ? (
                          <>
                            <span className="mx-2 text-slate-300">·</span>
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => handleAnular(row)}
                              className="text-[#3F3F3F]/75 hover:text-[#232D5C]"
                            >
                              Anular
                            </button>
                          </>
                        ) : null}
                        {rol === "admin" ? (
                          <>
                            <span className="mx-2 text-slate-300">·</span>
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => handleEliminar(row)}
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

      {/* Modal + Nueva postulación */}
      {modalNuevaOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#E81C23]/85">
                  Alta directa D&amp;A
                </p>
                <h3 className="mt-1 text-lg font-bold text-[#232D5C]">
                  Nueva postulación / expediente
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModalNuevaOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateManual} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#3F3F3F]">
                  DNI o CE del colaborador (padrón RR. HH.)
                </label>
                <input
                  type="text"
                  required
                  value={nuevoDni}
                  onChange={(e) =>
                    setNuevoDni(
                      e.target.value.replace(/\s+/g, "").toUpperCase(),
                    )
                  }
                  placeholder="Ej. 75350352 o 001234567"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm outline-none focus:border-[#232D5C]"
                />
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#3F3F3F]">
                <input
                  type="checkbox"
                  checked={nuevoHistorico}
                  onChange={(e) => setNuevoHistorico(e.target.checked)}
                  className="accent-[#232D5C]"
                />
                Registrar como expediente histórico sin convocatoria asociada
              </label>

              {!nuevoHistorico ? (
                <div>
                  <label className="block text-xs font-semibold text-[#3F3F3F]">
                    Convocatoria
                  </label>
                  <select
                    required
                    value={nuevoOportunidadId}
                    onChange={(e) => setNuevoOportunidadId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#232D5C]"
                  >
                    <option value="">Selecciona una oportunidad...</option>
                    {oportunidades.map((op) => (
                      <option key={op.id} value={op.id}>
                        {op.codigo_vacante} · {op.titulo} ({op.puesto_objetivo})
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-semibold text-[#3F3F3F]">
                    Puesto objetivo histórico
                  </label>
                  <input
                    type="text"
                    required
                    value={nuevoPuestoHist}
                    onChange={(e) =>
                      setNuevoPuestoHist(e.target.value.toUpperCase())
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#232D5C]"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#3F3F3F]">
                  Observación D&amp;A (opcional)
                </label>
                <textarea
                  rows={2}
                  value={nuevoObs}
                  onChange={(e) => setNuevoObs(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#232D5C]"
                />
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-xs text-[#3F3F3F]">
                <input
                  type="checkbox"
                  checked={nuevoHabilitarEvas}
                  onChange={(e) => setNuevoHabilitarEvas(e.target.checked)}
                  className="accent-[#232D5C]"
                />
                Programar automáticamente las evaluaciones activas de la matriz
                del puesto destino
              </label>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setModalNuevaOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-[#3F3F3F]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="rounded-lg bg-[#232D5C] px-4 py-2 text-xs font-semibold text-white"
                >
                  {isPending ? "Creando..." : "Crear expediente"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
