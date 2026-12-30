"use client";

import dynamic from "next/dynamic";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { XIcon } from "@/components/icons";
import { PageHeader } from "@/components/ui/primitives";
import {
  ESTADO_EXPEDIENTE_LABELS,
  ETAPA_POSTULACION_LABELS,
  type EstadoExpediente,
  type EstadoPostulacion,
  type EtapaPostulacion,
  type PostulacionDetalle,
  type PostulacionesWorkspaceData,
  type RolUsuario,
} from "@/lib/supabase/database.types";
import {
  actualizarFechaLimiteAsignacionAction,
  gestionarExpedienteAction,
  type PostulacionActionResult,
} from "@/app/(evolu)/postulaciones/actions";
import { TabAlertasSeguimiento } from "./TabAlertasSeguimiento";
import { TabControlEvaluaciones } from "./TabControlEvaluaciones";
import { TabExpedientes } from "./TabExpedientes";
import { TabSolicitudesDA } from "./TabSolicitudesDA";
import { getPuestoObjetivo } from "./helpers";

const ModalRevisarSolicitud = dynamic(
  () => import("./ModalRevisarSolicitud").then((m) => m.ModalRevisarSolicitud),
  { ssr: false },
);

type TabId = "solicitudes" | "expedientes" | "control" | "alertas";

