import type { SupabaseClient } from "@supabase/supabase-js";
import { parsePlazosYAlertas } from "./config";
import { normalizarTextoClave } from "./dimensions";
import type {
  EvaluacionInstrumento,
  EvaluacionPuestoConfig,
  PadronColaborador,
  RutaCarrera,
} from "@/lib/supabase/database.types";

export interface CriterioEvaluacionAuto {
  cumple: boolean;
  detalle: string;
}

export interface ResultadoElegibilidadAuto {
  cumpleCriteriosAuto: boolean;
  detalle: {
    antiguedad: CriterioEvaluacionAuto;
    puesto: CriterioEvaluacionAuto;
    edad: CriterioEvaluacionAuto;
    memorandum_grave: CriterioEvaluacionAuto;
    memorandum_leve_6m: CriterioEvaluacionAuto;
    puesto_objetivo: string;
    ruta_id: string;
    antiguedad_meses: number | null;
  };
  motivosObservacion: string[];
}

export function calcularMesesAntiguedad(
  fechaIngreso: string | null,
  referenceDate: Date = new Date(),
): number | null {
  if (!fechaIngreso) return null;
  const parts = fechaIngreso
    .slice(0, 10)
    .split("-")
    .map((v) => Number.parseInt(v, 10));
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return null;
  const [y, m, d] = parts;
  let months =
    (referenceDate.getFullYear() - y) * 12 +
    (referenceDate.getMonth() + 1 - m);
  if (referenceDate.getDate() < d) {
    months -= 1;
  }
  return Math.max(0, months);
}

export function evaluarCriteriosElegibilidad(
  colaborador: Pick<
    PadronColaborador,
    | "puesto_actual"
    | "fecha_ingreso"
    | "edad"
    | "activo_erp"
    | "tiene_memo_grave"
    | "tiene_memo_leve_6m"
  >,
  ruta: RutaCarrera,
  puestoObjetivo: string,
  referenceDate: Date = new Date(),
): ResultadoElegibilidadAuto {
  const antiguedadMeses = calcularMesesAntiguedad(
    colaborador.fecha_ingreso,
    referenceDate,
  );
  const motivosObservacion: string[] = [];

  // 1. Antigüedad
  let cumpleAntiguedad = true;
  let detalleAntiguedad =
    antiguedadMeses !== null
      ? `${antiguedadMeses} meses (mín. ${ruta.antiguedad_min_meses})`
      : "Fecha de ingreso pendiente en padrón";
  if (ruta.antiguedad_min_meses > 0) {
    if (antiguedadMeses === null) {
      cumpleAntiguedad = false;
      motivosObservacion.push("Fecha de ingreso pendiente en padrón");
    } else if (antiguedadMeses < ruta.antiguedad_min_meses) {
      cumpleAntiguedad = false;
      detalleAntiguedad = `${antiguedadMeses} meses (requiere mín. ${ruta.antiguedad_min_meses})`;
      motivosObservacion.push(
        `Requiere ${ruta.antiguedad_min_meses} meses de antigüedad (tienes ${antiguedadMeses})`,
      );
    }
  }

  // 2. Puesto origen
  const origenNorm = normalizarTextoClave(colaborador.puesto_actual);
  const rutaOrigenNorm = normalizarTextoClave(ruta.puesto_origen);
  const cumplePuesto = Boolean(origenNorm && origenNorm === rutaOrigenNorm);
  const detallePuesto = `${colaborador.puesto_actual} → ${puestoObjetivo}`;
  if (!cumplePuesto) {
    motivosObservacion.push(
      `Puesto origen "${colaborador.puesto_actual}" no coincide con ruta "${ruta.puesto_origen}"`,
    );
  }

  // 3. Edad
  let cumpleEdad = true;
  let detalleEdad =
    colaborador.edad !== null && colaborador.edad !== undefined
      ? `${colaborador.edad} años (rango ${ruta.edad_min}–${ruta.edad_max})`
      : "Edad no registrada en padrón";
  if (colaborador.edad === null || colaborador.edad === undefined) {
    cumpleEdad = false;
    motivosObservacion.push("Edad no registrada en padrón");
  } else if (
    colaborador.edad < ruta.edad_min ||
    colaborador.edad > ruta.edad_max
  ) {
    cumpleEdad = false;
    detalleEdad = `${colaborador.edad} años (fuera de ${ruta.edad_min}–${ruta.edad_max})`;
    motivosObservacion.push(
      `Rango de edad permitido: ${ruta.edad_min}–${ruta.edad_max} años`,
    );
  }

  // 4. Memorándum grave
  const cumpleMemoGrave =
    !ruta.requiere_sin_memo_grave || !colaborador.tiene_memo_grave;
  const detalleMemoGrave = colaborador.tiene_memo_grave
    ? "Registra memorándum grave vigente"
    : "Sin registros de memorándum grave";
  if (!cumpleMemoGrave) {
    motivosObservacion.push("Memorándum grave vigente");
  }

  // 5. Memorándum leve últimos 6 meses
  const cumpleMemoLeve =
    !ruta.requiere_sin_memo_leve_6m || !colaborador.tiene_memo_leve_6m;
  const detalleMemoLeve = colaborador.tiene_memo_leve_6m
    ? "Registra memorándum leve en últimos 6 meses"
    : "Sin memorándum leve en últimos 6 meses";
  if (!cumpleMemoLeve) {
    motivosObservacion.push("Memorándum leve en los últimos 6 meses");
  }

  const cumpleCriteriosAuto =
    colaborador.activo_erp &&
    cumpleAntiguedad &&
    cumplePuesto &&
    cumpleEdad &&
    cumpleMemoGrave &&
    cumpleMemoLeve;

  if (!colaborador.activo_erp) {
    motivosObservacion.unshift("El colaborador no figura activo en ERP");
  }

  return {
    cumpleCriteriosAuto,
    detalle: {
      antiguedad: { cumple: cumpleAntiguedad, detalle: detalleAntiguedad },
      puesto: { cumple: cumplePuesto, detalle: detallePuesto },
      edad: { cumple: cumpleEdad, detalle: detalleEdad },
      memorandum_grave: {
        cumple: cumpleMemoGrave,
        detalle: detalleMemoGrave,
      },
      memorandum_leve_6m: {
        cumple: cumpleMemoLeve,
        detalle: detalleMemoLeve,
      },
      puesto_objetivo: puestoObjetivo,
      ruta_id: ruta.id,
      antiguedad_meses: antiguedadMeses,
    },
    motivosObservacion,
  };
}

