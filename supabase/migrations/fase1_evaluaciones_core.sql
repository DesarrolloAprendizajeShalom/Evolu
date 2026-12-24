-- =============================================================================
-- EVOLU: Fase 1 - Núcleo del Banco de Evaluaciones, Matriz por Puesto,
--        Reglas de Calificación, Respuestas, Auditoría Nine Box y PDI 70/20/10
-- Archivo: supabase/migrations/fase1_evaluaciones_core.sql
-- Migración aditiva: NO elimina tablas ni datos existentes.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Ampliar public.evaluaciones_instrumentos (soporta EVA-007 y EVA-008+)
-- -----------------------------------------------------------------------------
ALTER TABLE public.evaluaciones_instrumentos
  DROP CONSTRAINT IF EXISTS evaluaciones_instrumentos_codigo_check;

ALTER TABLE public.evaluaciones_instrumentos
  ADD CONSTRAINT evaluaciones_instrumentos_codigo_check
  CHECK (codigo ~ '^EVA-[0-9]{3,}$');

ALTER TABLE public.evaluaciones_instrumentos
  DROP CONSTRAINT IF EXISTS evaluaciones_instrumentos_tipo_check;

ALTER TABLE public.evaluaciones_instrumentos
  ADD CONSTRAINT evaluaciones_instrumentos_tipo_check
  CHECK (
    tipo IN (
      'potencial',
      'barreras',
      'comportamientos',
      'competencias',
      'conocimiento',
      'desempeno',
      'externa',
      'otro'
    )
  );

ALTER TABLE public.evaluaciones_instrumentos
  ADD COLUMN IF NOT EXISTS descripcion text,
  ADD COLUMN IF NOT EXISTS es_lectura_riesgo boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS es_externa boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS alerta_critica_umbral numeric(10, 2),
  ADD COLUMN IF NOT EXISTS dias_respuesta_default integer NOT NULL DEFAULT 7,
  ADD COLUMN IF NOT EXISTS orden_base integer NOT NULL DEFAULT 1;

ALTER TABLE public.evaluaciones_instrumentos
  DROP CONSTRAINT IF EXISTS chk_instrumentos_dias_default;
ALTER TABLE public.evaluaciones_instrumentos
  ADD CONSTRAINT chk_instrumentos_dias_default
  CHECK (dias_respuesta_default >= 1);

ALTER TABLE public.evaluaciones_instrumentos
  DROP CONSTRAINT IF EXISTS chk_instrumentos_orden_base;
ALTER TABLE public.evaluaciones_instrumentos
  ADD CONSTRAINT chk_instrumentos_orden_base
  CHECK (orden_base >= 1);

-- Actualizar metadatos de EVA-001..EVA-006 (preservando sus UUIDs) e insertar EVA-007
INSERT INTO public.evaluaciones_instrumentos (
  codigo,
  nombre,
  tipo,
  responsable_rol,
  finalidad,
  duracion_minutos,
  activo,
  descripcion,
  es_lectura_riesgo,
  es_externa,
  alerta_critica_umbral,
  dias_respuesta_default,
  orden_base
)
VALUES
  (
    'EVA-001',
    'Evaluación de Potencial',
    'potencial',
    'postulante',
    'destino',
    20,
    true,
    '30 ítems situacionales (25 base + 5 de control POT-026 a POT-030).',
    false,
    false,
    NULL,
    7,
    1
  ),
  (
    'EVA-002',
    'Identificación de Barreras',
    'barreras',
    'postulante',
    'actual',
    20,
    true,
    '56 ítems pre-codificados en sentido de riesgo/barrera (menor es mejor).',
    true,
    false,
    NULL,
    7,
    2
  ),
  (
    'EVA-003',
    'Comportamientos',
    'comportamientos',
    'evaluador',
    'actual',
    NULL,
    true,
    '14 ítems críticos evaluados por el Encargado de Agencia (escala 0–2).',
    false,
    false,
    0,
    7,
    3
  ),
  (
    'EVA-004',
    'Competencias - Encargado de Agencia',
    'competencias',
    'desarrollador',
    'destino',
    NULL,
    true,
    '13 ítems de entrevista con rúbrica cerrada (0–3) y notas de evidencia.',
    false,
    false,
    0,
    7,
    4
  ),
  (
    'EVA-005',
    'Conocimiento técnico',
    'conocimiento',
    'evaluador',
    'destino',
    NULL,
    true,
    '5 ítems de escala de dominio técnico (1–3). Editable por puesto.',
    false,
    false,
    NULL,
    10,
    5
  ),
  (
    'EVA-006',
    'Desempeño',
    'desempeno',
    'desarrollador',
    'actual',
    NULL,
    true,
    '4 ítems de desempeño (escala 1–3; críticos DES-001 y DES-003).',
    false,
    false,
    1,
    7,
    6
  ),
  (
    'EVA-007',
    'Competencias - Supervisor de Zona',
    'competencias',
    'desarrollador',
    'destino',
    NULL,
    true,
    '8 ítems de entrevista multilínea con rúbrica cerrada (0–3) y notas.',
    false,
    false,
    0,
    7,
    7
  )
