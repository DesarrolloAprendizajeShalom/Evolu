/**
 * Catálogos canónicos únicos del modelo Nine Box v2 (EVOLU).
 *
 * IMPORTANTE: Este archivo NO exporta pesos, cortes ni umbrales por defecto
 * como si estuvieran aprobados. Todo parámetro metodológico debe provenir de
 * public.nine_box_configuraciones tras validación de D&A.
 */

import type {
  CodigoCuadranteNineBox,
  CuadranteNineBoxDef,
  EstadoCompletitudSnapshot,
  NivelEjeNineBox,
  PoliticaDatosFaltantes,
  ReadinessEvaluado,
  RolInstrumentoNineBox,
  TratamientoEva002,
} from "./types";

/**
 * Fuente única de verdad para los 9 cuadrantes (orden visual matriz 3x3:
 * Y = Potencial de Alto → Bajo; X = Desempeño de Bajo → Alto).
 */
export const CUADRANTES_NINE_BOX: readonly CuadranteNineBoxDef[] = [
  // Fila superior: Potencial Alto
  {
    codigo: "enigma",
    etiqueta: "Enigma",
    descripcion_corta: "Alto potencial con desempeño aún por consolidar; requiere diagnóstico y acompañamiento.",
    color_token: "indigo",
    eje_x: "bajo",
    eje_y: "alto",
  },
  {
    codigo: "alto_potencial",
    etiqueta: "Alto Potencial",
    descripcion_corta: "Desempeño sólido y alta proyección para roles de mayor alcance.",
    color_token: "emerald_soft",
    eje_x: "medio",
    eje_y: "alto",
  },
  {
    codigo: "estrella",
    etiqueta: "Estrella",
    descripcion_corta: "Alto desempeño actual y alto potencial de crecimiento sostenido.",
    color_token: "emerald",
    eje_x: "alto",
    eje_y: "alto",
  },
  // Fila central: Potencial Medio
  {
    codigo: "dilema",
    etiqueta: "Dilema",
    descripcion_corta: "Potencial moderado con desempeño bajo; requiere plan de acción focalizado.",
    color_token: "amber",
    eje_x: "bajo",
    eje_y: "medio",
  },
  {
    codigo: "colaborador_clave",
    etiqueta: "Colaborador Clave",
    descripcion_corta: "Desempeño consistente y capacidad de desarrollo gradual.",
    color_token: "navy",
    eje_x: "medio",
    eje_y: "medio",
  },
  {
    codigo: "alto_desempeno",
    etiqueta: "Alto Desempeño",
    descripcion_corta: "Resultados sobresalientes en el puesto actual con proyección moderada.",
    color_token: "emerald_light",
    eje_x: "alto",
    eje_y: "medio",
  },
  // Fila inferior: Potencial Bajo
  {
    codigo: "bajo_desempeno",
    etiqueta: "Bajo Desempeño",
    descripcion_corta: "Brechas importantes en desempeño actual y proyección.",
    color_token: "crimson",
    eje_x: "bajo",
    eje_y: "bajo",
  },
  {
    codigo: "profesional_solido",
    etiqueta: "Profesional Sólido",
    descripcion_corta: "Aporte estable en el rol actual; foco en consolidar consistencia.",
    color_token: "slate",
    eje_x: "medio",
    eje_y: "bajo",
  },
  {
    codigo: "experto_confiable",
    etiqueta: "Experto Confiable",
    descripcion_corta: "Alto dominio del puesto actual; referente técnico y operativo.",
    color_token: "blue",
    eje_x: "alto",
    eje_y: "bajo",
  },
] as const;

export const CUADRANTES_POR_CODIGO: Record<
  CodigoCuadranteNineBox,
  CuadranteNineBoxDef
> = CUADRANTES_NINE_BOX.reduce(
  (acc, item) => {
    acc[item.codigo] = item;
    return acc;
  },
  {} as Record<CodigoCuadranteNineBox, CuadranteNineBoxDef>,
);

export const CUADRANTES_POR_EJES: Record<
  NivelEjeNineBox,
  Record<NivelEjeNineBox, CuadranteNineBoxDef>
> = {
  alto: {
    bajo: CUADRANTES_POR_CODIGO.enigma,
    medio: CUADRANTES_POR_CODIGO.alto_potencial,
    alto: CUADRANTES_POR_CODIGO.estrella,
  },
  medio: {
    bajo: CUADRANTES_POR_CODIGO.dilema,
    medio: CUADRANTES_POR_CODIGO.colaborador_clave,
    alto: CUADRANTES_POR_CODIGO.alto_desempeno,
  },
  bajo: {
    bajo: CUADRANTES_POR_CODIGO.bajo_desempeno,
    medio: CUADRANTES_POR_CODIGO.profesional_solido,
    alto: CUADRANTES_POR_CODIGO.experto_confiable,
  },
};

export const ESTADO_COMPLETITUD_LABELS: Record<
  EstadoCompletitudSnapshot,
  string
> = {
  completo: "Evidencia completa",
  incompleto: "Evaluación incompleta",
  sin_datos: "Sin datos suficientes",
};

export const READINESS_LABELS: Record<ReadinessEvaluado, string> = {
  ready_now: "Ready Now",
  ready_soon: "Ready Soon",
  ready_later: "Ready Later",
  not_ready: "Not Ready",
  pendiente_definicion: "Pendiente de definición",
};

export const ROL_INSTRUMENTO_NINE_BOX_LABELS: Record<
  RolInstrumentoNineBox,
  string
> = {
  eje_x: "Eje X (Desempeño)",
  eje_y: "Eje Y (Potencial)",
  solo_brechas_pdi: "Solo Brechas / PDI",
  alerta_riesgo: "Alerta de Riesgo",
  excluido: "Excluido del programa",
};

export const TRATAMIENTO_EVA002_LABELS: Record<TratamientoEva002, string> = {
  solo_alerta: "Solo alerta de riesgo",
  modificador_riesgo: "Modificador de riesgo / Readiness",
  complemento_en_potencial: "Complemento favorable en Potencial (100 - % riesgo)",
};

export const POLITICA_DATOS_FALTANTES_LABELS: Record<
  PoliticaDatosFaltantes,
  string
> = {
  no_ubicar: "No ubicar en la matriz si falta evidencia obligatoria",
  ubicar_con_bandera: "Ubicar con bandera explícita de evidencia incompleta",
  renormalizar_si_minimo: "Renormalizar solo si cumple completitud mínima",
};

/** Clave reservada para ponderar KPIs externos operativos en pesos_eje_x. */
export const CLAVE_KPI_EXTERNOS_EJE_X = "KPIS_EXTERNOS";
