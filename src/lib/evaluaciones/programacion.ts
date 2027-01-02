import type { SupabaseClient } from "@supabase/supabase-js";
import {
  dniToInternalEmail,
  isValidDni,
  normalizeDni,
} from "@/lib/auth-identifiers";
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

export type ProvisionEvaluadorEstado =
  | "ya_asignado"
  | "reutilizado"
  | "creado"
  | "promovido"
  | "rol_superior_existente"
  | "sin_encargado_en_padron"
  | "error";

export interface ResultadoProvisionEvaluador {
  encargadoId: string | null;
  estado: ProvisionEvaluadorEstado;
  nombre: string | null;
  dni: string | null;
  puesto: string | null;
  mensaje: string;
}

const PUESTOS_ENCARGADO_PRIORIDAD = new Map<string, number>([
  [normalizarTextoClave("ENCARGADO DE AGENCIA"), 0],
  [normalizarTextoClave("ENCARGADO DE AGENCIA JUNIOR"), 1],
]);

function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

/**
 * Resuelve el Evaluador de una agencia al aprobar una solicitud en D&A.
 * Si no existe aún una cuenta 'evaluador' para esa agencia:
 *  - Busca en padron_colaboradores activos (priorizando ENCARGADO DE AGENCIA
 *    sobre ENCARGADO DE AGENCIA JUNIOR).
 *  - Si ya tenía cuenta 'postulante', la promueve a 'evaluador'.
 *  - Si no tenía cuenta, crea la cuenta JIT (usuario y clave inicial = DNI/CE).
 *  - Nunca baja roles superiores ('admin' / 'desarrollador') ni permite auto-evaluación.
 *
 * IMPORTANTE: Invocar únicamente desde Server Actions tras validar rol admin/desarrollador.
 */
