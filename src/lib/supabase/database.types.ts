export type RolUsuario =
  | "admin"
  | "desarrollador"
  | "evaluador"
  | "postulante";

export type EstadoOportunidad = "borrador" | "abierta" | "cerrada";

export type EstadoPostulacion =
  | "pendiente_validacion"
  | "aprobada"
  | "rechazada";

export type EtapaPostulacion =
  | "solicitud"
  | "evaluaciones"
  | "validacion_talento"
  | "desarrollo"
  | "aprobada"
  | "promovida"
  | "anulada";

export type EstadoExpediente =
  | "activa"
  | "en_desarrollo"
  | "aprobada"
  | "promovida"
  | "anulada";

export const ETAPA_POSTULACION_LABELS: Record<EtapaPostulacion, string> = {
  solicitud: "Solicitud",
  evaluaciones: "Evaluaciones",
  validacion_talento: "Validación Talento",
  desarrollo: "Desarrollo",
  aprobada: "Aprobada",
  promovida: "Promovida",
  anulada: "Anulada",
};

export const ESTADO_EXPEDIENTE_LABELS: Record<EstadoExpediente, string> = {
  activa: "Activa",
  en_desarrollo: "En desarrollo",
  aprobada: "Aprobada",
  promovida: "Promovida",
  anulada: "Anulada",
};

export type MotivoDescarte =
  | "antiguedad"
  | "puesto"
  | "memorandum_grave"
  | "memorandum_leve_6m"
  | "edad"
  | "formacion"
  | "otro";

export const MOTIVO_DESCARTE_LABELS: Record<MotivoDescarte, string> = {
  antiguedad: "Antigüedad insuficiente",
  puesto: "Puesto origen no elegible",
  memorandum_grave: "Memorándum grave vigente",
  memorandum_leve_6m: "Memorándum leve en últimos 6 meses",
  edad: "Fuera de rango de edad",
  formacion: "Formación / requisitos filtro",
  otro: "Otro motivo",
};

export type CodigoInstrumento =
  | "EVA-001"
  | "EVA-002"
  | "EVA-003"
  | "EVA-004"
  | "EVA-005"
  | "EVA-006";

export type TipoInstrumento =
  | "potencial"
  | "barreras"
  | "comportamientos"
  | "competencias"
  | "conocimiento"
  | "desempeno";

export type ResponsableInstrumentoRol =
  | "postulante"
  | "evaluador"
  | "desarrollador"
  | "sistema";

export type FinalidadInstrumento = "actual" | "destino";
export type EstadoAsignacion = "pendiente" | "completada" | "vencida";
export type Readiness =
  | "ready_now"
  | "ready_soon"
  | "ready_later"
  | "not_ready";
export type NivelBrecha = "sin_brecha" | "moderada" | "critica";
export type EstadoPdi = "pendiente" | "activo" | "en_riesgo" | "cerrado";
export type StatusErp =
  | "active"
  | "inactive"
  | "no reportado"
  | "no inicio laboral";

export interface UsuarioSistema {
  id: string;
  auth_user_id: string | null;
  dni: string | null;
  email: string;
  nombre_completo: string;
  rol: RolUsuario;
  agencia_sede: string | null;
  activo: boolean;
  created_at: string;
  updated_at: string;
}

