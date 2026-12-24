"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { PlusIcon, XIcon } from "@/components/icons";
import { PageHeader } from "@/components/ui/primitives";
import type { RolUsuario } from "@/lib/supabase/database.types";
import type { RutasEvaluacionesWorkspaceData } from "@/lib/supabase/queries";
import type { RutaActionResult } from "@/app/(evolu)/rutas-evaluaciones/actions";
import { RutasClient } from "@/app/(evolu)/rutas-evaluaciones/rutas-client";
import { ModalNuevoInstrumento } from "./ModalNuevoInstrumento";
import { TabBancoPreguntas } from "./TabBancoPreguntas";
import { TabCondicionesSimulador } from "./TabCondicionesSimulador";
import { TabImportadorExcel } from "./TabImportadorExcel";
import { TabMatrizPuesto } from "./TabMatrizPuesto";

type TabId = "matriz" | "banco" | "importador" | "condiciones" | "rutas";

export function RutasEvaluacionesShell({
  data,
  rol,
}: {
  data: RutasEvaluacionesWorkspaceData;
  rol: RolUsuario;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [activeTab, setActiveTab] = useState<TabId>("matriz");
  const [puestoSeleccionado, setPuestoSeleccionado] = useState<string>(() => {
    const firstCfg = data.puestoConfigs.find(
      (c) => c.puesto_objetivo_norm === "ENCARGADO DE AGENCIA",
    );
    return (
      firstCfg?.puesto_objetivo ??
      data.puestoConfigs[0]?.puesto_objetivo ??
      data.rutas[0]?.puesto_destino ??
      "ENCARGADO DE AGENCIA"
    );
  });

  const [modalNuevaEvalOpen, setModalNuevaEvalOpen] = useState(false);
  const [feedback, setFeedback] = useState<RutaActionResult | null>(null);

  const totalPreguntasActivas = useMemo(
    () => data.preguntas.filter((p) => p.estado === "ACTIVA").length,
    [data.preguntas],
  );

  const suggestedNextCodigo = useMemo(() => {
    let maxNum = 7;
    for (const inst of data.instrumentos) {
      const m = inst.codigo.match(/^EVA-(\d+)$/i);
      if (m) {
        const n = Number.parseInt(m[1], 10);
        if (Number.isFinite(n) && n > maxNum) maxNum = n;
      }
    }
    return `EVA-${String(maxNum + 1).padStart(3, "0")}`;
  }, [data.instrumentos]);

  const tabs: Array<{ id: TabId; label: string; countBadge?: number }> = [
    { id: "matriz", label: "1. Evaluaciones por puesto" },
    {
      id: "banco",
      label: "2. Banco de preguntas",
      countBadge: totalPreguntasActivas,
    },
    { id: "importador", label: "3. Importador Excel" },
    { id: "condiciones", label: "4. Condiciones y simulador" },
    { id: "rutas", label: "5. Rutas de carrera" },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="ADMINISTRACIÓN DE DESARROLLO"
        title="Rutas y Evaluaciones"
        description="Configura matrices de evaluación por puesto, banco de preguntas, importación Excel de 2 hojas, reglas de calificación y rutas de carrera."
        actions={
          <>
            <button
              type="button"
              disabled={isPending}
              onClick={() => startTransition(() => router.refresh())}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-[#3F3F3F] shadow-2xs transition hover:bg-slate-50 disabled:opacity-60"
            >
              {isPending ? "Actualizando..." : "Actualizar"}
            </button>
            <button
              type="button"
              onClick={() => setModalNuevaEvalOpen(true)}
              className="inline-flex items-center gap-2 rounded-lg bg-[#232D5C] px-4 py-2 text-sm font-semibold text-white shadow-2xs transition hover:bg-[#1b2349]"
            >
              <PlusIcon className="h-4 w-4" />
              Nueva evaluación
            </button>
          </>
        }
      />

      {/* Barra de 5 pestañas */}
      <nav
        aria-label="Pestañas de Rutas y Evaluaciones"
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
                  className={`inline-flex min-w-[1.5rem] items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-bold ${
                    active
                      ? "bg-white/20 text-white"
                      : "bg-[#232D5C]/10 text-[#232D5C]"
                  }`}
                >
                  {tab.countBadge}
                </span>
              ) : null}
            </button>
          );
        })}
      </nav>

      {/* Notificaciones */}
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
            aria-label="Cerrar notificación"
            className="rounded p-0.5 opacity-70 hover:opacity-100"
          >
            <XIcon className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      {activeTab === "matriz" ? (
        <TabMatrizPuesto
          puestoConfigs={data.puestoConfigs}
          instrumentos={data.instrumentos}
          preguntas={data.preguntas}
          rutas={data.rutas}
          rol={rol}
          puestoSeleccionado={puestoSeleccionado}
          onPuestoChange={setPuestoSeleccionado}
          onFeedback={setFeedback}
        />
      ) : null}

      {activeTab === "banco" ? (
        <TabBancoPreguntas
          preguntas={data.preguntas}
          instrumentos={data.instrumentos}
          onFeedback={setFeedback}
        />
      ) : null}

      {activeTab === "importador" ? (
        <TabImportadorExcel
          importLogs={data.importLogs}
          onImported={(res) => {
            setFeedback(res);
          }}
        />
      ) : null}

      {activeTab === "condiciones" ? (
        <TabCondicionesSimulador
          instrumentos={data.instrumentos}
          preguntas={data.preguntas}
          configuraciones={data.configuraciones}
          rol={rol}
          onFeedback={setFeedback}
        />
      ) : null}

      {activeTab === "rutas" ? (
        <RutasClient
          catalogo={data.catalogo}
          rutas={data.rutas}
          rol={rol}
          onVerMatrizDestino={(puestoDestino) => {
            setPuestoSeleccionado(puestoDestino);
            setActiveTab("matriz");
          }}
        />
      ) : null}

      {modalNuevaEvalOpen ? (
        <ModalNuevoInstrumento
          suggestedCodigo={suggestedNextCodigo}
          onClose={() => setModalNuevaEvalOpen(false)}
          onCreated={(res) => {
            setFeedback(res);
            setModalNuevaEvalOpen(false);
            router.refresh();
          }}
        />
      ) : null}
    </div>
  );
}
