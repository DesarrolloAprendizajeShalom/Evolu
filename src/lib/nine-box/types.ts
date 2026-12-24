/**
 * Tipos puros del motor Nine Box v2, Brechas y Completitud (EVOLU).
 * Alineados 1:1 con src/lib/supabase/database.types.ts (cero dependencias de BD o React).
 */

import type {
  CategoriaCompetencia,
  CodigoKpiOperativo,
  CompetenciaDimensionMapeo,
  CompetenciaMaestra,
  EstadoCompletitudSnapshot,
  EstadoDefinicionNineBox,
  FormulaEscalaNineBox,
  NivelBrecha,
  NineBoxConfigInstrumento,
  NineBoxConfiguracion,
  NineBoxSnapshot,
  PerfilObjetivoCompetencia,
  PoliticaDatosFaltantes,
  PrioridadCompetenciaObjetivo,
  Readiness,
  RolAporteCompetencia,
  RolInstrumentoNineBox,
  TratamientoEva002,
} from "../supabase/database.types";

export type {
  CategoriaCompetencia,
  CodigoKpiOperativo,
  CompetenciaDimensionMapeo,
  CompetenciaMaestra,
  EstadoCompletitudSnapshot,
  EstadoDefinicionNineBox,
  FormulaEscalaNineBox,
  NivelBrecha,
  NineBoxConfigInstrumento,
  NineBoxConfiguracion,
  NineBoxSnapshot,
  PerfilObjetivoCompetencia,
  PoliticaDatosFaltantes,
  PrioridadCompetenciaObjetivo,
  Readiness,
  RolAporteCompetencia,
  RolInstrumentoNineBox,
  TratamientoEva002,
};

export type NivelEjeNineBox = "bajo" | "medio" | "alto";

export type CodigoCuadranteNineBox =
  | "enigma"
  | "alto_potencial"
  | "estrella"
  | "dilema"
  | "colaborador_clave"
  | "alto_desempeno"
  | "bajo_desempeno"
  | "profesional_solido"
  | "experto_confiable";

export interface CuadranteNineBoxDef {
  codigo: CodigoCuadranteNineBox;
  etiqueta: string;
  descripcion_corta: string;
  color_token: string;
  eje_x: NivelEjeNineBox;
  eje_y: NivelEjeNineBox;
}

export type ReadinessEvaluado = Readiness | "pendiente_definicion";
export type SeveridadBrecha = NivelBrecha | "pendiente_definicion" | "sin_datos";

export interface CortesEjeConfig {
  bajo_max: number;
  medio_max: number;
}

export interface PesosEjeConfig {
  [clave: string]: number | null | undefined;
}

export interface ReglasBrechaConfig {
  /** Diferencia máxima (esperado - actual) para considerarse sin brecha. */
  sin_brecha_max_pct: number;
  /** Diferencia máxima (esperado - actual) para considerarse brecha moderada; mayor = crítica. */
  moderada_max_pct: number;
}

export interface ReglaTierReadiness {
  potencial_min: number;
  desempeno_min: number;
}

export interface ReglasReadinessConfig {
  ready_now: ReglaTierReadiness;
  ready_soon?: ReglaTierReadiness | null;
  ready_later?: ReglaTierReadiness | null;
  /** Códigos EVA cuya ausencia bloquea ready_now (nunca se asume aprobado si falta). */
  instrumentos_requeridos_ready_now?: string[];
  /** Mínimos obligatorios por código EVA (ej. { "EVA-005": 75 }). */
  min_por_instrumento_ready_now?: Record<string, number>;
  /** Si true (por defecto), cualquier alerta crítica en EVA bloquea ready_now. */
  alertas_criticas_bloquean_ready_now?: boolean;
  /** Máximo permitido de riesgo_barreras_pct (EVA-002) para ready_now. */
  max_riesgo_barreras_ready_now?: number | null;
  /** Si true, requiere EVA-002 presente para clasificar ready_now. */
  exigir_eva002_para_ready_now?: boolean;
  /** Clasificación resultante cuando una alerta crítica bloquea ready_now. */
  readiness_si_alerta_critica?: Readiness;
}

/** Configuración tipada que consume el motor puro (compatible con la fila BD NineBoxConfiguracion). */
export interface NineBoxConfiguracionMotor {
  id: string;
  programa_id: string;
  version: number;
  estado_definicion: EstadoDefinicionNineBox;
  formula_escala: FormulaEscalaNineBox | null;
  tratamiento_eva002: TratamientoEva002 | null;
  incluir_control_eva001: boolean;
  politica_datos_faltantes: PoliticaDatosFaltantes | null;
  min_completitud_eje_pct: number | null;
  pesos_eje_x: PesosEjeConfig | null;
  pesos_eje_y: PesosEjeConfig | null;
  cortes_eje_x: CortesEjeConfig | null;
  cortes_eje_y: CortesEjeConfig | null;
  reglas_readiness: ReglasReadinessConfig | null;
  reglas_brecha: ReglasBrechaConfig | null;
}