export function PostulacionesShell({
  data,
  rol,
  referenceNowMs,
  initialConvocatoriaCodigo = "",
}: {
  data: PostulacionesWorkspaceData;
  rol: RolUsuario;
  referenceNowMs: number;
  initialConvocatoriaCodigo?: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const initialConvocatoriaId = initialConvocatoriaCodigo
    ? (data.oportunidades.find(
        (op) =>
          op.codigo_vacante.trim().toUpperCase() ===
          initialConvocatoriaCodigo.trim().toUpperCase(),
      )?.id ?? "")
    : "";

  const [activeTab, setActiveTab] = useState<TabId>("solicitudes");
  const [estadoSolicitudesFiltro, setEstadoSolicitudesFiltro] = useState<
    "" | EstadoPostulacion
  >("");
  const [controlSoloPendientes, setControlSoloPendientes] = useState(false);

  const [solicitudModal, setSolicitudModal] =
    useState<PostulacionDetalle | null>(null);
  const [expedienteModal, setExpedienteModal] =
    useState<PostulacionDetalle | null>(null);

  const [etapaEdit, setEtapaEdit] = useState<EtapaPostulacion>("evaluaciones");
  const [estadoExpEdit, setEstadoExpEdit] =
    useState<EstadoExpediente>("activa");
  const [prioridadEdit, setPrioridadEdit] = useState("");
  const [obsExpEdit, setObsExpEdit] = useState("");
  const [asignarFaltantes, setAsignarFaltantes] = useState(false);
  const [plazosEdit, setPlazosEdit] = useState<Record<string, string>>({});

  const [feedback, setFeedback] = useState<PostulacionActionResult | null>(
    null,
  );

  const canReview = rol === "admin" || rol === "desarrollador";

  const pendientesCount = data.postulaciones.filter(
    (p) => p.estado === "pendiente_validacion",
  ).length;

  const openExpedienteManager = (row: PostulacionDetalle) => {
    setExpedienteModal(row);
    setEtapaEdit(row.etapa_actual);
    setEstadoExpEdit((row.estado_expediente ?? "activa") as EstadoExpediente);
    setPrioridadEdit(row.prioridad ?? "");
    setObsExpEdit(row.observacion_da ?? "");
    setAsignarFaltantes(false);
    const nextPlazos: Record<string, string> = {};
    for (const a of data.asignaciones) {
      if (a.postulacion_id === row.id && a.fecha_limite) {
        nextPlazos[a.id] = a.fecha_limite.slice(0, 10);
      }
    }
    setPlazosEdit(nextPlazos);
  };

  const handleGuardarPlazo = (asignacionId: string) => {
    const fecha = plazosEdit[asignacionId] ?? "";
    startTransition(async () => {
      const res = await actualizarFechaLimiteAsignacionAction({
        asignacionId,
        fechaLimite: fecha,
      });
      setFeedback(res);
      if (res.ok) router.refresh();
    });
  };

  const handleSaveExpediente = (e: React.FormEvent) => {
    e.preventDefault();
    if (!expedienteModal) return;
    startTransition(async () => {
      const res = await gestionarExpedienteAction({
        id: expedienteModal.id,
        etapaActual: etapaEdit,
        estadoExpediente: estadoExpEdit,
        prioridad: prioridadEdit,
        observacionDa: obsExpEdit,
        asignarFaltantes,
      });
      setFeedback(res);
      if (res.ok) {
        setExpedienteModal(null);
        router.refresh();
      }
    });
  };

  const tabs: { id: TabId; label: string; countBadge?: number }[] = [
    { id: "solicitudes", label: "Solicitudes D&A", countBadge: pendientesCount },
    { id: "expedientes", label: "Expedientes" },
    { id: "control", label: "Control de evaluaciones" },
    { id: "alertas", label: "Alertas y seguimiento" },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="MOVILIDAD INTERNA"
        title="Postulaciones"
        description="Revisa solicitudes del Portal Colaborador, gestiona expedientes y supervisa las alertas de selección."
      />

      {/* Barra de 4 pestañas horizontales */}
      <nav
        aria-label="Pestañas de Postulaciones"
        className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white p-1.5 shadow-2xs"
      >
        {tabs.map((tab) => {
          const active = tab.id === activeTab;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition sm:text-sm ${
                active
                  ? "border-[#232D5C] bg-[#232D5C] text-white shadow-2xs"
                  : "border-transparent bg-transparent text-[#3F3F3F]/80 hover:border-slate-200 hover:bg-slate-50 hover:text-[#232D5C]"
              }`}
            >
              <span>{tab.label}</span>
              {typeof tab.countBadge === "number" ? (
                <span
                  className={`inline-flex min-w-[1.35rem] items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-bold ${
                    active
                      ? "bg-[#E81C23] text-white"
                      : "bg-[#E81C23]/15 text-[#E81C23]"
                  }`}
                >
                  {tab.countBadge}
                </span>
              ) : null}
            </button>
          );
        })}
      </nav>

      {/* Notificaciones de acciones */}
      {feedback?.message || feedback?.error ? (
        <div
          role={feedback.error ? "alert" : "status"}
          className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-medium ${
            feedback.error
              ? "border-[#E81C23]/50 bg-[#E81C23]/15 text-[#3F3F3F]"
              : "border-emerald-200 bg-emerald-50/80 text-emerald-900"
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

      {/* Contenido de pestaña activa */}
      {activeTab === "solicitudes" ? (
        <TabSolicitudesDA
          postulaciones={data.postulaciones}
          oportunidades={data.oportunidades}
          portalRecepcionHabilitado={data.portalRecepcionHabilitado}
          initialConvocatoriaId={initialConvocatoriaId}
          estadoFiltro={estadoSolicitudesFiltro}
          onEstadoFiltroChange={setEstadoSolicitudesFiltro}
          onRevisarSolicitud={(row) => setSolicitudModal(row)}
          onFeedback={setFeedback}
        />
      ) : null}

      {activeTab === "expedientes" ? (
        <TabExpedientes
          postulaciones={data.postulaciones}
          oportunidades={data.oportunidades}
          rol={rol}
          onIrControlPendientes={() => {
            setControlSoloPendientes(true);
            setActiveTab("control");
          }}
          onGestionarExpediente={openExpedienteManager}
          onFeedback={setFeedback}
        />
      ) : null}

      {activeTab === "control" ? (
        <TabControlEvaluaciones
          postulaciones={data.postulaciones}
          oportunidades={data.oportunidades}
          instrumentos={data.instrumentos}
          puestoConfigs={data.puestoConfigs}
          asignaciones={data.asignaciones}
          resultadosTalento={data.resultadosTalento}
          soloPendientesInicial={controlSoloPendientes}
          onOpenFichaDA={(row) => setSolicitudModal(row)}
          onOpenExpediente={openExpedienteManager}
          onIrSolicitudesPendientes={() => {
            setEstadoSolicitudesFiltro("pendiente_validacion");
            setActiveTab("solicitudes");
          }}
        />
      ) : null}

      {activeTab === "alertas" ? (
        <TabAlertasSeguimiento
          postulaciones={data.postulaciones}
          instrumentos={data.instrumentos}
          puestoConfigs={data.puestoConfigs}
          plazosYAlertas={data.plazosYAlertas}
          asignaciones={data.asignaciones}
          referenceNowMs={referenceNowMs}
          onAbrirFichaDA={(row) => setSolicitudModal(row)}
          onGestionarExpediente={openExpedienteManager}
        />
      ) : null}

      {/* Modal Revisión D&A / Ficha */}
      {solicitudModal ? (
        <ModalRevisarSolicitud
          solicitud={solicitudModal}
          todasPostulaciones={data.postulaciones}
          motivosDescarte={data.motivosDescarte}
          diasPlazoDefault={data.plazosYAlertas.dias_respuesta_default}
          canReview={canReview}
          onClose={() => setSolicitudModal(null)}
          onCompleted={(res) => {
            setFeedback(res);
            setSolicitudModal(null);
            router.refresh();
          }}
        />
      ) : null}

      {/* Modal Gestionar Expediente */}
      {expedienteModal ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4"
          onKeyDown={(e) => {
            if (e.key === "Escape") setExpedienteModal(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <p className="font-mono text-xs font-semibold text-[#E81C23]">
                  {expedienteModal.codigo_expediente ??
                    expedienteModal.codigo_solicitud}
                </p>
                <h3 className="mt-1 text-lg font-bold text-[#232D5C]">
                  {expedienteModal.colaborador?.nombres_apellidos ??
                    "Expediente"}
                </h3>
                <p className="text-xs text-slate-500">
                  Objetivo: {getPuestoObjetivo(expedienteModal)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setExpedienteModal(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveExpediente} className="mt-4 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#3F3F3F]">
                    Etapa actual
                  </label>
                  <select
                    value={etapaEdit}
                    onChange={(e) =>
                      setEtapaEdit(e.target.value as EtapaPostulacion)
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                  >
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
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#3F3F3F]">
                    Estado expediente
                  </label>
                  <select
                    value={estadoExpEdit}
                    onChange={(e) =>
                      setEstadoExpEdit(e.target.value as EstadoExpediente)
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                  >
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
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#3F3F3F]">
                  Prioridad operativa
                </label>
                <select
                  value={prioridadEdit}
                  onChange={(e) => setPrioridadEdit(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                >
                  <option value="">Normal (automática)</option>
                  <option value="Atención">Atención</option>
                  <option value="Vencida">Vencida</option>
                  <option value="Histórico sin convocatoria">
                    Histórico sin convocatoria
                  </option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#3F3F3F]">
                  Observación D&amp;A
                </label>
                <textarea
                  rows={2}
                  value={obsExpEdit}
                  onChange={(e) => setObsExpEdit(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-xs text-[#3F3F3F]">
                <input
                  type="checkbox"
                  checked={asignarFaltantes}
                  onChange={(e) => setAsignarFaltantes(e.target.checked)}
                  className="accent-[#232D5C]"
                />
                Asignar evaluaciones faltantes según la matriz activa del puesto
                destino
              </label>

              {/* Control editable de plazos por evaluación */}
              {(() => {
                const asigs = data.asignaciones.filter(
                  (a) => a.postulacion_id === expedienteModal.id,
                );
                if (asigs.length === 0) return null;
                const instMap = new Map(
                  data.instrumentos.map((i) => [i.id, i]),
                );
                return (
                  <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                    <p className="text-xs font-semibold text-[#232D5C]">
                      Plazos por evaluación ({asigs.length})
                    </p>
                    <div className="space-y-2">
                      {asigs.map((a) => {
                        const inst = instMap.get(a.instrumento_id);
                        return (
                          <div
                            key={a.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                          >
                            <div className="min-w-0 flex-1">
                              <span className="font-mono font-semibold text-[#232D5C]">
                                {inst?.codigo ?? "EVA"}
                              </span>{" "}
                              <span className="text-[#3F3F3F]">
                                {inst?.nombre ?? "Evaluación"}
                              </span>
                              <span className="ml-2 text-[11px] uppercase text-slate-500">
                                ({a.estado})
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <input
                                type="date"
                                value={plazosEdit[a.id] ?? ""}
                                onChange={(e) =>
                                  setPlazosEdit((prev) => ({
                                    ...prev,
                                    [a.id]: e.target.value,
                                  }))
                                }
                                className="rounded border border-slate-300 px-2 py-1 text-[11px]"
                              />
                              <button
                                type="button"
                                disabled={isPending || !plazosEdit[a.id]}
                                onClick={() => handleGuardarPlazo(a.id)}
                                className="rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#232D5C] hover:bg-slate-50 disabled:opacity-50"
                              >
                                Guardar plazo
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setExpedienteModal(null)}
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
