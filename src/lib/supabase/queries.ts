import { io } from "next/cache";
import {
  MOTIVO_DESCARTE_LABELS,
  type CatalogoPosicionPadron,
  type ConfiguracionModelo,
  type EvaluacionAsignacion,
  type EvaluacionInstrumento,
  type MotivoDescarte,
  type OportunidadConRuta,
  type OportunidadInterna,
  type PadronColaborador,
  type PadronColaboradorConCompensacion,
  type PadronCompensacion,
  type PlanDesarrolloConColaborador,
  type PostulacionDetalle,
  type PostulacionesWorkspaceData,
  type ResultadoTalento,
  type ResultadoTalentoConColaborador,
  type RolUsuario,
  type RutaCarrera,
  type StatusErp,
  type SyncPadronLog,
  type UsuarioSistemaDetalle,
} from "./database.types";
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
        cuadrante_nine_box,
        readiness,
        brecha,
        ajustado_manual,
        justificacion_ajuste,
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

export async function getPlanesDesarrollo(): Promise<
  PlanDesarrolloConColaborador[]
> {
  try {
    await io();
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("planes_desarrollo")
      .select(
        `
        id,
        colaborador_id,
        estado,
        avance_pct,
        fecha_inicio,
        fecha_fin,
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
      .order("updated_at", { ascending: false });

    if (error || !data) return [];
    return data as unknown as PlanDesarrolloConColaborador[];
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

export async function getPostulacionesWorkspaceData(): Promise<PostulacionesWorkspaceData> {
  try {
    await io();
    const supabase = await createClient();

    const [
      postulaciones,
      opRes,
      instRes,
      asigRes,
      resTalentoRes,
      configRes,
    ] = await Promise.all([
      getPostulacionesDetalle(),
      supabase
        .from("oportunidades_internas")
        .select("*")
        .order("fecha_inicio", { ascending: false }),
      supabase
        .from("evaluaciones_instrumentos")
        .select("*")
        .order("codigo", { ascending: true }),
      supabase.from("evaluaciones_asignaciones").select("*"),
      supabase.from("resultados_talento").select("*"),
      supabase
        .from("configuracion_modelo")
        .select("valor")
        .eq("clave", "portal_colaborador_recepcion")
        .maybeSingle(),
    ]);

    const valorConfig = configRes.data?.valor as
      | { habilitado?: boolean }
      | null
      | undefined;

    return {
      postulaciones,
      oportunidades: (opRes.data as OportunidadInterna[] | null) ?? [],
      instrumentos: (instRes.data as EvaluacionInstrumento[] | null) ?? [],
      asignaciones: (asigRes.data as EvaluacionAsignacion[] | null) ?? [],
      resultadosTalento:
        (resTalentoRes.data as ResultadoTalento[] | null) ?? [],
      portalRecepcionHabilitado: Boolean(valorConfig?.habilitado),
      referenceNowMs: Date.now(),
    };
  } catch {
    return {
      postulaciones: [],
      oportunidades: [],
      instrumentos: [],
      asignaciones: [],
      resultadosTalento: [],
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
  const [postulaciones, oportunidades, { asignaciones }] = await Promise.all([
    getPostulacionesDetalle(),
    getOportunidadesConRutas(),
    getInstrumentosYAsignaciones(),
  ]);

  const now = new Date();
  const nowMs = now.getTime();
  const ms48h = 48 * 60 * 60 * 1000;

  const recibidas = postulaciones.length;
  const porRevisar = postulaciones.filter(
    (p) => p.estado === "pendiente_validacion",
  ).length;
  const mas48Horas = postulaciones.filter(
    (p) =>
      p.estado === "pendiente_validacion" &&
      nowMs - new Date(p.created_at).getTime() > ms48h,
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
}

function calcularMesesAntiguedad(fechaIngreso: string | null): number | null {
  if (!fechaIngreso) return null;
  const parts = fechaIngreso.split("-").map((v) => Number.parseInt(v, 10));
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return null;
  const [y, m, d] = parts;
  const now = new Date();
  let months = (now.getFullYear() - y) * 12 + (now.getMonth() + 1 - m);
  if (now.getDate() < d) {
    months -= 1;
  }
  return Math.max(0, months);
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

    const [rutasRes, opRes] = await Promise.all([
      supabase.from("rutas_carrera").select("*").eq("activa", true),
      supabase
        .from("oportunidades_internas")
        .select("*")
        .eq("estado", "abierta")
        .order("fecha_inicio", { ascending: false }),
    ]);

    const rutasActivas = (rutasRes.data as RutaCarrera[] | null) ?? [];
    const oportunidadesAbiertas =
      (opRes.data as OportunidadInterna[] | null) ?? [];

    const miPuestoNorm = (colaborador?.puesto_actual ?? "").trim().toUpperCase();
    if (!miPuestoNorm) {
      return {
        colaborador,
        rutasActivasParaMiPuesto: [],
        oportunidadesCompatibles: [],
      };
    }

    const rutasActivasParaMiPuesto = rutasActivas.filter(
      (r) => r.puesto_origen.trim().toUpperCase() === miPuestoNorm,
    );

    const antiguedadMeses = calcularMesesAntiguedad(
      colaborador?.fecha_ingreso ?? null,
    );

    const oportunidadesCompatibles: OportunidadColaboradorItem[] = [];

    for (const op of oportunidadesAbiertas) {
      const opObjetivoNorm = op.puesto_objetivo.trim().toUpperCase();
      const matchedRuta =
        rutasActivasParaMiPuesto.find((r) => op.ruta_id && r.id === op.ruta_id) ??
        rutasActivasParaMiPuesto.find(
          (r) => r.puesto_destino.trim().toUpperCase() === opObjetivoNorm,
        );

      if (!matchedRuta) continue;

      const motivos: string[] = [];
      if (matchedRuta.antiguedad_min_meses > 0) {
        if (antiguedadMeses === null) {
          motivos.push("Fecha de ingreso pendiente en padrón");
        } else if (antiguedadMeses < matchedRuta.antiguedad_min_meses) {
          motivos.push(
            `Requiere ${matchedRuta.antiguedad_min_meses} meses de antigüedad (tienes ${antiguedadMeses})`,
          );
        }
      }

      if (colaborador?.edad === null || colaborador?.edad === undefined) {
        motivos.push("Edad no registrada en padrón");
      } else if (
        colaborador.edad < matchedRuta.edad_min ||
        colaborador.edad > matchedRuta.edad_max
      ) {
        motivos.push(
          `Rango de edad ${matchedRuta.edad_min}–${matchedRuta.edad_max} años`,
        );
      }

      if (matchedRuta.requiere_sin_memo_grave && colaborador?.tiene_memo_grave) {
        motivos.push("Memorándum grave vigente");
      }
      if (
        matchedRuta.requiere_sin_memo_leve_6m &&
        colaborador?.tiene_memo_leve_6m
      ) {
        motivos.push("Memorándum leve en los últimos 6 meses");
      }

      oportunidadesCompatibles.push({
        oportunidad: op,
        rutaAplicada: matchedRuta,
        elegibleCriterios: motivos.length === 0,
        motivosObservacion: motivos,
      });
    }

    return {
      colaborador,
      rutasActivasParaMiPuesto,
      oportunidadesCompatibles,
    };
  } catch {
    return {
      colaborador: null,
      rutasActivasParaMiPuesto: [],
      oportunidadesCompatibles: [],
    };
  }
}