ON CONFLICT (codigo) DO UPDATE
SET
  nombre = EXCLUDED.nombre,
  tipo = EXCLUDED.tipo,
  responsable_rol = EXCLUDED.responsable_rol,
  finalidad = EXCLUDED.finalidad,
  duracion_minutos = EXCLUDED.duracion_minutos,
  descripcion = EXCLUDED.descripcion,
  es_lectura_riesgo = EXCLUDED.es_lectura_riesgo,
  alerta_critica_umbral = EXCLUDED.alerta_critica_umbral,
  dias_respuesta_default = EXCLUDED.dias_respuesta_default,
  orden_base = EXCLUDED.orden_base;

-- -----------------------------------------------------------------------------
-- 2. Banco de Preguntas y Alternativas (importación Excel 2 hojas)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.evaluaciones_preguntas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  id_pregunta text NOT NULL UNIQUE,
  instrumento_id uuid NOT NULL REFERENCES public.evaluaciones_instrumentos(id) ON DELETE RESTRICT,
  id_evaluacion text NOT NULL,
  orden integer,
  dimension text,
  dimension_normalizada text,
  subdimension text,
  pregunta text NOT NULL,
  tipo_respuesta text NOT NULL DEFAULT 'seleccion_unica',
  es_critica boolean NOT NULL DEFAULT false,
  es_control boolean NOT NULL DEFAULT false,
  estado text NOT NULL DEFAULT 'ACTIVA' CHECK (estado IN ('ACTIVA', 'INACTIVA')),
  direccion_item text NOT NULL DEFAULT 'N/A' CHECK (direccion_item IN ('DIRECTA', 'INVERSA', 'N/A')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_eval_preguntas_instrumento_id
  ON public.evaluaciones_preguntas (instrumento_id);
CREATE INDEX IF NOT EXISTS idx_eval_preguntas_id_evaluacion
  ON public.evaluaciones_preguntas (id_evaluacion);
CREATE INDEX IF NOT EXISTS idx_eval_preguntas_estado
  ON public.evaluaciones_preguntas (estado);
CREATE INDEX IF NOT EXISTS idx_eval_preguntas_dimension_norm
  ON public.evaluaciones_preguntas (dimension_normalizada);
CREATE INDEX IF NOT EXISTS idx_eval_preguntas_flags
  ON public.evaluaciones_preguntas (es_critica, es_control);

DROP TRIGGER IF EXISTS trg_evaluaciones_preguntas_updated_at ON public.evaluaciones_preguntas;
CREATE TRIGGER trg_evaluaciones_preguntas_updated_at
  BEFORE UPDATE ON public.evaluaciones_preguntas
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.evaluaciones_alternativas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  id_alternativa text NOT NULL UNIQUE,
  pregunta_id uuid NOT NULL REFERENCES public.evaluaciones_preguntas(id) ON DELETE CASCADE,
  id_pregunta text NOT NULL,
  orden integer NOT NULL DEFAULT 1,
  alternativa text NOT NULL,
  puntaje numeric(10, 2) NOT NULL,
  estado text NOT NULL DEFAULT 'ACTIVA' CHECK (estado IN ('ACTIVA', 'INACTIVA')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_eval_alternativas_pregunta_id
  ON public.evaluaciones_alternativas (pregunta_id);
CREATE INDEX IF NOT EXISTS idx_eval_alternativas_id_pregunta
  ON public.evaluaciones_alternativas (id_pregunta);
CREATE INDEX IF NOT EXISTS idx_eval_alternativas_estado
  ON public.evaluaciones_alternativas (estado);

DROP TRIGGER IF EXISTS trg_evaluaciones_alternativas_updated_at ON public.evaluaciones_alternativas;
CREATE TRIGGER trg_evaluaciones_alternativas_updated_at
  BEFORE UPDATE ON public.evaluaciones_alternativas
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 3. Matriz Evaluaciones por Puesto (configurable por puesto objetivo)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.evaluaciones_puesto_config (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  puesto_objetivo text NOT NULL,
  puesto_objetivo_norm text GENERATED ALWAYS AS (
    upper(
      btrim(
        regexp_replace(
          translate(
            puesto_objetivo,
            'áéíóúÁÉÍÓÚàèìòùÀÈÌÒÙäëïöüÄËÏÖÜñÑ',
            'aeiouAEIOUaeiouAEIOUaeiouAEIOUnN'
          ),
          '\s+',
          ' ',
          'g'
        )
      )
    )
  ) STORED,
  instrumento_id uuid NOT NULL REFERENCES public.evaluaciones_instrumentos(id) ON DELETE CASCADE,
  responsable_rol text NOT NULL CHECK (responsable_rol IN ('postulante', 'evaluador', 'desarrollador')),
  orden integer NOT NULL DEFAULT 1 CHECK (orden >= 1),
  dias_para_responder integer NOT NULL DEFAULT 7 CHECK (dias_para_responder >= 1),
  obligatoria boolean NOT NULL DEFAULT true,
  activa boolean NOT NULL DEFAULT true,
  es_externa boolean NOT NULL DEFAULT false,
  notas_flujo text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_eval_puesto_config UNIQUE (puesto_objetivo_norm, instrumento_id)
);

CREATE INDEX IF NOT EXISTS idx_eval_puesto_config_puesto_norm
  ON public.evaluaciones_puesto_config (puesto_objetivo_norm);
CREATE INDEX IF NOT EXISTS idx_eval_puesto_config_instrumento_id
  ON public.evaluaciones_puesto_config (instrumento_id);
CREATE INDEX IF NOT EXISTS idx_eval_puesto_config_activa
  ON public.evaluaciones_puesto_config (activa);

DROP TRIGGER IF EXISTS trg_eval_puesto_config_updated_at ON public.evaluaciones_puesto_config;
CREATE TRIGGER trg_eval_puesto_config_updated_at
  BEFORE UPDATE ON public.evaluaciones_puesto_config
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Semillas iniciales para ENCARGADO DE AGENCIA y SUPERVISOR DE ZONA (no sobrescribe ediciones)
INSERT INTO public.evaluaciones_puesto_config (
  puesto_objetivo,
  instrumento_id,
  responsable_rol,
  orden,
  dias_para_responder,
  obligatoria,
  activa,
  es_externa
)
SELECT
  seed.puesto_objetivo,
  inst.id,
  seed.responsable_rol,
  seed.orden,
  seed.dias_para_responder,
  true,
  true,
  false
FROM (
  VALUES
    ('ENCARGADO DE AGENCIA', 'EVA-001', 'postulante', 1, 7),
    ('ENCARGADO DE AGENCIA', 'EVA-002', 'postulante', 2, 7),
    ('ENCARGADO DE AGENCIA', 'EVA-003', 'evaluador', 3, 7),
    ('ENCARGADO DE AGENCIA', 'EVA-004', 'desarrollador', 4, 7),
    ('ENCARGADO DE AGENCIA', 'EVA-005', 'evaluador', 5, 10),
    ('ENCARGADO DE AGENCIA', 'EVA-006', 'desarrollador', 6, 7),
    ('SUPERVISOR DE ZONA', 'EVA-001', 'postulante', 1, 7),
    ('SUPERVISOR DE ZONA', 'EVA-002', 'postulante', 2, 7),
    ('SUPERVISOR DE ZONA', 'EVA-003', 'evaluador', 3, 7),
    ('SUPERVISOR DE ZONA', 'EVA-005', 'evaluador', 4, 10),
    ('SUPERVISOR DE ZONA', 'EVA-006', 'desarrollador', 5, 7),
    ('SUPERVISOR DE ZONA', 'EVA-007', 'desarrollador', 6, 7)
) AS seed(puesto_objetivo, codigo, responsable_rol, orden, dias_para_responder)
JOIN public.evaluaciones_instrumentos inst ON inst.codigo = seed.codigo
ON CONFLICT (puesto_objetivo_norm, instrumento_id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 4. Extensiones aditivas a evaluaciones_asignaciones y tabla evaluaciones_respuestas
-- -----------------------------------------------------------------------------
ALTER TABLE public.evaluaciones_asignaciones
  ADD COLUMN IF NOT EXISTS responsable_rol text,
  ADD COLUMN IF NOT EXISTS orden_en_puesto integer,
  ADD COLUMN IF NOT EXISTS dias_plazo integer,
  ADD COLUMN IF NOT EXISTS obligatoria boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS puntaje_bruto_obtenido numeric(10, 2),
  ADD COLUMN IF NOT EXISTS min_posible numeric(10, 2),
  ADD COLUMN IF NOT EXISTS max_posible numeric(10, 2),
  ADD COLUMN IF NOT EXISTS puntaje_bruto_pct numeric(5, 2),
  ADD COLUMN IF NOT EXISTS puntaje_normalizado_pct numeric(5, 2),
  ADD COLUMN IF NOT EXISTS puntaje_riesgo_pct numeric(5, 2),
  ADD COLUMN IF NOT EXISTS puntaje_favorable_pct numeric(5, 2),
  ADD COLUMN IF NOT EXISTS tiene_alerta_critica boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS resumen_scoring jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS notas_evidencia text;

ALTER TABLE public.evaluaciones_asignaciones
  DROP CONSTRAINT IF EXISTS chk_asignaciones_responsable_rol;
ALTER TABLE public.evaluaciones_asignaciones
  ADD CONSTRAINT chk_asignaciones_responsable_rol
  CHECK (
    responsable_rol IS NULL
    OR responsable_rol IN ('postulante', 'evaluador', 'desarrollador', 'sistema')
  );

ALTER TABLE public.evaluaciones_asignaciones
  DROP CONSTRAINT IF EXISTS chk_asignaciones_pct_ranges;
ALTER TABLE public.evaluaciones_asignaciones
  ADD CONSTRAINT chk_asignaciones_pct_ranges
  CHECK (
    (puntaje_bruto_pct IS NULL OR (puntaje_bruto_pct >= 0 AND puntaje_bruto_pct <= 100))
    AND (puntaje_normalizado_pct IS NULL OR (puntaje_normalizado_pct >= 0 AND puntaje_normalizado_pct <= 100))
    AND (puntaje_riesgo_pct IS NULL OR (puntaje_riesgo_pct >= 0 AND puntaje_riesgo_pct <= 100))
    AND (puntaje_favorable_pct IS NULL OR (puntaje_favorable_pct >= 0 AND puntaje_favorable_pct <= 100))
  );

CREATE INDEX IF NOT EXISTS idx_asignaciones_responsable_rol
  ON public.evaluaciones_asignaciones (responsable_rol);
CREATE INDEX IF NOT EXISTS idx_asignaciones_alerta_critica
  ON public.evaluaciones_asignaciones (tiene_alerta_critica)
  WHERE tiene_alerta_critica = true;

CREATE TABLE IF NOT EXISTS public.evaluaciones_respuestas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  asignacion_id uuid NOT NULL REFERENCES public.evaluaciones_asignaciones(id) ON DELETE CASCADE,
  pregunta_id uuid NOT NULL REFERENCES public.evaluaciones_preguntas(id) ON DELETE RESTRICT,
  alternativa_id uuid NOT NULL REFERENCES public.evaluaciones_alternativas(id) ON DELETE RESTRICT,
  puntaje_literal numeric(10, 2) NOT NULL,
  notas_evidencia text,
  es_alerta_critica boolean NOT NULL DEFAULT false,
  respondido_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_eval_respuestas_asignacion_pregunta UNIQUE (asignacion_id, pregunta_id)
);

CREATE INDEX IF NOT EXISTS idx_eval_respuestas_asignacion_id
  ON public.evaluaciones_respuestas (asignacion_id);
CREATE INDEX IF NOT EXISTS idx_eval_respuestas_pregunta_id
  ON public.evaluaciones_respuestas (pregunta_id);
CREATE INDEX IF NOT EXISTS idx_eval_respuestas_alternativa_id
  ON public.evaluaciones_respuestas (alternativa_id);

DROP TRIGGER IF EXISTS trg_evaluaciones_respuestas_updated_at ON public.evaluaciones_respuestas;
CREATE TRIGGER trg_evaluaciones_respuestas_updated_at
  BEFORE UPDATE ON public.evaluaciones_respuestas
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 5. Auditoría de importaciones Excel, Nine Box y PDI 70/20/10
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.evaluaciones_import_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id uuid REFERENCES public.usuarios_sistema(id) ON DELETE SET NULL,
  archivo_nombre text NOT NULL,
  insertadas integer NOT NULL DEFAULT 0 CHECK (insertadas >= 0),
  actualizadas integer NOT NULL DEFAULT 0 CHECK (actualizadas >= 0),
  huerfanas_omitidas integer NOT NULL DEFAULT 0 CHECK (huerfanas_omitidas >= 0),
  inactivas_omitidas integer NOT NULL DEFAULT 0 CHECK (inactivas_omitidas >= 0),
  advertencias jsonb NOT NULL DEFAULT '[]'::jsonb,
  resumen jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_eval_import_logs_created_at
  ON public.evaluaciones_import_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_eval_import_logs_usuario_id
  ON public.evaluaciones_import_logs (usuario_id);

ALTER TABLE public.resultados_talento
  ADD COLUMN IF NOT EXISTS riesgo_barreras_pct numeric(5, 2),
  ADD COLUMN IF NOT EXISTS cuadrante_auto text,
  ADD COLUMN IF NOT EXISTS readiness_auto text,
  ADD COLUMN IF NOT EXISTS brecha_auto text,
  ADD COLUMN IF NOT EXISTS detalle_consolidacion jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.resultados_talento
  DROP CONSTRAINT IF EXISTS chk_resultados_riesgo_barreras_pct;
ALTER TABLE public.resultados_talento
  ADD CONSTRAINT chk_resultados_riesgo_barreras_pct
  CHECK (
    riesgo_barreras_pct IS NULL
    OR (riesgo_barreras_pct >= 0 AND riesgo_barreras_pct <= 100)
  );

CREATE TABLE IF NOT EXISTS public.resultados_talento_auditoria (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  resultado_id uuid NOT NULL REFERENCES public.resultados_talento(id) ON DELETE CASCADE,
  usuario_id uuid REFERENCES public.usuarios_sistema(id) ON DELETE SET NULL,
  cambios jsonb NOT NULL DEFAULT '{}'::jsonb,
  justificacion text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_resultados_auditoria_resultado_id
  ON public.resultados_talento_auditoria (resultado_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_resultados_auditoria_usuario_id
  ON public.resultados_talento_auditoria (usuario_id);

ALTER TABLE public.planes_desarrollo
  ADD COLUMN IF NOT EXISTS postulacion_id uuid REFERENCES public.postulaciones(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS resultado_talento_id uuid REFERENCES public.resultados_talento(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS brecha_objetivo text,
  ADD COLUMN IF NOT EXISTS acciones_70 jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS acciones_20 jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS acciones_10 jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS reevaluacion_fecha date,
  ADD COLUMN IF NOT EXISTS decision_final text,
  ADD COLUMN IF NOT EXISTS observaciones text;

ALTER TABLE public.planes_desarrollo
  DROP CONSTRAINT IF EXISTS chk_planes_decision_final;
ALTER TABLE public.planes_desarrollo
  ADD CONSTRAINT chk_planes_decision_final
  CHECK (
    decision_final IS NULL
    OR decision_final IN ('en_proceso', 'promovido', 'banco_sucesion', 'no_promovido', 'cerrado')
  );

CREATE INDEX IF NOT EXISTS idx_planes_desarrollo_postulacion_id
  ON public.planes_desarrollo (postulacion_id);
CREATE INDEX IF NOT EXISTS idx_planes_desarrollo_resultado_id
  ON public.planes_desarrollo (resultado_talento_id);

CREATE TABLE IF NOT EXISTS public.pdi_seguimientos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id uuid NOT NULL REFERENCES public.planes_desarrollo(id) ON DELETE CASCADE,
  fecha date NOT NULL DEFAULT CURRENT_DATE,
  responsable_id uuid REFERENCES public.usuarios_sistema(id) ON DELETE SET NULL,
  avance_pct numeric(5, 2) NOT NULL DEFAULT 0 CHECK (avance_pct >= 0 AND avance_pct <= 100),
  notas text NOT NULL,
  estado_alerta text NOT NULL DEFAULT 'en_ruta' CHECK (estado_alerta IN ('en_ruta', 'en_riesgo', 'atrasado', 'cerrado')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pdi_seguimientos_plan_id
  ON public.pdi_seguimientos (plan_id, fecha DESC);
CREATE INDEX IF NOT EXISTS idx_pdi_seguimientos_responsable_id
  ON public.pdi_seguimientos (responsable_id);

DROP TRIGGER IF EXISTS trg_pdi_seguimientos_updated_at ON public.pdi_seguimientos;
CREATE TRIGGER trg_pdi_seguimientos_updated_at
  BEFORE UPDATE ON public.pdi_seguimientos
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 6. Semillas de parámetros configurables en public.configuracion_modelo
-- -----------------------------------------------------------------------------
INSERT INTO public.configuracion_modelo (clave, valor, descripcion)
VALUES
  (
    'reglas_calificacion',
    '{
      "formula": "normalizado",
      "incluir_control_eva001": false,
      "orden_rubrica": "puntaje_asc",
      "semaforo_normal": { "verde_min": 80, "ambar_min": 60 },
      "semaforo_riesgo_eva002": { "verde_max": 35, "ambar_max": 60 },
      "alerta_critica_por_instrumento": {
        "EVA-003": 0,
        "EVA-004": 0,
        "EVA-006": 1,
        "EVA-007": 0
      }
    }'::jsonb,
    'Fórmula porcentual (bruto/normalizado), inclusión de ítems ES_CONTROL, orden de rúbrica, semáforos y umbrales de alerta crítica por instrumento'
  ),
  (
    'plazos_y_alertas',
    '{
      "dias_respuesta_default": 7,
      "alerta_solicitud_horas": 48,
      "alerta_vencimiento_dias": 2
    }'::jsonb,
    'Plazos base en días para responder evaluaciones y umbrales de alerta operativa'
  ),
  (
    'motivos_descarte',
    '{
      "items": [
        { "codigo": "antiguedad", "etiqueta": "Antigüedad insuficiente" },
        { "codigo": "puesto", "etiqueta": "Puesto origen no elegible" },
        { "codigo": "memorandum_grave", "etiqueta": "Memorándum grave vigente" },
        { "codigo": "memorandum_leve_6m", "etiqueta": "Memorándum leve en últimos 6 meses" },
        { "codigo": "edad", "etiqueta": "Fuera de rango de edad" },
        { "codigo": "formacion", "etiqueta": "Formación / requisitos filtro" },
        { "codigo": "otro", "etiqueta": "Otro motivo" }
      ]
    }'::jsonb,
    'Catálogo parametrizable de motivos estandarizados de descarte en D&A'
  ),
  (
    'estados_convocatoria',
    '{
      "items": [
        { "codigo": "borrador", "etiqueta": "Borrador" },
        { "codigo": "abierta", "etiqueta": "Abierta" },
        { "codigo": "cerrada", "etiqueta": "Cerrada" }
      ]
    }'::jsonb,
    'Estados permitidos para oportunidades internas'
  )
ON CONFLICT (clave) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 7. Grants y políticas RLS (siguiendo checklist de seguridad Supabase)
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'evaluaciones_preguntas',
    'evaluaciones_alternativas',
    'evaluaciones_puesto_config',
    'evaluaciones_respuestas',
    'evaluaciones_import_logs',
    'resultados_talento_auditoria',
    'pdi_seguimientos'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', tbl);
    EXECUTE format('GRANT ALL PRIVILEGES ON public.%I TO service_role', tbl);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon', tbl);
  END LOOP;
END $$;

-- Permitir lectura acotada del interruptor portal_colaborador_recepcion a usuarios autenticados
DROP POLICY IF EXISTS "configuracion_portal_recepcion_select" ON public.configuracion_modelo;
CREATE POLICY "configuracion_portal_recepcion_select"
  ON public.configuracion_modelo FOR SELECT
  TO authenticated
  USING (clave = 'portal_colaborador_recepcion');

-- Actualizar RLS de evaluaciones_asignaciones para no limitar evaluador únicamente a EVA-003
DROP POLICY IF EXISTS "asignaciones_select_by_role" ON public.evaluaciones_asignaciones;
CREATE POLICY "asignaciones_select_by_role"
  ON public.evaluaciones_asignaciones FOR SELECT
  TO authenticated
  USING (
    (SELECT private.current_user_role()) IN ('admin', 'desarrollador')
    OR (
      (SELECT private.current_user_role()) = 'evaluador'
      AND (
        COALESCE(
          responsable_rol,
          (SELECT i.responsable_rol FROM public.evaluaciones_instrumentos i WHERE i.id = instrumento_id)
        ) = 'evaluador'
      )
      AND (
        evaluador_id = (SELECT private.current_usuario_id())
        OR EXISTS (
          SELECT 1
          FROM public.postulaciones p
          WHERE p.id = postulacion_id
            AND (
              p.encargado_asignado_id = (SELECT private.current_usuario_id())
              OR (
                (SELECT private.current_user_agencia()) IS NOT NULL
                AND p.agencia_snapshot = (SELECT private.current_user_agencia())
              )
            )
        )
      )
    )
    OR (
      (SELECT private.current_user_role()) = 'postulante'
      AND colaborador_id = (SELECT private.current_colaborador_id())
    )
  );

DROP POLICY IF EXISTS "asignaciones_update_by_role" ON public.evaluaciones_asignaciones;
CREATE POLICY "asignaciones_update_by_role"
  ON public.evaluaciones_asignaciones FOR UPDATE
  TO authenticated
  USING (
    (SELECT private.current_user_role()) IN ('admin', 'desarrollador')
    OR (
      (SELECT private.current_user_role()) = 'evaluador'
      AND estado = 'pendiente'
      AND (
        COALESCE(
          responsable_rol,
          (SELECT i.responsable_rol FROM public.evaluaciones_instrumentos i WHERE i.id = instrumento_id)
        ) = 'evaluador'
      )
      AND (
        evaluador_id = (SELECT private.current_usuario_id())
        OR EXISTS (
          SELECT 1
          FROM public.postulaciones p
          WHERE p.id = postulacion_id
            AND (
              p.encargado_asignado_id = (SELECT private.current_usuario_id())
              OR (
                (SELECT private.current_user_agencia()) IS NOT NULL
                AND p.agencia_snapshot = (SELECT private.current_user_agencia())
              )
            )
        )
      )
    )
    OR (
      (SELECT private.current_user_role()) = 'postulante'
      AND estado = 'pendiente'
      AND colaborador_id = (SELECT private.current_colaborador_id())
      AND (
        COALESCE(
          responsable_rol,
          (SELECT i.responsable_rol FROM public.evaluaciones_instrumentos i WHERE i.id = instrumento_id)
        ) = 'postulante'
      )
    )
  )
  WITH CHECK (
    (SELECT private.current_user_role()) IN ('admin', 'desarrollador')
    OR (
      (SELECT private.current_user_role()) = 'evaluador'
      AND estado IN ('pendiente', 'completada')
      AND (
        COALESCE(
          responsable_rol,
          (SELECT i.responsable_rol FROM public.evaluaciones_instrumentos i WHERE i.id = instrumento_id)
        ) = 'evaluador'
      )
      AND (
        evaluador_id = (SELECT private.current_usuario_id())
        OR EXISTS (
          SELECT 1
          FROM public.postulaciones p
          WHERE p.id = postulacion_id
            AND (
              p.encargado_asignado_id = (SELECT private.current_usuario_id())
              OR (
                (SELECT private.current_user_agencia()) IS NOT NULL
                AND p.agencia_snapshot = (SELECT private.current_user_agencia())
              )
            )
        )
      )
    )
    OR (
      (SELECT private.current_user_role()) = 'postulante'
      AND estado IN ('pendiente', 'completada')
      AND colaborador_id = (SELECT private.current_colaborador_id())
      AND (
        COALESCE(
          responsable_rol,
          (SELECT i.responsable_rol FROM public.evaluaciones_instrumentos i WHERE i.id = instrumento_id)
        ) = 'postulante'
      )
    )
  );

-- evaluaciones_preguntas
CREATE POLICY "preguntas_select_by_role"
  ON public.evaluaciones_preguntas FOR SELECT
  TO authenticated
  USING (
    (SELECT private.current_user_role()) IN ('admin', 'desarrollador')
    OR (
      estado = 'ACTIVA'
      AND (SELECT private.current_user_role()) = 'evaluador'
      AND (
        EXISTS (
          SELECT 1 FROM public.evaluaciones_instrumentos i
          WHERE i.id = instrumento_id AND i.responsable_rol = 'evaluador'
        )
        OR EXISTS (
          SELECT 1 FROM public.evaluaciones_puesto_config epc
          WHERE epc.instrumento_id = evaluaciones_preguntas.instrumento_id
            AND epc.activa = true
            AND epc.responsable_rol = 'evaluador'
        )
        OR EXISTS (
          SELECT 1 FROM public.evaluaciones_asignaciones ea
          WHERE ea.instrumento_id = evaluaciones_preguntas.instrumento_id
            AND ea.responsable_rol = 'evaluador'
        )
      )
    )
    OR (
      estado = 'ACTIVA'
      AND (SELECT private.current_user_role()) = 'postulante'
      AND (
        EXISTS (
          SELECT 1 FROM public.evaluaciones_instrumentos i
          WHERE i.id = instrumento_id AND i.responsable_rol = 'postulante'
        )
        OR EXISTS (
          SELECT 1 FROM public.evaluaciones_asignaciones ea
          WHERE ea.instrumento_id = evaluaciones_preguntas.instrumento_id
            AND ea.colaborador_id = (SELECT private.current_colaborador_id())
            AND ea.responsable_rol = 'postulante'
        )
      )
    )
  );

CREATE POLICY "preguntas_staff_insert"
  ON public.evaluaciones_preguntas FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.current_user_role()) IN ('admin', 'desarrollador'));

CREATE POLICY "preguntas_staff_update"
  ON public.evaluaciones_preguntas FOR UPDATE
  TO authenticated
  USING ((SELECT private.current_user_role()) IN ('admin', 'desarrollador'))
  WITH CHECK ((SELECT private.current_user_role()) IN ('admin', 'desarrollador'));

CREATE POLICY "preguntas_admin_delete"
  ON public.evaluaciones_preguntas FOR DELETE
  TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin');

-- evaluaciones_alternativas
CREATE POLICY "alternativas_select_by_role"
  ON public.evaluaciones_alternativas FOR SELECT
  TO authenticated
  USING (
    (SELECT private.current_user_role()) IN ('admin', 'desarrollador')
    OR (
      estado = 'ACTIVA'
      AND EXISTS (
        SELECT 1 FROM public.evaluaciones_preguntas p
        WHERE p.id = evaluaciones_alternativas.pregunta_id
          AND p.estado = 'ACTIVA'
      )
    )
  );

CREATE POLICY "alternativas_staff_insert"
  ON public.evaluaciones_alternativas FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.current_user_role()) IN ('admin', 'desarrollador'));

