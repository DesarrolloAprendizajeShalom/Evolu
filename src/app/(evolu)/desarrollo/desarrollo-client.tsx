"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowRightIcon, PlusIcon, XIcon } from "@/components/icons";
import { EmptyTableRow, KpiCard } from "@/components/ui/primitives";
import type {
  CategoriaPdi702010,
  CompetenciaMaestra,
  DecisionFinalPdi,
  EstadoAlertaPdi,
  EstadoPdi,
  EstadoPdiAccion,
  PdiAccion,
  PlanDesarrolloAccionItem,
  ResultadoTalentoConColaborador,
  RolUsuario,
} from "@/lib/supabase/database.types";
import type { PlanDesarrolloDetalle } from "@/lib/supabase/queries";
import {
  actualizarPdiAction,
  agregarSeguimientoPdiAction,
  cambiarEstadoPdiAccionAction,
  crearPdiAccionAction,
  crearPdiAction,
  editarPdiAccionAction,
  eliminarPdiAccionAction,
  type DesarrolloActionResult,
} from "./actions";

const TABS = [
  { id: "dashboard", label: "Dashboard" },
  { id: "planes", label: "Planes de Desarrollo" },
  { id: "acciones", label: "Acciones (pdi_acciones)" },
  { id: "seguimientos", label: "Seguimientos" },
  { id: "reevaluaciones", label: "Reevaluaciones" },
  { id: "control", label: "Control de PDI" },
] as const;

type TabId = (typeof TABS)[number]["id"];

const FLOW_STEPS = [
  { step: "01", title: "Diagnóstico", subtitle: "Brechas EVA y Readiness" },
  { step: "02", title: "PDI", subtitle: "Acciones 70 / 20 / 10" },
  { step: "03", title: "Seguimiento", subtitle: "Hitos y evidencias" },
  { step: "04", title: "Reevaluación", subtitle: "Decisión / Sucesión" },
];

const ESTADO_PDI_META: Record<EstadoPdi, { label: string; className: string }> =
  {
    pendiente: {
      label: "Pendiente",
      className: "bg-slate-100 text-slate-700 ring-slate-200",
    },
    activo: {
      label: "Activo",
      className: "bg-[#232D5C]/10 text-[#232D5C] ring-[#232D5C]/25",
    },
    en_riesgo: {
      label: "En riesgo",
      className: "bg-[#E81C23]/20 text-[#3F3F3F] ring-[#E81C23]/50",
    },
    cerrado: {
      label: "Cerrado",
      className: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    },
  };

const DECISION_LABELS: Record<DecisionFinalPdi, string> = {
  en_proceso: "En proceso",
  promovido: "Promovido",
  banco_sucesion: "Banco de sucesión",
  no_promovido: "No promovido",
  cerrado: "Cerrado",
};

function makeEmptyAccion(): PlanDesarrolloAccionItem {
  return {
    id: crypto.randomUUID().slice(0, 8),
    titulo: "",
    responsable: "",
    fecha_meta: "",
    completada: false,
  };
}

