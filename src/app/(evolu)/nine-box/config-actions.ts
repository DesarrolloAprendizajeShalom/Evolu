"use server";

import { revalidatePath } from "next/cache";
import { checkModuleAccess } from "@/lib/auth";
import { CLAVE_KPI_EXTERNOS_EJE_X } from "@/lib/nine-box/constants";
import type {
  CortesEjeConfig,
  FormulaEscalaNineBox,
  PesosEjeConfig,
  PoliticaDatosFaltantes,
  ReglasBrechaConfig,
  ReglasReadinessConfig,
  RolInstrumentoNineBox,
  TratamientoEva002,
} from "@/lib/nine-box/types";
import type {
  CategoriaCompetencia,
  EstadoDefinicionNineBox,
  PrioridadCompetenciaObjetivo,
  RolAporteCompetencia,
} from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

export interface ConfigActionResult<T = undefined> {
  ok: boolean;
  message?: string;
  error?: string;
  errores?: string[];
  data?: T;
}

export interface InstrumentoConfigDraftInput {
  instrumento_id: string;
  rol_en_modelo: RolInstrumentoNineBox;
  peso: number | null;
  obligatorio_para_ubicar: boolean;
  notas?: string | null;
}

export interface GuardarConfigDraftInput {
  configId: string;
  programaId: string;
  modo: "actualizar_actual" | "nueva_version";
  formula_escala: FormulaEscalaNineBox | null;
  tratamiento_eva002: TratamientoEva002 | null;
  incluir_control_eva001: boolean;
  politica_datos_faltantes: PoliticaDatosFaltantes | null;
  min_completitud_eje_pct: number | null;
  peso_kpis_externos_eje_x: number | null;
  cortes_eje_x: CortesEjeConfig | null;
  cortes_eje_y: CortesEjeConfig | null;
  reglas_readiness: ReglasReadinessConfig | null;
  reglas_brecha: ReglasBrechaConfig | null;
  notas_comite: string | null;
  instrumentos: InstrumentoConfigDraftInput[];
}

const VALID_ROLES_MODELO = new Set<RolInstrumentoNineBox>([
  "eje_x",
  "eje_y",
  "solo_brechas_pdi",
  "alerta_riesgo",
  "excluido",
]);
const VALID_FORMULAS = new Set<FormulaEscalaNineBox>(["normalizado", "bruto"]);
const VALID_TRATAMIENTO_EVA002 = new Set<TratamientoEva002>([
  "solo_alerta",
  "modificador_riesgo",
  "complemento_en_potencial",
]);
const VALID_POLITICAS = new Set<PoliticaDatosFaltantes>([
  "no_ubicar",
  "ubicar_con_bandera",
  "renormalizar_si_minimo",
]);
const VALID_CATEGORIAS_COMP = new Set<CategoriaCompetencia>([
  "potencial",
  "conductual",
  "tecnica",
  "barrera",
  "desempeno",
]);
const VALID_ROLES_APORTE = new Set<RolAporteCompetencia>([
  "eje_x",
  "eje_y",
  "brecha_pdi",
  "control_riesgo",
  "informativo",
]);
const VALID_PRIORIDADES = new Set<PrioridadCompetenciaObjetivo>([
  "alta",
  "media",
  "baja",
]);