CREATE POLICY "alternativas_staff_update"
  ON public.evaluaciones_alternativas FOR UPDATE
  TO authenticated
  USING ((SELECT private.current_user_role()) IN ('admin', 'desarrollador'))
  WITH CHECK ((SELECT private.current_user_role()) IN ('admin', 'desarrollador'));

CREATE POLICY "alternativas_admin_delete"
  ON public.evaluaciones_alternativas FOR DELETE
  TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin');

-- evaluaciones_puesto_config
CREATE POLICY "puesto_config_select_by_role"
  ON public.evaluaciones_puesto_config FOR SELECT
  TO authenticated
  USING ((SELECT private.current_user_role()) IN ('admin', 'desarrollador', 'evaluador'));

CREATE POLICY "puesto_config_staff_insert"
  ON public.evaluaciones_puesto_config FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.current_user_role()) IN ('admin', 'desarrollador'));

CREATE POLICY "puesto_config_staff_update"
  ON public.evaluaciones_puesto_config FOR UPDATE
  TO authenticated
  USING ((SELECT private.current_user_role()) IN ('admin', 'desarrollador'))
  WITH CHECK ((SELECT private.current_user_role()) IN ('admin', 'desarrollador'));

CREATE POLICY "puesto_config_admin_delete"
  ON public.evaluaciones_puesto_config FOR DELETE
  TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin');

