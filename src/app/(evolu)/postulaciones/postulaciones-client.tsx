"use client";

import { useActionState, useMemo, useState } from "react";
import { SearchIcon, XIcon } from "@/components/icons";
import {
  EmptyTableRow,
  KpiCard,
  PostulacionStatusBadge,
} from "@/components/ui/primitives";
import {
  MOTIVO_DESCARTE_LABELS,
  type EstadoPostulacion,
  type MotivoDescarte,
  type PostulacionDetalle,
} from "@/lib/supabase/database.types";
import {
  revisarPostulacionAction,
  type PostulacionActionResult,
} from "./actions";

const TABS = [
  { id: "solicitudes", label: "Solicitudes D&A" },
  { id: "expedientes", label: "Expedientes" },
  { id: "control", label: "Control de evaluaciones" },
  { id: "alertas", label: "Alertas y seguimiento" },
] as const;

type TabId = (typeof TABS)[number]["id"];

const INITIAL_ACTION: PostulacionActionResult = { ok: false };

export function PostulacionesClient({
  postulaciones,
  canReview,
}: {
  postulaciones: PostulacionDetalle[];
  canReview: boolean;
}) {
  const [activeTab, setActiveTab] = useState<TabId>("solicitudes");
  const [search, setSearch] = useState("");
  const [estadoFiltro, setEstadoFiltro] = useState<"" | EstadoPostulacion>("");
  const [selected, setSelected] = useState<PostulacionDetalle | null>(null);
  const [decisionMode, setDecisionMode] = useState<"aprobar" | "rechazar">(
    "aprobar",
  );
  const [motivoDescarte, setMotivoDescarte] = useState<MotivoDescarte | "">("");
  const [observacionDa, setObservacionDa] = useState("");
  const [feedback, setFeedback] = useState<PostulacionActionResult | null>(
    null,
  );

  const [reviewState, reviewAction, isReviewing] = useActionState(
    async (prev: PostulacionActionResult, formData: FormData) => {
      const res = await revisarPostulacionAction(prev, formData);
      if (res.ok) {
        setFeedback(res);
        setSelected(null);
      }
      return res;
    },
    INITIAL_ACTION,
  );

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
    const vigentes = pendientes + aprobadas;

    return { pendientes, aprobadas, rechazadas, vigentes };
  }, [postulaciones]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return postulaciones.filter((row) => {
      const codigo = row.codigo_solicitud.toLowerCase();
      const colab = row.colaborador?.nombres_apellidos?.toLowerCase() ?? "";
      const agencia = (
        row.agencia_snapshot ??
        row.colaborador?.agencia_sede ??
        ""
      ).toLowerCase();
      const vacante = row.oportunidad?.titulo?.toLowerCase() ?? "";
      const codVac = row.oportunidad?.codigo_vacante?.toLowerCase() ?? "";

      if (
        query &&
        !codigo.includes(query) &&
        !colab.includes(query) &&
        !agencia.includes(query) &&
        !vacante.includes(query) &&
        !codVac.includes(query)
      ) {
        return false;
      }

      if (estadoFiltro && row.estado !== estadoFiltro) {
        return false;
      }

      return true;
    });
  }, [postulaciones, search, estadoFiltro]);

  const openReviewModal = (row: PostulacionDetalle) => {
    setSelected(row);
    setDecisionMode(row.cumple_criterios_auto ? "aprobar" : "rechazar");
    setMotivoDescarte(row.motivo_descarte ?? "");
    setObservacionDa(row.observacion_da ?? "");
  };

  return (
    <div className="space-y-6">
      {/* Pestañas */}
      <div className="border-b border-slate-200">
        <nav
          aria-label="Secciones de Postulaciones"
          className="-mb-px flex gap-1 overflow-x-auto"
        >
          {TABS.map((tab) => {
            const active = tab.id === activeTab;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-medium transition ${
                  active
                    ? "border-[#232D5C] text-[#232D5C]"
                    : "border-transparent text-[#3F3F3F]/65 hover:border-slate-300 hover:text-[#3F3F3F]"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>
      </div>

      {feedback?.message || feedback?.error ? (
        <div
          role={feedback.error ? "alert" : "status"}
          className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
            feedback.error
              ? "border-[#E81C23]/50 bg-[#E81C23]/20 font-medium text-[#3F3F3F]"
              : "border-emerald-200 bg-emerald-50/80 font-medium text-emerald-900"
          }`}
        >
          <span>{feedback.error ?? feedback.message}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Cerrar aviso"
            className="rounded p-0.5 opacity-70 hover:opacity-100"
          >
            <XIcon className="h-4 w-4" />
          </button>
        </div>
      ) : null}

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

      {/* Filtros + Tabla de solicitudes */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-md">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por SOL-, colaborador, agencia o vacante..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50/50 py-2 pr-3 pl-9 text-sm text-[#3F3F3F] outline-none focus:border-[#232D5C] focus:bg-white"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={estadoFiltro}
              onChange={(e) =>
                setEstadoFiltro(e.target.value as "" | EstadoPostulacion)
              }
              aria-label="Filtrar por estado de postulación"
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#3F3F3F] outline-none focus:border-[#232D5C]"
            >
              <option value="">Estado (Todos)</option>
              <option value="pendiente_validacion">PENDIENTE_VALIDACION</option>
              <option value="aprobada">APROBADA</option>
              <option value="rechazada">RECHAZADA</option>
            </select>

            <span className="rounded-lg bg-slate-100 px-3 py-2 text-xs font-medium text-slate-600">
              Vista: {TABS.find((t) => t.id === activeTab)?.label}
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3.5">Solicitud</th>
                <th className="px-4 py-3.5">Colaborador</th>
                <th className="px-4 py-3.5">Agencia y Encargado</th>
                <th className="px-4 py-3.5">Elegibilidad auto</th>
                <th className="px-4 py-3.5">Estado</th>
                <th className="px-4 py-3.5">Motivo / Observación D&amp;A</th>
                <th className="px-4 py-3.5 text-right">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {filtered.length === 0 ? (
                <EmptyTableRow
                  colSpan={7}
                  title="Sin solicitudes registradas"
                  description="Las postulaciones de public.postulaciones aparecerán aquí con elegibilidad automática, agencia, encargado asignado y acciones de revisión."
                />
              ) : (
                filtered.map((row) => {
                  const agencia =
                    row.agencia_snapshot ??
                    row.colaborador?.agencia_sede ??
                    "Sin agencia";
                  const motivoTexto = row.motivo_descarte
                    ? MOTIVO_DESCARTE_LABELS[row.motivo_descarte]
                    : null;

                  return (
                    <tr
                      key={row.id}
                      className="transition-colors hover:bg-slate-50/70"
                    >
                      <td className="px-5 py-3.5">
                        <p className="font-mono text-xs font-semibold text-[#232D5C]">
                          {row.codigo_solicitud}
                        </p>
                        <p className="text-xs text-slate-500">
                          {row.oportunidad?.codigo_vacante ?? "—"} ·{" "}
                          {new Date(row.created_at).toLocaleDateString("es-PE")}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-[#3F3F3F]">
                          {row.colaborador?.nombres_apellidos ?? "Colaborador"}
                        </p>
                        <p className="text-xs text-slate-500">
                          {row.colaborador?.puesto_actual ?? "Sin puesto"} →{" "}
                          {row.oportunidad?.puesto_objetivo ?? "—"}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="text-xs font-medium text-[#3F3F3F]">
                          {agencia}
                        </p>
                        <p className="text-xs text-slate-500">
                          Encargado:{" "}
                          {row.encargado?.nombre_completo ?? "Por asignar"}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${
                            row.cumple_criterios_auto
                              ? "bg-emerald-50/80 text-emerald-800 ring-emerald-200"
                              : "bg-[#E81C23]/20 text-[#3F3F3F] ring-[#E81C23]/50"
                          }`}
                        >
                          {row.cumple_criterios_auto
                            ? "Cumple criterios"
                            : "No cumple"}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <PostulacionStatusBadge value={row.estado} />
                      </td>
                      <td className="max-w-xs truncate px-4 py-3.5 text-xs text-slate-600">
                        {motivoTexto
                          ? `${motivoTexto}${
                              row.observacion_da
                                ? ` · ${row.observacion_da}`
                                : ""
                            }`
                          : (row.observacion_da ?? "—")}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        {row.estado === "pendiente_validacion" && canReview ? (
                          <button
                            type="button"
                            onClick={() => openReviewModal(row)}
                            className="rounded-lg bg-[#232D5C] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#1b2349]"
                          >
                            Revisar solicitud
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openReviewModal(row)}
                            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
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

      {/* Modal de Revisión D&A / Detalle de Postulación */}
      {selected ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          onKeyDown={(e) => {
            if (e.key === "Escape") setSelected(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#E81C23]/80">
                  {selected.codigo_solicitud} ·{" "}
                  {selected.oportunidad?.codigo_vacante ?? "Convocatoria"}
                </p>
                <h2 className="mt-1 text-lg font-bold text-[#232D5C]">
                  {selected.colaborador?.nombres_apellidos ?? "Colaborador"}
                </h2>
                <p className="text-xs text-slate-500">
                  {selected.agencia_snapshot ??
                    selected.colaborador?.agencia_sede ??
                    "Sin agencia"}{" "}
                  · Encargado:{" "}
                  {selected.encargado?.nombre_completo ?? "Por asignar"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="Cerrar modal"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-[#3F3F3F]"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
              <div>
                <span className="text-slate-500">Elegibilidad automática</span>
                <p className="mt-1 font-semibold text-[#232D5C]">
                  {selected.cumple_criterios_auto
                    ? "Cumple criterios ERP/ruta"
                    : "No cumple criterios"}
                </p>
              </div>
              <div>
                <span className="text-slate-500">Estado actual</span>
                <div className="mt-1">
                  <PostulacionStatusBadge value={selected.estado} />
                </div>
              </div>
            </div>

            {selected.estado === "pendiente_validacion" && canReview ? (
              <form action={reviewAction} className="mt-5 space-y-4">
                <input
                  type="hidden"
                  name="postulacion_id"
                  value={selected.id}
                />
                <input type="hidden" name="decision" value={decisionMode} />

                {reviewState.error ? (
                  <div
                    role="alert"
                    className="rounded-lg border border-[#E81C23]/50 bg-[#E81C23]/20 px-3.5 py-2.5 text-xs font-medium text-[#3F3F3F]"
                  >
                    {reviewState.error}
                  </div>
                ) : null}

                <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => setDecisionMode("aprobar")}
                    className={`rounded-md py-2 text-xs font-semibold transition ${
                      decisionMode === "aprobar"
                        ? "bg-white text-emerald-800 shadow-2xs"
                        : "text-[#3F3F3F]/75"
                    }`}
                  >
                    Aprobar y habilitar EVAs
                  </button>
                  <button
                    type="button"
                    onClick={() => setDecisionMode("rechazar")}
                    className={`rounded-md py-2 text-xs font-semibold transition ${
                      decisionMode === "rechazar"
                        ? "bg-white text-[#232D5C] shadow-2xs"
                        : "text-[#3F3F3F]/75"
                    }`}
                  >
                    Rechazar con motivo
                  </button>
                </div>

                {decisionMode === "rechazar" ? (
                  <div>
                    <label
                      htmlFor="motivo_descarte"
                      className="block text-sm font-medium text-[#3F3F3F]"
                    >
                      Motivo de descarte estandarizado
                    </label>
                    <select
                      id="motivo_descarte"
                      name="motivo_descarte"
                      required
                      value={motivoDescarte}
                      onChange={(e) =>
                        setMotivoDescarte(e.target.value as MotivoDescarte)
                      }
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-[#3F3F3F] outline-none focus:border-[#232D5C]"
                    >
                      <option value="">Selecciona un motivo...</option>
                      {Object.entries(MOTIVO_DESCARTE_LABELS).map(
                        ([key, label]) => (
                          <option key={key} value={key}>
                            {label}
                          </option>
                        ),
                      )}
                    </select>
                  </div>
                ) : null}

                <div>
                  <label
                    htmlFor="observacion_da"
                    className="block text-sm font-medium text-[#3F3F3F]"
                  >
                    Observación de Desarrollo y Aprendizaje
                  </label>
                  <textarea
                    id="observacion_da"
                    name="observacion_da"
                    rows={3}
                    value={observacionDa}
                    onChange={(e) => setObservacionDa(e.target.value)}
                    placeholder="Comentarios de validación o sustento..."
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white p-3 text-sm text-[#3F3F3F] outline-none focus:border-[#232D5C]"
                  />
                </div>

                <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-4">
                  <button
                    type="button"
                    onClick={() => setSelected(null)}
                    className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-[#3F3F3F] hover:bg-slate-50"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={isReviewing}
                    className="rounded-lg bg-[#232D5C] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1b2349] disabled:opacity-60"
                  >
                    {isReviewing
                      ? "Guardando..."
                      : decisionMode === "aprobar"
                        ? "Confirmar aprobación"
                        : "Confirmar rechazo"}
                  </button>
                </div>
              </form>
            ) : (
              <div className="mt-5 space-y-3 text-sm">
                {selected.motivo_descarte ? (
                  <p className="text-xs text-[#3F3F3F]">
                    <strong>Motivo de descarte:</strong>{" "}
                    {MOTIVO_DESCARTE_LABELS[selected.motivo_descarte]}
                  </p>
                ) : null}
                {selected.observacion_da ? (
                  <p className="text-xs text-[#3F3F3F]">
                    <strong>Observación D&amp;A:</strong>{" "}
                    {selected.observacion_da}
                  </p>
                ) : null}
                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    onClick={() => setSelected(null)}
                    className="rounded-lg bg-[#232D5C] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1b2349]"
                  >
                    Cerrar
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
