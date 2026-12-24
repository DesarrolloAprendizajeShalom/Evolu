"use server";

import { revalidatePath } from "next/cache";
import { checkModuleAccess } from "@/lib/auth";
import { normalizeDni } from "@/lib/auth-identifiers";
import { CUADRANTES_POR_CODIGO } from "@/lib/nine-box/constants";
import { calcularNineBoxParticipante } from "@/lib/nine-box/engine";
import type {
  CortesEjeConfig,
  FormulaEscalaNineBox,
  KpiOperativoInput,
  NineBoxConfigInstrumentoMotor,
  NineBoxConfiguracionMotor,
  PesosEjeConfig,
  PoliticaDatosFaltantes,
  ReglasBrechaConfig,
  ReglasReadinessConfig,
  ResultadoInstrumentoInput,
  ResultadoNineBoxParticipante,
  RolInstrumentoNineBox,
  TratamientoEva002,
} from "@/lib/nine-box/types";
import type {
  CodigoKpiOperativo,
  CompetenciaDimensionMapeo,
  CompetenciaMaestra,
  PerfilObjetivoCompetencia,
  TipoCicloEvaluacion,
} from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

export interface CicloActionResult<T = undefined> {
  ok: boolean;
  message?: string;
  error?: string;
  errores?: string[];
  data?: T;
}

const VALID_TIPOS_CICLO = new Set<TipoCicloEvaluacion>([
  "seleccion",
  "reevaluacion",
  "calibracion",
]);
const VALID_CODIGOS_KPI = new Set<CodigoKpiOperativo>([
  "cumplimiento",
  "calidad",
  "autonomia",
  "evolucion",
  "tickets",
  "otro",
]);

function revalidateCiclosPaths() {
  revalidatePath("/nine-box");
  revalidatePath("/talento");
  revalidatePath("/sucesion");
  revalidatePath("/desarrollo");
  revalidatePath("/dashboard-postulaciones");
}

// -----------------------------------------------------------------------------
// 1. Gestión de evaluacion_ciclos
// -----------------------------------------------------------------------------

export async function crearCicloAction(input: {
  programaId: string;
  codigo: string;
  nombre: string;
  tipo: TipoCicloEvaluacion;
  fechaInicio: string;
  fechaFin: string;
  descripcion?: string | null;
}): Promise<CicloActionResult<{ id: string }>> {
  try {
    const access = await checkModuleAccess(["admin", "desarrollador"]);
    if (!access.allowed) {
      return { ok: false, error: "Acceso denegado." };
    }

    const codigo = input.codigo.trim().toUpperCase();
    const nombre = input.nombre.trim();
    if (!input.programaId || !codigo || !nombre) {
      return { ok: false, error: "Programa, código y nombre son obligatorios." };
    }
    if (!VALID_TIPOS_CICLO.has(input.tipo)) {
      return { ok: false, error: "Tipo de ciclo no válido." };
    }
    if (!input.fechaInicio || !input.fechaFin || input.fechaFin < input.fechaInicio) {
      return {
        ok: false,
        error: "La fecha de fin debe ser igual o posterior a la fecha de inicio.",
      };
    }

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("evaluacion_ciclos")
      .insert({
        programa_id: input.programaId,
        codigo,
        nombre,
        tipo: input.tipo,
        fecha_inicio: input.fechaInicio,
        fecha_fin: input.fechaFin,
        estado: "planificado",
        descripcion: input.descripcion?.trim() || null,
      })
      .select("id")
      .single();

    if (error || !data) {
      if (error?.code === "23505") {
        return { ok: false, error: `Ya existe un ciclo con código ${codigo}.` };
      }
      return { ok: false, error: error?.message ?? "No se pudo crear el ciclo." };
    }

    revalidateCiclosPaths();
    return {
      ok: true,
      message: `Ciclo ${codigo} creado en estado planificado.`,
      data: { id: data.id },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Error al crear ciclo.",
    };
  }
}

export async function editarCicloAction(input: {
  id: string;
  nombre: string;
  fechaInicio: string;
  fechaFin: string;
  descripcion?: string | null;
}): Promise<CicloActionResult> {
  try {
    const access = await checkModuleAccess(["admin", "desarrollador"]);
    if (!access.allowed) return { ok: false, error: "Acceso denegado." };

    if (!input.nombre.trim()) {
      return { ok: false, error: "El nombre del ciclo es obligatorio." };
    }
    if (!input.fechaInicio || !input.fechaFin || input.fechaFin < input.fechaInicio) {
      return {
        ok: false,
        error: "La fecha de fin debe ser igual o posterior a la fecha de inicio.",
      };
    }

    const supabase = await createClient();
    const { data: actual } = await supabase
      .from("evaluacion_ciclos")
      .select("estado")
      .eq("id", input.id)
      .maybeSingle();

    if (!actual) return { ok: false, error: "Ciclo no encontrado." };
    if (actual.estado === "cerrado") {
      return { ok: false, error: "No se puede editar un ciclo cerrado." };
    }

    const { error } = await supabase
      .from("evaluacion_ciclos")
      .update({
        nombre: input.nombre.trim(),
        fecha_inicio: input.fechaInicio,
        fecha_fin: input.fechaFin,
        descripcion: input.descripcion?.trim() || null,
      })
      .eq("id", input.id);

    if (error) return { ok: false, error: error.message };
    revalidateCiclosPaths();
    return { ok: true, message: "Ciclo actualizado." };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Error al actualizar ciclo.",
    };
  }
}