export interface PadronColaborador {
  id: string;
  usuario_id: string | null;
  dni: string;
  nombres_apellidos: string;
  primer_nombre: string | null;
  segundo_nombre: string | null;
  apellido_paterno: string | null;
  apellido_materno: string | null;
  fecha_nacimiento: string | null;
  fecha_ingreso: string | null;
  edad: number | null;
  telefono: string | null;
  puesto_actual: string;
  departamento: string | null;
  area: string;
  agencia_sede: string;
  genero: string | null;
  fecha_relevo: string | null;
  tipo_relevo: string | null;
  status_erp: StatusErp;
  encargado_id: string | null;
  activo_erp: boolean;
  tiene_memo_grave: boolean;
  tiene_memo_leve_6m: boolean;
  ultima_sync_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PadronCompensacion {
  colaborador_id: string;
  remuneracion_mensual: number | null;
  moneda: string;
  updated_at: string;
}

export interface PadronColaboradorConCompensacion extends PadronColaborador {
  compensacion?: Pick<
    PadronCompensacion,
    "remuneracion_mensual" | "moneda"
  > | null;
}

export interface SyncPadronErrorItem {
  fila_sheet?: number;
  fila_lote?: number;
  dni: string | null;
  motivo: string;
}

export interface SyncPadronLog {
  id: string;
  batch_id: string;
  origen: string;
  lote_numero: number;
  total_lotes: number;
  total_recibidas: number;
  insertados: number;
  actualizados: number;
  cesados_desactivados: number;
  errores_count: number;
  detalles_error: SyncPadronErrorItem[];
  created_at: string;
}

export interface RutaCarrera {
  id: string;
  puesto_origen: string;
  puesto_destino: string;
  antiguedad_min_meses: number;
  edad_min: number;
  edad_max: number;
  requiere_sin_memo_grave: boolean;
  requiere_sin_memo_leve_6m: boolean;
  activa: boolean;
  created_at: string;
  updated_at: string;
}

export interface CatalogoPosicionPadron {
  departamento: string;
  puesto_actual: string;
  total_colaboradores: number;
  activos: number;
  activos_globales_puesto: number;
}

export interface OportunidadInterna {
  id: string;
  codigo_vacante: string;
  titulo: string;
  puesto_objetivo: string;
  area_sede: string;
  ubicacion_cobertura: string | null;
  responsable_convocatoria: string | null;
  descripcion_general: string | null;
  objetivo_proposito: string | null;
  funciones_principales: string | null;
  perfil_experiencia: string | null;
  jornada_turno: string | null;
  beneficios_desarrollo: string | null;
  fecha_inicio: string;
  fecha_fin: string;
  cupos: number;
  estado: EstadoOportunidad;
  ruta_id: string | null;
  preguntas_filtro: unknown[];
  created_at: string;
  updated_at: string;
}

export interface Postulacion {
  id: string;
  codigo_solicitud: string;
  codigo_expediente: string | null;
  oportunidad_id: string | null;
  colaborador_id: string;
  agencia_snapshot: string | null;
  encargado_asignado_id: string | null;
  cumple_criterios_auto: boolean;
  detalle_validacion_auto: Record<string, unknown>;
  respuestas_filtro: unknown[];
  estado: EstadoPostulacion;
  etapa_actual: EtapaPostulacion;
  estado_expediente: EstadoExpediente | null;
  es_historico_sin_convocatoria: boolean;
  avance_pct: number;
  prioridad: string | null;
  motivo_descarte: MotivoDescarte | null;
  observacion_da: string | null;
  created_at: string;
  revisado_at: string | null;
  updated_at: string;
}

export interface EvaluacionInstrumento {
  id: string;
  codigo: CodigoInstrumento;
  nombre: string;
  tipo: TipoInstrumento;
  responsable_rol: ResponsableInstrumentoRol;
  finalidad: FinalidadInstrumento;
  duracion_minutos: number | null;
  activo: boolean;
  created_at: string;
  updated_at: string;
}

export interface EvaluacionAsignacion {
  id: string;
  postulacion_id: string | null;
  colaborador_id: string;
  instrumento_id: string;
  evaluador_id: string | null;
  estado: EstadoAsignacion;
  puntaje_porcentaje: number | null;
  fecha_inicio_habilitacion: string;
  fecha_limite: string | null;
  respuestas_detalle: Record<string, unknown>;
  completado_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ConfiguracionModelo {
  id: string;
  clave: string;
  valor: Record<string, unknown>;
  descripcion: string | null;
  created_at: string;
  updated_at: string;
}

export interface ResultadoTalento {
  id: string;
  colaborador_id: string;
  postulacion_id: string | null;
  puesto_objetivo: string;
  potencial_pct: number | null;
  desempeno_pct: number | null;
  cuadrante_nine_box: string | null;
  readiness: Readiness | null;
  brecha: NivelBrecha | null;
  ajustado_manual: boolean;
  justificacion_ajuste: string | null;
  created_at: string;
  updated_at: string;
}

export interface PlanDesarrollo {
  id: string;
  colaborador_id: string;
  estado: EstadoPdi;
  avance_pct: number;
  fecha_inicio: string | null;
  fecha_fin: string | null;
  created_at: string;
  updated_at: string;
}

export interface ResultadoTalentoConColaborador extends ResultadoTalento {
  colaborador: Pick<
    PadronColaborador,
    "id" | "dni" | "nombres_apellidos" | "agencia_sede" | "puesto_actual" | "area"
  > | null;
}

export interface PostulacionDetalle extends Postulacion {
  colaborador: Pick<
    PadronColaborador,
    | "id"
    | "dni"
    | "nombres_apellidos"
    | "agencia_sede"
    | "puesto_actual"
    | "fecha_ingreso"
    | "edad"
    | "activo_erp"
    | "tiene_memo_grave"
    | "tiene_memo_leve_6m"
  > | null;
  oportunidad: Pick<
    OportunidadInterna,
    "id" | "codigo_vacante" | "titulo" | "puesto_objetivo" | "area_sede"
  > | null;
  encargado: Pick<
    UsuarioSistema,
    "id" | "nombre_completo" | "email" | "agencia_sede"
  > | null;
}

export interface PostulacionesWorkspaceData {
  postulaciones: PostulacionDetalle[];
  oportunidades: OportunidadInterna[];
  instrumentos: EvaluacionInstrumento[];
  asignaciones: EvaluacionAsignacion[];
  resultadosTalento: ResultadoTalento[];
  portalRecepcionHabilitado: boolean;
  referenceNowMs: number;
}

export interface OportunidadConRuta extends OportunidadInterna {
  ruta: Pick<
    RutaCarrera,
    | "id"
    | "puesto_origen"
    | "puesto_destino"
    | "antiguedad_min_meses"
    | "edad_min"
    | "edad_max"
    | "activa"
  > | null;
  total_postulaciones?: number;
}

export interface PlanDesarrolloConColaborador extends PlanDesarrollo {
  colaborador: Pick<
    PadronColaborador,
    "id" | "nombres_apellidos" | "agencia_sede" | "puesto_actual" | "area"
  > | null;
}

export interface UsuarioSistemaDetalle extends UsuarioSistema {
  padron: Pick<
    PadronColaborador,
    | "id"
    | "dni"
    | "agencia_sede"
    | "puesto_actual"
    | "area"
    | "activo_erp"
  >[];
}