function isFiniteNum(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

async function requireAdmin() {
  const access = await checkModuleAccess(["admin"]);
  if (!access.allowed || !access.systemUser) {
    return null;
  }
  return access.systemUser;
}

function normalizeOptionalText(v: string | null | undefined): string | null {
  const trimmed = String(v ?? "").trim();
  return trimmed.length > 0 ? trimmed : null;
}

function normalizeDimKey(v: string | null | undefined): string | null {
  const cleaned = String(v ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();
  return cleaned.length > 0 ? cleaned : null;
}

function buildPesosMaps(
  instrumentos: InstrumentoConfigDraftInput[],
  codigoPorId: Map<string, string>,
  pesoKpisExternos: number | null,
): { pesosX: PesosEjeConfig | null; pesosY: PesosEjeConfig | null } {
  const px: PesosEjeConfig = {};
  const py: PesosEjeConfig = {};

  for (const item of instrumentos) {
    const codigo = codigoPorId.get(item.instrumento_id)?.toUpperCase();
    if (!codigo || item.peso === null) continue;
    if (item.rol_en_modelo === "eje_x") {
      px[codigo] = item.peso;
    } else if (item.rol_en_modelo === "eje_y") {
      py[codigo] = item.peso;
    }
  }

  if (pesoKpisExternos !== null) {
    px[CLAVE_KPI_EXTERNOS_EJE_X] = pesoKpisExternos;
  }

  return {
    pesosX: Object.keys(px).length > 0 ? px : null,
    pesosY: Object.keys(py).length > 0 ? py : null,
  };
}

function validateCortes(
  cortes: CortesEjeConfig | null,
  label: string,
  required: boolean,
  errores: string[],
) {
  if (cortes === null) {
    if (required) {
      errores.push(`Faltan los cortes de ${label} (bajo_max y medio_max).`);
    }
    return;
  }
  if (!isFiniteNum(cortes.bajo_max) || !isFiniteNum(cortes.medio_max)) {
    errores.push(`Los cortes de ${label} deben ser números válidos.`);
    return;
  }
  if (
    !(cortes.bajo_max > 0 && cortes.bajo_max < cortes.medio_max && cortes.medio_max < 100)
  ) {
    errores.push(
      `Los cortes de ${label} deben cumplir estrictamente 0 < bajo_max < medio_max < 100.`,
    );
  }
}

function validateReglasReadiness(
  reglas: ReglasReadinessConfig | null,
  errores: string[],
) {
  if (reglas === null) return;
  if (
    !reglas.ready_now ||
    !isFiniteNum(reglas.ready_now.potencial_min) ||
    !isFiniteNum(reglas.ready_now.desempeno_min) ||
    reglas.ready_now.potencial_min < 0 ||
    reglas.ready_now.potencial_min > 100 ||
    reglas.ready_now.desempeno_min < 0 ||
    reglas.ready_now.desempeno_min > 100
  ) {
    errores.push(
      "reglas_readiness.ready_now requiere potencial_min y desempeno_min en [0, 100].",
    );
  }
  for (const tierKey of ["ready_soon", "ready_later"] as const) {
    const tier = reglas[tierKey];
    if (!tier) continue;
    if (
      !isFiniteNum(tier.potencial_min) ||
      !isFiniteNum(tier.desempeno_min) ||
      tier.potencial_min < 0 ||
      tier.potencial_min > 100 ||
      tier.desempeno_min < 0 ||
      tier.desempeno_min > 100
    ) {
      errores.push(
        `reglas_readiness.${tierKey} requiere valores numéricos en [0, 100].`,
      );
    }
  }
  if (
    reglas.max_riesgo_barreras_ready_now !== null &&
    reglas.max_riesgo_barreras_ready_now !== undefined &&
    (!isFiniteNum(reglas.max_riesgo_barreras_ready_now) ||
      reglas.max_riesgo_barreras_ready_now < 0 ||
      reglas.max_riesgo_barreras_ready_now > 100)
  ) {
    errores.push(
      "max_riesgo_barreras_ready_now debe estar entre 0 y 100.",
    );
  }
  if (reglas.min_por_instrumento_ready_now) {
    for (const [cod, val] of Object.entries(reglas.min_por_instrumento_ready_now)) {
      if (!isFiniteNum(val) || val < 0 || val > 100) {
        errores.push(`El mínimo de ${cod} en reglas_readiness debe estar en [0, 100].`);
      }
    }
  }
}

function validateReglasBrecha(
  reglas: ReglasBrechaConfig | null,
  errores: string[],
) {
  if (reglas === null) return;
  if (
    !isFiniteNum(reglas.sin_brecha_max_pct) ||
    !isFiniteNum(reglas.moderada_max_pct)
  ) {
    errores.push("reglas_brecha requiere sin_brecha_max_pct y moderada_max_pct numéricos.");
    return;
  }
  if (reglas.sin_brecha_max_pct < 0 || reglas.moderada_max_pct < reglas.sin_brecha_max_pct) {
    errores.push(
      "reglas_brecha debe cumplir 0 <= sin_brecha_max_pct <= moderada_max_pct.",
    );
  }
}

async function getNextVersion(
  supabase: Awaited<ReturnType<typeof createClient>>,
  programaId: string,
): Promise<number> {
  const { data } = await supabase
    .from("nine_box_configuraciones")
    .select("version")
    .eq("programa_id", programaId)
    .order("version", { ascending: false })
    .limit(1);
  const currentMax = data?.[0]?.version ? Number(data[0].version) : 0;
  return currentMax + 1;
}

export async function guardarConfiguracionBorradorAction(
  input: GuardarConfigDraftInput,
): Promise<
  ConfigActionResult<{
    configId: string;
    version: number;
    creoNuevaVersion: boolean;
  }>
> {
  try {
    const admin = await requireAdmin();
    if (!admin) {
      return {
        ok: false,
        error: "Solo el Administrador puede modificar configuraciones Nine Box.",
      };
    }

    const errores: string[] = [];
    if (input.formula_escala !== null && !VALID_FORMULAS.has(input.formula_escala)) {
      errores.push("formula_escala no válida.");
    }
    if (
      input.tratamiento_eva002 !== null &&
      !VALID_TRATAMIENTO_EVA002.has(input.tratamiento_eva002)
    ) {
      errores.push("tratamiento_eva002 no válido.");
    }
    if (
      input.politica_datos_faltantes !== null &&
      !VALID_POLITICAS.has(input.politica_datos_faltantes)
    ) {
      errores.push("politica_datos_faltantes no válida.");
    }
    if (input.min_completitud_eje_pct !== null) {
      if (
        !isFiniteNum(input.min_completitud_eje_pct) ||
        input.min_completitud_eje_pct <= 0 ||
        input.min_completitud_eje_pct > 100
      ) {
        errores.push("min_completitud_eje_pct debe estar en (0, 100].");
      }
    }
    if (input.peso_kpis_externos_eje_x !== null) {
      if (
        !isFiniteNum(input.peso_kpis_externos_eje_x) ||
        input.peso_kpis_externos_eje_x < 0
      ) {
        errores.push("El peso de KPIs externos en Eje X debe ser numérico y >= 0.");
      }
    }
    for (const item of input.instrumentos) {
      if (!VALID_ROLES_MODELO.has(item.rol_en_modelo)) {
        errores.push(`Rol de modelo no válido para instrumento ${item.instrumento_id}.`);
      }
      if (item.peso !== null && (!isFiniteNum(item.peso) || item.peso < 0)) {
        errores.push(`El peso no puede ser negativo ni inválido (${item.instrumento_id}).`);
      }
    }
    validateCortes(input.cortes_eje_x, "Eje X", false, errores);
    validateCortes(input.cortes_eje_y, "Eje Y", false, errores);
    validateReglasReadiness(input.reglas_readiness, errores);
    validateReglasBrecha(input.reglas_brecha, errores);

    if (errores.length > 0) {
      return { ok: false, error: errores[0], errores };
    }

    const supabase = await createClient();
    const [{ data: actual, error: cfgErr }, { count: snapCount }, { data: instRows }] =
      await Promise.all([
        supabase
          .from("nine_box_configuraciones")
          .select("id, programa_id, version, estado_definicion")
          .eq("id", input.configId)
          .single(),
        supabase
          .from("nine_box_snapshots")
          .select("id", { count: "exact", head: true })
          .eq("configuracion_id", input.configId),
        supabase.from("evaluaciones_instrumentos").select("id, codigo"),
      ]);

    if (cfgErr || !actual) {
      return { ok: false, error: "Versión de configuración no encontrada." };
    }
    if (actual.programa_id !== input.programaId) {
      return { ok: false, error: "La configuración no pertenece al programa indicado." };
    }

    const codigoPorId = new Map<string, string>();
    for (const row of instRows ?? []) {
      codigoPorId.set(String(row.id), String(row.codigo));
    }

    const { pesosX, pesosY } = buildPesosMaps(
      input.instrumentos,
      codigoPorId,
      input.peso_kpis_externos_eje_x,
    );

    const estadoActual = actual.estado_definicion as EstadoDefinicionNineBox;
    const bloqueadaPorEstadoOSnapshots =
      estadoActual === "validado" ||
      estadoActual === "archivado" ||
      (snapCount ?? 0) > 0;

    const debeCrearNueva =
      bloqueadaPorEstadoOSnapshots || input.modo === "nueva_version";

    const payloadBase = {
      formula_escala: input.formula_escala,
      tratamiento_eva002: input.tratamiento_eva002,
      incluir_control_eva001: Boolean(input.incluir_control_eva001),
      politica_datos_faltantes: input.politica_datos_faltantes,
      min_completitud_eje_pct: input.min_completitud_eje_pct,
      pesos_eje_x: pesosX,
      pesos_eje_y: pesosY,
      cortes_eje_x: input.cortes_eje_x,
      cortes_eje_y: input.cortes_eje_y,
      reglas_readiness: input.reglas_readiness,
      reglas_brecha: input.reglas_brecha,
      notas_comite: normalizeOptionalText(input.notas_comite),
    };

    if (debeCrearNueva) {
      const nextVersion = await getNextVersion(supabase, actual.programa_id);
      const { data: created, error: insErr } = await supabase
        .from("nine_box_configuraciones")
        .insert({
          programa_id: actual.programa_id,
          version: nextVersion,
          estado_definicion: "borrador",
          ...payloadBase,
        })
        .select("id, version")
        .single();

      if (insErr || !created) {
        return {
          ok: false,
          error: insErr?.message ?? "No se pudo crear la nueva versión en borrador.",
        };
      }

      if (input.instrumentos.length > 0) {
        const instPayload = input.instrumentos.map((it) => ({
          configuracion_id: created.id,
          instrumento_id: it.instrumento_id,
          rol_en_modelo: it.rol_en_modelo,
          peso: it.peso,
          obligatorio_para_ubicar: Boolean(it.obligatorio_para_ubicar),
          notas: normalizeOptionalText(it.notas),
        }));
        const { error: ciErr } = await supabase
          .from("nine_box_config_instrumentos")
          .insert(instPayload);
        if (ciErr) {
          // Compensación: eliminar la cabecera recién creada si fallan sus hijos
          await supabase
            .from("nine_box_configuraciones")
            .delete()
            .eq("id", created.id);
          return { ok: false, error: ciErr.message };
        }
      }

      revalidatePath("/nine-box");
      return {
        ok: true,
        message: bloqueadaPorEstadoOSnapshots
          ? `La v${actual.version} es inmutable (${estadoActual}${(snapCount ?? 0) > 0 ? ", con snapshots" : ""}). Se creó la nueva versión v${created.version} en borrador.`
          : `Se creó la nueva versión v${created.version} en borrador.`,
        data: {
          configId: created.id,
          version: Number(created.version),
          creoNuevaVersion: true,
        },
      };
    }

    // Actualizar borrador / pendiente_definicion sin snapshots
    const { error: updErr } = await supabase
      .from("nine_box_configuraciones")
      .update({
        ...payloadBase,
        estado_definicion:
          estadoActual === "pendiente_definicion" ? "borrador" : estadoActual,
      })
      .eq("id", actual.id);

    if (updErr) {
      return { ok: false, error: updErr.message };
    }

    if (input.instrumentos.length > 0) {
      const instPayload = input.instrumentos.map((it) => ({
        configuracion_id: actual.id,
        instrumento_id: it.instrumento_id,
        rol_en_modelo: it.rol_en_modelo,
        peso: it.peso,
        obligatorio_para_ubicar: Boolean(it.obligatorio_para_ubicar),
        notas: normalizeOptionalText(it.notas),
      }));
      const { error: upsertErr } = await supabase
        .from("nine_box_config_instrumentos")
        .upsert(instPayload, { onConflict: "configuracion_id,instrumento_id" });
      if (upsertErr) {
        return { ok: false, error: upsertErr.message };
      }
    }

    revalidatePath("/nine-box");
    return {
      ok: true,
      message: `Cambios guardados en borrador v${actual.version}.`,
      data: {
        configId: actual.id,
        version: Number(actual.version),
        creoNuevaVersion: false,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "No se pudo guardar la configuración metodológica.",
    };
  }
}

export async function clonarVersionABorradorAction(
  configId: string,
): Promise<ConfigActionResult<{ configId: string; version: number }>> {
  try {
    const admin = await requireAdmin();
    if (!admin) {
      return { ok: false, error: "Acceso exclusivo de Administrador." };
    }

    const supabase = await createClient();
    const [{ data: orig, error: oErr }, { data: origInsts }] = await Promise.all([
      supabase
        .from("nine_box_configuraciones")
        .select("*")
        .eq("id", configId)
        .single(),
      supabase
        .from("nine_box_config_instrumentos")
        .select("*")
        .eq("configuracion_id", configId),
    ]);

    if (oErr || !orig) {
      return { ok: false, error: "No se encontró la versión a clonar." };
    }

    const nextVersion = await getNextVersion(supabase, orig.programa_id);
    const { data: created, error: insErr } = await supabase
      .from("nine_box_configuraciones")
      .insert({
        programa_id: orig.programa_id,
        version: nextVersion,
        estado_definicion: "borrador",
        formula_escala: orig.formula_escala,
        tratamiento_eva002: orig.tratamiento_eva002,
        incluir_control_eva001: orig.incluir_control_eva001,
        politica_datos_faltantes: orig.politica_datos_faltantes,
        min_completitud_eje_pct: orig.min_completitud_eje_pct,
        pesos_eje_x: orig.pesos_eje_x,
        pesos_eje_y: orig.pesos_eje_y,
        cortes_eje_x: orig.cortes_eje_x,
        cortes_eje_y: orig.cortes_eje_y,
        reglas_readiness: orig.reglas_readiness,
        reglas_brecha: orig.reglas_brecha,
        notas_comite: `Clonado desde v${orig.version}.`,
      })
      .select("id, version")
      .single();

    if (insErr || !created) {
      return { ok: false, error: insErr?.message ?? "Error al clonar versión." };
    }

    if ((origInsts?.length ?? 0) > 0) {
      const payload = (origInsts ?? []).map((it) => ({
        configuracion_id: created.id,
        instrumento_id: it.instrumento_id,
        rol_en_modelo: it.rol_en_modelo,
        peso: it.peso,
        obligatorio_para_ubicar: it.obligatorio_para_ubicar,
        notas: it.notas,
      }));
      const { error: ciErr } = await supabase
        .from("nine_box_config_instrumentos")
        .insert(payload);
      if (ciErr) {
        await supabase
          .from("nine_box_configuraciones")
          .delete()
          .eq("id", created.id);
        return { ok: false, error: ciErr.message };
      }
    }

    revalidatePath("/nine-box");
    return {
      ok: true,
      message: `Versión v${orig.version} clonada como borrador v${created.version}.`,
      data: { configId: created.id, version: Number(created.version) },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Error al clonar versión.",
    };
  }
}

export async function validarConfiguracionAction(
  configId: string,
): Promise<ConfigActionResult> {
  try {
    const admin = await requireAdmin();
    if (!admin) {
      return {
        ok: false,
        error: "Solo el Administrador puede validar oficialmente una configuración.",
      };
    }

    const supabase = await createClient();
    const [{ data: cfg, error: cErr }, { data: cfgInsts }, { data: allInsts }] =
      await Promise.all([
        supabase
          .from("nine_box_configuraciones")
          .select("*")
          .eq("id", configId)
          .single(),
        supabase
          .from("nine_box_config_instrumentos")
          .select("*")
          .eq("configuracion_id", configId),
        supabase.from("evaluaciones_instrumentos").select("id, codigo"),
      ]);

    if (cErr || !cfg) {
      return { ok: false, error: "Configuración no encontrada." };
    }
    if (cfg.estado_definicion === "validado") {
      return { ok: false, error: "Esta versión ya está validada." };
    }
    if (cfg.estado_definicion === "archivado") {
      return {
        ok: false,
        error:
          "No se puede validar una versión archivada directamente. Clónala a borrador primero.",
      };
    }

    const errores: string[] = [];
    const instById = new Map<string, string>();
    for (const i of allInsts ?? []) {
      instById.set(String(i.id), String(i.codigo).toUpperCase());
    }

    // 1. Campos obligatorios
    if (!cfg.formula_escala || !VALID_FORMULAS.has(cfg.formula_escala as FormulaEscalaNineBox)) {
      errores.push("Define formula_escala ('normalizado' o 'bruto').");
    }
    if (
      !cfg.tratamiento_eva002 ||
      !VALID_TRATAMIENTO_EVA002.has(cfg.tratamiento_eva002 as TratamientoEva002)
    ) {
      errores.push(
        "Define tratamiento_eva002 ('solo_alerta', 'modificador_riesgo' o 'complemento_en_potencial').",
      );
    }
    if (
      !cfg.politica_datos_faltantes ||
      !VALID_POLITICAS.has(cfg.politica_datos_faltantes as PoliticaDatosFaltantes)
    ) {
      errores.push("Define politica_datos_faltantes.");
    } else if (cfg.politica_datos_faltantes === "renormalizar_si_minimo") {
      const minPct = Number(cfg.min_completitud_eje_pct);
      if (
        cfg.min_completitud_eje_pct === null ||
        !Number.isFinite(minPct) ||
        minPct <= 0 ||
        minPct > 100
      ) {
        errores.push(
          "min_completitud_eje_pct es obligatorio en (0, 100] cuando la política es 'renormalizar_si_minimo'.",
        );
      }
    }

    // 2. Pesos y ejes (siguiendo exactamente la convención de engine.ts)
    const pesosX = (cfg.pesos_eje_x as PesosEjeConfig | null) ?? {};
    const pesosY = (cfg.pesos_eje_y as PesosEjeConfig | null) ?? {};

    for (const [k, v] of Object.entries(pesosX)) {
      if (v !== null && v !== undefined && (!isFiniteNum(Number(v)) || Number(v) < 0)) {
        errores.push(`Peso inválido o negativo en pesos_eje_x.${k}.`);
      }
    }
    for (const [k, v] of Object.entries(pesosY)) {
      if (v !== null && v !== undefined && (!isFiniteNum(Number(v)) || Number(v) < 0)) {
        errores.push(`Peso inválido o negativo en pesos_eje_y.${k}.`);
      }
    }

    if (pesosX[CLAVE_KPI_EXTERNOS_EJE_X] !== undefined && pesosX[CLAVE_KPI_EXTERNOS_EJE_X] !== null) {
      const wKpi = Number(pesosX[CLAVE_KPI_EXTERNOS_EJE_X]);
      if (!Number.isFinite(wKpi) || wKpi < 0) {
        errores.push(`Peso inválido para ${CLAVE_KPI_EXTERNOS_EJE_X}.`);
      }
    }

    let tieneEjeX = false;
    let tieneEjeY = false;
    let eva002Rol: RolInstrumentoNineBox | null = null;
    let eva002PesoEfectivo: number | null = null;

    for (const ci of cfgInsts ?? []) {
      const codigo = instById.get(String(ci.instrumento_id)) ?? String(ci.instrumento_id);
      const rol = ci.rol_en_modelo as RolInstrumentoNineBox;
      const pesoRow = ci.peso !== null && ci.peso !== undefined ? Number(ci.peso) : null;
      if (pesoRow !== null && (!Number.isFinite(pesoRow) || pesoRow < 0)) {
        errores.push(`Peso inválido o negativo para ${codigo}.`);
      }

      if (rol === "eje_x") {
        const mapVal = pesosX[codigo];
        const w =
          pesoRow !== null
            ? pesoRow
            : mapVal !== null && mapVal !== undefined
              ? Number(mapVal)
              : null;
        if (w !== null && Number.isFinite(w) && w > 0) tieneEjeX = true;
      }

      if (rol === "eje_y") {
        const mapVal = pesosY[codigo];
        const w =
          pesoRow !== null
            ? pesoRow
            : mapVal !== null && mapVal !== undefined
              ? Number(mapVal)
              : null;
        if (w !== null && Number.isFinite(w) && w > 0) tieneEjeY = true;
      }

      if (codigo === "EVA-002") {
        eva002Rol = rol;
        const mapVal = pesosY["EVA-002"];
        eva002PesoEfectivo =
          pesoRow !== null
            ? pesoRow
            : mapVal !== null && mapVal !== undefined
              ? Number(mapVal)
              : null;
      }
    }

    if (!tieneEjeX) {
      errores.push("Asigna al menos un instrumento en Eje X con peso positivo (> 0).");
    }
    if (!tieneEjeY) {
      errores.push("Asigna al menos un instrumento en Eje Y con peso positivo (> 0).");
    }

    // 3. Coherencia estricta de EVA-002 (usa barreras_favorable_pct sin re-invertir)
    const pesoEva002EnMapaY =
      pesosY["EVA-002"] !== null &&
      pesosY["EVA-002"] !== undefined &&
      Number(pesosY["EVA-002"]) > 0;

    if (
      cfg.tratamiento_eva002 === "solo_alerta" ||
      cfg.tratamiento_eva002 === "modificador_riesgo"
    ) {
      if (eva002Rol === "eje_y" || pesoEva002EnMapaY) {
        errores.push(
          `Con tratamiento_eva002 = '${cfg.tratamiento_eva002}', EVA-002 no puede estar en Eje Y ni tener peso en pesos_eje_y.`,
        );
      }
    } else if (cfg.tratamiento_eva002 === "complemento_en_potencial") {
      if (eva002Rol !== "eje_y" || !eva002PesoEfectivo || eva002PesoEfectivo <= 0) {
        errores.push(
          "Con tratamiento_eva002 = 'complemento_en_potencial', EVA-002 debe estar en rol 'eje_y' con peso positivo (integrando barreras_favorable_pct = 100 - % riesgo).",
        );
      }
    }

    // 4. Cortes estrictamente ordenados 0 < bajo_max < medio_max < 100
    validateCortes(cfg.cortes_eje_x as CortesEjeConfig | null, "Eje X", true, errores);
    validateCortes(cfg.cortes_eje_y as CortesEjeConfig | null, "Eje Y", true, errores);

    // 5. Readiness y Brecha si no son NULL
    validateReglasReadiness(cfg.reglas_readiness as ReglasReadinessConfig | null, errores);
    validateReglasBrecha(cfg.reglas_brecha as ReglasBrechaConfig | null, errores);

    if (errores.length > 0) {
      return {
        ok: false,
        error: `No se puede validar v${cfg.version}: ${errores.length} observación(es) pendiente(s).`,
        errores,
      };
    }

    // 6. Promoción atómica lógica con compensación (respetando índice parcial único validado)
    const { data: prevValidada } = await supabase
      .from("nine_box_configuraciones")
      .select("id, version, validado_por, validado_at")
      .eq("programa_id", cfg.programa_id)
      .eq("estado_definicion", "validado")
      .neq("id", cfg.id)
      .maybeSingle();

    if (prevValidada) {
      const { error: archErr } = await supabase
        .from("nine_box_configuraciones")
        .update({ estado_definicion: "archivado" })
        .eq("id", prevValidada.id);
      if (archErr) {
        return {
          ok: false,
          error: `No se pudo archivar la versión validada previa (v${prevValidada.version}): ${archErr.message}`,
        };
      }
    }

    const { error: promErr } = await supabase
      .from("nine_box_configuraciones")
      .update({
        estado_definicion: "validado",
        validado_por: admin.id,
        validado_at: new Date().toISOString(),
      })
      .eq("id", cfg.id);

    if (promErr) {
      // Compensación inmediata para no dejar el programa sin versión validada
      if (prevValidada) {
        const { error: compErr } = await supabase
          .from("nine_box_configuraciones")
          .update({
            estado_definicion: "validado",
            validado_por: prevValidada.validado_por,
            validado_at: prevValidada.validado_at,
          })
          .eq("id", prevValidada.id);
        if (compErr) {
          return {
            ok: false,
            error: `Falló la promoción (${promErr.message}) y la compensación de v${prevValidada.version} (${compErr.message}). Revisar manualmente.`,
          };
        }
      }
      return {
        ok: false,
        error: `No se pudo promover v${cfg.version} a validado (${promErr.message}). La versión previa fue restaurada.`,
      };
    }

    revalidatePath("/nine-box");
    return {
      ok: true,
      message: prevValidada
        ? `Versión v${cfg.version} validada oficialmente. La versión previa v${prevValidada.version} quedó archivada.`
        : `Versión v${cfg.version} validada oficialmente por Administrador.`,
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Error inesperado al validar la versión.",
    };
  }
}

export async function archivarVersionAction(
  configId: string,
): Promise<ConfigActionResult> {
  try {
    const admin = await requireAdmin();
    if (!admin) {
      return { ok: false, error: "Acceso exclusivo de Administrador." };
    }

    const supabase = await createClient();
    const [{ data: cfg, error: cErr }, { data: snaps }] = await Promise.all([
      supabase
        .from("nine_box_configuraciones")
        .select("id, version, estado_definicion")
        .eq("id", configId)
        .single(),
      supabase
        .from("nine_box_snapshots")
        .select("id, ciclo:evaluacion_ciclos (estado)")
        .eq("configuracion_id", configId),
    ]);

    if (cErr || !cfg) {
      return { ok: false, error: "Configuración no encontrada." };
    }
    if (cfg.estado_definicion === "archivado") {
      return { ok: false, error: "Esta versión ya está archivada." };
    }

    const abiertos = (snaps ?? []).filter((s) => {
      const c = Array.isArray(s.ciclo) ? s.ciclo[0] : s.ciclo;
      return c?.estado === "abierto";
    }).length;

    if (abiertos > 0) {
      return {
        ok: false,
        error: `No se puede archivar v${cfg.version} mientras existan ${abiertos} snapshot(s) en ciclos abiertos que la referencien.`,
      };
    }

    const { error: updErr } = await supabase
      .from("nine_box_configuraciones")
      .update({ estado_definicion: "archivado" })
      .eq("id", configId);

    if (updErr) {
      return { ok: false, error: updErr.message };
    }

    revalidatePath("/nine-box");
    return {
      ok: true,
      message: `Versión v${cfg.version} archivada correctamente.`,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "No se pudo archivar la versión.",
    };
  }
}

// -----------------------------------------------------------------------------
// CRUD mínimo (solo admin): Competencias maestras, mapeos y perfiles objetivo
// -----------------------------------------------------------------------------

export async function upsertCompetenciaMaestraAction(input: {
  id?: string;
  codigo: string;
  nombre: string;
  descripcion: string | null;
  categoria: CategoriaCompetencia;
  activa: boolean;
}): Promise<ConfigActionResult> {
  try {
    const admin = await requireAdmin();
    if (!admin) return { ok: false, error: "Acceso exclusivo de Administrador." };

    const codigo = input.codigo.trim().toUpperCase();
    const nombre = input.nombre.trim();
    if (!codigo || !nombre) {
      return { ok: false, error: "Código y nombre son obligatorios." };
    }
    if (!VALID_CATEGORIAS_COMP.has(input.categoria)) {
      return { ok: false, error: "Categoría de competencia no válida." };
    }

    const supabase = await createClient();
    const payload = {
      codigo,
      nombre,
      descripcion: normalizeOptionalText(input.descripcion),
      categoria: input.categoria,
      activa: Boolean(input.activa),
    };

    const res = input.id
      ? await supabase.from("competencias_maestras").update(payload).eq("id", input.id)
      : await supabase.from("competencias_maestras").insert(payload);

    if (res.error) {
      if (res.error.code === "23505") {
        return { ok: false, error: `Ya existe una competencia con el código ${codigo}.` };
      }
      return { ok: false, error: res.error.message };
    }

    revalidatePath("/nine-box");
    return {
      ok: true,
      message: input.id ? "Competencia actualizada." : "Competencia creada.",
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Error al guardar competencia.",
    };
  }
}

export async function deleteCompetenciaMaestraAction(
  id: string,
): Promise<ConfigActionResult> {
  try {
    const admin = await requireAdmin();
    if (!admin) return { ok: false, error: "Acceso exclusivo de Administrador." };
    const supabase = await createClient();
    const { error } = await supabase.from("competencias_maestras").delete().eq("id", id);
    if (error) {
      return { ok: false, error: error.message };
    }
    revalidatePath("/nine-box");
    return { ok: true, message: "Competencia eliminada." };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Error al eliminar competencia.",
    };
  }
}

export async function upsertCompetenciaMapeoAction(input: {
  id?: string;
  competencia_id: string;
  instrumento_id: string;
  dimension_normalizada: string | null;
  subdimension_normalizada: string | null;
  peso_en_competencia: number | null;
  rol_aporte: RolAporteCompetencia;
  activo: boolean;
}): Promise<ConfigActionResult> {
  try {
    const admin = await requireAdmin();
    if (!admin) return { ok: false, error: "Acceso exclusivo de Administrador." };

    if (!input.competencia_id || !input.instrumento_id) {
      return { ok: false, error: "Selecciona competencia e instrumento." };
    }
    if (!VALID_ROLES_APORTE.has(input.rol_aporte)) {
      return { ok: false, error: "Rol de aporte no válido." };
    }
    if (
      input.peso_en_competencia !== null &&
      (!isFiniteNum(input.peso_en_competencia) || input.peso_en_competencia < 0)
    ) {
      return { ok: false, error: "El peso en competencia debe ser numérico y >= 0." };
    }

    const payload = {
      competencia_id: input.competencia_id,
      instrumento_id: input.instrumento_id,
      dimension_normalizada: normalizeDimKey(input.dimension_normalizada),
      subdimension_normalizada: normalizeDimKey(input.subdimension_normalizada),
      peso_en_competencia: input.peso_en_competencia,
      rol_aporte: input.rol_aporte,
      activo: Boolean(input.activo),
    };

    const supabase = await createClient();
    const res = input.id
      ? await supabase
          .from("competencias_dimension_mapeo")
          .update(payload)
          .eq("id", input.id)
      : await supabase.from("competencias_dimension_mapeo").insert(payload);

    if (res.error) {
      if (res.error.code === "23505") {
        return {
          ok: false,
          error:
            "Ya existe un mapeo idéntico para esa competencia, instrumento, dimensión y subdimensión (incluyendo valores NULL).",
        };
      }
      return { ok: false, error: res.error.message };
    }

    revalidatePath("/nine-box");
    return {
      ok: true,
      message: input.id ? "Mapeo actualizado." : "Mapeo registrado.",
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Error al guardar mapeo.",
    };
  }
}

export async function deleteCompetenciaMapeoAction(
  id: string,
): Promise<ConfigActionResult> {
  try {
    const admin = await requireAdmin();
    if (!admin) return { ok: false, error: "Acceso exclusivo de Administrador." };
    const supabase = await createClient();
    const { error } = await supabase
      .from("competencias_dimension_mapeo")
      .delete()
      .eq("id", id);
    if (error) return { ok: false, error: error.message };
    revalidatePath("/nine-box");
    return { ok: true, message: "Mapeo eliminado." };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Error al eliminar mapeo.",
    };
  }
}

export async function upsertPerfilObjetivoAction(input: {
  id?: string;
  programa_id: string;
  competencia_id: string;
  nivel_esperado_pct: number | null;
  es_critica: boolean;
  prioridad: PrioridadCompetenciaObjetivo;
  activo: boolean;
}): Promise<ConfigActionResult> {
  try {
    const admin = await requireAdmin();
    if (!admin) return { ok: false, error: "Acceso exclusivo de Administrador." };

    if (!input.programa_id || !input.competencia_id) {
      return { ok: false, error: "Programa y competencia son obligatorios." };
    }
    if (!VALID_PRIORIDADES.has(input.prioridad)) {
      return { ok: false, error: "Prioridad no válida." };
    }
    if (
      input.nivel_esperado_pct !== null &&
      (!isFiniteNum(input.nivel_esperado_pct) ||
        input.nivel_esperado_pct < 0 ||
        input.nivel_esperado_pct > 100)
    ) {
      return { ok: false, error: "nivel_esperado_pct debe estar entre 0 y 100 (o vacío)." };
    }

    const payload = {
      programa_id: input.programa_id,
      competencia_id: input.competencia_id,
      nivel_esperado_pct: input.nivel_esperado_pct,
      es_critica: Boolean(input.es_critica),
      prioridad: input.prioridad,
      activo: Boolean(input.activo),
    };

    const supabase = await createClient();
    const res = input.id
      ? await supabase
          .from("perfiles_objetivo_competencias")
          .update(payload)
          .eq("id", input.id)
      : await supabase.from("perfiles_objetivo_competencias").insert(payload);

    if (res.error) {
      if (res.error.code === "23505") {
        return {
          ok: false,
          error: "Esa competencia ya forma parte del perfil objetivo de este programa.",
        };
      }
      return { ok: false, error: res.error.message };
    }

    revalidatePath("/nine-box");
    return {
      ok: true,
      message: input.id
        ? "Perfil objetivo actualizado."
        : "Competencia agregada al perfil objetivo.",
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Error al guardar perfil objetivo.",
    };
  }
}

export async function deletePerfilObjetivoAction(
  id: string,
): Promise<ConfigActionResult> {
  try {
    const admin = await requireAdmin();
    if (!admin) return { ok: false, error: "Acceso exclusivo de Administrador." };
    const supabase = await createClient();
    const { error } = await supabase
      .from("perfiles_objetivo_competencias")
      .delete()
      .eq("id", id);
    if (error) return { ok: false, error: error.message };
    revalidatePath("/nine-box");
    return { ok: true, message: "Entrada de perfil objetivo eliminada." };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Error al eliminar entrada.",
    };
  }
}