export async function abrirCicloAction(
  cicloId: string,
): Promise<CicloActionResult> {
  try {
    const access = await checkModuleAccess(["admin", "desarrollador"]);
    if (!access.allowed) return { ok: false, error: "Acceso denegado." };

    const supabase = await createClient();
    const { data: actual } = await supabase
      .from("evaluacion_ciclos")
      .select("codigo, estado")
      .eq("id", cicloId)
      .maybeSingle();

    if (!actual) return { ok: false, error: "Ciclo no encontrado." };
    if (actual.estado !== "planificado") {
      return {
        ok: false,
        error: `Solo se puede abrir un ciclo en estado planificado (actual: ${actual.estado}).`,
      };
    }

    const { error } = await supabase
      .from("evaluacion_ciclos")
      .update({ estado: "abierto" })
      .eq("id", cicloId);

    if (error) return { ok: false, error: error.message };
    revalidateCiclosPaths();
    return { ok: true, message: `Ciclo ${actual.codigo} abierto para operación.` };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Error al abrir ciclo.",
    };
  }
}

export async function cerrarCicloAction(
  cicloId: string,
): Promise<CicloActionResult> {
  try {
    // Cierre definitivo e irreversible reservado exclusivamente a admin
    const access = await checkModuleAccess(["admin"]);
    if (!access.allowed) {
      return {
        ok: false,
        error: "Solo el Administrador puede cerrar definitivamente un ciclo.",
      };
    }

    const supabase = await createClient();
    const { data: actual } = await supabase
      .from("evaluacion_ciclos")
      .select("codigo, estado")
      .eq("id", cicloId)
      .maybeSingle();

    if (!actual) return { ok: false, error: "Ciclo no encontrado." };
    if (actual.estado !== "abierto") {
      return {
        ok: false,
        error: `Solo se puede cerrar un ciclo abierto (actual: ${actual.estado}).`,
      };
    }

    const { error } = await supabase
      .from("evaluacion_ciclos")
      .update({ estado: "cerrado" })
      .eq("id", cicloId);

    if (error) return { ok: false, error: error.message };
    revalidateCiclosPaths();
    return {
      ok: true,
      message: `Ciclo ${actual.codigo} cerrado definitivamente. Sus snapshots y KPIs ahora son inmutables.`,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Error al cerrar ciclo.",
    };
  }
}

// -----------------------------------------------------------------------------
// 2. Gestión de participantes_kpis_operativos (individual y carga masiva)
// -----------------------------------------------------------------------------