function AccionesEditor({
  title,
  hint,
  items,
  onChange,
}: {
  title: string;
  hint: string;
  items: PlanDesarrolloAccionItem[];
  onChange: (next: PlanDesarrolloAccionItem[]) => void;
}) {
  return (
    <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h4 className="text-xs font-bold text-[#232D5C]">{title}</h4>
          <p className="text-[11px] text-slate-500">{hint}</p>
        </div>
        <button
          type="button"
          onClick={() => onChange([...items, makeEmptyAccion()])}
          className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-[#232D5C]"
        >
          <PlusIcon className="h-3 w-3" /> Acción
        </button>
      </div>
      {items.length === 0 ? (
        <p className="text-[11px] text-slate-400">Sin acciones registradas.</p>
      ) : (
        <div className="space-y-1.5">
          {items.map((item, idx) => (
            <div
              key={item.id}
              className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white p-2"
            >
              <input
                type="checkbox"
                checked={item.completada}
                onChange={(e) =>
                  onChange(
                    items.map((it, i) =>
                      i === idx ? { ...it, completada: e.target.checked } : it,
                    ),
                  )
                }
                className="accent-[#232D5C]"
              />
              <input
                type="text"
                value={item.titulo}
                onChange={(e) =>
                  onChange(
                    items.map((it, i) =>
                      i === idx ? { ...it, titulo: e.target.value } : it,
                    ),
                  )
                }
                placeholder="Descripción de la acción..."
                className="min-w-[180px] flex-1 rounded border border-slate-200 px-2 py-1 text-xs"
              />
              <input
                type="date"
                value={item.fecha_meta ?? ""}
                onChange={(e) =>
                  onChange(
                    items.map((it, i) =>
                      i === idx ? { ...it, fecha_meta: e.target.value } : it,
                    ),
                  )
                }
                className="rounded border border-slate-200 px-2 py-1 text-[11px]"
              />
              <button
                type="button"
                onClick={() => onChange(items.filter((_, i) => i !== idx))}
                className="text-slate-400 hover:text-[#E81C23]"
              >
                <XIcon className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function DesarrolloClient({
  planes,
  candidatosBrecha,
  competencias,
  staffUsuarios,
  rol,
}: {
  planes: PlanDesarrolloDetalle[];
  candidatosBrecha: ResultadoTalentoConColaborador[];
  competencias: CompetenciaMaestra[];
  staffUsuarios: Array<{ id: string; nombre_completo: string; email: string }>;
  rol: RolUsuario;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const canWrite = rol === "admin" || rol === "desarrollador";
  const isAdmin = rol === "admin";

  const [activeTab, setActiveTab] = useState<TabId>("dashboard");
  const [feedback, setFeedback] = useState<DesarrolloActionResult | null>(null);

  // Estado CRUD estructurado pdi_acciones
  const [accEditId, setAccEditId] = useState<string | null>(null);
  const [accPlanId, setAccPlanId] = useState("");
  const [accCompId, setAccCompId] = useState("");
  const [accBrecha, setAccBrecha] = useState("");
  const [accCat, setAccCat] = useState<CategoriaPdi702010>("70");
  const [accObj, setAccObj] = useState("");
  const [accConcreta, setAccConcreta] = useState("");
  const [accMentor, setAccMentor] = useState("");
  const [accRespId, setAccRespId] = useState("");
  const [accInicio, setAccInicio] = useState("");
  const [accObjetivo, setAccObjetivo] = useState("");
  const [accIndicador, setAccIndicador] = useState("");
  const [accEvidencia, setAccEvidencia] = useState("");
  const [accEstado, setAccEstado] = useState<EstadoPdiAccion>("pendiente");
  const [accReeval, setAccReeval] = useState(true);

  const [createOpen, setCreateOpen] = useState(false);
  const [newDni, setNewDni] = useState("");
  const [newResultadoId, setNewResultadoId] = useState("");
  const [newBrecha, setNewBrecha] = useState("");
  const [newFechaIni, setNewFechaIni] = useState("");
  const [newFechaFin, setNewFechaFin] = useState("");
  const [newReevalFecha, setNewReevalFecha] = useState("");
  const [newA70, setNewA70] = useState<PlanDesarrolloAccionItem[]>([
    makeEmptyAccion(),
  ]);
  const [newA20, setNewA20] = useState<PlanDesarrolloAccionItem[]>([]);
  const [newA10, setNewA10] = useState<PlanDesarrolloAccionItem[]>([]);

  // Modal Gestionar PDI
  const [editing, setEditing] = useState<PlanDesarrolloDetalle | null>(null);
  const [editEstado, setEditEstado] = useState<EstadoPdi>("activo");
  const [editBrecha, setEditBrecha] = useState("");
  const [editA70, setEditA70] = useState<PlanDesarrolloAccionItem[]>([]);
  const [editA20, setEditA20] = useState<PlanDesarrolloAccionItem[]>([]);
  const [editA10, setEditA10] = useState<PlanDesarrolloAccionItem[]>([]);
  const [editReeval, setEditReeval] = useState("");
  const [editDecision, setEditDecision] = useState<DecisionFinalPdi | "">(
    "en_proceso",
  );
  const [editObs, setEditObs] = useState("");

  // Nuevo seguimiento
  const [segFecha, setSegFecha] = useState("");
  const [segAvance, setSegAvance] = useState("0");
  const [segNotas, setSegNotas] = useState("");
  const [segAlerta, setSegAlerta] = useState<EstadoAlertaPdi>("en_ruta");

  const openManage = (plan: PlanDesarrolloDetalle) => {
    setEditing(plan);
    setEditEstado(plan.estado);
    setEditBrecha(plan.brecha_objetivo ?? "");
    setEditA70(plan.acciones_70 ?? []);
    setEditA20(plan.acciones_20 ?? []);
    setEditA10(plan.acciones_10 ?? []);
    setEditReeval(plan.reevaluacion_fecha ?? "");
    setEditDecision(plan.decision_final ?? "en_proceso");
    setEditObs(plan.observaciones ?? "");
    setSegAvance(String(Math.round(Number(plan.avance_pct ?? 0))));
    setSegNotas("");
  };

  const metrics = useMemo(() => {
    const total = planes.length;
    const activos = planes.filter((p) => p.estado === "activo").length;
    const pendientes = planes.filter((p) => p.estado === "pendiente").length;
    const enRiesgo = planes.filter((p) => p.estado === "en_riesgo").length;
    const cerrados = planes.filter((p) => p.estado === "cerrado").length;
    const avanceGlobal =
      total > 0
        ? Math.round(
            planes.reduce((acc, p) => acc + Number(p.avance_pct ?? 0), 0) /
              total,
          )
        : 0;
    return { total, activos, pendientes, enRiesgo, cerrados, avanceGlobal };
  }, [planes]);

  const rowsForTab = useMemo(() => {
    if (activeTab === "reevaluaciones") {
      return planes.filter((p) => Boolean(p.reevaluacion_fecha));
    }
    if (activeTab === "control") {
      return planes.filter((p) => p.estado !== "cerrado");
    }
    return planes;
  }, [planes, activeTab]);

  const allSeguimientos = useMemo(() => {
    const items: Array<{
      id: string;
      plan: PlanDesarrolloDetalle;
      fecha: string;
      avance: number;
      notas: string;
      alerta: EstadoAlertaPdi;
    }> = [];
    for (const p of planes) {
      for (const s of p.seguimientos) {
        items.push({
          id: s.id,
          plan: p,
          fecha: s.fecha,
          avance: Number(s.avance_pct),
          notas: s.notas,
          alerta: s.estado_alerta,
        });
      }
    }
    return items.sort((a, b) => b.fecha.localeCompare(a.fecha));
  }, [planes]);

  const allAccionesEstructuradas = useMemo(() => {
    const items: Array<{ accion: PdiAccion; plan: PlanDesarrolloDetalle }> = [];
    for (const p of planes) {
      for (const a of p.acciones_estructuradas) {
        items.push({ accion: a, plan: p });
      }
    }
    return items;
  }, [planes]);

  const compById = useMemo(
    () => new Map(competencias.map((c) => [c.id, c])),
    [competencias],
  );

  const resetAccionForm = () => {
    setAccEditId(null);
    setAccPlanId("");
    setAccCompId("");
    setAccBrecha("");
    setAccCat("70");
    setAccObj("");
    setAccConcreta("");
    setAccMentor("");
    setAccRespId("");
    setAccInicio("");
    setAccObjetivo("");
    setAccIndicador("");
    setAccEvidencia("");
    setAccEstado("pendiente");
    setAccReeval(true);
  };

  const loadAccionToEdit = (a: PdiAccion) => {
    setAccEditId(a.id);
    setAccPlanId(a.plan_id);
    setAccCompId(a.competencia_id ?? "");
    setAccBrecha(a.brecha_detectada);
    setAccCat(a.categoria_70_20_10);
    setAccObj(a.objetivo_desarrollo);
    setAccConcreta(a.accion_concreta);
    setAccMentor(a.responsable_mentor);
    setAccRespId(a.responsable_id ?? "");
    setAccInicio(a.fecha_inicio);
    setAccObjetivo(a.fecha_objetivo);
    setAccIndicador(a.indicador_cumplimiento);
    setAccEvidencia(a.evidencia_avance ?? "");
    setAccEstado(a.estado_accion);
    setAccReeval(a.requiere_reevaluacion);
    setActiveTab("acciones");
  };

  const handleGuardarAccionEstructurada = (e: React.FormEvent) => {
    e.preventDefault();
    if (!accInicio || !accObjetivo || accObjetivo < accInicio) {
      setFeedback({
        ok: false,
        error: "Verifica las fechas: fecha objetivo debe ser igual o posterior a fecha de inicio.",
      });
      return;
    }
    startTransition(async () => {
      const res = accEditId
        ? await editarPdiAccionAction({
            id: accEditId,
            competenciaId: accCompId || null,
            brechaDetectada: accBrecha,
            categoria702010: accCat,
            objetivoDesarrollo: accObj,
            accionConcreta: accConcreta,
            responsableMentor: accMentor,
            responsableId: accRespId || null,
            fechaInicio: accInicio,
            fechaObjetivo: accObjetivo,
            indicadorCumplimiento: accIndicador,
            evidenciaAvance: accEvidencia || null,
            estadoAccion: accEstado,
            requiereReevaluacion: accReeval,
          })
        : await crearPdiAccionAction({
            planId: accPlanId,
            competenciaId: accCompId || null,
            brechaDetectada: accBrecha,
            categoria702010: accCat,
            objetivoDesarrollo: accObj,
            accionConcreta: accConcreta,
            responsableMentor: accMentor,
            responsableId: accRespId || null,
            fechaInicio: accInicio,
            fechaObjetivo: accObjetivo,
            indicadorCumplimiento: accIndicador,
            evidenciaAvance: accEvidencia || null,
            requiereReevaluacion: accReeval,
          });
      setFeedback(res);
      if (res.ok) {
        resetAccionForm();
        router.refresh();
      }
    });
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const selectedCand = candidatosBrecha.find(
        (c) => c.id === newResultadoId,
      );
      const res = await crearPdiAction({
        dni: selectedCand ? undefined : newDni,
        colaboradorId: selectedCand?.colaborador_id,
        postulacionId: selectedCand?.postulacion_id ?? null,
        resultadoTalentoId: selectedCand?.id ?? null,
        brechaObjetivo: newBrecha,
        fechaInicio: newFechaIni,
        fechaFin: newFechaFin,
        reevaluacionFecha: newReevalFecha,
        acciones70: newA70,
        acciones20: newA20,
        acciones10: newA10,
      });
      setFeedback(res);
      if (res.ok) {
        setCreateOpen(false);
        setNewDni("");
        setNewResultadoId("");
        setNewBrecha("");
        setNewA70([makeEmptyAccion()]);
        setNewA20([]);
        setNewA10([]);
        router.refresh();
      }
    });
  };

  const handleUpdate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    startTransition(async () => {
      const res = await actualizarPdiAction({
        id: editing.id,
        estado: editEstado,
        avancePctManual: Number(editing.avance_pct),
        brechaObjetivo: editBrecha,
        acciones70: editA70,
        acciones20: editA20,
        acciones10: editA10,
        reevaluacionFecha: editReeval,
        decisionFinal: editDecision,
        observaciones: editObs,
      });
      setFeedback(res);
      if (res.ok) {
        setEditing(null);
        router.refresh();
      }
    });
  };

  const handleAddSeguimiento = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    startTransition(async () => {
      const res = await agregarSeguimientoPdiAction({
        planId: editing.id,
        fecha: segFecha,
        avancePct: Number(segAvance || 0),
        notas: segNotas,
        estadoAlerta: segAlerta,
      });
      setFeedback(res);
      if (res.ok) {
        setSegNotas("");
        router.refresh();
      }
    });
  };

  return (
    <div className="space-y-6">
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
            className="rounded p-0.5 opacity-70 hover:opacity-100"
          >
            <XIcon className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      {/* Pestañas + Botón + Nuevo PDI */}
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-2 sm:flex-row sm:items-center sm:justify-between">
        <nav
          aria-label="Secciones de Desarrollo"
          className="-mb-2 flex gap-1 overflow-x-auto"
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

        {canWrite ? (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#232D5C] px-4 py-2 text-sm font-semibold text-white shadow-2xs transition hover:bg-[#1b2349]"
          >
            <PlusIcon className="h-4 w-4" />
            Nuevo PDI
          </button>
        ) : null}
      </div>

      {activeTab === "acciones" ? (
        <section className="space-y-4">
          {canWrite ? (
            <form
              onSubmit={handleGuardarAccionEstructurada}
              className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-2xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[#232D5C]">
                  {accEditId
                    ? "Editar acción estructurada (pdi_acciones)"
                    : "Nueva acción estructurada (pdi_acciones)"}
                </h3>
                {accEditId ? (
                  <button
                    type="button"
                    onClick={resetAccionForm}
                    className="text-xs font-medium text-[#3F3F3F]/75 hover:underline"
                  >
                    Cancelar edición
                  </button>
                ) : null}
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                <select
                  required={!accEditId}
                  disabled={Boolean(accEditId)}
                  value={accPlanId}
                  onChange={(e) => setAccPlanId(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs disabled:bg-slate-100"
                >
                  <option value="">Plan PDI contenedor *...</option>
                  {planes.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.colaborador?.nombres_apellidos ?? "Colaborador"} — {p.brecha_objetivo ?? p.estado}
                    </option>
                  ))}
                </select>
                <select
                  value={accCompId}
                  onChange={(e) => setAccCompId(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs"
                >
                  <option value="">Competencia maestra (opcional)</option>
                  {competencias.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.codigo} · {c.nombre}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  value={accBrecha}
                  onChange={(e) => setAccBrecha(e.target.value)}
                  placeholder="Brecha detectada *"
                  className="rounded-lg border border-slate-200 px-2.5 py-2 text-xs"
                />
                <select
                  value={accCat}
                  onChange={(e) => setAccCat(e.target.value as CategoriaPdi702010)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs"
                >
                  <option value="70">70% Experiencia</option>
                  <option value="20">20% Mentoring</option>
                  <option value="10">10% Formación</option>
                </select>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                <input
                  type="text"
                  required
                  value={accObj}
                  onChange={(e) => setAccObj(e.target.value)}
                  placeholder="Objetivo de desarrollo *"
                  className="rounded-lg border border-slate-200 px-2.5 py-2 text-xs"
                />
                <input
                  type="text"
                  required
                  value={accConcreta}
                  onChange={(e) => setAccConcreta(e.target.value)}
                  placeholder="Acción concreta *"
                  className="rounded-lg border border-slate-200 px-2.5 py-2 text-xs"
                />
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                <input
                  type="text"
                  required
                  value={accMentor}
                  onChange={(e) => setAccMentor(e.target.value)}
                  placeholder="Responsable / mentor *"
                  className="rounded-lg border border-slate-200 px-2.5 py-2 text-xs"
                />
                <select
                  value={accRespId}
                  onChange={(e) => setAccRespId(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs"
                >
                  <option value="">Usuario responsable (opcional)</option>
                  {staffUsuarios.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.nombre_completo || u.email}
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  required
                  value={accInicio}
                  onChange={(e) => setAccInicio(e.target.value)}
                  className="rounded-lg border border-slate-200 px-2.5 py-2 text-xs"
                  aria-label="Fecha inicio acción PDI"
                />
                <input
                  type="date"
                  required
                  value={accObjetivo}
                  onChange={(e) => setAccObjetivo(e.target.value)}
                  className="rounded-lg border border-slate-200 px-2.5 py-2 text-xs"
                  aria-label="Fecha objetivo acción PDI"
                />
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                <input
                  type="text"
                  required
                  value={accIndicador}
                  onChange={(e) => setAccIndicador(e.target.value)}
                  placeholder="Indicador de cumplimiento *"
                  className="rounded-lg border border-slate-200 px-2.5 py-2 text-xs"
                />
                <input
                  type="text"
                  value={accEvidencia}
                  onChange={(e) => setAccEvidencia(e.target.value)}
                  placeholder="Evidencia de avance (opcional)"
                  className="rounded-lg border border-slate-200 px-2.5 py-2 text-xs"
                />
                {accEditId ? (
                  <select
                    value={accEstado}
                    onChange={(e) => setAccEstado(e.target.value as EstadoPdiAccion)}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs"
                  >
                    <option value="pendiente">Pendiente</option>
                    <option value="en_curso">En curso</option>
                    <option value="completada">Completada</option>
                    <option value="en_riesgo">En riesgo</option>
                    <option value="cancelada">Cancelada</option>
                  </select>
                ) : (
                  <div />
                )}
                <label className="flex items-center gap-2 text-xs text-[#3F3F3F]">
                  <input
                    type="checkbox"
                    checked={accReeval}
                    onChange={(e) => setAccReeval(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-[#232D5C]"
                  />
                  Requiere reevaluación
                </label>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={isPending}
                  className="rounded-lg bg-[#232D5C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1b2349] disabled:opacity-60"
                >
                  {isPending
                    ? "Guardando..."
                    : accEditId
                      ? "Actualizar acción"
                      : "Crear acción PDI"}
                </button>
              </div>
            </form>
          ) : null}

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-2xs">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Colaborador / Brecha</th>
                  <th className="px-3 py-3">70/20/10 · Acción</th>
                  <th className="px-3 py-3">Mentor / Fechas</th>
                  <th className="px-3 py-3">Indicador / Evidencia</th>
                  <th className="px-3 py-3">Estado</th>
                  {canWrite ? <th className="px-4 py-3 text-right">Acciones</th> : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {allAccionesEstructuradas.length === 0 ? (
                  <EmptyTableRow
                    colSpan={canWrite ? 6 : 5}
                    title="Sin acciones estructuradas en pdi_acciones"
                    description="Crea acciones desde este formulario o directamente desde una brecha en la Ficha de Talento."
                  />
                ) : (
                  allAccionesEstructuradas.map(({ accion, plan }) => {
                    const comp = accion.competencia_id
                      ? compById.get(accion.competencia_id)
                      : null;
                    return (
                      <tr key={accion.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-[#232D5C]">
                            {plan.colaborador?.nombres_apellidos ?? "Colaborador"}
                          </p>
                          <p className="text-[11px] text-[#3F3F3F]/75">
                            {comp ? `${comp.codigo} · ` : ""}
                            {accion.brecha_detectada}
                          </p>
                        </td>
                        <td className="px-3 py-3">
                          <span className="rounded bg-[#232D5C]/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#232D5C]">
                            {accion.categoria_70_20_10}%
                          </span>{" "}
                          <span className="font-medium text-[#3F3F3F]">
                            {accion.accion_concreta}
                          </span>
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            {accion.objetivo_desarrollo}
                          </p>
                        </td>
                        <td className="px-3 py-3 text-[11px] text-[#3F3F3F]/80">
                          <p className="font-medium">{accion.responsable_mentor}</p>
                          <p>
                            {accion.fecha_inicio} → {accion.fecha_objetivo}
                          </p>
                        </td>
                        <td className="px-3 py-3 text-[11px]">
                          <p>{accion.indicador_cumplimiento}</p>
                          {accion.evidencia_avance ? (
                            <p className="mt-0.5 text-emerald-800">
                              Evidencia: {accion.evidencia_avance}
                            </p>
                          ) : null}
                        </td>
                        <td className="px-3 py-3">
                          {canWrite ? (
                            <select
                              disabled={isPending}
                              value={accion.estado_accion}
                              onChange={(e) =>
                                startTransition(async () => {
                                  const res = await cambiarEstadoPdiAccionAction({
                                    id: accion.id,
                                    estadoAccion: e.target.value as EstadoPdiAccion,
                                  });
                                  setFeedback(res);
                                  if (res.ok) router.refresh();
                                })
                              }
                              className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px]"
                            >
                              <option value="pendiente">Pendiente</option>
                              <option value="en_curso">En curso</option>
                              <option value="completada">Completada</option>
                              <option value="en_riesgo">En riesgo</option>
                              <option value="cancelada">Cancelada</option>
                            </select>
                          ) : (
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase">
                              {accion.estado_accion}
                            </span>
                          )}
                        </td>
                        {canWrite ? (
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex gap-2">
                              <button
                                type="button"
                                onClick={() => loadAccionToEdit(accion)}
                                className="font-semibold text-[#232D5C] hover:underline"
                              >
                                Editar
                              </button>
                              {isAdmin ? (
                                <button
                                  type="button"
                                  disabled={isPending}
                                  onClick={() =>
                                    startTransition(async () => {
                                      const res = await eliminarPdiAccionAction(accion.id);
                                      setFeedback(res);
                                      if (res.ok) router.refresh();
                                    })
                                  }
                                  className="font-semibold text-[#E81C23] hover:underline"
                                >
                                  Eliminar
                                </button>
                              ) : null}
                            </div>
                          </td>
                        ) : null}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {/* 6 KPIs */}
      <section className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-6">
        <KpiCard label="TOTAL PDI" value={metrics.total} tone="blue" />
        <KpiCard label="ACTIVOS" value={metrics.activos} tone="indigo" />
        <KpiCard label="PENDIENTES" value={metrics.pendientes} tone="slate" />
        <KpiCard label="EN RIESGO" value={metrics.enRiesgo} tone="rose" />
        <KpiCard
          label="BRECHAS CERRADAS"
          value={metrics.cerrados}
          tone="emerald"
        />
        <KpiCard
          label="AVANCE GLOBAL"
          value={`${metrics.avanceGlobal}%`}
          tone="blue"
        />
      </section>

      {/* Stepper visual */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
        <h2 className="text-sm font-semibold text-[#232D5C]">
          Flujo del modelo de desarrollo 70/20/10
        </h2>
        <div className="mt-4 grid gap-3 md:grid-cols-4">
          {FLOW_STEPS.map((item, idx) => (
            <div key={item.step} className="flex items-center gap-3">
              <div className="flex flex-1 items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#232D5C] text-xs font-bold text-white">
                  {item.step}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#3F3F3F]">
                    {item.title}
                  </p>
                  <p className="truncate text-xs text-slate-500">
                    {item.subtitle}
                  </p>
                </div>
              </div>
              {idx < FLOW_STEPS.length - 1 ? (
                <ArrowRightIcon className="hidden h-4 w-4 shrink-0 text-slate-400 md:block" />
              ) : null}
            </div>
          ))}
        </div>
      </section>

      {activeTab === "acciones" ? null : activeTab === "seguimientos" ? (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="text-base font-semibold text-[#232D5C]">
              Bitácora de seguimientos PDI ({allSeguimientos.length})
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3">Fecha</th>
                  <th className="px-4 py-3">Colaborador</th>
                  <th className="px-4 py-3">Avance</th>
                  <th className="px-4 py-3">Alerta</th>
                  <th className="px-4 py-3">Notas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {allSeguimientos.length === 0 ? (
                  <EmptyTableRow
                    colSpan={5}
                    title="Sin seguimientos registrados"
                    description="Abre un PDI y registra hitos de avance para construir la trazabilidad."
                  />
                ) : (
                  allSeguimientos.map((s) => (
                    <tr key={s.id}>
                      <td className="px-5 py-3 whitespace-nowrap">{s.fecha}</td>
                      <td className="px-4 py-3 font-semibold text-[#232D5C]">
                        {s.plan.colaborador?.nombres_apellidos ?? "Colaborador"}
                      </td>
                      <td className="px-4 py-3 font-mono">{s.avance}%</td>
                      <td className="px-4 py-3 uppercase">{s.alerta}</td>
                      <td className="px-4 py-3 text-slate-600">{s.notas}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="text-base font-semibold text-[#232D5C]">
              {TABS.find((t) => t.id === activeTab)?.label}
            </h2>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3.5">Colaborador</th>
                  <th className="px-4 py-3.5">Brecha / Decisión</th>
                  <th className="px-4 py-3.5">Estado</th>
                  <th className="px-4 py-3.5">Avance</th>
                  <th className="px-4 py-3.5">Reevaluación</th>
                  <th className="px-5 py-3.5 text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {rowsForTab.length === 0 ? (
                  <EmptyTableRow
                    colSpan={6}
                    title="Aún no hay Planes de Desarrollo para esta vista"
                    description="Haz clic en '+ Nuevo PDI' para diseñar un plan 70/20/10."
                  />
                ) : (
                  rowsForTab.map((plan) => {
                    const badge = ESTADO_PDI_META[plan.estado];
                    const avance = Number(plan.avance_pct ?? 0);
                    return (
                      <tr key={plan.id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3.5">
                          <p className="font-semibold text-[#3F3F3F]">
                            {plan.colaborador?.nombres_apellidos ??
                              "Colaborador"}
                          </p>
                          <p className="text-xs text-slate-500">
                            {plan.colaborador?.agencia_sede ?? "Sin sede"}
                          </p>
                        </td>
                        <td className="px-4 py-3.5 text-xs">
                          <p className="font-medium text-[#3F3F3F]">
                            {plan.brecha_objetivo ?? "Desarrollo general"}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {plan.decision_final
                              ? DECISION_LABELS[plan.decision_final]
                              : "En proceso"}
                          </p>
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-2.5">
                            <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-100">
                              <div
                                className="h-full rounded-full bg-[#232D5C]"
                                style={{ width: `${Math.min(100, avance)}%` }}
                              />
                            </div>
                            <span className="text-xs font-semibold text-slate-700">
                              {avance}%
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-600">
                          {plan.reevaluacion_fecha ?? plan.fecha_fin ?? "—"}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => openManage(plan)}
                            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#232D5C] hover:bg-slate-50"
                          >
                            Gestionar →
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
      )}

      {/* Modal Nuevo PDI */}
      {createOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4">
          <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 className="text-lg font-bold text-[#232D5C]">
                Nuevo Plan de Desarrollo 70/20/10
              </h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>
            <form
              onSubmit={handleCreate}
              className="flex flex-1 flex-col overflow-hidden"
            >
              <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
                {candidatosBrecha.length > 0 ? (
                  <div>
                    <label className="block text-xs font-semibold text-[#3F3F3F]">
                      Seleccionar desde Nine Box (brechas / Ready Soon-Later)
                    </label>
                    <select
                      value={newResultadoId}
                      onChange={(e) => setNewResultadoId(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                    >
                      <option value="">O ingresar por DNI manualmente...</option>
                      {candidatosBrecha.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.colaborador?.nombres_apellidos ?? "Colaborador"} —{" "}
                          {c.puesto_objetivo} ({c.brecha ?? "N/D"} /{" "}
                          {c.readiness ?? "N/D"})
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null}

                {!newResultadoId ? (
                  <div>
                    <label className="block text-xs font-semibold text-[#3F3F3F]">
                      DNI / CE del colaborador *
                    </label>
                    <input
                      type="text"
                      required
                      value={newDni}
                      onChange={(e) => setNewDni(e.target.value.toUpperCase())}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                    />
                  </div>
                ) : null}

                <div>
                  <label className="block text-xs font-semibold text-[#3F3F3F]">
                    Brecha / objetivo principal *
                  </label>
                  <input
                    type="text"
                    required
                    value={newBrecha}
                    onChange={(e) => setNewBrecha(e.target.value)}
                    placeholder="Ej. Liderazgo de equipo y cierre de brecha EVA-004"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold">
                      Inicio
                    </label>
                    <input
                      type="date"
                      value={newFechaIni}
                      onChange={(e) => setNewFechaIni(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold">
                      Fin
                    </label>
                    <input
                      type="date"
                      value={newFechaFin}
                      onChange={(e) => setNewFechaFin(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold">
                      Reevaluación
                    </label>
                    <input
                      type="date"
                      value={newReevalFecha}
                      onChange={(e) => setNewReevalFecha(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                    />
                  </div>
                </div>

                <AccionesEditor
                  title="70% · Experiencia en el puesto"
                  hint="Retos, encargaturas, proyectos reales."
                  items={newA70}
                  onChange={setNewA70}
                />
                <AccionesEditor
                  title="20% · Interacción y mentoring"
                  hint="Feedback, sombra con líder, coaching."
                  items={newA20}
                  onChange={setNewA20}
                />
                <AccionesEditor
                  title="10% · Formación estructurada"
                  hint="Cursos, talleres, certificaciones."
                  items={newA10}
                  onChange={setNewA10}
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-6 py-4">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="rounded-lg bg-[#232D5C] px-4 py-2 text-xs font-semibold text-white"
                >
                  {isPending ? "Creando..." : "Crear PDI"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Modal Gestionar PDI */}
      {editing ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4">
          <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3 className="text-lg font-bold text-[#232D5C]">
                  {editing.colaborador?.nombres_apellidos ?? "PDI"}
                </h3>
                <p className="text-xs text-slate-500">
                  Avance actual: {editing.avance_pct}%
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
              <form onSubmit={handleUpdate} className="space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="block text-xs font-semibold">Estado</label>
                    <select
                      value={editEstado}
                      onChange={(e) =>
                        setEditEstado(e.target.value as EstadoPdi)
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
                    >
                      <option value="pendiente">Pendiente</option>
                      <option value="activo">Activo</option>
                      <option value="en_riesgo">En riesgo</option>
                      <option value="cerrado">Cerrado</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold">
                      Fecha reevaluación
                    </label>
                    <input
                      type="date"
                      value={editReeval}
                      onChange={(e) => setEditReeval(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold">
                      Decisión / Sucesión
                    </label>
                    <select
                      value={editDecision}
                      onChange={(e) =>
                        setEditDecision(e.target.value as DecisionFinalPdi | "")
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
                    >
                      {(
                        Object.entries(DECISION_LABELS) as [
                          DecisionFinalPdi,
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
                  <label className="block text-xs font-semibold">
                    Brecha / objetivo
                  </label>
                  <input
                    type="text"
                    value={editBrecha}
                    onChange={(e) => setEditBrecha(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>

                <AccionesEditor
                  title="70% · Experiencia en el puesto · Legado (JSONB)"
                  hint="Compatibilidad con planes previos. Para nuevas acciones estructuradas usa la pestaña 'Acciones (pdi_acciones)'."
                  items={editA70}
                  onChange={setEditA70}
                />
                <AccionesEditor
                  title="20% · Interacción y mentoring · Legado (JSONB)"
                  hint="Sesiones de coaching o acompañamiento (no sobrescribe pdi_acciones)."
                  items={editA20}
                  onChange={setEditA20}
                />
                <AccionesEditor
                  title="10% · Formación estructurada · Legado (JSONB)"
                  hint="Cursos o talleres asignados (no sobrescribe pdi_acciones)."
                  items={editA10}
                  onChange={setEditA10}
                />

                <div className="flex justify-end gap-2">
                  <button
                    type="submit"
                    disabled={isPending}
                    className="rounded-lg bg-[#232D5C] px-4 py-2 text-xs font-semibold text-white"
                  >
                    {isPending ? "Guardando..." : "Guardar cambios del PDI"}
                  </button>
                </div>
              </form>

              <hr className="border-slate-200" />

              {/* Registrar nuevo seguimiento */}
              <form
                onSubmit={handleAddSeguimiento}
                className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4"
              >
                <h4 className="text-xs font-bold text-[#232D5C]">
                  Registrar seguimiento
                </h4>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <input
                    type="date"
                    value={segFecha}
                    onChange={(e) => setSegFecha(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={segAvance}
                    onChange={(e) => setSegAvance(e.target.value)}
                    placeholder="% avance"
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                  <select
                    value={segAlerta}
                    onChange={(e) =>
                      setSegAlerta(e.target.value as EstadoAlertaPdi)
                    }
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  >
                    <option value="en_ruta">En ruta</option>
                    <option value="en_riesgo">En riesgo</option>
                    <option value="atrasado">Atrasado</option>
                    <option value="cerrado">Cerrado</option>
                  </select>
                </div>
                <textarea
                  required
                  rows={2}
                  value={segNotas}
                  onChange={(e) => setSegNotas(e.target.value)}
                  placeholder="Resumen del hito, evidencia o bloqueo identificado..."
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                />
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={isPending}
                    className="rounded-lg border border-[#232D5C] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#232D5C]"
                  >
                    Agregar seguimiento
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
