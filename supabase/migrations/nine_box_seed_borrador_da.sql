-- ============================================================================
-- EVOLU — Seed calibrado en modo BORRADOR para D&A (COUNTER_A_ENCARGADO v2)
-- Archivo: supabase/migrations/nine_box_seed_borrador_da.sql
--
-- Garantías de seguridad:
-- - Idempotente (ON CONFLICT) y atómica (BEGIN ... COMMIT).
-- - Deja intacta la v1 en 'pendiente_definicion' como respaldo base.
-- - Crea v2 únicamente en estado_definicion = 'borrador' (NUNCA 'validado').
-- - Si v2 ya fuese validada/archivada en el futuro, el WHERE impide sobrescribirla.
-- - NO modifica EVA-001..007, evaluaciones_preguntas, evaluaciones_alternativas,
--   auth, ni RLS (pdi_acciones sigue bloqueado para 'postulante').
-- - Claves JSON verificadas 1:1 contra src/lib/nine-box/types.ts:
--     * CortesEjeConfig: { bajo_max, medio_max }
--     * ReglasBrechaConfig: { sin_brecha_max_pct, moderada_max_pct }
--     * ReglasReadinessConfig: ready_now obligatorio -> { potencial_min: 75,
--       desempeno_min: 75 } derivado del corte Alto > 74 como marcador de borrador
--       (D&A debe confirmarlo o ajustarlo en el Simulador Borrador).
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. competencias_maestras (21 registros)
-- ----------------------------------------------------------------------------
INSERT INTO public.competencias_maestras (codigo, nombre, descripcion, categoria, activa)
VALUES
  -- potencial (7)
  ('LIDERAZGO_GESTION', 'Liderazgo y Gestión de Personas', 'Capacidad para guiar, dar retroalimentación, corregir y movilizar al equipo.', 'potencial', true),
  ('ADAPTABILIDAD_CAMBIO', 'Adaptabilidad al Cambio', 'Flexibilidad para ajustarse a nuevos procedimientos, cambios operativos e imprevistos.', 'potencial', true),
  ('TOLERANCIA_PRESION', 'Tolerancia al Trabajo Bajo Presión', 'Estabilidad y priorización efectiva ante alta demanda y carga simultánea.', 'potencial', true),
  ('RESOLUCION_DECISIONES', 'Resolución de Problemas y Toma de Decisiones', 'Análisis de causas, pensamiento crítico y seguimiento hasta resolver el problema.', 'potencial', true),
  ('APRENDIZAJE', 'Capacidad de Aprendizaje', 'Disposición para incorporar mejoras, observar alternativas y ajustar prácticas.', 'potencial', true),
  ('PROYECCION_CRECIMIENTO', 'Proyección de Crecimiento', 'Interés y preparación para asumir responsabilidades de mayor alcance.', 'potencial', true),
  ('PROACTIVIDAD', 'Proactividad e Iniciativa', 'Identificación e implementación de mejoras por iniciativa propia (Supervisor).', 'potencial', true),
  -- conductual (5)
  ('COMUNICACION', 'Comunicación Eficaz', 'Claridad, oportunidad, escucha y verificación de comprensión en equipo y clientes.', 'conductual', true),
  ('ORIENTACION_SERVICIO', 'Orientación al Cliente y Servicio', 'Atención de necesidades, calidad del servicio y mejora de la experiencia del cliente.', 'conductual', true),
  ('PLANIFICACION_ORG', 'Planificación y Organización', 'Priorización, asignación de tareas y control de pendientes operativos.', 'conductual', true),
  ('TRABAJO_EQUIPO', 'Trabajo en Equipo', 'Coordinación, integración y colaboración operativa con compañeros y otras áreas.', 'conductual', true),
  ('RESPONSABILIDAD', 'Responsabilidad y Cumplimiento de Normas', 'Garantía de cumplimiento de normas, procedimientos y plazos (Supervisor).', 'conductual', true),
  -- tecnica (1)
  ('CONOCIMIENTO_OPERATIVO', 'Conocimientos Operativos y Servicios', 'Dominio técnico de autogestiones, procesos y reglas de agencia (EVA-005).', 'tecnica', true),
  -- desempeno (4)
  ('CUMPLIMIENTO_RESULTADOS', 'Cumplimiento de Resultados', 'Logro consistente de objetivos y responsabilidades principales del puesto actual.', 'desempeno', true),
  ('CALIDAD_CONFIABILIDAD', 'Calidad y Confiabilidad', 'Precisión, orden y cumplimiento de estándares establecidos.', 'desempeno', true),
  ('AUTONOMIA', 'Autonomía', 'Desempeño efectivo con poca supervisión directa.', 'desempeno', true),
  ('EVOLUCION_PUESTO', 'Evolución en el Puesto', 'Mejora sostenida y capacidad progresiva para asumir mayor complejidad.', 'desempeno', true),
  -- barrera (4)
  ('BAR_RIGIDEZ_CAMBIO', 'Barrera: Rigidez al Cambio', 'Indicador de riesgo: resistencia frente a cambios de procedimiento o contexto.', 'barrera', true),
  ('BAR_REACTIVIDAD_PRESION', 'Barrera: Reactividad Bajo Presión', 'Indicador de riesgo: reactividad emocional o decisiones apresuradas bajo presión.', 'barrera', true),
  ('BAR_RESISTENCIA_FEEDBACK', 'Barrera: Resistencia al Feedback', 'Indicador de riesgo: dificultad para aceptar y aplicar retroalimentación.', 'barrera', true),
  ('BAR_ORIENTACION_INDIVIDUAL', 'Barrera: Orientación Individual', 'Indicador de riesgo: baja colaboración o enfoque exclusivamente individual.', 'barrera', true)
