import { io } from "next/cache";
import { getCurrentSystemProfile } from "@/lib/auth";
import {
  MOTIVO_DESCARTE_LABELS,
  type CatalogoPosicionPadron,
  type CompetenciaDimensionMapeo,
  type CompetenciaMaestra,
  type ConfiguracionModelo,
  type EvaluacionAlternativa,
  type EvaluacionAsignacion,
  type EvaluacionCiclo,
  type EvaluacionImportLog,
  type EvaluacionInstrumento,
  type EvaluacionPregunta,
  type EvaluacionPreguntaConAlternativas,
  type EvaluacionPuestoConfig,
  type EvaluacionPuestoConfigDetalle,
  type EvaluacionRespuesta,
  type EstadoDefinicionNineBox,
  type MotivoDescarte,
  type MotivoDescarteCatalogItem,
  type NineBoxConfigInstrumento,
  type NineBoxConfiguracion,
  type NineBoxSnapshot,
  type OportunidadConRuta,
  type OportunidadInterna,
  type PadronColaborador,
  type PadronColaboradorConCompensacion,
  type PadronCompensacion,
  type ParticipanteKpiOperativo,
  type PdiAccion,
  type PdiSeguimiento,
  type PerfilObjetivoCompetencia,
  type PlanDesarrolloConColaborador,
  type PostulacionDetalle,
  type PostulacionesWorkspaceData,
  type ProgramaTalento,
  type ResultadoTalento,
  type ResultadoTalentoAuditoria,
  type ResultadoTalentoConColaborador,
  type RolUsuario,
  type RutaCarrera,
  type StatusErp,
  type SyncPadronLog,
  type UsuarioSistemaDetalle,
} from "./database.types";
import {
  DEFAULT_PLAZOS_Y_ALERTAS,
  DEFAULT_REGLAS_CALIFICACION,
  parsePlazosYAlertas,
  parseReglasCalificacion,
  type OrdenRubrica,
} from "@/lib/evaluaciones/config";
import { normalizarTextoClave } from "@/lib/evaluaciones/dimensions";
import {
  calcularMesesAntiguedad,
  evaluarCriteriosElegibilidad,
} from "@/lib/evaluaciones/programacion";
import { createAdminClient } from "./admin";
import { createClient } from "./server";

export const ROLE_LABELS: Record<RolUsuario, string> = {
  admin: "Administrador de Desarrollo",
  desarrollador: "Equipo de Desarrollo (D&A)",
  evaluador: "Encargado de Agencia",
  postulante: "Postulante",
};

export interface SidebarContextData {
  userName: string;
  userEmail: string;
  roleLabel: string;
  rol: RolUsuario | null;
  agenciaSede: string | null;
  pendingPostulaciones: number;
  isAuthenticated: boolean;
}

export async function getSidebarContext(): Promise<SidebarContextData> {
  const fallback: SidebarContextData = {
    userName: "Usuario EVOLU",
    userEmail: "Sesión pendiente",
    roleLabel: "Sin rol asignado",
    rol: null,
    agenciaSede: null,
    pendingPostulaciones: 0,
    isAuthenticated: false,
  };

  try {
    const profile = await getCurrentSystemProfile();

    let userName = fallback.userName;
    let userEmail = fallback.userEmail;
    let roleLabel = fallback.roleLabel;
    let rol: RolUsuario | null = null;
    let agenciaSede: string | null = null;
    const isAuthenticated = Boolean(profile);

    if (profile) {
      userEmail = profile.email ?? fallback.userEmail;
      userName = profile.email?.split("@")[0] ?? fallback.userName;

      const sysUser = profile.systemUser;
      if (sysUser?.nombre_completo) {
        userName = sysUser.nombre_completo;
      }
      agenciaSede = (sysUser?.agencia_sede as string | null) ?? null;

      if (sysUser && !sysUser.activo) {
        roleLabel = "Cuenta inactiva";
      } else if (sysUser?.rol && sysUser.rol in ROLE_LABELS) {
        rol = sysUser.rol as RolUsuario;
        roleLabel =
          rol === "evaluador" && agenciaSede
            ? `Encargado · ${agenciaSede}`
            : ROLE_LABELS[rol];
      }
    }

    let pendingPostulaciones = 0;
    if (rol === "admin" || rol === "desarrollador") {
      const supabase = await createClient();
      const { count } = await supabase
        .from("postulaciones")
        .select("id", { count: "exact", head: true })
        .eq("estado", "pendiente_validacion");
      pendingPostulaciones = count ?? 0;
    }

    return {
      userName,
      userEmail,
      roleLabel,
      rol,
      agenciaSede,
      pendingPostulaciones,
      isAuthenticated,
    };
  } catch {
    return fallback;
  }
}

export interface InicioKpis {
  evaluados: number;
  talentoClave: number;
  readyNow: number;
  readySoon: number;
  readyLater: number;
  brechaCritica: number;
}

export async function getInicioKpis(): Promise<InicioKpis> {
  try {
    await io();
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("resultados_talento")
      .select("potencial_pct, desempeno_pct, cuadrante_nine_box, readiness, brecha");

    if (error || !data) {
      return {
        evaluados: 0,
        talentoClave: 0,
        readyNow: 0,
        readySoon: 0,
        readyLater: 0,
        brechaCritica: 0,
      };
    }

    const evaluados = data.length;
    const talentoClave = data.filter(
      (r) =>
        (Number(r.potencial_pct ?? 0) >= 80 &&
          Number(r.desempeno_pct ?? 0) >= 80) ||
        r.cuadrante_nine_box?.toLowerCase().includes("estrella") ||
        r.cuadrante_nine_box?.toLowerCase().includes("alto"),
    ).length;

    return {
      evaluados,
      talentoClave,
      readyNow: data.filter((r) => r.readiness === "ready_now").length,
      readySoon: data.filter((r) => r.readiness === "ready_soon").length,
      readyLater: data.filter((r) => r.readiness === "ready_later").length,
      brechaCritica: data.filter((r) => r.brecha === "critica").length,
    };
  } catch {
    return {
      evaluados: 0,
      talentoClave: 0,
      readyNow: 0,
      readySoon: 0,
      readyLater: 0,
      brechaCritica: 0,
    };
  }
}

export async function getResultadosTalento(): Promise<
  ResultadoTalentoConColaborador[]
> {
  try {
    await io();
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("resultados_talento")
      .select(
        `
        id,
        colaborador_id,
        postulacion_id,
        puesto_objetivo,
        potencial_pct,
        desempeno_pct,
        riesgo_barreras_pct,
        cuadrante_nine_box,
        cuadrante_auto,
        readiness,
        readiness_auto,
        brecha,
        brecha_auto,
        ajustado_manual,
        justificacion_ajuste,
        detalle_consolidacion,
        created_at,
        updated_at,
        colaborador:padron_colaboradores (
          id,
          dni,
          nombres_apellidos,
          agencia_sede,
          puesto_actual,
          area
        )
      `,
      )
      .order("updated_at", { ascending: false });

    if (error || !data) return [];
    return data as unknown as ResultadoTalentoConColaborador[];
  } catch {
    return [];
  }
}

const ASIGNACION_SUMMARY_COLUMNS =
  "id, postulacion_id, ciclo_id, colaborador_id, instrumento_id, evaluador_id, responsable_rol, orden_en_puesto, dias_plazo, obligatoria, estado, puntaje_porcentaje, puntaje_bruto_obtenido, min_posible, max_posible, puntaje_bruto_pct, puntaje_normalizado_pct, puntaje_riesgo_pct, puntaje_favorable_pct, tiene_alerta_critica, notas_evidencia, fecha_inicio_habilitacion, fecha_limite, completado_at, created_at, updated_at";

function hydrateAsignacionSummary(
  rows: Array<Record<string, unknown>> | null | undefined,
): EvaluacionAsignacion[] {
  return (rows ?? []).map((row) => ({
    ...(row as unknown as EvaluacionAsignacion),
    respuestas_detalle:
      (row.respuestas_detalle as Record<string, unknown> | undefined) ?? {},
  }));
}

export async function getInstrumentos(): Promise<EvaluacionInstrumento[]> {
  try {
    await io();
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("evaluaciones_instrumentos")
      .select("*")
      .order("orden_base", { ascending: true })
      .order("codigo", { ascending: true });

    if (error || !data) return [];
    return data as EvaluacionInstrumento[];
  } catch {
    return [];
  }
}

export async function getInstrumentosYAsignaciones(): Promise<{
  instrumentos: EvaluacionInstrumento[];
  asignaciones: EvaluacionAsignacion[];
}> {
  try {
    await io();
    const supabase = await createClient();
    const [instRes, asigRes] = await Promise.all([
      supabase
        .from("evaluaciones_instrumentos")
        .select("*")
        .order("codigo", { ascending: true }),
      supabase
        .from("evaluaciones_asignaciones")
        .select(ASIGNACION_SUMMARY_COLUMNS),
    ]);

    return {
      instrumentos: (instRes.data as EvaluacionInstrumento[] | null) ?? [],
      asignaciones: hydrateAsignacionSummary(
        asigRes.data as unknown as Array<Record<string, unknown>> | null,
      ),
    };
  } catch {
    return { instrumentos: [], asignaciones: [] };
  }
}

export interface AuditoriaCalibracionItem extends ResultadoTalentoAuditoria {
  usuario?: { nombre_completo: string; email: string } | null;
}

export async function getResultadosTalentoAuditoria(): Promise<
  AuditoriaCalibracionItem[]
> {
  try {
    await io();
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("resultados_talento_auditoria")
      .select(
        "*, usuario:usuarios_sistema (nombre_completo, email)",
      )
      .order("created_at", { ascending: false })
      .limit(200);

    if (error || !data) return [];
    return data as unknown as AuditoriaCalibracionItem[];
  } catch {
    return [];
  }
}

export interface PlanDesarrolloDetalle extends PlanDesarrolloConColaborador {
  seguimientos: PdiSeguimiento[];
  acciones_estructuradas: PdiAccion[];
}

