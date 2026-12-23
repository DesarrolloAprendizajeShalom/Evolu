"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { SearchIcon } from "@/components/icons";
import {
  EmptyTableRow,
  KpiCard,
  PostulacionStatusBadge,
} from "@/components/ui/primitives";
import type {
  EstadoPostulacion,
  OportunidadInterna,
  PostulacionDetalle,
} from "@/lib/supabase/database.types";
import {
  togglePortalRecepcionAction,
  type PostulacionActionResult,
} from "@/app/(evolu)/postulaciones/actions";
import { formatDateTimeEs, getAgenciaNombre, maskDni } from "./helpers";

export function TabSolicitudesDA({
  postulaciones,
  oportunidades,
  portalRecepcionHabilitado,
  initialConvocatoriaId = "",
  estadoFiltro,
  onEstadoFiltroChange,
  onRevisarSolicitud,
  onFeedback,
}: {
  postulaciones: PostulacionDetalle[];
  oportunidades: OportunidadInterna[];
  portalRecepcionHabilitado: boolean;
  initialConvocatoriaId?: string;
  estadoFiltro: "" | EstadoPostulacion;
  onEstadoFiltroChange: (val: "" | EstadoPostulacion) => void;
  onRevisarSolicitud: (row: PostulacionDetalle) => void;
  onFeedback: (res: PostulacionActionResult) => void;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [convocatoriaFiltro, setConvocatoriaFiltro] = useState(
    initialConvocatoriaId,
  );
  const [search, setSearch] = useState("");

  const metrics = useMemo(() => {
    const pendientes = postulaciones.filter(
      (p) => p.estado === "pendiente_validacion",
    ).length;
    const aprobadas = postulaciones.filter(
      (p) => p.estado === "aprobada",
    ).length;
    const rechazadas = postulaciones.filter(
      (p) => p.estado === "rechazada",
    ).length;
    const vigentes = postulaciones.filter(
      (p) =>
        p.estado === "pendiente_validacion" ||
        (p.estado === "aprobada" && p.estado_expediente !== "anulada"),
    ).length;
    return { pendientes, aprobadas, rechazadas, vigentes };
  }, [postulaciones]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return postulaciones.filter((row) => {
      if (convocatoriaFiltro && row.oportunidad_id !== convocatoriaFiltro) {
        return false;
      }
      if (estadoFiltro && row.estado !== estadoFiltro) {
        return false;
      }
      if (q) {
        const nombre = row.colaborador?.nombres_apellidos?.toLowerCase() ?? "";
        const agencia = getAgenciaNombre(row).toLowerCase();
        const sol = row.codigo_solicitud.toLowerCase();
        const vac = row.oportunidad?.codigo_vacante?.toLowerCase() ?? "";
        if (
          !nombre.includes(q) &&
          !agencia.includes(q) &&
          !sol.includes(q) &&
          !vac.includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [postulaciones, convocatoriaFiltro, estadoFiltro, search]);

  const handleRefresh = () => {
    startTransition(() => {
      router.refresh();
    });
  };

  const handleTogglePortal = () => {
    startTransition(async () => {
      const res = await togglePortalRecepcionAction(!portalRecepcionHabilitado);
      onFeedback(res);
      router.refresh();
    });
  };

  return (
    <div className="space-y-5">
      {/* Cabecera de pestaña */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-bold text-[#232D5C]">
            Solicitudes para revisión de D&amp;A
          </h2>
          <p className="text-xs text-[#3F3F3F]/75">
            Valida elegibilidad automática y aprueba expedientes hacia el flujo
            de evaluaciones.
          </p>
        </div>

        <button
          type="button"
          disabled={isPending}
          onClick={handleRefresh}
          className="shrink-0 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#3F3F3F] shadow-2xs transition hover:bg-slate-50 disabled:opacity-60"
        >
          {isPending ? "Actualizando..." : "Actualizar bandeja"}
        </button>
      </div>

      {/* 4 KPIs */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Solicitudes pendientes"
          value={metrics.pendientes}
          tone="amber"
        />
        <KpiCard label="Aprobadas" value={metrics.aprobadas} tone="emerald" />
        <KpiCard label="Rechazadas" value={metrics.rechazadas} tone="rose" />
        <KpiCard
          label="Postulaciones vigentes"
          value={metrics.vigentes}
          tone="blue"
        />
      </section>

      {/* Franja de control del Portal Colaborador */}
      <div
        className={`flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between ${
          portalRecepcionHabilitado
            ? "border-emerald-200 bg-emerald-50/70"
            : "border-slate-200 bg-white"
        }`}
      >
        <div className="flex items-center gap-3">
          <span
            className={`h-2.5 w-2.5 shrink-0 rounded-full ${
              portalRecepcionHabilitado ? "bg-emerald-600" : "bg-[#E81C23]/80"
            }`}
          />
          <div className="text-xs">
            <p className="font-semibold text-[#232D5C]">
              Portal Colaborador:{" "}
              {portalRecepcionHabilitado
                ? "Recepción activa"
                : "Recepción pausada"}
            </p>
            <p className="text-[#3F3F3F]/75">
              {portalRecepcionHabilitado
                ? "Los colaboradores elegibles pueden enviar nuevas solicitudes internas."
                : "El envío de nuevas solicitudes desde el Portal Colaborador está pausado temporalmente."}
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={isPending}
          onClick={handleTogglePortal}
          className={`shrink-0 rounded-lg px-3.5 py-2 text-xs font-semibold transition disabled:opacity-60 ${
            portalRecepcionHabilitado
              ? "border border-slate-300 bg-white text-[#3F3F3F] hover:bg-slate-50"
              : "bg-[#232D5C] text-white hover:bg-[#1b2349]"
          }`}
        >
          {portalRecepcionHabilitado
            ? "Pausar recepción"
            : "Habilitar recepción"}
        </button>
      </div>

      {/* Filtros + Tabla */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs">
        <div className="grid grid-cols-1 gap-3 border-b border-slate-200 p-4 sm:grid-cols-3">
          <select
            value={convocatoriaFiltro}
            onChange={(e) => setConvocatoriaFiltro(e.target.value)}
            aria-label="Filtrar por convocatoria"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#3F3F3F] outline-none focus:border-[#232D5C]"
          >
            <option value="">Todas las convocatorias</option>
            {oportunidades.map((op) => (
              <option key={op.id} value={op.id}>
                {op.codigo_vacante} · {op.titulo}
              </option>
            ))}
          </select>

          <select
            value={estadoFiltro}
            onChange={(e) =>
              onEstadoFiltroChange(e.target.value as "" | EstadoPostulacion)
            }
            aria-label="Filtrar por estado"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#3F3F3F] outline-none focus:border-[#232D5C]"
          >
            <option value="">Todos los estados</option>
            <option value="pendiente_validacion">PENDIENTE_VALIDACION</option>
            <option value="aprobada">APROBADA</option>
            <option value="rechazada">RECHAZADA</option>
          </select>

          <div className="relative">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por nombre, agencia, SOL- o VAC-..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50/50 py-2 pr-3 pl-9 text-sm text-[#3F3F3F] outline-none focus:border-[#232D5C] focus:bg-white"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3.5">Convocatoria</th>
                <th className="px-4 py-3.5">Colaborador</th>
                <th className="px-4 py-3.5">Registro</th>
                <th className="px-4 py-3.5">Estado</th>
                <th className="px-5 py-3.5 text-right">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {filtered.length === 0 ? (
                <EmptyTableRow
                  colSpan={5}
                  title="Sin solicitudes para mostrar"
                  description="No se encontraron postulaciones en public.postulaciones con los filtros actuales."
                />
              ) : (
                filtered.map((row) => {
                  const agencia = getAgenciaNombre(row);

                  return (
                    <tr
                      key={row.id}
                      className="transition-colors hover:bg-slate-50/70"
                    >
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-[#3F3F3F]">
                          {row.oportunidad?.titulo ?? "Histórico sin convocatoria"}
                        </p>
                        <p className="mt-0.5 font-mono text-xs font-semibold text-[#232D5C]">
                          {row.oportunidad?.codigo_vacante ?? "SIN-VAC"}
                        </p>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-[#232D5C]">
                            {row.colaborador?.nombres_apellidos ??
                              "Colaborador"}
                          </span>
                          <span
                            className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset ${
                              row.cumple_criterios_auto
                                ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                                : "bg-[#E81C23]/15 text-[#E81C23] ring-[#E81C23]/30"
                            }`}
                          >
                            {row.cumple_criterios_auto
                              ? "Cumple criterios"
                              : "Observado"}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {agencia} · DNI {maskDni(row.colaborador?.dni)}
                        </p>
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <p className="text-xs text-[#3F3F3F]">
                          {formatDateTimeEs(row.created_at)}
                        </p>
                        <p className="mt-0.5 font-mono text-xs font-semibold text-[#232D5C]">
                          {row.codigo_solicitud}
                        </p>
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <PostulacionStatusBadge value={row.estado} />
                      </td>

                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        {row.estado === "pendiente_validacion" ? (
                          <button
                            type="button"
                            onClick={() => onRevisarSolicitud(row)}
                            className="rounded-lg bg-[#232D5C] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#1b2349]"
                          >
                            Revisar solicitud
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onRevisarSolicitud(row)}
                            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#3F3F3F] transition hover:bg-slate-50"
                          >
                            Ver registro
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