export async function upsertKpiOperativoAction(input: {
  id?: string;
  cicloId: string;
  dni?: string;
  colaboradorId?: string;
  postulacionId?: string | null;
  codigoKpi: CodigoKpiOperativo;
  nombreKpi: string;
  valorObtenido?: number | null;
  meta?: number | null;
  porcentajeCumplimiento: number;
  porcentajeNormalizado?: number | null;
  fuente?: string | null;
  observaciones?: string | null;
}): Promise<CicloActionResult> {
  try {
    const access = await checkModuleAccess(["admin", "desarrollador"]);
    if (!access.allowed || !access.systemUser) {
      return { ok: false, error: "Acceso denegado." };
    }

    if (!VALID_CODIGOS_KPI.has(input.codigoKpi)) {
      return { ok: false, error: "Código de KPI no válido." };
    }
    if (!input.nombreKpi.trim()) {
      return { ok: false, error: "El nombre del KPI es obligatorio." };
    }
    if (
      !Number.isFinite(input.porcentajeCumplimiento) ||
      input.porcentajeCumplimiento < 0
    ) {
      return {
        ok: false,
        error: "porcentaje_cumplimiento debe ser numérico y >= 0 (sin tope en 100%).",
      };
    }
    if (
      input.porcentajeNormalizado !== null &&
      input.porcentajeNormalizado !== undefined &&
      (!Number.isFinite(input.porcentajeNormalizado) ||
        input.porcentajeNormalizado < 0 ||
        input.porcentajeNormalizado > 100)
    ) {
      return {
        ok: false,
        error: "porcentaje_normalizado debe estar entre 0 y 100 (o vacío).",
      };
    }

    const supabase = await createClient();
    const { data: ciclo } = await supabase
      .from("evaluacion_ciclos")
      .select("estado")
      .eq("id", input.cicloId)
      .maybeSingle();

    if (!ciclo) return { ok: false, error: "Ciclo no encontrado." };
    if (ciclo.estado === "cerrado") {
      return {
        ok: false,
        error: "No se pueden agregar ni editar KPIs en un ciclo cerrado.",
      };
    }

    let colaboradorId = input.colaboradorId?.trim() || "";
    if (!colaboradorId && input.dni) {
      const dni = normalizeDni(input.dni);
      const { data: colab } = await supabase
        .from("padron_colaboradores")
        .select("id")
        .eq("dni", dni)
        .maybeSingle();
      if (!colab) {
        return {
          ok: false,
          error: `No se encontró el documento ${dni} en padron_colaboradores.`,
        };
      }
      colaboradorId = colab.id;
    }
    if (!colaboradorId) {
      return { ok: false, error: "Indica el DNI/CE o colaborador." };
    }

    const payload = {
      ciclo_id: input.cicloId,
      colaborador_id: colaboradorId,
      postulacion_id: input.postulacionId || null,
      codigo_kpi: input.codigoKpi,
      nombre_kpi: input.nombreKpi.trim(),
      valor_obtenido:
        input.valorObtenido !== undefined ? input.valorObtenido : null,
      meta: input.meta !== undefined ? input.meta : null,
      porcentaje_cumplimiento: Number(input.porcentajeCumplimiento),
      porcentaje_normalizado:
        input.porcentajeNormalizado !== undefined
          ? input.porcentajeNormalizado
          : null,
      fuente: input.fuente?.trim() || null,
      registrado_por: access.systemUser.id,
      observaciones: input.observaciones?.trim() || null,
    };

    const res = input.id
      ? await supabase
          .from("participantes_kpis_operativos")
          .update(payload)
          .eq("id", input.id)
      : await supabase.from("participantes_kpis_operativos").insert(payload);

    if (res.error) return { ok: false, error: res.error.message };
    revalidateCiclosPaths();
    return {
      ok: true,
      message: input.id ? "KPI operativo actualizado." : "KPI operativo registrado.",
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Error al guardar KPI.",
    };
  }
}

export async function eliminarKpiOperativoAction(
  id: string,
): Promise<CicloActionResult> {
  try {
    const access = await checkModuleAccess(["admin"]);
    if (!access.allowed) {
      return { ok: false, error: "Solo el Administrador puede eliminar KPIs." };
    }
    const supabase = await createClient();
    const { error } = await supabase
      .from("participantes_kpis_operativos")
      .delete()
      .eq("id", id);
    if (error) return { ok: false, error: error.message };
    revalidateCiclosPaths();
    return { ok: true, message: "KPI operativo eliminado." };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Error al eliminar KPI.",
    };
  }
}

export async function validarDnisKpisAction(
  dnis: string[],
): Promise<CicloActionResult<{ encontrados: Record<string, string> }>> {
  try {
    const access = await checkModuleAccess(["admin", "desarrollador"]);
    if (!access.allowed) return { ok: false, error: "Acceso denegado." };

    const limpios = Array.from(
      new Set(dnis.map((d) => normalizeDni(d)).filter(Boolean)),
    );
    if (limpios.length === 0) {
      return { ok: true, data: { encontrados: {} } };
    }

    const supabase = await createClient();
    const encontrados: Record<string, string> = {};
    for (let i = 0; i < limpios.length; i += 250) {
      const chunk = limpios.slice(i, i + 250);
      const { data } = await supabase
        .from("padron_colaboradores")
        .select("dni, nombres_apellidos")
        .in("dni", chunk);
      for (const row of data ?? []) {
        encontrados[String(row.dni)] = String(row.nombres_apellidos);
      }
    }

    return { ok: true, data: { encontrados } };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Error al validar DNIs.",
    };
  }
}

export interface BulkKpiRowInput {
  fila: number;
  dni: string;
  codigo_kpi: string;
  nombre_kpi: string;
  valor_obtenido: number | null;
  meta: number | null;
  porcentaje_cumplimiento: number;
  porcentaje_normalizado: number | null;
  fuente: string | null;
  observaciones: string | null;
}