export async function getPlanesDesarrollo(): Promise<PlanDesarrolloDetalle[]> {
  try {
    await io();
    const supabase = await createClient();
    const [planesRes, segRes, accRes] = await Promise.all([
      supabase
        .from("planes_desarrollo")
        .select(
          `
          id,
          colaborador_id,
          postulacion_id,
          resultado_talento_id,
          brecha_objetivo,
          acciones_70,
          acciones_20,
          acciones_10,
          estado,
          avance_pct,
          fecha_inicio,
          fecha_fin,
          reevaluacion_fecha,
          decision_final,
          observaciones,
          created_at,
          updated_at,
          colaborador:padron_colaboradores (
            id,
            nombres_apellidos,
            agencia_sede,
            puesto_actual,
            area
          )
        `,
        )
        .order("updated_at", { ascending: false }),
      supabase
        .from("pdi_seguimientos")
        .select("*")
        .order("fecha", { ascending: false })
        .order("created_at", { ascending: false }),
      supabase
        .from("pdi_acciones")
        .select("*")
        .order("fecha_objetivo", { ascending: true })
        .order("created_at", { ascending: false }),
    ]);

    if (planesRes.error || !planesRes.data) return [];

    const segMap = new Map<string, PdiSeguimiento[]>();
    for (const s of (segRes.data as PdiSeguimiento[] | null) ?? []) {
      const list = segMap.get(s.plan_id) ?? [];
      list.push(s);
      segMap.set(s.plan_id, list);
    }

    const accMap = new Map<string, PdiAccion[]>();
    for (const a of (accRes.data as PdiAccion[] | null) ?? []) {
      const list = accMap.get(a.plan_id) ?? [];
      list.push(a);
      accMap.set(a.plan_id, list);
    }

    return (
      planesRes.data as unknown as PlanDesarrolloConColaborador[]
    ).map((p) => ({
      ...p,
      seguimientos: segMap.get(p.id) ?? [],
      acciones_estructuradas: accMap.get(p.id) ?? [],
    }));
  } catch {
    return [];
  }
}

export async function getPostulacionesDetalle(): Promise<PostulacionDetalle[]> {
  try {
    await io();
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("postulaciones")
      .select(
        `
        id,
        codigo_solicitud,
        codigo_expediente,
        oportunidad_id,
        colaborador_id,
        agencia_snapshot,
        encargado_asignado_id,
        cumple_criterios_auto,
        detalle_validacion_auto,
        respuestas_filtro,
        estado,
        etapa_actual,
        estado_expediente,
        es_historico_sin_convocatoria,
        avance_pct,
        prioridad,
        motivo_descarte,
        observacion_da,
        created_at,
        revisado_at,
        updated_at,
        colaborador:padron_colaboradores (
          id,
          dni,
          nombres_apellidos,
          agencia_sede,
          puesto_actual,
          fecha_ingreso,
          edad,
          activo_erp,
          tiene_memo_grave,
          tiene_memo_leve_6m
        ),
        oportunidad:oportunidades_internas (
          id,
          codigo_vacante,
          titulo,
          puesto_objetivo,
          area_sede
        ),
        encargado:usuarios_sistema!encargado_asignado_id (
          id,
          nombre_completo,
          email,
          agencia_sede
        )
      `,
      )
      .order("created_at", { ascending: false });

    if (error || !data) return [];
    return data as unknown as PostulacionDetalle[];
  } catch {
    return [];
  }
}

function extractMotivosCatalog(raw: unknown): MotivoDescarteCatalogItem[] {
  if (
    raw &&
    typeof raw === "object" &&
    "items" in raw &&
    Array.isArray((raw as { items?: unknown }).items)
  ) {
    const valid = ((raw as { items: unknown[] }).items ?? [])
      .map((item) => {
        if (
          item &&
          typeof item === "object" &&
          "codigo" in item &&
          "etiqueta" in item
        ) {
          return {
            codigo: String((item as { codigo: unknown }).codigo).trim(),
            etiqueta: String((item as { etiqueta: unknown }).etiqueta).trim(),
          };
        }
        return null;
      })
      .filter((x): x is MotivoDescarteCatalogItem =>
        Boolean(x && x.codigo && x.etiqueta),
      );
    if (valid.length > 0) return valid;
  }

  return (
    Object.entries(MOTIVO_DESCARTE_LABELS) as [MotivoDescarte, string][]
  ).map(([codigo, etiqueta]) => ({ codigo, etiqueta }));
}

export async function getPostulacionesWorkspaceData(): Promise<PostulacionesWorkspaceData> {
  const defaultMotivos = extractMotivosCatalog(null);
  try {
    await io();
    const supabase = await createClient();

    const [
      postulaciones,
      opRes,
      instRes,
      puestoCfgRes,
      asigRes,
      resTalentoRes,
      configRowsRes,
    ] = await Promise.all([
      getPostulacionesDetalle(),
      supabase
        .from("oportunidades_internas")
        .select("*")
        .order("fecha_inicio", { ascending: false }),
      supabase
        .from("evaluaciones_instrumentos")
        .select("*")
        .order("orden_base", { ascending: true })
        .order("codigo", { ascending: true }),
      supabase
        .from("evaluaciones_puesto_config")
        .select("*")
        .order("puesto_objetivo", { ascending: true })
        .order("orden", { ascending: true }),
      supabase
        .from("evaluaciones_asignaciones")
        .select(ASIGNACION_SUMMARY_COLUMNS),
      supabase.from("resultados_talento").select("*"),
      supabase
        .from("configuracion_modelo")
        .select("clave, valor")
        .in("clave", [
          "portal_colaborador_recepcion",
          "plazos_y_alertas",
          "motivos_descarte",
        ]),
    ]);

    const cfgMap = new Map<string, unknown>();
    for (const row of configRowsRes.data ?? []) {
      cfgMap.set(String(row.clave), row.valor);
    }

    const portalValor = cfgMap.get("portal_colaborador_recepcion") as
      | { habilitado?: boolean }
      | undefined;

    return {
      postulaciones,
      oportunidades: (opRes.data as OportunidadInterna[] | null) ?? [],
      instrumentos: (instRes.data as EvaluacionInstrumento[] | null) ?? [],
      puestoConfigs: (puestoCfgRes.data as EvaluacionPuestoConfig[] | null) ?? [],
      asignaciones: hydrateAsignacionSummary(
        asigRes.data as unknown as Array<Record<string, unknown>> | null,
      ),
      resultadosTalento:
        (resTalentoRes.data as ResultadoTalento[] | null) ?? [],
      motivosDescarte: extractMotivosCatalog(cfgMap.get("motivos_descarte")),
      plazosYAlertas: parsePlazosYAlertas(cfgMap.get("plazos_y_alertas")),
      portalRecepcionHabilitado: Boolean(portalValor?.habilitado),
      referenceNowMs: Date.now(),
    };
  } catch {
    return {
      postulaciones: [],
      oportunidades: [],
      instrumentos: [],
      puestoConfigs: [],
      asignaciones: [],
      resultadosTalento: [],
      motivosDescarte: defaultMotivos,
      plazosYAlertas: DEFAULT_PLAZOS_Y_ALERTAS,
      portalRecepcionHabilitado: false,
      referenceNowMs: Date.now(),
    };
  }
}

export async function getOportunidadesConRutas(): Promise<OportunidadConRuta[]> {
  try {
    await io();
    const supabase = await createClient();
    const [opRes, postRes] = await Promise.all([
      supabase
        .from("oportunidades_internas")
        .select(
          `
          id,
          codigo_vacante,
          titulo,
          puesto_objetivo,
          area_sede,
          ubicacion_cobertura,
          responsable_convocatoria,
          descripcion_general,
          objetivo_proposito,
          funciones_principales,
          perfil_experiencia,
          jornada_turno,
          beneficios_desarrollo,
          fecha_inicio,
          fecha_fin,
          cupos,
          estado,
          ruta_id,
          preguntas_filtro,
          created_at,
          updated_at,
          ruta:rutas_carrera (
            id,
            puesto_origen,
            puesto_destino,
            antiguedad_min_meses,
            edad_min,
            edad_max,
            activa
          )
        `,
        )
        .order("fecha_inicio", { ascending: false }),
      supabase.from("postulaciones").select("oportunidad_id"),
    ]);

    if (opRes.error || !opRes.data) return [];

    const counts = new Map<string, number>();
    for (const row of postRes.data ?? []) {
      const id = row.oportunidad_id as string | null;
      if (id) {
        counts.set(id, (counts.get(id) ?? 0) + 1);
      }
    }

    return (opRes.data as unknown as OportunidadConRuta[]).map((op) => ({
      ...op,
      total_postulaciones: counts.get(op.id) ?? 0,
    }));
  } catch {
    return [];
  }
}

export interface DashboardPostulacionesData {
  recibidas: number;
  porRevisar: number;
  mas48Horas: number;
  alertaSolicitudHoras: number;
  aprobadas: number;
  descartadas: number;
  promedioHoras: number;
  tasaAprobacion: string;
  evaluacionesVencidas: number;
  series: { key: string; label: string; count: number }[];
  maxDayCount: number;
  motivos: { codigo: string; motivo: string; cantidad: number }[];
  resultadosPorConvocatoria: {
    id: string;
    codigo: string;
    titulo: string;
    recibidas: number;
    pendientes: number;
    aprobadas: number;
    descartadas: number;
  }[];
}

function getLimaDateKey(date: Date): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formatter.format(date);
}

