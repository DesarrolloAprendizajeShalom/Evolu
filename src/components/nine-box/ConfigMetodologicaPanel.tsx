"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  archivarVersionAction,
  clonarVersionABorradorAction,
  guardarConfiguracionBorradorAction,
  validarConfiguracionAction,
} from "@/app/(evolu)/nine-box/config-actions";
import type { NineBoxConfigWorkspaceData } from "@/lib/supabase/queries";
import { SubTabCompetenciasPerfil } from "./config/SubTabCompetenciasPerfil";
import { SubTabHistorialValidacion } from "./config/SubTabHistorialValidacion";
import { SubTabInstrumentosEjes } from "./config/SubTabInstrumentosEjes";
import { SubTabReglasCortes } from "./config/SubTabReglasCortes";
import { SubTabSimuladorBorrador } from "./config/SubTabSimuladorBorrador";
import {
  buildBrechaPayload,
  buildCortesPayload,
  buildDraftFromConfig,
  buildReadinessPayload,
  ESTADO_CONFIG_BADGE,
  parseOptionalNum,
  type ConfigEditorDraft,
  type InstrumentoDraftRow,
} from "./config/form-helpers";

type SubTabKey =
  | "instrumentos"
  | "reglas"
  | "competencias"
  | "simulador"
  | "historial";

const SUB_TABS: Array<{ key: SubTabKey; label: string }> = [
  { key: "instrumentos", label: "1. Instrumentos y Ejes" },
  { key: "reglas", label: "2. Reglas, Cortes, Readiness y Brechas" },
  { key: "competencias", label: "3. Competencias y Perfil Objetivo" },
  { key: "simulador", label: "4. Simulador Borrador" },
  { key: "historial", label: "5. Historial y Validación" },
];