export async function importarKpisMasivoAction(input: {
  cicloId: string;
  rows: BulkKpiRowInput[];
}): Promise<CicloActionResult<{ insertados: number; errores: string[] }>> {
  try {
    const access = await checkModuleAccess(["admin", "desarrollador"]);
    if (!access.allowed || !access.systemUser) {
      return { ok: false, error: "Acceso denegado." };
    }
    if (!input.cicloId || input.rows.length === 0) {
      return { ok: false, error: "Selecciona un ciclo y filas válidas." };
    }

    const supabase = await createClient();
    const { data: ciclo } = await supabase
      .from("evaluacion_ciclos")
      .select("estado")
      .eq("id", input.cicloId)
      .maybeSingle();

    if (!ciclo) return { ok: false, error: "Ciclo no encontrado." };
    if (ciclo.estado === "cerrado") {
      return { ok: false, error: "El ciclo está cerrado; no admite importaciones." };
    }

    const dnis = Array.from(
      new Set(input.rows.map((r) => normalizeDni(r.dni)).filter(Boolean)),
    );
    const colabPorDni = new Map<string, string>();
    for (let i = 0; i < dnis.length; i += 250) {
      const chunk = dnis.slice(i, i + 250);
      const { data } = await supabase
        .from("padron_colaboradores")
        .select("id, dni")
        .in("dni", chunk);
      for (const c of data ?? []) {
        colabPorDni.set(String(c.dni), String(c.id));
      }
    }

    const errores: string[] = [];
    const payload: Array<Record<string, unknown>> = [];

    for (const r of input.rows) {
      const dni = normalizeDni(r.dni);
      const colabId = colabPorDni.get(dni);
      if (!colabId) {
        errores.push(`Fila ${r.fila}: DNI/CE ${dni || "(vacío)"} no existe en padrón.`);
        continue;
      }
      const cod = r.codigo_kpi.trim().toLowerCase() as CodigoKpiOperativo;
      if (!VALID_CODIGOS_KPI.has(cod)) {
        errores.push(`Fila ${r.fila}: codigo_kpi '${r.codigo_kpi}' no válido.`);
        continue;
      }
      if (!r.nombre_kpi.trim()) {
        errores.push(`Fila ${r.fila}: nombre_kpi vacío.`);
        continue;
      }
      if (
        !Number.isFinite(r.porcentaje_cumplimiento) ||
        r.porcentaje_cumplimiento < 0
      ) {
        errores.push(`Fila ${r.fila}: porcentaje_cumplimiento inválido (< 0 o NaN).`);
        continue;
      }
      if (
        r.porcentaje_normalizado !== null &&
        (!Number.isFinite(r.porcentaje_normalizado) ||
          r.porcentaje_normalizado < 0 ||
          r.porcentaje_normalizado > 100)
      ) {
        errores.push(`Fila ${r.fila}: porcentaje_normalizado fuera de [0, 100].`);
        continue;
      }

      payload.push({
        ciclo_id: input.cicloId,
        colaborador_id: colabId,
        codigo_kpi: cod,
        nombre_kpi: r.nombre_kpi.trim(),
        valor_obtenido: r.valor_obtenido,
        meta: r.meta,
        porcentaje_cumplimiento: r.porcentaje_cumplimiento,
        porcentaje_normalizado: r.porcentaje_normalizado,
        fuente: r.fuente?.trim() || null,
        observaciones: r.observaciones?.trim() || null,
        registrado_por: access.systemUser.id,
      });
    }

    if (payload.length === 0) {
      return {
        ok: false,
        error: "Ninguna fila pasó la validación.",
        errores,
      };
    }

    let insertados = 0;
    for (let i = 0; i < payload.length; i += 200) {
      const slice = payload.slice(i, i + 200);
      const { error } = await supabase
        .from("participantes_kpis_operativos")
        .insert(slice);
      if (error) {
        errores.push(`Error en lote ${Math.floor(i / 200) + 1}: ${error.message}`);
      } else {
        insertados += slice.length;
      }
    }

    revalidateCiclosPaths();
    return {
      ok: insertados > 0,
      message: `Se importaron ${insertados} KPI(s)${errores.length > 0 ? ` con ${errores.length} observación(es).` : "."}`,
      errores,
      data: { insertados, errores },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Error al importar KPIs.",
    };
  }
}

// -----------------------------------------------------------------------------
// 3. Previsualización y Emisión atómica de snapshots Nine Box
// -----------------------------------------------------------------------------

interface ParticipanteCalculado {
  colaborador_id: string;
  postulacion_id: string | null;
  agencia_snapshot: string | null;
  evaluador_snapshot_id: string | null;
  fuente_evaluaciones: "ciclo" | "legacy_sin_ciclo" | "mixto" | "ninguna";
  resultado: ResultadoNineBoxParticipante;
}

async function calcularParticipantesCiclo(
  supabase: Awaited<ReturnType<typeof createClient>>,
  cicloId: string,
): Promise<
  | {
      ok: false;
      error: string;
    }
  | {
      ok: true;
      ciclo: { id: string; codigo: string; estado: string; programa_id: string };
      configId: string;
      configVersion: number;
      participantes: ParticipanteCalculado[];
    }