export interface NineBoxConfigInstrumentoMotor
  extends Pick<
    NineBoxConfigInstrumento,
    "instrumento_id" | "rol_en_modelo" | "peso" | "obligatorio_para_ubicar"
  > {
  codigo: string;
}

export interface ControlItemInput {
  id_pregunta: string;
  puntaje: number;
  min_pregunta: number;
  max_pregunta: number;
}

export interface DimensionResultadoInput {
  dimension: string | null;
  dimension_normalizada?: string | null;
  subdimension?: string | null;
  subdimension_normalizada?: string | null;
  puntaje_obtenido?: number | null;
  min_posible?: number | null;
  max_posible?: number | null;
  puntaje_bruto_pct?: number | null;
  puntaje_normalizado_pct?: number | null;
  puntaje_riesgo_pct?: number | null;
  puntaje_favorable_pct?: number | null;
  es_control?: boolean;
}

export interface ItemAlertaCriticaInput {
  id_pregunta: string;
  puntaje: number;
  umbral_critico: number;
  es_critica?: boolean;
}

export interface ResultadoInstrumentoInput {
  instrumento_id: string;
  codigo: string;
  es_lectura_riesgo: boolean;
  estado?: "pendiente" | "completada" | "vencida";
  puntaje_obtenido?: number | null;
  min_posible?: number | null;
  max_posible?: number | null;
  puntaje_bruto_pct?: number | null;
  puntaje_normalizado_pct?: number | null;
  /** Valores base (excluyendo ES_CONTROL) cuando existen ítems de control (ej. EVA-001). */
  puntaje_base_bruto_pct?: number | null;
  puntaje_base_normalizado_pct?: number | null;
  /** Valores incluyendo ES_CONTROL (ej. EVA-001 total 60–120). */
  puntaje_con_control_bruto_pct?: number | null;
  puntaje_con_control_normalizado_pct?: number | null;
  /** Para EVA-002 (es_lectura_riesgo = true): riesgo literal sin re-invertir. */
  puntaje_riesgo_pct?: number | null;
  puntaje_riesgo_bruto_pct?: number | null;
  puntaje_riesgo_normalizado_pct?: number | null;
  puntaje_favorable_pct?: number | null;
  /** Resumen separado de ítems ES_CONTROL (ej. POT-026..POT-030). */
  control_items?: ControlItemInput[];
  tiene_alerta_critica?: boolean;
  items_en_alerta?: ItemAlertaCriticaInput[];
  alerta_critica_umbral?: number | null;
  dimensiones?: DimensionResultadoInput[];
}

export interface KpiOperativoInput {
  id?: string;
  codigo_kpi: CodigoKpiOperativo;
  nombre_kpi: string;
  valor_obtenido?: number | null;
  meta?: number | null;
  porcentaje_cumplimiento: number;
  porcentaje_normalizado?: number | null;
  peso?: number | null;
}

export interface ControlEvaluadoResumen {
  tiene_control: boolean;
  incluido_en_eje: boolean;
  cantidad_items: number;
  puntaje_obtenido: number | null;
  min_posible: number | null;
  max_posible: number | null;
  porcentaje_bruto: number | null;
  porcentaje_normalizado: number | null;
  porcentaje_aplicado: number | null;
}

export interface PuntajeInstrumentoEvaluado {
  instrumento_id: string;
  codigo: string;
  es_lectura_riesgo: boolean;
  formula_escala: FormulaEscalaNineBox;
  puntaje_aplicado_pct: number | null;
  puntaje_bruto_pct: number | null;
  puntaje_normalizado_pct: number | null;
  riesgo_barreras_pct: number | null;
  barreras_favorable_pct: number | null;
  dato_riesgo_faltante: boolean;
  tiene_alerta_critica: boolean;
  items_en_alerta: ItemAlertaCriticaInput[];
  control_resumen: ControlEvaluadoResumen;
  banderas: string[];
}

export interface FuenteCompetenciaDetalle {
  instrumento_id: string;
  codigo: string;
  dimension_normalizada: string | null;
  subdimension_normalizada: string | null;
  puntaje_pct: number;
  peso_aplicado: number | null;
  es_riesgo_invertido: boolean;
}

export interface NivelCompetenciaAgrupada {
  competencia_id: string;
  codigo_competencia?: string | null;
  nombre_competencia?: string | null;
  nivel_actual_pct: number | null;
  uso_peso_igualitario: boolean;
  roles_aporte: RolAporteCompetencia[];
  fuentes: FuenteCompetenciaDetalle[];
}

export interface ResultadoAgrupacionCompetencias {
  porCompetencia: Record<string, NivelCompetenciaAgrupada>;
  competenciasLista: NivelCompetenciaAgrupada[];
  noMapeados: Array<{
    instrumento_id: string;
    codigo: string;
    dimension_normalizada: string | null;
    subdimension_normalizada: string | null;
  }>;
}

