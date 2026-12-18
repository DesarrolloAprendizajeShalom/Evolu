export type RolUsuario = "admin" | "evaluador" | "colaborador";
export type EstadoColaborador = "activo" | "inactivo" | "cesado";
export type EstadoOportunidad = "abierta" | "cerrada";
export type EstadoPostulacion =
  | "pendiente_validacion"
  | "aprobada"
  | "rechazada";
export type TipoInstrumento =
  | "potencial"
  | "barreras"
  | "comportamientos"
  | "competencias"
  | "conocimiento"
  | "desempeno";
export type FinalidadInstrumento = "actual" | "destino";
export type EstadoAsignacion = "pendiente" | "completada" | "vencida";
export type Readiness =
  | "ready_now"
  | "ready_soon"
  | "ready_later"
  | "not_ready";
export type NivelBrecha = "sin_brecha" | "moderada" | "critica";
export type EstadoPdi = "pendiente" | "activo" | "en_riesgo" | "cerrado";

export interface UsuarioSistema {
  id: string;
  auth_user_id: string | null;
  dni: string | null;
  email: string;
  nombre_completo: string;
  rol: RolUsuario;
  activo: boolean;
  created_at: string;
  updated_at: string;
}

export interface UsuarioSistemaDetalle extends UsuarioSistema {
  padron: Pick<
    PadronColaborador,
    "id" | "dni" | "agencia_sede" | "puesto_actual" | "area" | "estado"
  >[];
}

export interface PadronColaborador {
  id: string;
  usuario_id: string | null;
  dni: string;
  nombres_apellidos: string;
  agencia_sede: string;
  puesto_actual: string;
  area: string;
  estado: EstadoColaborador;
  created_at: string;
  updated_at: string;
}

export interface RutaCarrera {
  id: string;
  puesto_origen: string;
  puesto_destino: string;
  activa: boolean;
  created_at: string;
  updated_at: string;
}

export interface OportunidadInterna {
  id: string;
  codigo_vacante: string;
  titulo: string;
  puesto_objetivo: string;
  area_sede: string;
  fecha_inicio: string;
  fecha_fin: string;
  cupos: number;
  estado: EstadoOportunidad;
  ruta_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface Postulacion {
  id: string;
  codigo_solicitud: string;
  oportunidad_id: string;
  colaborador_id: string;
  estado: EstadoPostulacion;
  motivo_descarte: string | null;
  observacion_da: string | null;
  created_at: string;
  updated_at: string;
}

export interface EvaluacionInstrumento {
  id: string;
  codigo: string;
  nombre: string;
  tipo: TipoInstrumento;
  finalidad: FinalidadInstrumento;
  activo: boolean;
  created_at: string;
  updated_at: string;
}

export interface EvaluacionAsignacion {
  id: string;
  postulacion_id: string | null;
  colaborador_id: string;
  instrumento_id: string;
  estado: EstadoAsignacion;
  puntaje_porcentaje: number | null;
  fecha_limite: string | null;
  created_at: string;
  updated_at: string;
}

export interface ResultadoTalento {
  id: string;
  colaborador_id: string;
  puesto_objetivo: string;
  potencial_pct: number | null;
  desempeno_pct: number | null;
  cuadrante_nine_box: string | null;
  readiness: Readiness | null;
  brecha: NivelBrecha | null;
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
    "id" | "dni" | "nombres_apellidos" | "agencia_sede" | "puesto_actual"
  > | null;
  oportunidad: Pick<
    OportunidadInterna,
    "id" | "codigo_vacante" | "titulo" | "puesto_objetivo" | "area_sede"
  > | null;
}

export interface OportunidadConRuta extends OportunidadInterna {
  ruta: Pick<RutaCarrera, "id" | "puesto_origen" | "puesto_destino" | "activa"> | null;
  total_postulaciones?: number;
}

export interface PlanDesarrolloConColaborador extends PlanDesarrollo {
  colaborador: Pick<
    PadronColaborador,
    "id" | "nombres_apellidos" | "agencia_sede" | "puesto_actual" | "area"
  > | null;
}