export async function getDashboardPostulacionesData(): Promise<DashboardPostulacionesData> {
  await io();
  const supabase = await createClient();
  const [postulaciones, oportunidades, { asignaciones }, cfgRes] =
    await Promise.all([
      getPostulacionesDetalle(),
      getOportunidadesConRutas(),
      getInstrumentosYAsignaciones(),
      supabase
        .from("configuracion_modelo")
        .select("clave, valor")
        .in("clave", ["plazos_y_alertas", "motivos_descarte"]),
    ]);

  const cfgMap = new Map<string, unknown>();
  for (const r of cfgRes.data ?? []) {
    cfgMap.set(String(r.clave), r.valor);
  }
  const plazos = parsePlazosYAlertas(cfgMap.get("plazos_y_alertas"));
  const motivosCatalog = extractMotivosCatalog(cfgMap.get("motivos_descarte"));
  const motivoLabelMap = new Map(
    motivosCatalog.map((m) => [m.codigo, m.etiqueta]),
  );

  const now = new Date();
  const nowMs = now.getTime();
  const msAlertaHoras = plazos.alerta_solicitud_horas * 60 * 60 * 1000;

  const recibidas = postulaciones.length;
  const porRevisar = postulaciones.filter(
    (p) => p.estado === "pendiente_validacion",
  ).length;
  const mas48Horas = postulaciones.filter(
    (p) =>
      p.estado === "pendiente_validacion" &&
      nowMs - new Date(p.created_at).getTime() > msAlertaHoras,
  ).length;
  const aprobadas = postulaciones.filter((p) => p.estado === "aprobada").length;
  const descartadas = postulaciones.filter(
    (p) => p.estado === "rechazada",
  ).length;

  const gestionadas = postulaciones.filter(
    (p) => p.estado !== "pendiente_validacion",
  );
  const promedioHoras =
    gestionadas.length > 0
      ? Math.round(
          gestionadas.reduce((acc, p) => {
            const endTimestamp = p.revisado_at ?? p.updated_at;
            const diff =
              new Date(endTimestamp).getTime() -
              new Date(p.created_at).getTime();
            return acc + Math.max(0, diff / (1000 * 60 * 60));
          }, 0) / gestionadas.length,
        )
      : 0;

  const tasaAprobacion =
    aprobadas + descartadas > 0
      ? `${Math.round((aprobadas / (aprobadas + descartadas)) * 100)}%`
      : "0%";

  const evaluacionesVencidas = asignaciones.filter(
    (a) => a.estado === "vencida",
  ).length;

  const days: { key: string; label: string }[] = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
    const key = getLimaDateKey(d);
    const [, mm, dd] = key.split("-");
    days.push({ key, label: `${dd}/${mm}` });
  }

  const countsByDay = new Map<string, number>();
  for (const p of postulaciones) {
    const key = getLimaDateKey(new Date(p.created_at));
    countsByDay.set(key, (countsByDay.get(key) ?? 0) + 1);
  }

  const series = days.map((d) => ({
    ...d,
    count: countsByDay.get(d.key) ?? 0,
  }));
  const maxDayCount = Math.max(1, ...series.map((s) => s.count));

  const motivoMap = new Map<string, number>();
  for (const p of postulaciones) {
    if (p.estado === "rechazada") {
      const code = p.motivo_descarte ?? "otro";
      motivoMap.set(code, (motivoMap.get(code) ?? 0) + 1);
    }
  }
  const motivos = Array.from(motivoMap.entries())
    .map(([codigo, cantidad]) => ({
      codigo,
      motivo:
        motivoLabelMap.get(codigo) ??
        MOTIVO_DESCARTE_LABELS[codigo as MotivoDescarte] ??
        "Sin motivo especificado",
      cantidad,
    }))
    .sort((a, b) => b.cantidad - a.cantidad);

  const resultadosPorConvocatoria = oportunidades.map((op) => {
    const items = postulaciones.filter((p) => p.oportunidad_id === op.id);
    return {
      id: op.id,
      codigo: op.codigo_vacante,
      titulo: op.titulo,
      recibidas: items.length,
      pendientes: items.filter((i) => i.estado === "pendiente_validacion").length,
      aprobadas: items.filter((i) => i.estado === "aprobada").length,
      descartadas: items.filter((i) => i.estado === "rechazada").length,
    };
  });

  return {
    recibidas,
    porRevisar,
    mas48Horas,
    alertaSolicitudHoras: plazos.alerta_solicitud_horas,
    aprobadas,
    descartadas,
    promedioHoras,
    tasaAprobacion,
    evaluacionesVencidas,
    series,
    maxDayCount,
    motivos,
    resultadosPorConvocatoria,
  };
}

export async function getUsuariosSistema(): Promise<UsuarioSistemaDetalle[]> {
  try {
    await io();
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("usuarios_sistema")
      .select(
        `
        id,
        auth_user_id,
        dni,
        email,
        nombre_completo,
        rol,
        agencia_sede,
        activo,
        created_at,
        updated_at,
        padron:padron_colaboradores!usuario_id (
          id,
          dni,
          agencia_sede,
          puesto_actual,
          area,
          activo_erp
        )
      `,
      )
      .order("created_at", { ascending: false });

    if (error || !data) return [];
    return data as unknown as UsuarioSistemaDetalle[];
  } catch {
    return [];
  }
}

export async function getConfiguracionModelo(): Promise<ConfiguracionModelo[]> {
  try {
    await io();
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("configuracion_modelo")
      .select("*")
      .order("clave", { ascending: true });

    if (error || !data) return [];
    return data as unknown as ConfiguracionModelo[];
  } catch {
    return [];
  }
}

export interface PadronQueryParams {
  page?: number;
  pageSize?: number;
  q?: string;
  status?: string;
  agencia?: string;
  puesto?: string;
  rol: RolUsuario | null;
}