ON CONFLICT (codigo) DO UPDATE SET
  nombre = EXCLUDED.nombre,
  descripcion = EXCLUDED.descripcion,
  categoria = EXCLUDED.categoria,
  activa = EXCLUDED.activa,
  updated_at = now();

-- ----------------------------------------------------------------------------
-- 2. competencias_dimension_mapeo (37 filas; ON CONFLICT DO NOTHING)
--    Excluye POT-026 ('ADAPTABILIDAD APRENDIZAJE') y POT-029 ('LIDERAZGO APRENDIZAJE').
--    subdimension_normalizada = NULL actúa como comodín verificado en engine.ts:479-490.
--    En EVA-003 · ADAPTABILIDAD PRESION se mapea a nivel subdimensión exacta.
--    PRE-C904735A (EVA-007, orden 7) se mantiene en RESOLUCION DE PROBLEMAS
--    hasta que D&A confirme reclasificarla en evaluaciones_preguntas a TRABAJO EN EQUIPO.
-- ----------------------------------------------------------------------------
WITH mapeos (eva_codigo, comp_codigo, dim_norm, sub_norm, rol_aporte) AS (
  VALUES
    -- EVA-001 (5 filas; POT-026..030 separados vía es_control = true)
    ('EVA-001', 'ADAPTABILIDAD_CAMBIO', 'ADAPTABILIDAD', NULL::text, 'eje_y'),
    ('EVA-001', 'APRENDIZAJE', 'CAPACIDAD DE APRENDIZAJE', NULL::text, 'eje_y'),
    ('EVA-001', 'LIDERAZGO_GESTION', 'LIDERAZGO POTENCIAL', NULL::text, 'eje_y'),
    ('EVA-001', 'PROYECCION_CRECIMIENTO', 'PROYECCION DE CRECIMIENTO', NULL::text, 'eje_y'),
    ('EVA-001', 'RESOLUCION_DECISIONES', 'RESOLUCION Y PENSAMIENTO', NULL::text, 'eje_y'),

    -- EVA-002 (4 filas; puntaje literal de riesgo, NO re-invertir INVERSA)
    ('EVA-002', 'BAR_RIGIDEZ_CAMBIO', 'RIGIDEZ AL CAMBIO', NULL::text, 'control_riesgo'),
    ('EVA-002', 'BAR_REACTIVIDAD_PRESION', 'REACTIVIDAD BAJO PRESION', NULL::text, 'control_riesgo'),
    ('EVA-002', 'BAR_RESISTENCIA_FEEDBACK', 'RESISTENCIA AL FEEDBACK', NULL::text, 'control_riesgo'),
    ('EVA-002', 'BAR_ORIENTACION_INDIVIDUAL', 'ORIENTACION INDIVIDUAL', NULL::text, 'control_riesgo'),

    -- EVA-003 (8 filas; ADAPTABILIDAD PRESION desglosada a nivel subdimensión)
    ('EVA-003', 'TOLERANCIA_PRESION', 'ADAPTABILIDAD PRESION', 'MANEJO DE CARGA', 'brecha_pdi'),
    ('EVA-003', 'ADAPTABILIDAD_CAMBIO', 'ADAPTABILIDAD PRESION', 'RESPUESTA ANTE IMPREVISTOS', 'brecha_pdi'),
    ('EVA-003', 'COMUNICACION', 'COMUNICACION', NULL::text, 'brecha_pdi'),
    ('EVA-003', 'LIDERAZGO_GESTION', 'LIDERAZGO', NULL::text, 'brecha_pdi'),
    ('EVA-003', 'ORIENTACION_SERVICIO', 'ORIENTACION CLIENTE', NULL::text, 'brecha_pdi'),
    ('EVA-003', 'PLANIFICACION_ORG', 'PLANIFICACION ORGANIZACION', NULL::text, 'brecha_pdi'),
    ('EVA-003', 'RESOLUCION_DECISIONES', 'RESOLUCION PROBLEMAS', NULL::text, 'brecha_pdi'),
    ('EVA-003', 'TRABAJO_EQUIPO', 'TRABAJO EQUIPO', NULL::text, 'brecha_pdi'),

    -- EVA-004 (7 filas; 13 ítems completos en eje_y por instrumento 60%)
    ('EVA-004', 'LIDERAZGO_GESTION', 'GESTION DE PERSONAS', NULL::text, 'eje_y'),
    ('EVA-004', 'RESOLUCION_DECISIONES', 'RESOLUCION DE PROBLEMAS', NULL::text, 'eje_y'),
    ('EVA-004', 'TOLERANCIA_PRESION', 'TOLERANCIA AL TRABAJO BAJO PRESION', NULL::text, 'eje_y'),
    ('EVA-004', 'PLANIFICACION_ORG', 'CAPACIDAD DE PLANIFICACION Y ORGANIZACION', NULL::text, 'eje_y'),
    ('EVA-004', 'COMUNICACION', 'COMUNICACION EFICAZ', NULL::text, 'eje_y'),
    ('EVA-004', 'ORIENTACION_SERVICIO', 'ORIENTACION AL SERVICIO', NULL::text, 'eje_y'),
    ('EVA-004', 'TRABAJO_EQUIPO', 'TRABAJO EN EQUIPO', NULL::text, 'eje_y'),

    -- EVA-005 (1 fila nivel instrumento)
    ('EVA-005', 'CONOCIMIENTO_OPERATIVO', NULL::text, NULL::text, 'brecha_pdi'),

    -- EVA-006 (4 filas)
    ('EVA-006', 'CUMPLIMIENTO_RESULTADOS', 'CUMPLIMIENTO DE RESULTADOS', NULL::text, 'eje_x'),
    ('EVA-006', 'CALIDAD_CONFIABILIDAD', 'CALIDAD Y CONFIABILIDAD', NULL::text, 'eje_x'),
    ('EVA-006', 'AUTONOMIA', 'AUTONOMIA', NULL::text, 'eje_x'),
    ('EVA-006', 'EVOLUCION_PUESTO', 'EVOLUCION EN EL PUESTO', NULL::text, 'eje_x'),

    -- EVA-007 (8 filas; PRE-C904735A pendiente reclasificación en banco a TRABAJO EN EQUIPO)
    ('EVA-007', 'ADAPTABILIDAD_CAMBIO', 'ADAPTABILIDAD AL CAMBIO', NULL::text, 'eje_y'),
    ('EVA-007', 'COMUNICACION', 'COMUNICACION EFICAZ', NULL::text, 'eje_y'),
    ('EVA-007', 'ORIENTACION_SERVICIO', 'ORIENTACION AL SERVICIO', NULL::text, 'eje_y'),
    ('EVA-007', 'RESOLUCION_DECISIONES', 'PENSAMIENTO CRITICO Y TOMA DE DECISIONES', NULL::text, 'eje_y'),
    ('EVA-007', 'PROACTIVIDAD', 'PROACTIVIDAD', NULL::text, 'eje_y'),
    ('EVA-007', 'RESOLUCION_DECISIONES', 'RESOLUCION DE PROBLEMAS', NULL::text, 'eje_y'),
    ('EVA-007', 'RESPONSABILIDAD', 'RESPONSABILIDAD', NULL::text, 'eje_y'),
    ('EVA-007', 'TRABAJO_EQUIPO', 'TRABAJO EN EQUIPO', NULL::text, 'eje_y')
)
INSERT INTO public.competencias_dimension_mapeo (
  competencia_id,
  instrumento_id,
  dimension_normalizada,
  subdimension_normalizada,
  peso_en_competencia,
  rol_aporte,
  activo
)
SELECT
  c.id,
  i.id,
  m.dim_norm,
  m.sub_norm,
  NULL,
  m.rol_aporte,
  true