-- evaluaciones_respuestas
CREATE POLICY "respuestas_select_by_role"
  ON public.evaluaciones_respuestas FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.evaluaciones_asignaciones ea
      WHERE ea.id = evaluaciones_respuestas.asignacion_id
    )
  );

CREATE POLICY "respuestas_insert_by_role"
  ON public.evaluaciones_respuestas FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT private.current_user_role()) IN ('admin', 'desarrollador')
    OR EXISTS (
      SELECT 1 FROM public.evaluaciones_asignaciones ea
      WHERE ea.id = evaluaciones_respuestas.asignacion_id
        AND ea.estado = 'pendiente'
    )
  );

CREATE POLICY "respuestas_update_by_role"
  ON public.evaluaciones_respuestas FOR UPDATE
  TO authenticated
  USING (
    (SELECT private.current_user_role()) IN ('admin', 'desarrollador')
    OR EXISTS (
      SELECT 1 FROM public.evaluaciones_asignaciones ea
      WHERE ea.id = evaluaciones_respuestas.asignacion_id
        AND ea.estado = 'pendiente'
    )
  )
  WITH CHECK (
    (SELECT private.current_user_role()) IN ('admin', 'desarrollador')
    OR EXISTS (
      SELECT 1 FROM public.evaluaciones_asignaciones ea
      WHERE ea.id = evaluaciones_respuestas.asignacion_id
        AND ea.estado = 'pendiente'
    )
  );

