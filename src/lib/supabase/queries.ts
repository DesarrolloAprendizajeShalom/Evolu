import { io } from "next/cache";
import {
  MOTIVO_DESCARTE_LABELS,
  type CatalogoPosicionPadron,
  type CompetenciaDimensionMapeo,
  type CompetenciaMaestra,
  type ConfiguracionModelo,
  type EvaluacionAlternativa,
  type EvaluacionAsignacion,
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
  type OportunidadConRuta,
  type OportunidadInterna,
  type PadronColaborador,
  type PadronColaboradorConCompensacion,
  type PadronCompensacion,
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
import {
  calcularMesesAntiguedad,
  evaluarCriteriosElegibilidad,
} from "@/lib/evaluaciones/programacion";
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
    await io();
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    let userName = fallback.userName;
    let userEmail = fallback.userEmail;
    let roleLabel = fallback.roleLabel;
    let rol: RolUsuario | null = null;
    let agenciaSede: string | null = null;
    const isAuthenticated = Boolean(user);

    if (user) {
      userEmail = user.email ?? fallback.userEmail;
      userName = user.email?.split("@")[0] ?? fallback.userName;

      const { data: sysUser } = await supabase
        .from("usuarios_sistema")
        .select("nombre_completo, rol, agencia_sede, activo")
        .eq("auth_user_id", user.id)
        .maybeSingle();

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
      supabase.from("evaluaciones_asignaciones").select("*"),
    ]);

    return {
      instrumentos: (instRes.data as EvaluacionInstrumento[] | null) ?? [],
      asignaciones: (asigRes.data as EvaluacionAsignacion[] | null) ?? [],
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
}

export async function getPlanesDesarrollo(): Promise<PlanDesarrolloDetalle[]> {
  try {
    await io();
    const supabase = await createClient();
    const [planesRes, segRes] = await Promise.all([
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
    ]);

    if (planesRes.error || !planesRes.data) return [];

    const segMap = new Map<string, PdiSeguimiento[]>();
    for (const s of (segRes.data as PdiSeguimiento[] | null) ?? []) {
      const list = segMap.get(s.plan_id) ?? [];
      list.push(s);
      segMap.set(s.plan_id, list);
    }

    return (
      planesRes.data as unknown as PlanDesarrolloConColaborador[]
    ).map((p) => ({
      ...p,
      seguimientos: segMap.get(p.id) ?? [],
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
      supabase.from("evaluaciones_asignaciones").select("*"),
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
      asignaciones: (asigRes.data as EvaluacionAsignacion[] | null) ?? [],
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

    const [
      listRes,
      totalRes,
      activosRes,
      inactivosRes,
      otrosRes,
      lastSyncRes,
      logsRes,
    ] = await Promise.all([
      listQuery,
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
      isStaff
        ? supabase
            .from("sync_padron_logs")
            .select("*")
            .order("created_at", { ascending: false })
            .limit(6)
        : Promise.resolve({ data: [] as SyncPadronLog[] }),
    ]);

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
      stats: {
        total: totalRes.count ?? 0,
        activos: activosRes.count ?? 0,
        inactivos: inactivosRes.count ?? 0,
        otros: otrosRes.count ?? 0,
      },
      syncLogs: (logsRes.data as SyncPadronLog[] | null) ?? [],
      ultimaSyncAt:
        (lastSyncRes.data?.ultima_sync_at as string | null) ?? null,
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

export interface EvaluacionEjecucionData {
  asignacion: AsignacionBandejaItem;
  preguntas: EvaluacionPreguntaConAlternativas[];
  respuestasGuardadas: EvaluacionRespuesta[];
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

    const asignacion = asigRaw as unknown as AsignacionBandejaItem;

    const [pregRes, altRes, respRes, reglasRes] = await Promise.all([
      supabase
        .from("evaluaciones_preguntas")
        .select("*")
        .eq("instrumento_id", asignacion.instrumento_id)
        .eq("estado", "ACTIVA")
        .order("orden", { ascending: true, nullsFirst: false })
        .order("id_pregunta", { ascending: true }),
      supabase
        .from("evaluaciones_alternativas")
        .select("*")
        .eq("estado", "ACTIVA")
        .order("orden", { ascending: true })
        .order("id_alternativa", { ascending: true }),
      supabase
        .from("evaluaciones_respuestas")
        .select("*")
        .eq("asignacion_id", asignacion.id),
      supabase
        .from("configuracion_modelo")
        .select("valor")
        .eq("clave", "reglas_calificacion")
        .maybeSingle(),
    ]);

    const pregRows = (pregRes.data as EvaluacionPregunta[] | null) ?? [];
    const pregIds = new Set(pregRows.map((p) => p.id));
    const altsByPreg = new Map<string, EvaluacionAlternativa[]>();
    for (const alt of (altRes.data as EvaluacionAlternativa[] | null) ?? []) {
      if (!pregIds.has(alt.pregunta_id)) continue;
      const list = altsByPreg.get(alt.pregunta_id) ?? [];
      list.push({ ...alt, puntaje: Number(alt.puntaje) });
      altsByPreg.set(alt.pregunta_id, list);
    }

    const preguntas: EvaluacionPreguntaConAlternativas[] = pregRows.map((p) => ({
      ...p,
      alternativas: altsByPreg.get(p.id) ?? [],
    }));

    const reglas = reglasRes.data?.valor
      ? parseReglasCalificacion(reglasRes.data.valor)
      : DEFAULT_REGLAS_CALIFICACION;

    const detalle = (asignacion.respuestas_detalle ?? {}) as Record<
      string,
      unknown
    >;

    return {
      asignacion,
      preguntas,
      respuestasGuardadas: (respRes.data as EvaluacionRespuesta[] | null) ?? [],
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
      const opObjetivoNorm = op.puesto_objetivo.trim().toUpperCase();
      const matchedRuta =
        rutasActivasParaMiPuesto.find((r) => op.ruta_id && r.id === op.ruta_id) ??
        rutasActivasParaMiPuesto.find(
          (r) => r.puesto_destino.trim().toUpperCase() === opObjetivoNorm,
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