FROM mapeos m
JOIN public.competencias_maestras c ON c.codigo = m.comp_codigo
JOIN public.evaluaciones_instrumentos i ON i.codigo = m.eva_codigo
ON CONFLICT ON CONSTRAINT uq_comp_dim_mapeo DO NOTHING;

-- ----------------------------------------------------------------------------
-- 3. perfiles_objetivo_competencias
--    COUNTER_A_ENCARGADO (15 filas calibradas en borrador)
--    ENCARGADO_A_SUPERVISOR (14 filas con nivel_esperado_pct = NULL)
-- ----------------------------------------------------------------------------
WITH perfiles (prog_codigo, comp_codigo, nivel_esperado_pct, es_critica, prioridad) AS (
  VALUES
    -- COUNTER_A_ENCARGADO (15 filas)
    ('COUNTER_A_ENCARGADO', 'LIDERAZGO_GESTION', 70::numeric, true, 'alta'),
    ('COUNTER_A_ENCARGADO', 'PLANIFICACION_ORG', 70::numeric, true, 'alta'),
    ('COUNTER_A_ENCARGADO', 'ORIENTACION_SERVICIO', 70::numeric, true, 'alta'),
    ('COUNTER_A_ENCARGADO', 'RESOLUCION_DECISIONES', 70::numeric, true, 'alta'),
    ('COUNTER_A_ENCARGADO', 'COMUNICACION', 70::numeric, true, 'alta'),
    ('COUNTER_A_ENCARGADO', 'CONOCIMIENTO_OPERATIVO', 70::numeric, true, 'alta'),
    ('COUNTER_A_ENCARGADO', 'CUMPLIMIENTO_RESULTADOS', 75::numeric, true, 'alta'),
    ('COUNTER_A_ENCARGADO', 'CALIDAD_CONFIABILIDAD', 75::numeric, true, 'alta'),
    ('COUNTER_A_ENCARGADO', 'TOLERANCIA_PRESION', 65::numeric, false, 'alta'),
    ('COUNTER_A_ENCARGADO', 'ADAPTABILIDAD_CAMBIO', 65::numeric, false, 'media'),
    ('COUNTER_A_ENCARGADO', 'TRABAJO_EQUIPO', 65::numeric, false, 'media'),
    ('COUNTER_A_ENCARGADO', 'APRENDIZAJE', 60::numeric, false, 'media'),
    ('COUNTER_A_ENCARGADO', 'PROYECCION_CRECIMIENTO', 60::numeric, false, 'media'),
    ('COUNTER_A_ENCARGADO', 'AUTONOMIA', 50::numeric, false, 'media'),
    ('COUNTER_A_ENCARGADO', 'EVOLUCION_PUESTO', 50::numeric, false, 'baja'),

    -- ENCARGADO_A_SUPERVISOR (14 filas; metas NULL para fase posterior)
    ('ENCARGADO_A_SUPERVISOR', 'COMUNICACION', NULL::numeric, true, 'alta'),
    ('ENCARGADO_A_SUPERVISOR', 'ORIENTACION_SERVICIO', NULL::numeric, true, 'alta'),
    ('ENCARGADO_A_SUPERVISOR', 'RESOLUCION_DECISIONES', NULL::numeric, true, 'alta'),
    ('ENCARGADO_A_SUPERVISOR', 'ADAPTABILIDAD_CAMBIO', NULL::numeric, false, 'alta'),
    ('ENCARGADO_A_SUPERVISOR', 'TOLERANCIA_PRESION', NULL::numeric, false, 'media'),
    ('ENCARGADO_A_SUPERVISOR', 'TRABAJO_EQUIPO', NULL::numeric, false, 'media'),
    ('ENCARGADO_A_SUPERVISOR', 'PROACTIVIDAD', NULL::numeric, false, 'alta'),
    ('ENCARGADO_A_SUPERVISOR', 'RESPONSABILIDAD', NULL::numeric, true, 'alta'),
    ('ENCARGADO_A_SUPERVISOR', 'APRENDIZAJE', NULL::numeric, false, 'media'),
    ('ENCARGADO_A_SUPERVISOR', 'PROYECCION_CRECIMIENTO', NULL::numeric, false, 'media'),
    ('ENCARGADO_A_SUPERVISOR', 'CUMPLIMIENTO_RESULTADOS', NULL::numeric, true, 'alta'),
    ('ENCARGADO_A_SUPERVISOR', 'CALIDAD_CONFIABILIDAD', NULL::numeric, true, 'alta'),
    ('ENCARGADO_A_SUPERVISOR', 'AUTONOMIA', NULL::numeric, false, 'media'),
    ('ENCARGADO_A_SUPERVISOR', 'EVOLUCION_PUESTO', NULL::numeric, false, 'baja')
)
INSERT INTO public.perfiles_objetivo_competencias (
  programa_id,
  competencia_id,
  nivel_esperado_pct,
  es_critica,
  prioridad,
  activo
)
SELECT
  p.id,
  c.id,
  pf.nivel_esperado_pct,
  pf.es_critica,
  pf.prioridad,
  true