CREATE POLICY "respuestas_admin_delete"
  ON public.evaluaciones_respuestas FOR DELETE
  TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin');

-- evaluaciones_import_logs
CREATE POLICY "import_logs_select_staff"
  ON public.evaluaciones_import_logs FOR SELECT
  TO authenticated
  USING ((SELECT private.current_user_role()) IN ('admin', 'desarrollador'));

CREATE POLICY "import_logs_staff_insert"
  ON public.evaluaciones_import_logs FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.current_user_role()) IN ('admin', 'desarrollador'));

CREATE POLICY "import_logs_admin_delete"
  ON public.evaluaciones_import_logs FOR DELETE
  TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin');

-- resultados_talento_auditoria
CREATE POLICY "resultados_auditoria_select_staff"
  ON public.resultados_talento_auditoria FOR SELECT
  TO authenticated
  USING ((SELECT private.current_user_role()) IN ('admin', 'desarrollador'));

CREATE POLICY "resultados_auditoria_admin_insert"
  ON public.resultados_talento_auditoria FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.current_user_role()) = 'admin');

CREATE POLICY "resultados_auditoria_admin_delete"
  ON public.resultados_talento_auditoria FOR DELETE
  TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin');

-- pdi_seguimientos
CREATE POLICY "pdi_seg_select_by_role"
  ON public.pdi_seguimientos FOR SELECT
  TO authenticated
  USING (
    (SELECT private.current_user_role()) IN ('admin', 'desarrollador')
    OR EXISTS (
      SELECT 1 FROM public.planes_desarrollo pd
      WHERE pd.id = pdi_seguimientos.plan_id
        AND pd.colaborador_id = (SELECT private.current_colaborador_id())
    )
  );

CREATE POLICY "pdi_seg_staff_insert"
  ON public.pdi_seguimientos FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.current_user_role()) IN ('admin', 'desarrollador'));

CREATE POLICY "pdi_seg_staff_update"
  ON public.pdi_seguimientos FOR UPDATE
  TO authenticated
  USING ((SELECT private.current_user_role()) IN ('admin', 'desarrollador'))
  WITH CHECK ((SELECT private.current_user_role()) IN ('admin', 'desarrollador'));

CREATE POLICY "pdi_seg_admin_delete"
  ON public.pdi_seguimientos FOR DELETE
  TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin');
