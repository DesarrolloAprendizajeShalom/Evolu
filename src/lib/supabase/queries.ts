import { io } from "next/cache";
import { createClient } from "./server";
import type {
  EvaluacionAsignacion,
  EvaluacionInstrumento,
  OportunidadConRuta,
  PlanDesarrolloConColaborador,
  PostulacionDetalle,
  ResultadoTalentoConColaborador,
  RolUsuario,
  UsuarioSistemaDetalle,
} from "./database.types";

const ROLE_LABELS: Record<RolUsuario, string> = {
  admin: "Administrador de Desarrollo",
  evaluador: "Evaluador de Talento",
  colaborador: "Colaborador",
};

export interface SidebarContextData {
  userName: string;
  userEmail: string;
  roleLabel: string;
  pendingPostulaciones: number;
  isAuthenticated: boolean;
}

export async function getSidebarContext(): Promise<SidebarContextData> {
  const fallback: SidebarContextData = {
    userName: "Usuario EVOLU",
    userEmail: "Sesión pendiente",
    roleLabel: "Sin rol asignado",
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
    const isAuthenticated = Boolean(user);

    if (user) {
      userEmail = user.email ?? fallback.userEmail;
      userName = user.email?.split("@")[0] ?? fallback.userName;

      const { data: sysUser } = await supabase
        .from("usuarios_sistema")
        .select("nombre_completo, rol, activo")
        .eq("auth_user_id", user.id)
        .maybeSingle();

      if (sysUser?.nombre_completo) {
        userName = sysUser.nombre_completo;
      }
      if (sysUser && !sysUser.activo) {
        roleLabel = "Cuenta inactiva";
      } else if (sysUser?.rol && sysUser.rol in ROLE_LABELS) {
        roleLabel = ROLE_LABELS[sysUser.rol as RolUsuario];
      }
    }

    const { count } = await supabase
      .from("postulaciones")
      .select("id", { count: "exact", head: true })
      .eq("estado", "pendiente_validacion");

    return {
      userName,
      userEmail,
      roleLabel,
      pendingPostulaciones: count ?? 0,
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
        puesto_objetivo,
        potencial_pct,
        desempeno_pct,
        cuadrante_nine_box,
        readiness,
        brecha,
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
        oportunidad_id,
        colaborador_id,
        estado,
        motivo_descarte,
        observacion_da,
        created_at,
        updated_at,
        colaborador:padron_colaboradores (
          id,
          dni,
          nombres_apellidos,
          agencia_sede,
          puesto_actual
        ),
        oportunidad:oportunidades_internas (
          id,
          codigo_vacante,
          titulo,
          puesto_objetivo,
          area_sede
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
          fecha_inicio,
          fecha_fin,
          cupos,
          estado,
          ruta_id,
          created_at,
          updated_at,
          ruta:rutas_carrera (
            id,
            puesto_origen,
            puesto_destino,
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
      const id = row.oportunidad_id as string;
      counts.set(id, (counts.get(id) ?? 0) + 1);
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
  motivos: { motivo: string; cantidad: number }[];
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
            const diff =
              new Date(p.updated_at).getTime() -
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
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    const label = `${String(d.getDate()).padStart(2, "0")}/${String(
      d.getMonth() + 1,
    ).padStart(2, "0")}`;
    days.push({ key, label });
  }

  const countsByDay = new Map<string, number>();
  for (const p of postulaciones) {
    const key = p.created_at.slice(0, 10);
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
      const reason = p.motivo_descarte?.trim() || "Sin motivo especificado";
      motivoMap.set(reason, (motivoMap.get(reason) ?? 0) + 1);
    }
  }
  const motivos = Array.from(motivoMap.entries())
    .map(([motivo, cantidad]) => ({ motivo, cantidad }))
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
        activo,
        created_at,
        updated_at,
        padron:padron_colaboradores (
          id,
          dni,
          agencia_sede,
          puesto_actual,
          area,
          estado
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