FROM perfiles pf
JOIN public.programas_talento p ON p.codigo = pf.prog_codigo
JOIN public.competencias_maestras c ON c.codigo = pf.comp_codigo
ON CONFLICT (programa_id, competencia_id) DO UPDATE SET
  nivel_esperado_pct = EXCLUDED.nivel_esperado_pct,
  es_critica = EXCLUDED.es_critica,
  prioridad = EXCLUDED.prioridad,
  activo = EXCLUDED.activo,
  updated_at = now();

-- ----------------------------------------------------------------------------
-- 4. nine_box_configuraciones: v2 en 'borrador' para COUNTER_A_ENCARGADO
--    (v1 permanece intacta en 'pendiente_definicion')
-- ----------------------------------------------------------------------------
INSERT INTO public.nine_box_configuraciones (
  programa_id,
  version,
  estado_definicion,
  formula_escala,
  tratamiento_eva002,
  incluir_control_eva001,
  politica_datos_faltantes,
  min_completitud_eje_pct,
  pesos_eje_x,
  pesos_eje_y,
  cortes_eje_x,
  cortes_eje_y,
  reglas_readiness,
  reglas_brecha,
  validado_por,
  validado_at,
  notas_comite
)
SELECT
  p.id,
  2,
  'borrador',
  'normalizado',
  'modificador_riesgo',
  false,
  'no_ubicar',
  NULL,
  '{"EVA-006": 1.0}'::jsonb,
  '{"EVA-001": 0.4, "EVA-004": 0.6}'::jsonb,
  '{"bajo_max": 49, "medio_max": 74}'::jsonb,
  '{"bajo_max": 49, "medio_max": 74}'::jsonb,
  '{
    "ready_now": { "potencial_min": 75, "desempeno_min": 75 },
    "ready_soon": null,
    "ready_later": null,
    "instrumentos_requeridos_ready_now": ["EVA-005"],
    "min_por_instrumento_ready_now": { "EVA-005": 70 },
    "alertas_criticas_bloquean_ready_now": true,
    "max_riesgo_barreras_ready_now": 40,
    "exigir_eva002_para_ready_now": false,
    "readiness_si_alerta_critica": "not_ready"
  }'::jsonb,
  '{"sin_brecha_max_pct": 5, "moderada_max_pct": 25}'::jsonb,
  NULL,
  NULL,
  'Propuesta analista D&A en borrador pendiente de validación formal. Eje X = 1.0 (100%) EVA-006 en v1 (proyectar 0.6/0.4 al incorporar KPIs operativos externos en futura versión). Eje Y = 0.4 (40%) EVA-001 + 0.6 (60%) EVA-004 por instrumento (escala decimal por NUMERIC(6,4) en nine_box_config_instrumentos.peso; EVA-001 ponderado menor por deseabilidad social en autoevaluación; EVA-004 aporta sus 13 ítems completos sin duplicidad). Cortes 0-49 Bajo / 50-74 Medio (anclado a EVA-006 = 50% "Cumple") / 75-100 Alto. Alertas críticas DES-001/DES-003 (<=1) y EVA-003 (<=0) bloquean ready_now. Nota técnica: ready_now.potencial_min/desempeno_min = 75 se cargó como marcador de borrador alineado al corte Alto (>74) porque ReglasReadinessConfig exige ese objeto no nulo; confirmar o ajustar en Simulador Borrador junto con EVA-005 >= 70% y tope de riesgo EVA-002 <= 40%.'