export interface PadronPaginadoResult {
  rows: PadronColaboradorConCompensacion[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  canViewSalary: boolean;
  stats: {
    total: number;
    activos: number;
    inactivos: number;
    otros: number;
  };
  syncLogs: SyncPadronLog[];
  ultimaSyncAt: string | null;
}

const VALID_STATUS_ERP = new Set<StatusErp>([
  "active",
  "inactive",
  "no reportado",
  "no inicio laboral",
]);

const PADRON_STATS_TTL_MS = 60_000;
let padronStatsCache: {
  expiresAt: number;
  stats: PadronPaginadoResult["stats"];
  ultimaSyncAt: string | null;
} | null = null;

function sanitizePostgrestLike(value: string): string {
  return value
    .replace(/[%\\"']/g, "")
    .replace(/[(),]/g, "_")
    .replace(/\s+/g, " ")
    .trim();
}

export async function getPadronPaginado(
  params: PadronQueryParams,
): Promise<PadronPaginadoResult> {
  const allowedPageSizes = [25, 50, 100];
  const pageSize = allowedPageSizes.includes(params.pageSize ?? 25)
    ? (params.pageSize ?? 25)
    : 25;
  const page = Math.max(1, params.page ?? 1);
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;
  const canViewSalary = params.rol === "admin";
  const isStaff = params.rol === "admin" || params.rol === "desarrollador";

  const emptyResult: PadronPaginadoResult = {
    rows: [],
    totalCount: 0,
    page,
    pageSize,
    totalPages: 1,
    canViewSalary,
    stats: { total: 0, activos: 0, inactivos: 0, otros: 0 },
    syncLogs: [],
    ultimaSyncAt: null,
  };

  if (!params.rol || params.rol === "postulante") {
    return emptyResult;
  }

  try {
    await io();
    const supabase = await createClient();

    let listQuery = supabase
      .from("padron_colaboradores")
      .select(
        `
        id,
        usuario_id,
        dni,
        nombres_apellidos,
        primer_nombre,
        segundo_nombre,
        apellido_paterno,
        apellido_materno,
        fecha_nacimiento,
        fecha_ingreso,
        edad,
        telefono,
        puesto_actual,
        departamento,
        area,
        agencia_sede,
        genero,
        fecha_relevo,
        tipo_relevo,
        status_erp,
        encargado_id,
        activo_erp,
        tiene_memo_grave,
        tiene_memo_leve_6m,
        ultima_sync_at,
        created_at,
        updated_at
      `,
        { count: "exact" },
      );

    const safeQ = params.q ? sanitizePostgrestLike(params.q) : "";
    if (safeQ) {
      listQuery = listQuery.or(
        `dni.ilike.%${safeQ}%,nombres_apellidos.ilike.%${safeQ}%,agencia_sede.ilike.%${safeQ}%,puesto_actual.ilike.%${safeQ}%`,
      );
    }

    if (params.status && VALID_STATUS_ERP.has(params.status as StatusErp)) {
      listQuery = listQuery.eq("status_erp", params.status);
    }

    const safeAgencia = params.agencia
      ? sanitizePostgrestLike(params.agencia)
      : "";
    if (safeAgencia) {
      listQuery = listQuery.ilike("agencia_sede", `%${safeAgencia}%`);
    }

    const safePuesto = params.puesto
      ? sanitizePostgrestLike(params.puesto)
      : "";
    if (safePuesto) {
      listQuery = listQuery.ilike("puesto_actual", `%${safePuesto}%`);
    }

    listQuery = listQuery
      .order("nombres_apellidos", { ascending: true })
      .range(from, to);

    const nowMs = Date.now();
    const canUseCachedStats =
      isStaff && padronStatsCache !== null && padronStatsCache.expiresAt > nowMs;

    const [listRes, fetchedStats, logsRes] = await Promise.all([
      listQuery,
      canUseCachedStats
        ? Promise.resolve(null)
        : Promise.all([
            supabase
              .from("padron_colaboradores")
              .select("id", { count: "exact", head: true }),
            supabase
              .from("padron_colaboradores")
              .select("id", { count: "exact", head: true })
              .eq("status_erp", "active"),
            supabase
              .from("padron_colaboradores")
              .select("id", { count: "exact", head: true })
              .eq("status_erp", "inactive"),
            supabase
              .from("padron_colaboradores")
              .select("id", { count: "exact", head: true })
              .in("status_erp", ["no reportado", "no inicio laboral"]),
            supabase
              .from("padron_colaboradores")
              .select("ultima_sync_at")
              .not("ultima_sync_at", "is", null)
              .order("ultima_sync_at", { ascending: false })
              .limit(1)
              .maybeSingle(),
          ]),
      isStaff
        ? supabase
            .from("sync_padron_logs")
            .select("*")
            .order("created_at", { ascending: false })
            .limit(6)
        : Promise.resolve({ data: [] as SyncPadronLog[] }),
    ]);

    let stats: PadronPaginadoResult["stats"];
    let ultimaSyncAt: string | null;

    if (canUseCachedStats && padronStatsCache) {
      stats = padronStatsCache.stats;
      ultimaSyncAt = padronStatsCache.ultimaSyncAt;
    } else if (fetchedStats) {
      const [totalRes, activosRes, inactivosRes, otrosRes, lastSyncRes] =
        fetchedStats;
      stats = {
        total: totalRes.count ?? 0,
        activos: activosRes.count ?? 0,
        inactivos: inactivosRes.count ?? 0,
        otros: otrosRes.count ?? 0,
      };
      ultimaSyncAt =
        (lastSyncRes.data?.ultima_sync_at as string | null) ?? null;

      if (
        isStaff &&
        !totalRes.error &&
        !activosRes.error &&
        !inactivosRes.error &&
        !otrosRes.error
      ) {
        padronStatsCache = {
          expiresAt: Date.now() + PADRON_STATS_TTL_MS,
          stats,
          ultimaSyncAt,
        };
      }
    } else {
      stats = { total: 0, activos: 0, inactivos: 0, otros: 0 };
      ultimaSyncAt = null;
    }

    const baseRows = (listRes.data as PadronColaborador[] | null) ?? [];
    const totalCount = listRes.count ?? 0;
    const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

    const compMap = new Map<
      string,
      Pick<PadronCompensacion, "remuneracion_mensual" | "moneda">
    >();

    if (canViewSalary && baseRows.length > 0) {
      const ids = baseRows.map((r) => r.id);
      const { data: compRows } = await supabase
        .from("padron_compensaciones")
        .select("colaborador_id, remuneracion_mensual, moneda")
        .in("colaborador_id", ids);

      (
        (compRows as Pick<
          PadronCompensacion,
          "colaborador_id" | "remuneracion_mensual" | "moneda"
        >[] | null) ?? []
      ).forEach((c) => {
        compMap.set(c.colaborador_id, {
          remuneracion_mensual: c.remuneracion_mensual,
          moneda: c.moneda,
        });
      });
    }

    const rows: PadronColaboradorConCompensacion[] = baseRows.map((row) => ({
      ...row,
      compensacion: canViewSalary ? (compMap.get(row.id) ?? null) : undefined,
    }));

    return {
      rows,
      totalCount,
      page,
      pageSize,
      totalPages,
      canViewSalary,
      stats,
      syncLogs: (logsRes.data as SyncPadronLog[] | null) ?? [],
      ultimaSyncAt,
    };
  } catch {
    return emptyResult;
  }
}

export async function getCatalogoPosicionesYRutas(): Promise<{
  catalogo: CatalogoPosicionPadron[];
  rutas: RutaCarrera[];
}> {
  try {
    await io();
    const supabase = await createClient();
    const [catRes, rutasRes] = await Promise.all([
      supabase.rpc("get_catalogo_posiciones_padron"),
      supabase
        .from("rutas_carrera")
        .select("*")
        .order("puesto_destino", { ascending: true })
        .order("puesto_origen", { ascending: true }),
    ]);

    const rawCat =
      (catRes.data as Array<{
        departamento: string;
        puesto_actual: string;
        total_colaboradores: number | string;
        activos: number | string;
        activos_globales_puesto: number | string;
      }> | null) ?? [];

    const catalogo: CatalogoPosicionPadron[] = rawCat.map((r) => ({
      departamento: r.departamento,
      puesto_actual: r.puesto_actual,
      total_colaboradores: Number(r.total_colaboradores ?? 0),
      activos: Number(r.activos ?? 0),
      activos_globales_puesto: Number(r.activos_globales_puesto ?? 0),
    }));

    return {
      catalogo,
      rutas: (rutasRes.data as RutaCarrera[] | null) ?? [],
    };
  } catch {
    return { catalogo: [], rutas: [] };
  }
}

export interface OportunidadColaboradorItem {
  oportunidad: OportunidadInterna;
  rutaAplicada: RutaCarrera;
  elegibleCriterios: boolean;
  motivosObservacion: string[];
  miPostulacion: {
    id: string;
    codigo_solicitud: string;
    codigo_expediente: string | null;
    estado: string;
    etapa_actual: string;
  } | null;
  vigenteHoy: boolean;
}

export interface OportunidadesColaboradorResult {
  colaborador: Pick<
    PadronColaborador,
    | "id"
    | "dni"
    | "nombres_apellidos"
    | "puesto_actual"
    | "departamento"
    | "agencia_sede"
    | "fecha_ingreso"
    | "edad"
    | "activo_erp"
    | "tiene_memo_grave"
    | "tiene_memo_leve_6m"
  > | null;
  rutasActivasParaMiPuesto: RutaCarrera[];
  oportunidadesCompatibles: OportunidadColaboradorItem[];
  portalRecepcionHabilitado: boolean;
}

export interface RutasEvaluacionesWorkspaceData {
  catalogo: CatalogoPosicionPadron[];
  rutas: RutaCarrera[];
  instrumentos: EvaluacionInstrumento[];
  puestoConfigs: EvaluacionPuestoConfigDetalle[];
  preguntas: EvaluacionPreguntaConAlternativas[];
  configuraciones: ConfiguracionModelo[];
  importLogs: EvaluacionImportLog[];
}

export async function getRutasEvaluacionesWorkspaceData(): Promise<RutasEvaluacionesWorkspaceData> {
  try {
    await io();
    const supabase = await createClient();

    const [
      { catalogo, rutas },
      instRes,
      puestoCfgRes,
      pregRes,
      altRes,
      cfgRes,
      logsRes,
    ] = await Promise.all([
      getCatalogoPosicionesYRutas(),
      supabase
        .from("evaluaciones_instrumentos")
        .select("*")
        .order("orden_base", { ascending: true })
        .order("codigo", { ascending: true }),
      supabase
        .from("evaluaciones_puesto_config")
        .select(
          `
          *,
          instrumento:evaluaciones_instrumentos (
            id,
            codigo,
            nombre,
            tipo,
            finalidad,
            duracion_minutos,
            es_lectura_riesgo,
            es_externa,
            alerta_critica_umbral,
            activo
          )
        `,
        )
        .order("puesto_objetivo", { ascending: true })
        .order("orden", { ascending: true }),
      supabase
        .from("evaluaciones_preguntas")
        .select("*")
        .order("id_evaluacion", { ascending: true })
        .order("orden", { ascending: true, nullsFirst: false })
        .order("id_pregunta", { ascending: true }),
      supabase
        .from("evaluaciones_alternativas")
        .select("*")
        .order("orden", { ascending: true })
        .order("id_alternativa", { ascending: true }),
      supabase
        .from("configuracion_modelo")
        .select("*")
        .order("clave", { ascending: true }),
      supabase
        .from("evaluaciones_import_logs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(10),
    ]);

    const altsByPreg = new Map<string, EvaluacionAlternativa[]>();
    for (const alt of (altRes.data as EvaluacionAlternativa[] | null) ?? []) {
      const list = altsByPreg.get(alt.pregunta_id) ?? [];
      list.push({
        ...alt,
        puntaje: Number(alt.puntaje),
      });
      altsByPreg.set(alt.pregunta_id, list);
    }

    const preguntas: EvaluacionPreguntaConAlternativas[] = (
      (pregRes.data as EvaluacionPregunta[] | null) ?? []
    ).map((p) => ({
      ...p,
      alternativas: altsByPreg.get(p.id) ?? [],
    }));

    return {
      catalogo,
      rutas,
      instrumentos: (instRes.data as EvaluacionInstrumento[] | null) ?? [],
      puestoConfigs:
        (puestoCfgRes.data as unknown as EvaluacionPuestoConfigDetalle[] | null) ??
        [],
      preguntas,
      configuraciones: (cfgRes.data as ConfiguracionModelo[] | null) ?? [],
      importLogs: (logsRes.data as EvaluacionImportLog[] | null) ?? [],
    };
  } catch {
    return {
      catalogo: [],
      rutas: [],
      instrumentos: [],
      puestoConfigs: [],
      preguntas: [],
      configuraciones: [],
      importLogs: [],
    };
  }
}

export interface AsignacionBandejaItem extends EvaluacionAsignacion {
  instrumento: EvaluacionInstrumento | null;
  colaborador: Pick<
    PadronColaborador,
    "id" | "dni" | "nombres_apellidos" | "agencia_sede" | "puesto_actual"
  > | null;
  postulacion: {
    id: string;
    codigo_solicitud: string;
    codigo_expediente: string | null;
    agencia_snapshot: string | null;
    oportunidad: {
      codigo_vacante: string;
      titulo: string;
      puesto_objetivo: string;
    } | null;
  } | null;
}

export async function getBandejaAsignacionesParaRol(
  rol: RolUsuario,
): Promise<AsignacionBandejaItem[]> {
  try {
    await io();
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("evaluaciones_asignaciones")
      .select(
        `
        *,
        instrumento:evaluaciones_instrumentos (*),
        colaborador:padron_colaboradores (
          id, dni, nombres_apellidos, agencia_sede, puesto_actual
        ),
        postulacion:postulaciones (
          id, codigo_solicitud, codigo_expediente, agencia_snapshot,
          oportunidad:oportunidades_internas (
            codigo_vacante, titulo, puesto_objetivo
          )
        )
      `,
      )
      .order("orden_en_puesto", { ascending: true, nullsFirst: false })
      .order("fecha_limite", { ascending: true, nullsFirst: false });

    if (error || !data) return [];

    const rows = data as unknown as AsignacionBandejaItem[];

    if (rol === "admin" || rol === "desarrollador") {
      return rows;
    }

    return rows.filter((row) => {
      const effectiveRole =
        row.responsable_rol ?? row.instrumento?.responsable_rol;
      return effectiveRole === rol;
    });
  } catch {
    return [];
  }
}

export type EvaluacionAlternativaParaRunner = Omit<
  EvaluacionAlternativa,
  "puntaje"
> & {
  puntaje: number | null;
};

export type EvaluacionPreguntaParaRunner = Omit<
  EvaluacionPreguntaConAlternativas,
  "alternativas"
> & {
  alternativas: EvaluacionAlternativaParaRunner[];
};

export type EvaluacionRespuestaParaRunner = Omit<
  EvaluacionRespuesta,
  "puntaje_literal"
> & {
  puntaje_literal: number | null;
};

export interface EvaluacionEjecucionData {
  asignacion: AsignacionBandejaItem;
  preguntas: EvaluacionPreguntaParaRunner[];
  respuestasGuardadas: EvaluacionRespuestaParaRunner[];
  ordenRubrica: OrdenRubrica;
  iniciadoAt: string | null;
  serverNowMs: number;
}

export async function getEvaluacionEjecucionData(
  asignacionId: string,
): Promise<EvaluacionEjecucionData | null> {
  try {
    await io();
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return null;

    const { data: sysUser } = await supabase
      .from("usuarios_sistema")
      .select("id, rol, activo")
      .eq("auth_user_id", user.id)
      .maybeSingle();

    if (!sysUser?.activo || !sysUser.rol) return null;
    const rol = sysUser.rol as RolUsuario;
    const isStaff = rol === "admin" || rol === "desarrollador";
    const isPostulante = rol === "postulante";

    // 1. Verificar pertenencia, rol efectivo y agencia vía RLS
    const { data: asigRaw, error: asigErr } = await supabase
      .from("evaluaciones_asignaciones")
      .select(
        `
        *,
        instrumento:evaluaciones_instrumentos (*),
        colaborador:padron_colaboradores (
          id, dni, nombres_apellidos, agencia_sede, puesto_actual
        ),
        postulacion:postulaciones (
          id, codigo_solicitud, codigo_expediente, agencia_snapshot,
          oportunidad:oportunidades_internas (
            codigo_vacante, titulo, puesto_objetivo
          )
        )
      `,
      )
      .eq("id", asignacionId)
      .maybeSingle();

    if (asigErr || !asigRaw) return null;

    const rawAsignacion = asigRaw as unknown as AsignacionBandejaItem;
    const effectiveRole =
      rawAsignacion.responsable_rol ?? rawAsignacion.instrumento?.responsable_rol;
    if (!isStaff && effectiveRole !== rol) {
      return null;
    }

    // 2. Leer banco de preguntas, alternativas y respuestas con adminClient
    //    (evita exponer evaluaciones_alternativas.puntaje por PostgREST) y
    //    oculta puntajes a postulante.
    const adminClient = createAdminClient();
    const [pregRes, respRes, reglasRes] = await Promise.all([
      adminClient
        .from("evaluaciones_preguntas")
        .select("*")
        .eq("instrumento_id", rawAsignacion.instrumento_id)
        .eq("estado", "ACTIVA")
        .order("orden", { ascending: true, nullsFirst: false })
        .order("id_pregunta", { ascending: true }),
      adminClient
        .from("evaluaciones_respuestas")
        .select("*")
        .eq("asignacion_id", rawAsignacion.id),
      adminClient
        .from("configuracion_modelo")
        .select("valor")
        .eq("clave", "reglas_calificacion")
        .maybeSingle(),
    ]);

    const pregRows = (pregRes.data as EvaluacionPregunta[] | null) ?? [];
    const pregIds = pregRows.map((p) => p.id);
    const pregIdSet = new Set(pregIds);

    const altsByPreg = new Map<string, EvaluacionAlternativaParaRunner[]>();
    if (pregIds.length > 0) {
      const { data: altRows } = await adminClient
        .from("evaluaciones_alternativas")
        .select("*")
        .in("pregunta_id", pregIds)
        .eq("estado", "ACTIVA")
        .order("orden", { ascending: true })
        .order("id_alternativa", { ascending: true });

      for (const alt of (altRows as EvaluacionAlternativa[] | null) ?? []) {
        if (!pregIdSet.has(alt.pregunta_id)) continue;
        const list = altsByPreg.get(alt.pregunta_id) ?? [];
        list.push({
          ...alt,
          puntaje: isPostulante ? null : Number(alt.puntaje),
        });
        altsByPreg.set(alt.pregunta_id, list);
      }
    }

    const preguntas: EvaluacionPreguntaParaRunner[] = pregRows.map((p) => ({
      ...p,
      alternativas: altsByPreg.get(p.id) ?? [],
    }));

    const reglas = reglasRes.data?.valor
      ? parseReglasCalificacion(reglasRes.data.valor)
      : DEFAULT_REGLAS_CALIFICACION;

    const detalle = (rawAsignacion.respuestas_detalle ?? {}) as Record<
      string,
      unknown
    >;

    const asignacion: AsignacionBandejaItem = isPostulante
      ? {
          ...rawAsignacion,
          puntaje_porcentaje: null,
          puntaje_bruto_obtenido: null,
          min_posible: null,
          max_posible: null,
          puntaje_bruto_pct: null,
          puntaje_normalizado_pct: null,
          puntaje_riesgo_pct: null,
          puntaje_favorable_pct: null,
          tiene_alerta_critica: false,
          resumen_scoring: {},
          notas_evidencia: null,
        }
      : rawAsignacion;

    const respuestasRaw = (respRes.data as EvaluacionRespuesta[] | null) ?? [];
    const respuestasGuardadas: EvaluacionRespuestaParaRunner[] = isPostulante
      ? respuestasRaw.map((r) => ({
          ...r,
          puntaje_literal: null,
          es_alerta_critica: false,
          notas_evidencia: null,
        }))
      : respuestasRaw;

    return {
      asignacion,
      preguntas,
      respuestasGuardadas,
      ordenRubrica: reglas.orden_rubrica,
      iniciadoAt:
        typeof detalle.iniciado_at === "string" ? detalle.iniciado_at : null,
      serverNowMs: Date.now(),
    };
  } catch {
    return null;
  }
}

export async function getOportunidadesParaColaborador(
  usuarioId: string,
  dni: string | null,
): Promise<OportunidadesColaboradorResult> {
  try {
    await io();
    const supabase = await createClient();

    const padronSelect =
      "id, dni, nombres_apellidos, puesto_actual, departamento, agencia_sede, fecha_ingreso, edad, activo_erp, tiene_memo_grave, tiene_memo_leve_6m";

    const byUsuarioRes = await supabase
      .from("padron_colaboradores")
      .select(padronSelect)
      .eq("usuario_id", usuarioId)
      .maybeSingle();

    let colaborador =
      (byUsuarioRes.data as OportunidadesColaboradorResult["colaborador"]) ??
      null;

    if (!colaborador && dni) {
      const byDniRes = await supabase
        .from("padron_colaboradores")
        .select(padronSelect)
        .eq("dni", dni)
        .maybeSingle();
      colaborador =
        (byDniRes.data as OportunidadesColaboradorResult["colaborador"]) ?? null;
    }

    const [rutasRes, opRes, portalCfgRes, misPostRes] = await Promise.all([
      supabase.from("rutas_carrera").select("*").eq("activa", true),
      supabase
        .from("oportunidades_internas")
        .select("*")
        .eq("estado", "abierta")
        .order("fecha_inicio", { ascending: false }),
      supabase
        .from("configuracion_modelo")
        .select("valor")
        .eq("clave", "portal_colaborador_recepcion")
        .maybeSingle(),
      colaborador
        ? supabase
            .from("postulaciones")
            .select(
              "id, oportunidad_id, codigo_solicitud, codigo_expediente, estado, etapa_actual",
            )
            .eq("colaborador_id", colaborador.id)
        : Promise.resolve({ data: [] }),
    ]);

    const portalRecepcionHabilitado = Boolean(
      (portalCfgRes.data?.valor as { habilitado?: boolean } | null)?.habilitado,
    );
    const rutasActivas = (rutasRes.data as RutaCarrera[] | null) ?? [];
    const oportunidadesAbiertas =
      (opRes.data as OportunidadInterna[] | null) ?? [];

    const miPostMap = new Map<
      string,
      OportunidadColaboradorItem["miPostulacion"]
    >();
    for (const p of (misPostRes.data ?? []) as Array<{
      id: string;
      oportunidad_id: string | null;
      codigo_solicitud: string;
      codigo_expediente: string | null;
      estado: string;
      etapa_actual: string;
    }>) {
      if (p.oportunidad_id) {
        miPostMap.set(p.oportunidad_id, {
          id: p.id,
          codigo_solicitud: p.codigo_solicitud,
          codigo_expediente: p.codigo_expediente,
          estado: p.estado,
          etapa_actual: p.etapa_actual,
        });
      }
    }

    const miPuestoNorm = (colaborador?.puesto_actual ?? "").trim().toUpperCase();
    if (!miPuestoNorm || !colaborador) {
      return {
        colaborador,
        rutasActivasParaMiPuesto: [],
        oportunidadesCompatibles: [],
        portalRecepcionHabilitado,
      };
    }

    const rutasActivasParaMiPuesto = rutasActivas.filter(
      (r) => r.puesto_origen.trim().toUpperCase() === miPuestoNorm,
    );

    const hoyLima = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Lima",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());

    // Mantener import de calcularMesesAntiguedad usado si se requiere; cálculo unificado en evaluarCriteriosElegibilidad
    void calcularMesesAntiguedad;

    const oportunidadesCompatibles: OportunidadColaboradorItem[] = [];

    for (const op of oportunidadesAbiertas) {
      const opObjetivoNorm = normalizarTextoClave(op.puesto_objetivo);
      const matchedRuta =
        rutasActivasParaMiPuesto.find((r) => op.ruta_id && r.id === op.ruta_id) ??
        rutasActivasParaMiPuesto.find(
          (r) => normalizarTextoClave(r.puesto_destino) === opObjetivoNorm,
        );

      if (!matchedRuta) continue;

      const evalAuto = evaluarCriteriosElegibilidad(
        colaborador,
        matchedRuta,
        op.puesto_objetivo,
      );
      const vigenteHoy =
        hoyLima >= op.fecha_inicio.slice(0, 10) &&
        hoyLima <= op.fecha_fin.slice(0, 10);

      oportunidadesCompatibles.push({
        oportunidad: op,
        rutaAplicada: matchedRuta,
        elegibleCriterios: evalAuto.cumpleCriteriosAuto,
        motivosObservacion: evalAuto.motivosObservacion,
        miPostulacion: miPostMap.get(op.id) ?? null,
        vigenteHoy,
      });
    }

    return {
      colaborador,
      rutasActivasParaMiPuesto,
      oportunidadesCompatibles,
      portalRecepcionHabilitado,
    };
  } catch {
    return {
      colaborador: null,
      rutasActivasParaMiPuesto: [],
      oportunidadesCompatibles: [],
      portalRecepcionHabilitado: false,
    };
  }
}

// =============================================================================
// Configuración Metodológica Nine Box v2 (Etapa 3)
// =============================================================================

export interface DimensionBancoSugerencia {
  instrumento_id: string;
  dimension_normalizada: string | null;
  dimension_label: string | null;
  subdimension_normalizada: string | null;
}

export interface NineBoxEstadoProgramaResumen {
  programa_id: string;
  codigo: string;
  nombre: string;
  estado_programa: string;
  version: number | null;
  estado_definicion: EstadoDefinicionNineBox | null;
}

export interface NineBoxConfigWorkspaceData {
  programas: ProgramaTalento[];
  instrumentos: EvaluacionInstrumento[];
  configuraciones: NineBoxConfiguracion[];
  configInstrumentos: NineBoxConfigInstrumento[];
  snapshotsPorConfig: Record<string, number>;
  snapshotsCicloAbiertoPorConfig: Record<string, number>;
  competencias: CompetenciaMaestra[];
  mapeos: CompetenciaDimensionMapeo[];
  perfilesObjetivo: PerfilObjetivoCompetencia[];
  preguntasBancoCount: number;
  dimensionesSugeridas: DimensionBancoSugerencia[];
  usuariosMapa: Record<string, string>;
}

/**
 * Resumen de solo lectura del estado/versión metodológica por programa.
 * No expone borradores, pesos ni reglas; evaluador solo lee programas activos.
 */
export async function getNineBoxEstadoResumen(
  rol: RolUsuario,
): Promise<NineBoxEstadoProgramaResumen[]> {
  try {
    await io();
    const supabase = await createClient();
    const { data: progs } = await supabase
      .from("programas_talento")
      .select("id, codigo, nombre, estado")
      .order("estado", { ascending: true })
      .order("codigo", { ascending: true });

    const programas = progs ?? [];
    if (programas.length === 0) return [];

    // evaluador no tiene permiso SELECT sobre nine_box_configuraciones
    if (rol === "evaluador") {
      return programas.map((p) => ({
        programa_id: p.id,
        codigo: p.codigo,
        nombre: p.nombre,
        estado_programa: p.estado,
        version: null,
        estado_definicion: null,
      }));
    }

    const { data: cfgs } = await supabase
      .from("nine_box_configuraciones")
      .select("programa_id, version, estado_definicion")
      .order("version", { ascending: false });

    const elegidaPorProg = new Map<
      string,
      { version: number; estado_definicion: EstadoDefinicionNineBox }
    >();
    for (const c of cfgs ?? []) {
      const prev = elegidaPorProg.get(c.programa_id);
      if (!prev) {
        elegidaPorProg.set(c.programa_id, {
          version: Number(c.version),
          estado_definicion: c.estado_definicion as EstadoDefinicionNineBox,
        });
      } else if (
        c.estado_definicion === "validado" &&
        prev.estado_definicion !== "validado"
      ) {
        elegidaPorProg.set(c.programa_id, {
          version: Number(c.version),
          estado_definicion: "validado",
        });
      }
    }

    return programas.map((p) => {
      const sel = elegidaPorProg.get(p.id);
      return {
        programa_id: p.id,
        codigo: p.codigo,
        nombre: p.nombre,
        estado_programa: p.estado,
        version: sel?.version ?? null,
        estado_definicion: sel?.estado_definicion ?? null,
      };
    });
  } catch {
    return [];
  }
}

/**
 * Carga completa del espacio de Configuración Metodológica Nine Box (solo admin).
 * Verifica rol admin antes de consultar configuraciones editables.
 */
export async function getNineBoxConfigWorkspace(): Promise<NineBoxConfigWorkspaceData | null> {
  try {
    await io();
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return null;

    const { data: me } = await supabase
      .from("usuarios_sistema")
      .select("rol, activo")
      .eq("auth_user_id", user.id)
      .maybeSingle();

    if (!me?.activo || me.rol !== "admin") {
      return null;
    }

    const [
      progsRes,
      instRes,
      cfgsRes,
      cfgInstRes,
      snapsRes,
      compRes,
      mapRes,
      perfRes,
      pregRes,
      usersRes,
    ] = await Promise.all([
      supabase
        .from("programas_talento")
        .select("*")
        .order("estado", { ascending: true })
        .order("codigo", { ascending: true }),
      supabase
        .from("evaluaciones_instrumentos")
        .select("*")
        .order("orden_base", { ascending: true })
        .order("codigo", { ascending: true }),
      supabase
        .from("nine_box_configuraciones")
        .select("*")
        .order("version", { ascending: false }),
      supabase.from("nine_box_config_instrumentos").select("*"),
      supabase
        .from("nine_box_snapshots")
        .select("configuracion_id, ciclo:evaluacion_ciclos (estado)"),
      supabase
        .from("competencias_maestras")
        .select("*")
        .order("codigo", { ascending: true }),
      supabase.from("competencias_dimension_mapeo").select("*"),
      supabase.from("perfiles_objetivo_competencias").select("*"),
      supabase
        .from("evaluaciones_preguntas")
        .select("instrumento_id, dimension, dimension_normalizada, subdimension")
        .eq("estado", "ACTIVA"),
      supabase.from("usuarios_sistema").select("id, nombre_completo, email"),
    ]);

    const snapshotsPorConfig: Record<string, number> = {};
    const snapshotsCicloAbiertoPorConfig: Record<string, number> = {};
    for (const s of snapsRes.data ?? []) {
      const cfgId = String(s.configuracion_id);
      snapshotsPorConfig[cfgId] = (snapshotsPorConfig[cfgId] ?? 0) + 1;
      const cicloObj = Array.isArray(s.ciclo) ? s.ciclo[0] : s.ciclo;
      if (cicloObj?.estado === "abierto") {
        snapshotsCicloAbiertoPorConfig[cfgId] =
          (snapshotsCicloAbiertoPorConfig[cfgId] ?? 0) + 1;
      }
    }

    const pregRows = pregRes.data ?? [];
    const seenDims = new Set<string>();
    const dimensionesSugeridas: DimensionBancoSugerencia[] = [];
    for (const pr of pregRows) {
      const dimNorm = (pr.dimension_normalizada as string | null) ?? null;
      const subNorm = pr.subdimension
        ? String(pr.subdimension).trim().toUpperCase()
        : null;
      const key = `${pr.instrumento_id}|${dimNorm ?? "__NULL__"}|${subNorm ?? "__NULL__"}`;
      if (seenDims.has(key)) continue;
      seenDims.add(key);
      dimensionesSugeridas.push({
        instrumento_id: String(pr.instrumento_id),
        dimension_normalizada: dimNorm,
        dimension_label: (pr.dimension as string | null) ?? dimNorm,
        subdimension_normalizada: subNorm,
      });
    }

    const usuariosMapa: Record<string, string> = {};
    for (const u of usersRes.data ?? []) {
      usuariosMapa[String(u.id)] =
        String(u.nombre_completo ?? "").trim() || String(u.email ?? "");
    }

    return {
      programas: (progsRes.data ?? []) as ProgramaTalento[],
      instrumentos: (instRes.data ?? []) as EvaluacionInstrumento[],
      configuraciones: (cfgsRes.data ?? []) as NineBoxConfiguracion[],
      configInstrumentos: (cfgInstRes.data ?? []) as NineBoxConfigInstrumento[],
      snapshotsPorConfig,
      snapshotsCicloAbiertoPorConfig,
      competencias: (compRes.data ?? []) as CompetenciaMaestra[],
      mapeos: (mapRes.data ?? []) as CompetenciaDimensionMapeo[],
      perfilesObjetivo: (perfRes.data ?? []) as PerfilObjetivoCompetencia[],
      preguntasBancoCount: pregRows.length,
      dimensionesSugeridas,
      usuariosMapa,
    };
  } catch {
    return null;
  }
}

// =============================================================================
// Etapa 4: Matriz Nine Box 3x3, Bandeja de Incompletos y Ficha de Talento
// =============================================================================

export interface NineBoxSnapshotConDetalle extends NineBoxSnapshot {
  colaborador: Pick<
    PadronColaborador,
    "id" | "dni" | "nombres_apellidos" | "agencia_sede" | "puesto_actual" | "area"
  > | null;
  programa: Pick<
    ProgramaTalento,
    "id" | "codigo" | "nombre" | "puesto_origen" | "puesto_destino"
  > | null;
  ciclo: Pick<
    EvaluacionCiclo,
    "id" | "codigo" | "nombre" | "estado" | "tipo" | "fecha_inicio" | "fecha_fin"
  > | null;
  evaluador_nombre: string | null;
  ajustado_por_nombre: string | null;
  tiene_alerta_critica: boolean;
}

export interface NineBoxWorkspaceData {
  snapshots: NineBoxSnapshotConDetalle[];
  programas: Pick<
    ProgramaTalento,
    "id" | "codigo" | "nombre" | "estado" | "puesto_destino"
  >[];
  ciclos: Pick<
    EvaluacionCiclo,
    "id" | "programa_id" | "codigo" | "nombre" | "estado" | "tipo"
  >[];
  competencias: CompetenciaMaestra[];
  rol: RolUsuario;
  agenciaSede: string | null;
}

function hasAlertaEnDetalleInstrumento(detalle: unknown): boolean {
  if (!detalle || typeof detalle !== "object") return false;
  for (const val of Object.values(detalle as Record<string, unknown>)) {
    if (
      val &&
      typeof val === "object" &&
      (val as Record<string, unknown>).tiene_alerta_critica === true
    ) {
      return true;
    }
  }
  return false;
}

export async function getNineBoxWorkspaceData(): Promise<NineBoxWorkspaceData | null> {
  try {
    await io();
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return null;

    const { data: me } = await supabase
      .from("usuarios_sistema")
      .select("id, rol, agencia_sede, activo")
      .eq("auth_user_id", user.id)
      .maybeSingle();

    if (
      !me?.activo ||
      !["admin", "desarrollador", "evaluador"].includes(String(me.rol))
    ) {
      return null;
    }

    const rol = me.rol as RolUsuario;
    const agenciaSede = (me.agencia_sede as string | null) ?? null;

    const [snapsRes, progsRes, ciclosRes, compsRes, usersRes] =
      await Promise.all([
        supabase
          .from("nine_box_snapshots")
          .select(
            `
            *,
            colaborador:padron_colaboradores (id, dni, nombres_apellidos, agencia_sede, puesto_actual, area),
            programa:programas_talento (id, codigo, nombre, puesto_origen, puesto_destino),
            ciclo:evaluacion_ciclos (id, codigo, nombre, estado, tipo, fecha_inicio, fecha_fin)
          `,
          )
          .order("created_at", { ascending: false }),
        supabase
          .from("programas_talento")
          .select("id, codigo, nombre, estado, puesto_destino")
          .order("estado", { ascending: true })
          .order("codigo", { ascending: true }),
        supabase
          .from("evaluacion_ciclos")
          .select("id, programa_id, codigo, nombre, estado, tipo")
          .order("fecha_inicio", { ascending: false }),
        rol === "evaluador"
          ? Promise.resolve({ data: [] as CompetenciaMaestra[] })
          : supabase
              .from("competencias_maestras")
              .select("*")
              .order("codigo", { ascending: true }),
        rol === "evaluador"
          ? Promise.resolve({
              data: [] as Array<{
                id: string;
                nombre_completo: string | null;
                email: string | null;
              }>,
            })
          : supabase
              .from("usuarios_sistema")
              .select("id, nombre_completo, email"),
      ]);

    const userMap = new Map<string, string>();
    for (const u of usersRes.data ?? []) {
      userMap.set(
        String(u.id),
        String(u.nombre_completo ?? "").trim() || String(u.email ?? ""),
      );
    }

    const rawSnaps = (snapsRes.data ?? []) as Array<Record<string, unknown>>;
    const snapshots: NineBoxSnapshotConDetalle[] = [];
    for (const raw of rawSnaps) {
      // Defensa en profundidad para evaluador además de RLS
      if (rol === "evaluador") {
        const matchEval = raw.evaluador_snapshot_id === me.id;
        const matchAgencia =
          Boolean(agenciaSede) && raw.agencia_snapshot === agenciaSede;
        if (!matchEval && !matchAgencia) continue;
      }

      const colab = Array.isArray(raw.colaborador)
        ? raw.colaborador[0]
        : raw.colaborador;
      const prog = Array.isArray(raw.programa) ? raw.programa[0] : raw.programa;
      const ciclo = Array.isArray(raw.ciclo) ? raw.ciclo[0] : raw.ciclo;

      snapshots.push({
        ...(raw as unknown as NineBoxSnapshot),
        colaborador: (colab ?? null) as NineBoxSnapshotConDetalle["colaborador"],
        programa: (prog ?? null) as NineBoxSnapshotConDetalle["programa"],
        ciclo: (ciclo ?? null) as NineBoxSnapshotConDetalle["ciclo"],
        evaluador_nombre: raw.evaluador_snapshot_id
          ? userMap.get(String(raw.evaluador_snapshot_id)) ?? null
          : null,
        ajustado_por_nombre: raw.ajustado_por
          ? userMap.get(String(raw.ajustado_por)) ?? null
          : null,
        tiene_alerta_critica: hasAlertaEnDetalleInstrumento(
          raw.detalle_por_instrumento,
        ),
      });
    }

    return {
      snapshots,
      programas: (progsRes.data ?? []) as NineBoxWorkspaceData["programas"],
      ciclos: (ciclosRes.data ?? []) as NineBoxWorkspaceData["ciclos"],
      competencias: (compsRes.data ?? []) as CompetenciaMaestra[],
      rol,
      agenciaSede,
    };
  } catch {
    return null;
  }
}

export interface TalentoUnificadoRow {
  id: string;
  colaborador_id: string;
  origen: "snapshot" | "legacy";
  nombre_completo: string;
  dni: string;
  agencia_sede: string;
  puesto_actual: string;
  puesto_objetivo: string;
  potencial_pct: number | null;
  desempeno_pct: number | null;
  riesgo_barreras_pct: number | null;
  cuadrante: string | null;
  readiness: string | null;
  brecha: string | null;
  estado_completitud: string | null;
  ajustado_manual: boolean;
}

export async function getTalentoUnificado(
  rol: RolUsuario,
): Promise<TalentoUnificadoRow[]> {
  try {
    await io();
    if (rol === "postulante") return [];

    const [ws, legacy] = await Promise.all([
      getNineBoxWorkspaceData(),
      rol === "evaluador" ? Promise.resolve([]) : getResultadosTalento(),
    ]);

    const rows: TalentoUnificadoRow[] = [];
    const seenColab = new Set<string>();

    for (const s of ws?.snapshots ?? []) {
      if (!s.es_vigente) continue;
      seenColab.add(s.colaborador_id);
      rows.push({
        id: s.id,
        colaborador_id: s.colaborador_id,
        origen: "snapshot",
        nombre_completo: s.colaborador?.nombres_apellidos ?? "Colaborador",
        dni: s.colaborador?.dni ?? "",
        agencia_sede: s.agencia_snapshot ?? s.colaborador?.agencia_sede ?? "Sin agencia",
        puesto_actual: s.colaborador?.puesto_actual ?? "—",
        puesto_objetivo: s.programa?.puesto_destino ?? "—",
        potencial_pct: s.potencial_pct,
        desempeno_pct: s.desempeno_pct,
        riesgo_barreras_pct: s.riesgo_barreras_pct,
        cuadrante: s.cuadrante_ajustado ?? s.cuadrante_calculado,
        readiness: s.readiness_ajustado ?? s.readiness_calculado,
        brecha: null,
        estado_completitud: s.estado_completitud,
        ajustado_manual: Boolean(s.cuadrante_ajustado || s.readiness_ajustado),
      });
    }

    for (const r of legacy) {
      if (seenColab.has(r.colaborador_id)) continue;
      rows.push({
        id: r.id,
        colaborador_id: r.colaborador_id,
        origen: "legacy",
        nombre_completo: r.colaborador?.nombres_apellidos ?? "Colaborador",
        dni: r.colaborador?.dni ?? "",
        agencia_sede: r.colaborador?.agencia_sede ?? "Sin agencia",
        puesto_actual: r.colaborador?.puesto_actual ?? "—",
        puesto_objetivo: r.puesto_objetivo,
        potencial_pct: r.potencial_pct,
        desempeno_pct: r.desempeno_pct,
        riesgo_barreras_pct: r.riesgo_barreras_pct ?? null,
        cuadrante: r.cuadrante_nine_box,
        readiness: r.readiness,
        brecha: r.brecha,
        estado_completitud: null,
        ajustado_manual: r.ajustado_manual,
      });
    }

    return rows;
  } catch {
    return [];
  }
}

export interface NotaEvidenciaItemFicha {
  id_pregunta: string;
  dimension: string | null;
  orden: number | null;
  es_alerta_critica: boolean;
  notas_evidencia: string;
}

export interface AsignacionEvaluacionFicha {
  id: string;
  codigo: string;
  nombre: string;
  estado: string;
  puntaje_bruto_pct: number | null;
  puntaje_normalizado_pct: number | null;
  puntaje_riesgo_pct: number | null;
  puntaje_favorable_pct: number | null;
  min_posible: number | null;
  max_posible: number | null;
  puntaje_bruto_obtenido: number | null;
  tiene_alerta_critica: boolean;
  notas_evidencia: string | null;
  notasPorItem: NotaEvidenciaItemFicha[];
  resumen_scoring: Record<string, unknown>;
}

export interface FichaTalentoData {
  colaborador: Pick<
    PadronColaborador,
    "id" | "dni" | "nombres_apellidos" | "agencia_sede" | "puesto_actual" | "area"
  >;
  snapshots: NineBoxSnapshotConDetalle[];
  snapshotActivo: NineBoxSnapshotConDetalle | null;
  resultadoLegacy: ResultadoTalento | null;
  asignaciones: AsignacionEvaluacionFicha[];
  competencias: CompetenciaMaestra[];
  perfilesObjetivo: PerfilObjetivoCompetencia[];
  planes: Array<{
    id: string;
    estado: string;
    avance_pct: number;
    brecha_objetivo: string | null;
    acciones: PdiAccion[];
  }>;
  usuariosMapa: Record<string, string>;
  rol: RolUsuario;
}

export type FichaTalentoLoadResult =
  | { status: "ok"; data: FichaTalentoData }
  | { status: "forbidden" }
  | { status: "not_found" };

export async function getFichaTalentoData(
  colaboradorId: string,
): Promise<FichaTalentoLoadResult> {
  try {
    await io();
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { status: "forbidden" };

    const { data: me } = await supabase
      .from("usuarios_sistema")
      .select("id, rol, agencia_sede, activo")
      .eq("auth_user_id", user.id)
      .maybeSingle();

    if (
      !me?.activo ||
      !["admin", "desarrollador", "evaluador"].includes(String(me.rol))
    ) {
      return { status: "forbidden" };
    }

    const rol = me.rol as RolUsuario;
    const agenciaSede = (me.agencia_sede as string | null) ?? null;

    const { data: colab } = await supabase
      .from("padron_colaboradores")
      .select("id, dni, nombres_apellidos, agencia_sede, puesto_actual, area, encargado_id")
      .eq("id", colaboradorId)
      .maybeSingle();

    if (!colab) {
      return { status: "not_found" };
    }

    const [snapsRes, legacyRes, asigsRes, planesRes, compRes, usersRes] =
      await Promise.all([
        supabase
          .from("nine_box_snapshots")
          .select(
            `
            *,
            programa:programas_talento (id, codigo, nombre, puesto_origen, puesto_destino),
            ciclo:evaluacion_ciclos (id, codigo, nombre, estado, tipo, fecha_inicio, fecha_fin)
          `,
          )
          .eq("colaborador_id", colaboradorId)
          .order("created_at", { ascending: false }),
        rol === "evaluador"
          ? Promise.resolve({ data: null })
          : supabase
              .from("resultados_talento")
              .select("*")
              .eq("colaborador_id", colaboradorId)
              .order("updated_at", { ascending: false })
              .limit(1)
              .maybeSingle(),
        supabase
          .from("evaluaciones_asignaciones")
          .select(
            `
            id,
            estado,
            puntaje_bruto_obtenido,
            min_posible,
            max_posible,
            puntaje_bruto_pct,
            puntaje_normalizado_pct,
            puntaje_riesgo_pct,
            puntaje_favorable_pct,
            tiene_alerta_critica,
            notas_evidencia,
            resumen_scoring,
            instrumento:evaluaciones_instrumentos (codigo, nombre)
          `,
          )
          .eq("colaborador_id", colaboradorId)
          .order("created_at", { ascending: false }),
        supabase
          .from("planes_desarrollo")
          .select("id, estado, avance_pct, brecha_objetivo")
          .eq("colaborador_id", colaboradorId)
          .order("created_at", { ascending: false }),
        rol === "evaluador"
          ? Promise.resolve({ data: [] as CompetenciaMaestra[] })
          : supabase
              .from("competencias_maestras")
              .select("*")
              .order("codigo", { ascending: true }),
        rol === "evaluador"
          ? Promise.resolve({
              data: [] as Array<{
                id: string;
                nombre_completo: string | null;
                email: string | null;
              }>,
            })
          : supabase
              .from("usuarios_sistema")
              .select("id, nombre_completo, email"),
      ]);

    const usuariosMapa: Record<string, string> = {};
    for (const u of usersRes.data ?? []) {
      usuariosMapa[String(u.id)] =
        String(u.nombre_completo ?? "").trim() || String(u.email ?? "");
    }

    const rawSnaps = (snapsRes.data ?? []) as Array<Record<string, unknown>>;
    const snapshots: NineBoxSnapshotConDetalle[] = [];
    for (const raw of rawSnaps) {
      if (rol === "evaluador") {
        const matchEval = raw.evaluador_snapshot_id === me.id;
        const matchAgencia =
          Boolean(agenciaSede) && raw.agencia_snapshot === agenciaSede;
        if (!matchEval && !matchAgencia) continue;
      }
      const prog = Array.isArray(raw.programa) ? raw.programa[0] : raw.programa;
      const ciclo = Array.isArray(raw.ciclo) ? raw.ciclo[0] : raw.ciclo;
      snapshots.push({
        ...(raw as unknown as NineBoxSnapshot),
        colaborador: {
          id: colab.id,
          dni: colab.dni,
          nombres_apellidos: colab.nombres_apellidos,
          agencia_sede: colab.agencia_sede,
          puesto_actual: colab.puesto_actual,
          area: colab.area,
        },
        programa: (prog ?? null) as NineBoxSnapshotConDetalle["programa"],
        ciclo: (ciclo ?? null) as NineBoxSnapshotConDetalle["ciclo"],
        evaluador_nombre: raw.evaluador_snapshot_id
          ? usuariosMapa[String(raw.evaluador_snapshot_id)] ?? null
          : null,
        ajustado_por_nombre: raw.ajustado_por
          ? usuariosMapa[String(raw.ajustado_por)] ?? null
          : null,
        tiene_alerta_critica: hasAlertaEnDetalleInstrumento(
          raw.detalle_por_instrumento,
        ),
      });
    }

    // Defensa en profundidad: si evaluador no tiene ni el colaborador en su agencia ni snapshots asignados
    if (rol === "evaluador") {
      const enAgencia =
        colab.encargado_id === me.id ||
        (Boolean(agenciaSede) && colab.agencia_sede === agenciaSede);
      if (!enAgencia && snapshots.length === 0) {
        return { status: "not_found" };
      }
    }

    const snapshotActivo =
      snapshots.find((s) => s.es_vigente) ?? snapshots[0] ?? null;

    let perfilesObjetivo: PerfilObjetivoCompetencia[] = [];
    if (rol !== "evaluador" && snapshotActivo?.programa_id) {
      const { data: perfRows } = await supabase
        .from("perfiles_objetivo_competencias")
        .select("*")
        .eq("programa_id", snapshotActivo.programa_id)
        .eq("activo", true);
      perfilesObjetivo = (perfRows ?? []) as PerfilObjetivoCompetencia[];
    }

    const planIds = (planesRes.data ?? []).map((p) => String(p.id));
    const accionesPorPlan = new Map<string, PdiAccion[]>();
    if (planIds.length > 0) {
      const { data: accRows } = await supabase
        .from("pdi_acciones")
        .select("*")
        .in("plan_id", planIds)
        .order("fecha_objetivo", { ascending: true });
      for (const a of (accRows ?? []) as PdiAccion[]) {
        const list = accionesPorPlan.get(a.plan_id) ?? [];
        list.push(a);
        accionesPorPlan.set(a.plan_id, list);
      }
    }

    const asigIds = (asigsRes.data ?? []).map((a) => String(a.id));
    const notasPorAsig = new Map<string, NotaEvidenciaItemFicha[]>();
    if (asigIds.length > 0) {
      const { data: respNotasRows } = await supabase
        .from("evaluaciones_respuestas")
        .select(
          `
          asignacion_id,
          notas_evidencia,
          es_alerta_critica,
          pregunta:evaluaciones_preguntas (id_pregunta, dimension, orden)
        `,
        )
        .in("asignacion_id", asigIds)
        .not("notas_evidencia", "is", null);

      for (const r of (respNotasRows ?? []) as Array<Record<string, unknown>>) {
        const notaTrim = String(r.notas_evidencia ?? "").trim();
        if (!notaTrim) continue;
        const preg = Array.isArray(r.pregunta) ? r.pregunta[0] : r.pregunta;
        const pregObj = (preg ?? null) as {
          id_pregunta?: string | null;
          dimension?: string | null;
          orden?: number | null;
        } | null;
        const asigId = String(r.asignacion_id);
        const list = notasPorAsig.get(asigId) ?? [];
        list.push({
          id_pregunta: String(pregObj?.id_pregunta ?? "ITEM"),
          dimension: pregObj?.dimension ?? null,
          orden:
            pregObj?.orden !== null && pregObj?.orden !== undefined
              ? Number(pregObj.orden)
              : null,
          es_alerta_critica: Boolean(r.es_alerta_critica),
          notas_evidencia: notaTrim,
        });
        notasPorAsig.set(asigId, list);
      }
      for (const list of notasPorAsig.values()) {
        list.sort(
          (a, b) =>
            (a.orden ?? Number.MAX_SAFE_INTEGER) -
              (b.orden ?? Number.MAX_SAFE_INTEGER) ||
            a.id_pregunta.localeCompare(b.id_pregunta),
        );
      }
    }

    const asignaciones: AsignacionEvaluacionFicha[] = (asigsRes.data ?? []).map(
      (a) => {
        const inst = Array.isArray(a.instrumento)
          ? a.instrumento[0]
          : a.instrumento;
        return {
          id: String(a.id),
          codigo: String(inst?.codigo ?? "EVA"),
          nombre: String(inst?.nombre ?? "Evaluación"),
          estado: String(a.estado),
          puntaje_bruto_pct:
            a.puntaje_bruto_pct !== null && a.puntaje_bruto_pct !== undefined
              ? Number(a.puntaje_bruto_pct)
              : null,
          puntaje_normalizado_pct:
            a.puntaje_normalizado_pct !== null &&
            a.puntaje_normalizado_pct !== undefined
              ? Number(a.puntaje_normalizado_pct)
              : null,
          puntaje_riesgo_pct:
            a.puntaje_riesgo_pct !== null && a.puntaje_riesgo_pct !== undefined
              ? Number(a.puntaje_riesgo_pct)
              : null,
          puntaje_favorable_pct:
            a.puntaje_favorable_pct !== null &&
            a.puntaje_favorable_pct !== undefined
              ? Number(a.puntaje_favorable_pct)
              : null,
          min_posible:
            a.min_posible !== null && a.min_posible !== undefined
              ? Number(a.min_posible)
              : null,
          max_posible:
            a.max_posible !== null && a.max_posible !== undefined
              ? Number(a.max_posible)
              : null,
          puntaje_bruto_obtenido:
            a.puntaje_bruto_obtenido !== null &&
            a.puntaje_bruto_obtenido !== undefined
              ? Number(a.puntaje_bruto_obtenido)
              : null,
          tiene_alerta_critica: Boolean(a.tiene_alerta_critica),
          notas_evidencia: (a.notas_evidencia as string | null) ?? null,
          notasPorItem: notasPorAsig.get(String(a.id)) ?? [],
          resumen_scoring:
            (a.resumen_scoring as Record<string, unknown> | null) ?? {},
        };
      },
    );

    return {
      status: "ok",
      data: {
        colaborador: {
          id: colab.id,
          dni: colab.dni,
          nombres_apellidos: colab.nombres_apellidos,
          agencia_sede: colab.agencia_sede,
          puesto_actual: colab.puesto_actual,
          area: colab.area,
        },
        snapshots,
        snapshotActivo,
        resultadoLegacy: (legacyRes.data as ResultadoTalento | null) ?? null,
        asignaciones,
        competencias: (compRes.data ?? []) as CompetenciaMaestra[],
        perfilesObjetivo,
        planes: (planesRes.data ?? []).map((p) => ({
          id: String(p.id),
          estado: String(p.estado),
          avance_pct: Number(p.avance_pct ?? 0),
          brecha_objetivo: (p.brecha_objetivo as string | null) ?? null,
          acciones: accionesPorPlan.get(String(p.id)) ?? [],
        })),
        usuariosMapa,
        rol,
      },
    };
  } catch {
    return { status: "not_found" };
  }
}

export async function getCatalogosParaPdi(): Promise<{
  competencias: CompetenciaMaestra[];
  staffUsuarios: Array<{ id: string; nombre_completo: string; email: string }>;
}> {
  try {
    await io();
    const supabase = await createClient();
    const [compRes, usersRes] = await Promise.all([
      supabase
        .from("competencias_maestras")
        .select("*")
        .eq("activa", true)
        .order("codigo", { ascending: true }),
      supabase
        .from("usuarios_sistema")
        .select("id, nombre_completo, email")
        .eq("activo", true)
        .in("rol", ["admin", "desarrollador", "evaluador"])
        .order("nombre_completo", { ascending: true }),
    ]);

    return {
      competencias: (compRes.data ?? []) as CompetenciaMaestra[],
      staffUsuarios: (usersRes.data ?? []) as Array<{
        id: string;
        nombre_completo: string;
        email: string;
      }>,
    };
  } catch {
    return { competencias: [], staffUsuarios: [] };
  }
}

// =============================================================================
// Etapa 5: Ciclos de Reevaluación y KPIs Operativos Externos
// =============================================================================

export interface CicloResumenItem extends EvaluacionCiclo {
  programa_codigo: string;
  programa_nombre: string;
  programa_tiene_config_validada: boolean;
  total_snapshots: number;
  total_kpis: number;
}

export interface KpiOperativoDetalle extends ParticipanteKpiOperativo {
  colaborador: Pick<
    PadronColaborador,
    "id" | "dni" | "nombres_apellidos" | "agencia_sede"
  > | null;
}

export interface CiclosYKpisWorkspaceData {
  ciclos: CicloResumenItem[];
  programas: Pick<
    ProgramaTalento,
    "id" | "codigo" | "nombre" | "estado"
  >[];
  kpis: KpiOperativoDetalle[];
  rol: RolUsuario;
}

export async function getCiclosYKpisWorkspaceData(): Promise<CiclosYKpisWorkspaceData | null> {
  try {
    await io();
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return null;

    const { data: me } = await supabase
      .from("usuarios_sistema")
      .select("rol, activo")
      .eq("auth_user_id", user.id)
      .maybeSingle();

    if (!me?.activo || (me.rol !== "admin" && me.rol !== "desarrollador")) {
      return null;
    }

    const [ciclosRes, progsRes, cfgsRes, snapsRes, kpisRes] = await Promise.all([
      supabase
        .from("evaluacion_ciclos")
        .select("*")
        .order("fecha_inicio", { ascending: false })
        .order("created_at", { ascending: false }),
      supabase
        .from("programas_talento")
        .select("id, codigo, nombre, estado")
        .order("estado", { ascending: true })
        .order("codigo", { ascending: true }),
      supabase
        .from("nine_box_configuraciones")
        .select("programa_id, estado_definicion")
        .eq("estado_definicion", "validado"),
      supabase.from("nine_box_snapshots").select("ciclo_id"),
      supabase
        .from("participantes_kpis_operativos")
        .select(
          `
          *,
          colaborador:padron_colaboradores (id, dni, nombres_apellidos, agencia_sede)
        `,
        )
        .order("created_at", { ascending: false }),
    ]);

    const progMap = new Map(
      (progsRes.data ?? []).map((p) => [
        String(p.id),
        { codigo: String(p.codigo), nombre: String(p.nombre) },
      ]),
    );

    const progsValidadas = new Set(
      (cfgsRes.data ?? []).map((c) => String(c.programa_id)),
    );

    const snapsPorCiclo = new Map<string, number>();
    for (const s of snapsRes.data ?? []) {
      const k = String(s.ciclo_id);
      snapsPorCiclo.set(k, (snapsPorCiclo.get(k) ?? 0) + 1);
    }

    const kpisRaw = (kpisRes.data ?? []) as Array<Record<string, unknown>>;
    const kpisPorCiclo = new Map<string, number>();
    const kpis: KpiOperativoDetalle[] = [];
    for (const row of kpisRaw) {
      const cid = String(row.ciclo_id);
      kpisPorCiclo.set(cid, (kpisPorCiclo.get(cid) ?? 0) + 1);
      const colab = Array.isArray(row.colaborador)
        ? row.colaborador[0]
        : row.colaborador;
      kpis.push({
        ...(row as unknown as ParticipanteKpiOperativo),
        porcentaje_cumplimiento: Number(row.porcentaje_cumplimiento ?? 0),
        porcentaje_normalizado:
          row.porcentaje_normalizado !== null &&
          row.porcentaje_normalizado !== undefined
            ? Number(row.porcentaje_normalizado)
            : null,
        colaborador: (colab ?? null) as KpiOperativoDetalle["colaborador"],
      });
    }

    const ciclos: CicloResumenItem[] = (
      (ciclosRes.data ?? []) as EvaluacionCiclo[]
    ).map((c) => {
      const prog = progMap.get(c.programa_id);
      return {
        ...c,
        programa_codigo: prog?.codigo ?? c.programa_id,
        programa_nombre: prog?.nombre ?? "",
        programa_tiene_config_validada: progsValidadas.has(c.programa_id),
        total_snapshots: snapsPorCiclo.get(c.id) ?? 0,
        total_kpis: kpisPorCiclo.get(c.id) ?? 0,
      };
    });

    return {
      ciclos,
      programas: (progsRes.data ?? []) as CiclosYKpisWorkspaceData["programas"],
      kpis,
      rol: me.rol as RolUsuario,
    };
  } catch {
    return null;
  }
}