export function ConfigMetodologicaPanel({
  data,
}: {
  data: NineBoxConfigWorkspaceData;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [activeTab, setActiveTab] = useState<SubTabKey>("instrumentos");

  const initialPrograma = data.programas[0] ?? null;
  const [selectedProgramaId, setSelectedProgramaId] = useState<string>(
    initialPrograma?.id ?? "",
  );

  const versionesPrograma = useMemo(
    () =>
      data.configuraciones
        .filter((c) => c.programa_id === selectedProgramaId)
        .sort((a, b) => b.version - a.version),
    [data.configuraciones, selectedProgramaId],
  );

  const defaultConfig =
    versionesPrograma.find((v) => v.estado_definicion === "validado") ??
    versionesPrograma[0] ??
    null;

  const [selectedConfigId, setSelectedConfigId] = useState<string>(
    defaultConfig?.id ?? "",
  );

  const activeConfig =
    versionesPrograma.find((v) => v.id === selectedConfigId) ?? defaultConfig;

  const [draft, setDraft] = useState<ConfigEditorDraft | null>(() =>
    activeConfig
      ? buildDraftFromConfig(
          activeConfig,
          data.instrumentos,
          data.configInstrumentos,
        )
      : null,
  );

  const [feedback, setFeedback] = useState<{
    ok: boolean;
    text: string;
    errores?: string[];
  } | null>(null);

  const activePrograma = data.programas.find((p) => p.id === selectedProgramaId);

  const selectPrograma = (progId: string) => {
    setSelectedProgramaId(progId);
    setFeedback(null);
    const vers = data.configuraciones
      .filter((c) => c.programa_id === progId)
      .sort((a, b) => b.version - a.version);
    const chosen =
      vers.find((v) => v.estado_definicion === "validado") ?? vers[0] ?? null;
    setSelectedConfigId(chosen?.id ?? "");
    setDraft(
      chosen
        ? buildDraftFromConfig(
            chosen,
            data.instrumentos,
            data.configInstrumentos,
          )
        : null,
    );
  };

  const selectVersion = (cfgId: string) => {
    setSelectedConfigId(cfgId);
    setFeedback(null);
    const found = data.configuraciones.find((c) => c.id === cfgId) ?? null;
    setDraft(
      found
        ? buildDraftFromConfig(
            found,
            data.instrumentos,
            data.configInstrumentos,
          )
        : null,
    );
  };

  if (data.programas.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-[#3F3F3F]/75">
        No existen programas registrados en <code className="font-mono">programas_talento</code>.
      </div>
    );
  }

  if (!draft || !activeConfig || !activePrograma) {
    return (
      <div className="space-y-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#3F3F3F]/70">
            Programa
          </label>
          <select
            value={selectedProgramaId}
            onChange={(e) => selectPrograma(e.target.value)}
            className="mt-1 w-full max-w-md rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#3F3F3F]"
          >
            {data.programas.map((p) => (
              <option key={p.id} value={p.id}>
                {p.codigo} · {p.nombre}
              </option>
            ))}
          </select>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-[#3F3F3F]/75">
          Este programa aún no tiene versiones en <code className="font-mono">nine_box_configuraciones</code>.
        </div>
      </div>
    );
  }

  const snapCount = data.snapshotsPorConfig[activeConfig.id] ?? 0;
  const esInmutable =
    activeConfig.estado_definicion === "validado" ||
    activeConfig.estado_definicion === "archivado" ||
    snapCount > 0;
  const esPendienteOBorrador =
    activeConfig.estado_definicion === "pendiente_definicion" ||
    activeConfig.estado_definicion === "borrador";
  const badge = ESTADO_CONFIG_BADGE[activeConfig.estado_definicion];

  const handlePatchDraft = (patch: Partial<ConfigEditorDraft>) => {
    setDraft((prev) => (prev ? { ...prev, ...patch } : prev));
  };

  const handleChangeInstrumentoRow = (
    instrumentoId: string,
    patch: Partial<InstrumentoDraftRow>,
  ) => {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        instrumentos: prev.instrumentos.map((row) =>
          row.instrumento_id === instrumentoId ? { ...row, ...patch } : row,
        ),
      };
    });
  };

  const handleGuardar = (modo: "actualizar_actual" | "nueva_version") => {
    if (!draft) return;
    setFeedback(null);

    const minComp = parseOptionalNum(draft.min_completitud_eje_pct);
    const pesoKpi = parseOptionalNum(draft.peso_kpis_externos_eje_x);
    const instPayload = draft.instrumentos.map((r) => ({
      instrumento_id: r.instrumento_id,
      rol_en_modelo: r.rol_en_modelo,
      peso: parseOptionalNum(r.peso),
      obligatorio_para_ubicar: r.obligatorio_para_ubicar,
      notas: r.notas.trim() || null,
    }));

    startTransition(async () => {
      const res = await guardarConfiguracionBorradorAction({
        configId: draft.configId,
        programaId: draft.programaId,
        modo,
        formula_escala: draft.formula_escala || null,
        tratamiento_eva002: draft.tratamiento_eva002 || null,
        incluir_control_eva001: draft.incluir_control_eva001,
        politica_datos_faltantes: draft.politica_datos_faltantes || null,
        min_completitud_eje_pct: minComp,
        peso_kpis_externos_eje_x: pesoKpi,
        cortes_eje_x: buildCortesPayload(draft.corteXBajo, draft.corteXMedio),
        cortes_eje_y: buildCortesPayload(draft.corteYBajo, draft.corteYMedio),
        reglas_readiness: buildReadinessPayload(draft.readiness),
        reglas_brecha: buildBrechaPayload(draft.brecha),
        notas_comite: draft.notas_comite.trim() || null,
        instrumentos: instPayload,
      });

      if (res.ok && res.data) {
        setSelectedConfigId(res.data.configId);
        const nuevoEstado: ConfigEditorDraft["estado_definicion"] =
          res.data.creoNuevaVersion
            ? "borrador"
            : draft.estado_definicion === "pendiente_definicion"
              ? "borrador"
              : draft.estado_definicion;
        setDraft((prev) =>
          prev
            ? {
                ...prev,
                configId: res.data!.configId,
                version: res.data!.version,
                estado_definicion: nuevoEstado,
              }
            : prev,
        );
        setFeedback({ ok: true, text: res.message ?? "Guardado correctamente." });
        router.refresh();
      } else {
        setFeedback({
          ok: false,
          text: res.error ?? "No se pudo guardar la configuración.",
          errores: res.errores,
        });
      }
    });
  };

  const handleClonar = (cfgId: string) => {
    setFeedback(null);
    startTransition(async () => {
      const res = await clonarVersionABorradorAction(cfgId);
      if (res.ok && res.data) {
        setSelectedConfigId(res.data.configId);
        setDraft((prev) =>
          prev
            ? {
                ...prev,
                configId: res.data!.configId,
                version: res.data!.version,
                estado_definicion: "borrador",
              }
            : prev,
        );
        setFeedback({ ok: true, text: res.message ?? "Versión clonada." });
        router.refresh();
      } else {
        setFeedback({ ok: false, text: res.error ?? "Error al clonar." });
      }
    });
  };

  const handleValidar = (cfgId: string) => {
    setFeedback(null);
    startTransition(async () => {
      const res = await validarConfiguracionAction(cfgId);
      if (res.ok) {
        setDraft((prev) =>
          prev && prev.configId === cfgId
            ? { ...prev, estado_definicion: "validado" }
            : prev,
        );
        setFeedback({ ok: true, text: res.message ?? "Versión validada." });
        router.refresh();
      } else {
        setFeedback({
          ok: false,
          text: res.error ?? "Validación rechazada por el servidor.",
          errores: res.errores,
        });
      }
    });
  };

  const handleArchivar = (cfgId: string) => {
    setFeedback(null);
    startTransition(async () => {
      const res = await archivarVersionAction(cfgId);
      if (res.ok) {
        setDraft((prev) =>
          prev && prev.configId === cfgId
            ? { ...prev, estado_definicion: "archivado" }
            : prev,
        );
        setFeedback({ ok: true, text: res.message ?? "Versión archivada." });
        router.refresh();
      } else {
        setFeedback({ ok: false, text: res.error ?? "No se pudo archivar." });
      }
    });
  };

  return (
    <div className="space-y-4">
      {/* Barra superior: Programa, Versión, Badge y Acciones de Guardado */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="grid flex-1 gap-3 sm:grid-cols-2 lg:max-w-2xl">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#3F3F3F]/70">
                Programa de talento
              </label>
              <select
                value={selectedProgramaId}
                onChange={(e) => selectPrograma(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-[#232D5C] focus:border-[#232D5C] focus:outline-none"
              >
                {data.programas.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.codigo} · {p.nombre} ({p.estado})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#3F3F3F]/70">
                Versión metodológica
              </label>
              <div className="mt-1 flex items-center gap-2">
                <select
                  value={activeConfig.id}
                  onChange={(e) => selectVersion(e.target.value)}
                  className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-[#3F3F3F] focus:border-[#232D5C] focus:outline-none"
                >
                  {versionesPrograma.map((v) => (
                    <option key={v.id} value={v.id}>
                      v{v.version} — {ESTADO_CONFIG_BADGE[v.estado_definicion].label}
                    </option>
                  ))}
                </select>
                <span
                  className={`inline-flex shrink-0 rounded-full px-2.5 py-1 text-[10px] font-semibold ring-1 ring-inset ${badge.className}`}
                >
                  {badge.label}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!esInmutable ? (
              <button
                type="button"
                disabled={isPending}
                onClick={() => handleGuardar("actualizar_actual")}
                className="rounded-lg bg-[#232D5C] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#1a2247] disabled:opacity-60"
              >
                {isPending ? "Guardando..." : "Guardar en borrador actual"}
              </button>
            ) : null}
            <button
              type="button"
              disabled={isPending}
              onClick={() => handleGuardar("nueva_version")}
              className={`rounded-lg px-3.5 py-2 text-xs font-medium disabled:opacity-60 ${
                esInmutable
                  ? "bg-[#232D5C] text-white hover:bg-[#1a2247]"
                  : "border border-slate-200 bg-white text-[#3F3F3F] hover:bg-slate-50"
              }`}
            >
              {isPending ? "Guardando..." : "Guardar como nueva versión"}
            </button>
          </div>
        </div>
      </div>

      {/* Banner de estado */}
      {esPendienteOBorrador ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-900">
          Pendiente de validación por comité D&A — no afecta cálculos oficiales
        </div>
      ) : null}

      {esInmutable ? (
        <div className="rounded-xl border border-[#232D5C]/20 bg-[#232D5C]/[0.03] px-4 py-2.5 text-xs text-[#232D5C]">
          Esta versión es inmutable ({activeConfig.estado_definicion}
          {snapCount > 0 ? `, referenciada por ${snapCount} snapshot(s)` : ""}). Al guardar cambios se creará automáticamente una nueva versión en estado <span className="font-semibold">borrador</span>.
        </div>
      ) : null}

      {/* Feedback global */}
      {feedback ? (
        <div
          className={`rounded-xl border px-4 py-3 text-xs ${
            feedback.ok
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-[#E81C23]/30 bg-[#E81C23]/5 text-[#991b1b]"
          }`}
        >
          <p className="font-semibold">{feedback.text}</p>
          {feedback.errores && feedback.errores.length > 0 ? (
            <ul className="mt-1 list-disc space-y-0.5 pl-4">
              {feedback.errores.map((err) => (
                <li key={err}>{err}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {/* Navegación de 5 sub-pestañas */}
      <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white p-1.5">
        {SUB_TABS.map((t) => {
          const active = activeTab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setActiveTab(t.key)}
              className={`rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                active
                  ? "bg-[#232D5C] text-white"
                  : "text-[#3F3F3F] hover:bg-slate-100"
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Contenido de la sub-pestaña activa */}
      {activeTab === "instrumentos" ? (
        <SubTabInstrumentosEjes
          draft={draft}
          programaCodigo={activePrograma.codigo}
          disabled={isPending}
          onChangeRow={handleChangeInstrumentoRow}
          onChangeKpiPeso={(v) =>
            handlePatchDraft({ peso_kpis_externos_eje_x: v })
          }
        />
      ) : null}

      {activeTab === "reglas" ? (
        <SubTabReglasCortes
          draft={draft}
          disabled={isPending}
          onPatchDraft={handlePatchDraft}
        />
      ) : null}

      {activeTab === "competencias" ? (
        <SubTabCompetenciasPerfil
          programaId={activePrograma.id}
          programaNombre={activePrograma.nombre}
          competencias={data.competencias}
          mapeos={data.mapeos}
          perfilesObjetivo={data.perfilesObjetivo}
          instrumentos={data.instrumentos}
          preguntasBancoCount={data.preguntasBancoCount}
          dimensionesSugeridas={data.dimensionesSugeridas}
          onFeedback={setFeedback}
        />
      ) : null}

      {activeTab === "simulador" ? (
        <SubTabSimuladorBorrador
          draft={draft}
          competencias={data.competencias}
          mapeos={data.mapeos}
          perfilesObjetivo={data.perfilesObjetivo}
        />
      ) : null}

      {activeTab === "historial" ? (
        <SubTabHistorialValidacion
          versiones={versionesPrograma}
          selectedConfigId={activeConfig.id}
          snapshotsPorConfig={data.snapshotsPorConfig}
          snapshotsCicloAbiertoPorConfig={data.snapshotsCicloAbiertoPorConfig}
          usuariosMapa={data.usuariosMapa}
          isPending={isPending}
          onSelectVersion={(id) => {
            selectVersion(id);
            setActiveTab("instrumentos");
          }}
          onClonar={handleClonar}
          onValidar={handleValidar}
          onArchivar={handleArchivar}
        />
      ) : null}
    </div>
  );
}