FROM public.programas_talento p
WHERE p.codigo = 'COUNTER_A_ENCARGADO'
ON CONFLICT (programa_id, version) DO UPDATE SET
  formula_escala = EXCLUDED.formula_escala,
  tratamiento_eva002 = EXCLUDED.tratamiento_eva002,
  incluir_control_eva001 = EXCLUDED.incluir_control_eva001,
  politica_datos_faltantes = EXCLUDED.politica_datos_faltantes,
  min_completitud_eje_pct = EXCLUDED.min_completitud_eje_pct,
  pesos_eje_x = EXCLUDED.pesos_eje_x,
  pesos_eje_y = EXCLUDED.pesos_eje_y,
  cortes_eje_x = EXCLUDED.cortes_eje_x,
  cortes_eje_y = EXCLUDED.cortes_eje_y,
  reglas_readiness = EXCLUDED.reglas_readiness,
  reglas_brecha = EXCLUDED.reglas_brecha,
  notas_comite = EXCLUDED.notas_comite,
  updated_at = now()
WHERE public.nine_box_configuraciones.estado_definicion = 'borrador';

-- ----------------------------------------------------------------------------
-- 5. nine_box_config_instrumentos para v2 (COUNTER_A_ENCARGADO)
-- ----------------------------------------------------------------------------
WITH cfg_inst (eva_codigo, rol_en_modelo, peso, obligatorio, notas) AS (
  VALUES
    ('EVA-001', 'eje_y', 0.4000::numeric, true, '25 ítems base; POT-026..030 excluidos por es_control=true. Peso 40% (0.40) por deseabilidad social.'),
    ('EVA-004', 'eje_y', 0.6000::numeric, true, '13 ítems completos de entrevista por rúbrica (0-3) ponderados por instrumento (60% = 0.60).'),
    ('EVA-006', 'eje_x', 1.0000::numeric, true, '100% (1.00) Eje X en v1 (proyectar 0.60/0.40 al incorporar KPIs operativos externos).'),
    ('EVA-002', 'alerta_riesgo', NULL::numeric, false, 'Modificador de riesgo literal (sin re-invertir INVERSA). Tope 40% para ready_now.'),
    ('EVA-003', 'solo_brechas_pdi', NULL::numeric, false, '14 ítems críticos para brechas/PDI y bloqueo por alerta crítica <= 0.'),
    ('EVA-005', 'solo_brechas_pdi', NULL::numeric, false, 'Conocimientos operativos para brechas/PDI y mínimo 70% para ready_now.'),
    ('EVA-007', 'excluido', NULL::numeric, false, 'Corresponde al programa ENCARGADO_A_SUPERVISOR.')
)
INSERT INTO public.nine_box_config_instrumentos (
  configuracion_id,
  instrumento_id,
  rol_en_modelo,
  peso,
  obligatorio_para_ubicar,
  notas
)
SELECT
  c.id,
  i.id,
  ci.rol_en_modelo,
  ci.peso,
  ci.obligatorio,
  ci.notas
FROM cfg_inst ci
JOIN public.programas_talento p ON p.codigo = 'COUNTER_A_ENCARGADO'
JOIN public.nine_box_configuraciones c
  ON c.programa_id = p.id
 AND c.version = 2
 AND c.estado_definicion = 'borrador'
JOIN public.evaluaciones_instrumentos i ON i.codigo = ci.eva_codigo
ON CONFLICT (configuracion_id, instrumento_id) DO UPDATE SET
  rol_en_modelo = EXCLUDED.rol_en_modelo,
  peso = EXCLUDED.peso,
  obligatorio_para_ubicar = EXCLUDED.obligatorio_para_ubicar,
  notas = EXCLUDED.notas,
  updated_at = now();

COMMIT;