> {
  const { data: ciclo } = await supabase
    .from("evaluacion_ciclos")
    .select("id, codigo, estado, programa_id")
    .eq("id", cicloId)
    .maybeSingle();

  if (!ciclo) {
    return { ok: false, error: "Ciclo no encontrado." };
  }

  // Bloqueo estricto: exigir configuración validada por D&A
  const { data: cfgValidada } = await supabase
    .from("nine_box_configuraciones")
    .select("*")
    .eq("programa_id", ciclo.programa_id)
    .eq("estado_definicion", "validado")
    .maybeSingle();

  if (!cfgValidada) {
    return {
      ok: false,
      error:
        "El programa aún no cuenta con una configuración metodológica validada por D&A.",
    };
  }

  const [
    cfgInstRes,
    allInstRes,
    asigCicloRes,
    asigLegacyRes,
    kpisRes,
    compRes,
    mapeosRes,
    perfilRes,
    progRes,
  ] = await Promise.all([
    supabase
      .from("nine_box_config_instrumentos")
      .select("*")
      .eq("configuracion_id", cfgValidada.id),
    supabase
      .from("evaluaciones_instrumentos")
      .select("id, codigo, es_lectura_riesgo"),
    supabase
      .from("evaluaciones_asignaciones")
      .select("*")
      .eq("ciclo_id", ciclo.id)
      .eq("estado", "completada"),
    supabase
      .from("evaluaciones_asignaciones")
      .select("*")
      .is("ciclo_id", null)
      .eq("estado", "completada"),
    supabase
      .from("participantes_kpis_operativos")
      .select("*")
      .eq("ciclo_id", ciclo.id),
    supabase.from("competencias_maestras").select("*"),
    supabase
      .from("competencias_dimension_mapeo")
      .select("*")
      .eq("activo", true),
    supabase
      .from("perfiles_objetivo_competencias")
      .select("*")
      .eq("programa_id", ciclo.programa_id)
      .eq("activo", true),
    supabase
      .from("programas_talento")
      .select("puesto_destino")
      .eq("id", ciclo.programa_id)
      .maybeSingle(),
  ]);

  const instMap = new Map(
    (allInstRes.data ?? []).map((i) => [
      String(i.id),
      {
        codigo: String(i.codigo),
        es_lectura_riesgo: Boolean(i.es_lectura_riesgo),
      },
    ]),
  );

  const instrumentosConfig: NineBoxConfigInstrumentoMotor[] = (
    cfgInstRes.data ?? []
  ).map((ci) => {
    const meta = instMap.get(String(ci.instrumento_id));
    return {
      instrumento_id: String(ci.instrumento_id),
      codigo: meta?.codigo ?? String(ci.instrumento_id),
      rol_en_modelo: ci.rol_en_modelo as RolInstrumentoNineBox,
      peso: ci.peso !== null && ci.peso !== undefined ? Number(ci.peso) : null,
      obligatorio_para_ubicar: Boolean(ci.obligatorio_para_ubicar),
    };
  });

  const configMotor: NineBoxConfiguracionMotor = {
    id: cfgValidada.id,
    programa_id: cfgValidada.programa_id,
    version: Number(cfgValidada.version),
    estado_definicion: "validado",
    formula_escala: cfgValidada.formula_escala as FormulaEscalaNineBox | null,
    tratamiento_eva002: cfgValidada.tratamiento_eva002 as TratamientoEva002 | null,
    incluir_control_eva001: Boolean(cfgValidada.incluir_control_eva001),
    politica_datos_faltantes:
      cfgValidada.politica_datos_faltantes as PoliticaDatosFaltantes | null,
    min_completitud_eje_pct:
      cfgValidada.min_completitud_eje_pct !== null
        ? Number(cfgValidada.min_completitud_eje_pct)
        : null,
    pesos_eje_x: (cfgValidada.pesos_eje_x as PesosEjeConfig | null) ?? null,
    pesos_eje_y: (cfgValidada.pesos_eje_y as PesosEjeConfig | null) ?? null,
    cortes_eje_x: (cfgValidada.cortes_eje_x as CortesEjeConfig | null) ?? null,
    cortes_eje_y: (cfgValidada.cortes_eje_y as CortesEjeConfig | null) ?? null,
    reglas_readiness:
      (cfgValidada.reglas_readiness as ReglasReadinessConfig | null) ?? null,
    reglas_brecha:
      (cfgValidada.reglas_brecha as ReglasBrechaConfig | null) ?? null,
  };

  // Determinar universo de colaboradores: asignaciones del ciclo + KPIs del ciclo + legacy sin ciclo del mismo puesto destino
  const colabIds = new Set<string>();
  const asigPorColabCiclo = new Map<string, Array<Record<string, unknown>>>();
  const asigPorColabLegacy = new Map<string, Array<Record<string, unknown>>>();
  const kpisPorColab = new Map<string, KpiOperativoInput[]>();

  for (const a of (asigCicloRes.data ?? []) as Array<Record<string, unknown>>) {
    const cid = String(a.colaborador_id);
    colabIds.add(cid);
    const list = asigPorColabCiclo.get(cid) ?? [];
    list.push(a);
    asigPorColabCiclo.set(cid, list);
  }

  for (const a of (asigLegacyRes.data ?? []) as Array<Record<string, unknown>>) {
    const cid = String(a.colaborador_id);
    const list = asigPorColabLegacy.get(cid) ?? [];
    list.push(a);
    asigPorColabLegacy.set(cid, list);
  }

  for (const k of kpisRes.data ?? []) {
    const cid = String(k.colaborador_id);
    colabIds.add(cid);
    const list = kpisPorColab.get(cid) ?? [];
    list.push({
      id: String(k.id),
      codigo_kpi: k.codigo_kpi as CodigoKpiOperativo,
      nombre_kpi: String(k.nombre_kpi),
      valor_obtenido:
        k.valor_obtenido !== null && k.valor_obtenido !== undefined
          ? Number(k.valor_obtenido)
          : null,
      meta: k.meta !== null && k.meta !== undefined ? Number(k.meta) : null,
      porcentaje_cumplimiento: Number(k.porcentaje_cumplimiento ?? 0),
      porcentaje_normalizado:
        k.porcentaje_normalizado !== null && k.porcentaje_normalizado !== undefined
          ? Number(k.porcentaje_normalizado)
          : null,
    });
    kpisPorColab.set(cid, list);
  }

  // Si aún no hay asignaciones con ciclo_id, incluir postulaciones vigentes del mismo puesto destino
  const puestoDestinoUpper = String(progRes.data?.puesto_destino ?? "")
    .trim()
    .toUpperCase();
  const postPorColab = new Map<
    string,
    { id: string; agencia_snapshot: string | null; encargado_asignado_id: string | null }
  >();

  const { data: postRows } = await supabase
    .from("postulaciones")
    .select(
      "id, colaborador_id, agencia_snapshot, encargado_asignado_id, detalle_validacion_auto, oportunidad:oportunidades_internas (puesto_objetivo)",
    )
    .eq("estado", "aprobada");

  for (const p of postRows ?? []) {
    const op = Array.isArray(p.oportunidad) ? p.oportunidad[0] : p.oportunidad;
    const po = String(
      op?.puesto_objetivo ??
        (p.detalle_validacion_auto as Record<string, unknown>)?.puesto_objetivo ??
        "",
    )
      .trim()
      .toUpperCase();
    const matchProg = !puestoDestinoUpper || po === puestoDestinoUpper;
    if (matchProg) {
      postPorColab.set(String(p.colaborador_id), {
        id: String(p.id),
        agencia_snapshot: (p.agencia_snapshot as string | null) ?? null,
        encargado_asignado_id: (p.encargado_asignado_id as string | null) ?? null,
      });
      if (asigPorColabLegacy.has(String(p.colaborador_id))) {
        colabIds.add(String(p.colaborador_id));
      }
    }
  }

  const participantes: ParticipanteCalculado[] = [];
  for (const colabId of colabIds) {
    const delCiclo = asigPorColabCiclo.get(colabId) ?? [];
    const delLegacy = asigPorColabLegacy.get(colabId) ?? [];

    // Prioriza evaluaciones propias del ciclo; complementa solo instrumentos no evaluados aún con legacy sin ciclo
    const mergedByInst = new Map<string, Record<string, unknown>>();
    for (const a of delLegacy) {
      mergedByInst.set(String(a.instrumento_id), a);
    }
    for (const a of delCiclo) {
      mergedByInst.set(String(a.instrumento_id), a);
    }

    const fuente: ParticipanteCalculado["fuente_evaluaciones"] =
      delCiclo.length > 0 && delLegacy.length > 0
        ? "mixto"
        : delCiclo.length > 0
          ? "ciclo"
          : delLegacy.length > 0
            ? "legacy_sin_ciclo"
            : "ninguna";

    const resultados: ResultadoInstrumentoInput[] = [];
    for (const a of mergedByInst.values()) {
      const meta = instMap.get(String(a.instrumento_id));
      if (!meta) continue;
      resultados.push({
        instrumento_id: String(a.instrumento_id),
        codigo: meta.codigo,
        es_lectura_riesgo: meta.es_lectura_riesgo,
        estado: "completada",
        puntaje_obtenido:
          a.puntaje_bruto_obtenido !== null && a.puntaje_bruto_obtenido !== undefined
            ? Number(a.puntaje_bruto_obtenido)
            : null,
        min_posible:
          a.min_posible !== null && a.min_posible !== undefined
            ? Number(a.min_posible)
            : null,
        max_posible:
          a.max_posible !== null && a.max_posible !== undefined
            ? Number(a.max_posible)
            : null,
        puntaje_bruto_pct:
          a.puntaje_bruto_pct !== null && a.puntaje_bruto_pct !== undefined
            ? Number(a.puntaje_bruto_pct)
            : null,
        puntaje_normalizado_pct:
          a.puntaje_normalizado_pct !== null && a.puntaje_normalizado_pct !== undefined
            ? Number(a.puntaje_normalizado_pct)
            : null,
        puntaje_riesgo_pct:
          a.puntaje_riesgo_pct !== null && a.puntaje_riesgo_pct !== undefined
            ? Number(a.puntaje_riesgo_pct)
            : null,
        puntaje_favorable_pct:
          a.puntaje_favorable_pct !== null && a.puntaje_favorable_pct !== undefined
            ? Number(a.puntaje_favorable_pct)
            : null,
        tiene_alerta_critica: Boolean(a.tiene_alerta_critica),
      });
    }

    const postInfo = postPorColab.get(colabId) ?? null;
    const calc = calcularNineBoxParticipante({
      programa_id: ciclo.programa_id,
      ciclo_id: ciclo.id,
      colaborador_id: colabId,
      postulacion_id: postInfo?.id ?? null,
      config: configMotor,
      instrumentos_config: instrumentosConfig,
      resultados,
      kpis_operativos: kpisPorColab.get(colabId) ?? [],
      competencias_maestras: (compRes.data ?? []) as CompetenciaMaestra[],
      mapeos_competencias: (mapeosRes.data ?? []) as CompetenciaDimensionMapeo[],
      perfil_objetivo: (perfilRes.data ?? []) as PerfilObjetivoCompetencia[],
    });

    participantes.push({
      colaborador_id: colabId,
      postulacion_id: postInfo?.id ?? null,
      agencia_snapshot: postInfo?.agencia_snapshot ?? null,
      evaluador_snapshot_id: postInfo?.encargado_asignado_id ?? null,
      fuente_evaluaciones: fuente,
      resultado: calc,
    });
  }

  return {
    ok: true,
    ciclo,
    configId: cfgValidada.id,
    configVersion: Number(cfgValidada.version),
    participantes,
  };
}