export async function asegurarEvaluadorParaAgencia(
  adminClient: SupabaseClient,
  params: {
    encargadoId?: string | null;
    agenciaSede?: string | null;
    postulanteDni?: string | null;
  },
): Promise<ResultadoProvisionEvaluador> {
  try {
    const postulanteDniNorm = params.postulanteDni
      ? normalizeDni(params.postulanteDni)
      : null;

    // 1. Si ya hay un encargado asignado activo (y no es el mismo postulante), conservarlo.
    if (params.encargadoId) {
      const { data: currentEnc } = await adminClient
        .from("usuarios_sistema")
        .select("id, dni, nombre_completo, rol, activo")
        .eq("id", params.encargadoId)
        .maybeSingle();

      if (
        currentEnc &&
        currentEnc.activo &&
        (!postulanteDniNorm ||
          !currentEnc.dni ||
          normalizeDni(String(currentEnc.dni)) !== postulanteDniNorm)
      ) {
        return {
          encargadoId: String(currentEnc.id),
          estado: "ya_asignado",
          nombre: (currentEnc.nombre_completo as string | null) ?? null,
          dni: (currentEnc.dni as string | null) ?? null,
          puesto: null,
          mensaje: "",
        };
      }
    }

    const agencia = params.agenciaSede?.trim() ?? "";
    const agenciaNorm = normalizarTextoClave(agencia);
    if (!agencia || !agenciaNorm) {
      return {
        encargadoId: null,
        estado: "sin_encargado_en_padron",
        nombre: null,
        dni: null,
        puesto: null,
        mensaje:
          " Agencia no registrada; asigna manualmente el evaluador desde Gestionar expediente.",
      };
    }

    // 2. Verificar si ya existe una cuenta 'evaluador' activa en la misma agencia.
    const { data: existentesAgencia } = await adminClient
      .from("usuarios_sistema")
      .select("id, dni, nombre_completo, agencia_sede, rol, activo")
      .eq("rol", "evaluador")
      .eq("activo", true)
      .ilike("agencia_sede", escapeLikePattern(agencia))
      .limit(10);

    const evaluadorExistente = (existentesAgencia ?? []).find((row) => {
      if (normalizarTextoClave(row.agencia_sede as string) !== agenciaNorm) {
        return false;
      }
      if (
        postulanteDniNorm &&
        row.dni &&
        normalizeDni(String(row.dni)) === postulanteDniNorm
      ) {
        return false;
      }
      return true;
    });

    if (evaluadorExistente) {
      return {
        encargadoId: String(evaluadorExistente.id),
        estado: "reutilizado",
        nombre: (evaluadorExistente.nombre_completo as string | null) ?? null,
        dni: (evaluadorExistente.dni as string | null) ?? null,
        puesto: null,
        mensaje: ` Evaluador existente reutilizado: ${evaluadorExistente.nombre_completo}.`,
      };
    }

    // 3. Buscar candidato activo en padrón: ENCARGADO DE AGENCIA > ENCARGADO DE AGENCIA JUNIOR.
    const { data: padronRows, error: padronErr } = await adminClient
      .from("padron_colaboradores")
      .select("id, dni, nombres_apellidos, puesto_actual, agencia_sede, fecha_ingreso, usuario_id")
      .eq("activo_erp", true)
      .ilike("agencia_sede", escapeLikePattern(agencia))
      .limit(200);

    if (padronErr) {
      throw new Error(padronErr.message);
    }

    const candidatos = (padronRows ?? [])
      .filter((row) => {
        if (normalizarTextoClave(row.agencia_sede as string) !== agenciaNorm) {
          return false;
        }
        const puestoNorm = normalizarTextoClave(row.puesto_actual as string);
        if (!PUESTOS_ENCARGADO_PRIORIDAD.has(puestoNorm)) {
          return false;
        }
        const rowDni = normalizeDni(String(row.dni ?? ""));
        if (!isValidDni(rowDni)) {
          return false;
        }
        if (postulanteDniNorm && rowDni === postulanteDniNorm) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const pa =
          PUESTOS_ENCARGADO_PRIORIDAD.get(
            normalizarTextoClave(a.puesto_actual as string),
          ) ?? 99;
        const pb =
          PUESTOS_ENCARGADO_PRIORIDAD.get(
            normalizarTextoClave(b.puesto_actual as string),
          ) ?? 99;
        if (pa !== pb) return pa - pb;
        const fa = String(a.fecha_ingreso ?? "9999-12-31");
        const fb = String(b.fecha_ingreso ?? "9999-12-31");
        return fa.localeCompare(fb);
      });

    const candidato = candidatos[0];
    if (!candidato) {
      return {
        encargadoId: null,
        estado: "sin_encargado_en_padron",
        nombre: null,
        dni: null,
        puesto: null,
        mensaje: ` Aviso: no se encontró Encargado de Agencia ni Junior activo en "${agencia}". Asigna el evaluador manualmente desde Gestionar expediente.`,
      };
    }

    const encDni = normalizeDni(String(candidato.dni));
    const encNombre = String(candidato.nombres_apellidos ?? "").trim();
    const encPuesto = String(candidato.puesto_actual ?? "").trim();
    const encAgencia = String(candidato.agencia_sede ?? agencia).trim();
    const encEmail = dniToInternalEmail(encDni);

    // 4. Revisar si ya existe en usuarios_sistema (por dni o email interno).
    const { data: existingRows, error: lookupErr } = await adminClient
      .from("usuarios_sistema")
      .select("id, dni, email, nombre_completo, rol, agencia_sede, activo")
      .or(`dni.eq.${encDni},email.eq.${encEmail}`)
      .limit(1);

    if (lookupErr) {
      throw new Error(lookupErr.message);
    }

    const existing = existingRows?.[0] ?? null;

    if (existing) {
      const existingRol = String(existing.rol);

      if (existingRol === "admin" || existingRol === "desarrollador") {
        // Nunca degradar un rol superior.
        if (!candidato.usuario_id) {
          await adminClient
            .from("padron_colaboradores")
            .update({ usuario_id: existing.id })
            .eq("id", candidato.id)
            .is("usuario_id", null);
        }
        return {
          encargadoId: existing.activo ? String(existing.id) : null,
          estado: "rol_superior_existente",
          nombre: String(existing.nombre_completo ?? encNombre),
          dni: encDni,
          puesto: encPuesto,
          mensaje: ` Encargado ${encNombre} ya cuenta con rol "${existingRol}" (se conservó su rol sin cambios).`,
        };
      }

      if (existingRol === "evaluador") {
        const patch: Record<string, unknown> = {};
        if (!existing.activo) patch.activo = true;
        if (!existing.agencia_sede) patch.agencia_sede = encAgencia;
        if (Object.keys(patch).length > 0) {
          await adminClient
            .from("usuarios_sistema")
            .update(patch)
            .eq("id", existing.id);
        }
        if (!candidato.usuario_id) {
          await adminClient
            .from("padron_colaboradores")
            .update({ usuario_id: existing.id })
            .eq("id", candidato.id)
            .is("usuario_id", null);
        }
        return {
          encargadoId: String(existing.id),
          estado: "reutilizado",
          nombre: String(existing.nombre_completo ?? encNombre),
          dni: encDni,
          puesto: encPuesto,
          mensaje: ` Evaluador existente reutilizado: ${encNombre} (${encPuesto}).`,
        };
      }

      // Era 'postulante': promover a 'evaluador' preservando su cuenta.
      const { error: promoteErr } = await adminClient
        .from("usuarios_sistema")
        .update({
          rol: "evaluador",
          agencia_sede: encAgencia,
          activo: true,
        })
        .eq("id", existing.id);

      if (promoteErr) {
        throw new Error(promoteErr.message);
      }

      if (!candidato.usuario_id) {
        await adminClient
          .from("padron_colaboradores")
          .update({ usuario_id: existing.id })
          .eq("id", candidato.id)
          .is("usuario_id", null);
      }

      return {
        encargadoId: String(existing.id),
        estado: "promovido",
        nombre: String(existing.nombre_completo ?? encNombre),
        dni: encDni,
        puesto: encPuesto,
        mensaje: ` Cuenta de ${encNombre} (${encPuesto}) promovida de postulante a evaluador para "${encAgencia}".`,
      };
    }

    // 5. Crear nueva cuenta en Supabase Auth + usuarios_sistema (usuario y clave inicial = DNI/CE).
    let authUserId: string | null = null;
    let createdNewAuthUser = false;

    const { data: authCreated, error: authErr } =
      await adminClient.auth.admin.createUser({
        email: encEmail,
        password: encDni,
        email_confirm: true,
        user_metadata: {
          dni: encDni,
          nombre_completo: encNombre,
          origen: "jit_evaluador_aprobacion",
        },
      });

    if (authCreated?.user) {
      authUserId = authCreated.user.id;
      createdNewAuthUser = true;
    } else if (authErr?.message?.toLowerCase().includes("already")) {
      // Cuenta huérfana en Auth sin perfil en usuarios_sistema: recuperarla.
      const { data: listed } = await adminClient.auth.admin.listUsers({
        page: 1,
        perPage: 1000,
      });
      const orphan = listed?.users?.find(
        (u) => u.email?.toLowerCase() === encEmail.toLowerCase(),
      );
      if (orphan) {
        authUserId = orphan.id;
      } else {
        throw new Error(
          `El correo ${encEmail} ya existe en Auth pero no se pudo enlazar.`,
        );
      }
    } else {
      throw new Error(authErr?.message ?? "No se pudo crear la cuenta en Auth.");
    }

    const { data: insertedUser, error: insertErr } = await adminClient
      .from("usuarios_sistema")
      .insert({
        auth_user_id: authUserId,
        dni: encDni,
        email: encEmail,
        nombre_completo: encNombre,
        rol: "evaluador",
        agencia_sede: encAgencia,
        activo: true,
      })
      .select("id")
      .single();

    if (insertErr || !insertedUser) {
      if (createdNewAuthUser && authUserId) {
        await adminClient.auth.admin.deleteUser(authUserId);
      }
      throw new Error(
        insertErr?.message ?? "No se pudo registrar el perfil de evaluador.",
      );
    }

    await adminClient
      .from("padron_colaboradores")
      .update({ usuario_id: insertedUser.id })
      .eq("id", candidato.id)
      .is("usuario_id", null);

    return {
      encargadoId: String(insertedUser.id),
      estado: "creado",
      nombre: encNombre,
      dni: encDni,
      puesto: encPuesto,
      mensaje: ` Cuenta Evaluador creada automáticamente para ${encNombre} (${encPuesto}, DNI ${encDni} como usuario y clave inicial).`,
    };
  } catch (err) {
    const detail =
      err instanceof Error ? err.message : "error inesperado en aprovisionamiento";
    return {
      encargadoId: null,
      estado: "error",
      nombre: null,
      dni: null,
      puesto: null,
      mensaje: ` Aviso: no se pudo crear automáticamente la cuenta del evaluador (${detail}). Asigna el evaluador manualmente desde Gestionar expediente.`,
    };
  }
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