export async function resolverEncargadoParaColaborador(
  supabase: SupabaseClient,
  params: {
    encargadoId?: string | null;
    agenciaSede?: string | null;
  },
): Promise<string | null> {
  if (params.encargadoId) {
    return params.encargadoId;
  }
  const agencia = params.agenciaSede?.trim();
  if (!agencia) return null;

  const { data: evaluador } = await supabase
    .from("usuarios_sistema")
    .select("id")
    .eq("rol", "evaluador")
    .eq("activo", true)
    .ilike("agencia_sede", agencia)
    .limit(1)
    .maybeSingle();

  return (evaluador?.id as string | undefined) ?? null;
}

export interface ProgramacionResult {
  insertadas: number;
  totalObligatorias: number;
  fuente: "matriz" | "catalogo_base";
}

/**
 * Programa las evaluaciones activas y obligatorias definidas en la matriz
 * public.evaluaciones_puesto_config para el puesto objetivo. Si el puesto aún
 * no tiene filas configuradas, usa los instrumentos activos base.
 *
 * Evita conflictos con el índice único parcial uq_asignaciones_postulacion_instrumento
 * consultando previamente los instrumento_id ya asignados al expediente.
 */
export async function programarEvaluacionesDesdeMatriz(
  supabase: SupabaseClient,
  params: {
    postulacionId: string;
    colaboradorId: string;
    encargadoId: string | null;
    puestoObjetivo: string;
    nowIso?: string;
  },
): Promise<ProgramacionResult> {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const nowMs = new Date(nowIso).getTime();
  const puestoNorm = normalizarTextoClave(params.puestoObjetivo);

  const [{ data: plazosRow }, { data: configsRaw }, { data: existentesRaw }] =
    await Promise.all([
      supabase
        .from("configuracion_modelo")
        .select("valor")
        .eq("clave", "plazos_y_alertas")
        .maybeSingle(),
      puestoNorm
        ? supabase
            .from("evaluaciones_puesto_config")
            .select(
              "instrumento_id, responsable_rol, orden, dias_para_responder, obligatoria, activa",
            )
            .eq("puesto_objetivo_norm", puestoNorm)
            .eq("activa", true)
            .eq("obligatoria", true)
            .order("orden", { ascending: true })
        : Promise.resolve({ data: [] as Partial<EvaluacionPuestoConfig>[] }),
      supabase
        .from("evaluaciones_asignaciones")
        .select("instrumento_id")
        .eq("postulacion_id", params.postulacionId),
    ]);

  const plazos = parsePlazosYAlertas(plazosRow?.valor);
  const existingSet = new Set(
    (existentesRaw ?? []).map((r) => String(r.instrumento_id)),
  );

  const configs =
    (configsRaw as Array<
      Pick<
        EvaluacionPuestoConfig,
        | "instrumento_id"
        | "responsable_rol"
        | "orden"
        | "dias_para_responder"
        | "obligatoria"
      >
    > | null) ?? [];

  let itemsToSchedule: Array<{
    instrumento_id: string;
    responsable_rol: "postulante" | "evaluador" | "desarrollador" | "sistema";
    orden_en_puesto: number;
    dias_plazo: number;
    obligatoria: boolean;
  }> = [];
  let fuente: "matriz" | "catalogo_base" = "matriz";

  if (configs.length > 0) {
    itemsToSchedule = configs.map((c) => ({
      instrumento_id: c.instrumento_id,
      responsable_rol: c.responsable_rol,
      orden_en_puesto: c.orden,
      dias_plazo: Math.max(1, c.dias_para_responder || plazos.dias_respuesta_default),
      obligatoria: c.obligatoria,
    }));
  } else {
    fuente = "catalogo_base";
    const { data: instRaw } = await supabase
      .from("evaluaciones_instrumentos")
      .select("id, responsable_rol, dias_respuesta_default, orden_base")
      .eq("activo", true)
      .order("orden_base", { ascending: true });

    const insts =
      (instRaw as Array<
        Pick<
          EvaluacionInstrumento,
          "id" | "responsable_rol" | "dias_respuesta_default" | "orden_base"
        >
      > | null) ?? [];

    itemsToSchedule = insts.map((inst, idx) => ({
      instrumento_id: inst.id,
      responsable_rol: inst.responsable_rol,
      orden_en_puesto: inst.orden_base ?? idx + 1,
      dias_plazo: Math.max(
        1,
        inst.dias_respuesta_default ?? plazos.dias_respuesta_default,
      ),
      obligatoria: true,
    }));
  }

  const missingRows = itemsToSchedule
    .filter((item) => !existingSet.has(item.instrumento_id))
    .map((item) => ({
      postulacion_id: params.postulacionId,
      colaborador_id: params.colaboradorId,
      instrumento_id: item.instrumento_id,
      responsable_rol: item.responsable_rol,
      orden_en_puesto: item.orden_en_puesto,
      dias_plazo: item.dias_plazo,
      obligatoria: item.obligatoria,
      evaluador_id:
        item.responsable_rol === "evaluador" ? params.encargadoId : null,
      estado: "pendiente",
      fecha_inicio_habilitacion: nowIso,
      fecha_limite: new Date(
        nowMs + item.dias_plazo * 24 * 60 * 60 * 1000,
      ).toISOString(),
    }));

  if (missingRows.length > 0) {
    const { error } = await supabase
      .from("evaluaciones_asignaciones")
      .insert(missingRows);
    if (error) {
      throw new Error(`Error al programar evaluaciones: ${error.message}`);
    }
  }

  return {
    insertadas: missingRows.length,
    totalObligatorias: itemsToSchedule.length,
    fuente,
  };
}