export async function previsualizarCicloAction(cicloId: string): Promise<
  CicloActionResult<{
    configVersion: number;
    total: number;
    completos: number;
    incompletos: number;
    sinDatos: number;
    muestra: Array<{
      colaborador_id: string;
      cuadrante: string | null;
      desempeno_pct: number | null;
      potencial_pct: number | null;
      estado_completitud: string;
      fuente_evaluaciones: string;
    }>;
  }>
> {
  try {
    const access = await checkModuleAccess(["admin", "desarrollador"]);
    if (!access.allowed) return { ok: false, error: "Acceso denegado." };

    const supabase = await createClient();
    const prep = await calcularParticipantesCiclo(supabase, cicloId);
    if (!prep.ok) return { ok: false, error: prep.error };

    const completos = prep.participantes.filter(
      (p) => p.resultado.estado_completitud === "completo",
    ).length;
    const incompletos = prep.participantes.filter(
      (p) => p.resultado.estado_completitud === "incompleto",
    ).length;
    const sinDatos = prep.participantes.filter(
      (p) => p.resultado.estado_completitud === "sin_datos",
    ).length;

    return {
      ok: true,
      message: `Previsualización con config v${prep.configVersion}: ${prep.participantes.length} participante(s).`,
      data: {
        configVersion: prep.configVersion,
        total: prep.participantes.length,
        completos,
        incompletos,
        sinDatos,
        muestra: prep.participantes.slice(0, 15).map((p) => ({
          colaborador_id: p.colaborador_id,
          cuadrante: p.resultado.cuadrante_etiqueta,
          desempeno_pct: p.resultado.desempeno_pct,
          potencial_pct: p.resultado.potencial_pct,
          estado_completitud: p.resultado.estado_completitud,
          fuente_evaluaciones: p.fuente_evaluaciones,
        })),
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Error al previsualizar ciclo.",
    };
  }
}

export async function emitirSnapshotsCicloAction(cicloId: string): Promise<
  CicloActionResult<{
    emitidos: number;
    actualizados: number;
    incompletos: number;
    sin_datos: number;
    errores: string[];
  }>
> {
  try {
    const access = await checkModuleAccess(["admin", "desarrollador"]);
    if (!access.allowed || !access.rol) {
      return { ok: false, error: "Acceso denegado." };
    }

    const supabase = await createClient();
    const prep = await calcularParticipantesCiclo(supabase, cicloId);
    if (!prep.ok) return { ok: false, error: prep.error };

    if (prep.ciclo.estado !== "abierto") {
      return {
        ok: false,
        error: `El ciclo ${prep.ciclo.codigo} debe estar abierto para emitir snapshots oficiales (actual: ${prep.ciclo.estado}).`,
      };
    }

    if (prep.participantes.length === 0) {
      return {
        ok: true,
        message: "No hay participantes con evaluaciones o KPIs asociados a este ciclo todavía.",
        data: { emitidos: 0, actualizados: 0, incompletos: 0, sin_datos: 0, errores: [] },
      };
    }

    let emitidos = 0;
    let actualizados = 0;
    let incompletos = 0;
    let sinDatos = 0;
    const errores: string[] = [];

    for (const part of prep.participantes) {
      const r = part.resultado;
      const readinessVal =
        r.readiness_calculado === "pendiente_definicion"
          ? null
          : r.readiness_calculado;

      const { data: rpcRes, error: rpcErr } = await supabase.rpc(
        "emitir_nine_box_snapshot",
        {
          p_programa_id: prep.ciclo.programa_id,
          p_ciclo_id: prep.ciclo.id,
          p_configuracion_id: prep.configId,
          p_colaborador_id: part.colaborador_id,
          p_postulacion_id: part.postulacion_id,
          p_agencia_snapshot: part.agencia_snapshot,
          p_evaluador_snapshot_id: part.evaluador_snapshot_id,
          p_desempeno_pct: r.desempeno_pct,
          p_potencial_pct: r.potencial_pct,
          p_riesgo_barreras_pct: r.riesgo_barreras_pct,
          p_barreras_favorable_pct: r.barreras_favorable_pct,
          p_cuadrante_calculado: r.cuadrante_calculado,
          p_readiness_calculado: readinessVal,
          p_estado_completitud: r.estado_completitud,
          p_confianza_evidencia_pct: r.confianza_evidencia_pct,
          p_faltantes: r.faltantes,
          p_detalle_por_instrumento: r.detalle_por_instrumento,
          p_detalle_por_competencia: r.detalle_por_competencia,
        },
      );

      if (rpcErr) {
        errores.push(`Colaborador ${part.colaborador_id}: ${rpcErr.message}`);
        continue;
      }

      const rowRpc = Array.isArray(rpcRes) ? rpcRes[0] : rpcRes;
      const newSnapshotId = rowRpc?.snapshot_id
        ? String(rowRpc.snapshot_id)
        : null;
      if (rowRpc?.retiro_vigente_previo) {
        actualizados += 1;
      } else {
        emitidos += 1;
      }

      if (r.estado_completitud === "incompleto") incompletos += 1;
      if (r.estado_completitud === "sin_datos") sinDatos += 1;

      // Proyección compatible en resultados_talento sin sobrescribir ajustes manuales
      if (newSnapshotId && part.postulacion_id) {
        const { data: rt } = await supabase
          .from("resultados_talento")
          .select("id, ajustado_manual")
          .eq("postulacion_id", part.postulacion_id)
          .maybeSingle();

        if (rt && (!rt.ajustado_manual || access.rol === "admin")) {
          const patch = rt.ajustado_manual
            ? {
                snapshot_vigente_id: newSnapshotId,
                ciclo_id: prep.ciclo.id,
              }
            : {
                snapshot_vigente_id: newSnapshotId,
                ciclo_id: prep.ciclo.id,
                potencial_pct: r.potencial_pct,
                desempeno_pct: r.desempeno_pct,
                riesgo_barreras_pct: r.riesgo_barreras_pct,
                cuadrante_nine_box: r.cuadrante_calculado
                  ? CUADRANTES_POR_CODIGO[r.cuadrante_calculado].etiqueta
                  : null,
                readiness: readinessVal,
              };
          const { error: rtErr } = await supabase
            .from("resultados_talento")
            .update(patch)
            .eq("id", rt.id);
          if (rtErr) {
            errores.push(
              `Proyección legacy (${part.colaborador_id}): ${rtErr.message}`,
            );
          }
        }
      }
    }

    revalidateCiclosPaths();
    return {
      ok: errores.length === 0 || emitidos + actualizados > 0,
      message: `Emisión completada (config v${prep.configVersion}): ${emitidos} nuevos, ${actualizados} actualizados, ${incompletos} incompletos, ${sinDatos} sin datos.`,
      errores,
      data: {
        emitidos,
        actualizados,
        incompletos,
        sin_datos: sinDatos,
        errores,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Error al emitir snapshots.",
    };
  }
}