export interface BrechaCompetencia {
  competencia_id: string;
  codigo_competencia: string | null;
  nombre_competencia: string | null;
  nivel_actual_pct: number | null;
  nivel_esperado_pct: number | null;
  /** esperado - actual (positivo = brecha por cerrar; <= 0 = supera/cumple). */
  brecha_pct: number | null;
  es_critica: boolean;
  prioridad: PrioridadCompetenciaObjetivo;
  estado: "calculada" | "sin_perfil_esperado" | "sin_evidencia";
  severidad: SeveridadBrecha;
  fuentes: FuenteCompetenciaDetalle[];
}

export interface KpiProyectadoDetalle {
  codigo_kpi: CodigoKpiOperativo;
  nombre_kpi: string;
  porcentaje_cumplimiento_raw: number;
  porcentaje_normalizado_input: number | null;
  porcentaje_proyectado_eje: number;
  fue_topado_en_100: boolean;
}

export interface ResultadoCalculoEje {
  eje: "eje_x" | "eje_y";
  valor_pct: number | null;
  nivel: NivelEjeNineBox | null;
  estado_completitud: EstadoCompletitudSnapshot;
  confianza_evidencia_pct: number;
  faltantes: string[];
  banderas: string[];
  renormalizado_explicito: boolean;
  componentes_usados: Array<{
    clave: string;
    rol: string;
    puntaje_pct: number;
    peso: number;
    usa_complemento_favorable: boolean;
  }>;
  componentes_excluidos: string[];
  kpis_detalle: KpiProyectadoDetalle[];
}

export interface ContextoReadiness {
  potencial_pct: number | null;
  desempeno_pct: number | null;
  riesgo_barreras_pct: number | null;
  puntajes_por_codigo: Record<string, number | null>;
  alertas_criticas_codigos: string[];
  tratamiento_eva002: TratamientoEva002 | null;
}

export interface ResultadoReadiness {
  readiness: ReadinessEvaluado;
  bloqueado_por_alerta: boolean;
  bloqueado_por_faltantes: boolean;
  bloqueado_por_riesgo: boolean;
  motivos: string[];
}

export interface CalcularNineBoxInput {
  programa_id: string;
  ciclo_id?: string | null;
  colaborador_id: string;
  postulacion_id?: string | null;
  config: NineBoxConfiguracionMotor;
  instrumentos_config: NineBoxConfigInstrumentoMotor[];
  resultados: ResultadoInstrumentoInput[];
  kpis_operativos?: KpiOperativoInput[];
  competencias_maestras?: CompetenciaMaestra[];
  mapeos_competencias?: CompetenciaDimensionMapeo[];
  perfil_objetivo?: PerfilObjetivoCompetencia[];
  simulacion?: boolean;
}

export interface ResultadoNineBoxParticipante {
  programa_id: string;
  ciclo_id: string | null;
  configuracion_id: string;
  colaborador_id: string;
  postulacion_id: string | null;
  estado_calculo: "calculado" | "pendiente_definicion" | "incompleto" | "sin_datos";
  es_simulacion: boolean;
  razones_pendientes: string[];
  desempeno_pct: number | null;
  potencial_pct: number | null;
  riesgo_barreras_pct: number | null;
  barreras_favorable_pct: number | null;
  cuadrante_calculado: CodigoCuadranteNineBox | null;
  cuadrante_etiqueta: string | null;
  readiness_calculado: ReadinessEvaluado;
  estado_completitud: EstadoCompletitudSnapshot;
  confianza_evidencia_pct: number;
  faltantes: string[];
  banderas: string[];
  eje_x: ResultadoCalculoEje | null;
  eje_y: ResultadoCalculoEje | null;
  readiness_detalle: ResultadoReadiness;
  detalle_por_instrumento: Record<string, PuntajeInstrumentoEvaluado>;
  detalle_por_competencia: Record<string, NivelCompetenciaAgrupada>;
  brechas_competencias: BrechaCompetencia[];
  control_eva001: ControlEvaluadoResumen | null;
}

export interface SnapshotComparable {
  ciclo_id: string;
  desempeno_pct: number | null;
  potencial_pct: number | null;
  riesgo_barreras_pct: number | null;
  confianza_evidencia_pct: number | null;
  cuadrante_calculado: string | null;
  cuadrante_ajustado?: string | null;
  readiness_calculado: Readiness | null;
  readiness_ajustado?: Readiness | null;
}

export interface ComparativaSnapshots {
  ciclo_anterior_id: string;
  ciclo_actual_id: string;
  delta_desempeno_pct: number | null;
  delta_potencial_pct: number | null;
  delta_riesgo_barreras_pct: number | null;
  delta_confianza_evidencia_pct: number | null;
  cuadrante_anterior: string | null;
  cuadrante_actual: string | null;
  cambio_cuadrante: boolean;
  readiness_anterior: Readiness | null;
  readiness_actual: Readiness | null;
  cambio_readiness: boolean;
  direccion_progreso: "mejora" | "estable" | "retroceso" | "no_comparable";
}
