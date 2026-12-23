-- =============================================================================
-- EVOLU: Extensión aditiva del módulo Postulaciones (4 pestañas operativas)
-- Archivo: supabase/migrations/postulaciones_extend.sql
-- =============================================================================

-- 1. Columnas operativas de expediente y seguimiento en public.postulaciones
ALTER TABLE public.postulaciones
  ADD COLUMN IF NOT EXISTS codigo_expediente text,
  ADD COLUMN IF NOT EXISTS etapa_actual text NOT NULL DEFAULT 'solicitud',
  ADD COLUMN IF NOT EXISTS estado_expediente text,
  ADD COLUMN IF NOT EXISTS es_historico_sin_convocatoria boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS avance_pct numeric(5, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS prioridad text,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

-- Permitir históricos sin convocatoria únicamente cuando es_historico_sin_convocatoria = true
ALTER TABLE public.postulaciones
  ALTER COLUMN oportunidad_id DROP NOT NULL;

ALTER TABLE public.postulaciones
  DROP CONSTRAINT IF EXISTS chk_postulaciones_oportunidad_o_historico;
ALTER TABLE public.postulaciones
  ADD CONSTRAINT chk_postulaciones_oportunidad_o_historico
  CHECK (es_historico_sin_convocatoria = true OR oportunidad_id IS NOT NULL);

-- Unicidad y constraints CHECK requeridos
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.postulaciones'::regclass
      AND conname = 'uq_postulaciones_codigo_expediente'
  ) THEN
    ALTER TABLE public.postulaciones
      ADD CONSTRAINT uq_postulaciones_codigo_expediente UNIQUE (codigo_expediente);
  END IF;
END $$;

ALTER TABLE public.postulaciones
  DROP CONSTRAINT IF EXISTS chk_postulaciones_codigo_expediente_fmt;
ALTER TABLE public.postulaciones
  ADD CONSTRAINT chk_postulaciones_codigo_expediente_fmt
  CHECK (codigo_expediente IS NULL OR codigo_expediente ~ '^POS-[A-Z0-9]{8}$');

ALTER TABLE public.postulaciones
  DROP CONSTRAINT IF EXISTS chk_postulaciones_etapa_actual;
ALTER TABLE public.postulaciones
  ADD CONSTRAINT chk_postulaciones_etapa_actual
  CHECK (
    etapa_actual IN (
      'solicitud',
      'evaluaciones',
      'validacion_talento',
      'desarrollo',
      'aprobada',
      'promovida',
      'anulada'
    )
  );

ALTER TABLE public.postulaciones
  DROP CONSTRAINT IF EXISTS chk_postulaciones_estado_expediente;
ALTER TABLE public.postulaciones
  ADD CONSTRAINT chk_postulaciones_estado_expediente
  CHECK (
    estado_expediente IS NULL
    OR estado_expediente IN (
      'activa',
      'en_desarrollo',
      'aprobada',
      'promovida',
      'anulada'
    )
  );

ALTER TABLE public.postulaciones
  DROP CONSTRAINT IF EXISTS chk_postulaciones_avance_pct;
ALTER TABLE public.postulaciones
  ADD CONSTRAINT chk_postulaciones_avance_pct
  CHECK (avance_pct >= 0 AND avance_pct <= 100);

CREATE INDEX IF NOT EXISTS idx_postulaciones_etapa_actual
  ON public.postulaciones (etapa_actual);

CREATE INDEX IF NOT EXISTS idx_postulaciones_estado_expediente
  ON public.postulaciones (estado_expediente);

CREATE INDEX IF NOT EXISTS idx_postulaciones_historico
  ON public.postulaciones (es_historico_sin_convocatoria);

-- 2. Seed de control de recepción del Portal Colaborador en configuracion_modelo
INSERT INTO public.configuracion_modelo (clave, valor, descripcion)
VALUES (
  'portal_colaborador_recepcion',
  '{"habilitado": false}'::jsonb,
  'Habilita o pausa la recepción de nuevas solicitudes desde el Portal Colaborador'
)
ON CONFLICT (clave) DO NOTHING;

-- 3. Política unificada para permitir que admin edite toda la configuración
--    y desarrollador pueda alternar únicamente portal_colaborador_recepcion
DROP POLICY IF EXISTS "configuracion_admin_update" ON public.configuracion_modelo;
DROP POLICY IF EXISTS "configuracion_update_by_role" ON public.configuracion_modelo;

CREATE POLICY "configuracion_update_by_role"
  ON public.configuracion_modelo FOR UPDATE
  TO authenticated
  USING (
    (SELECT private.current_user_role()) = 'admin'
    OR (
      (SELECT private.current_user_role()) = 'desarrollador'
      AND clave = 'portal_colaborador_recepcion'
    )
  )
  WITH CHECK (
    (SELECT private.current_user_role()) = 'admin'
    OR (
      (SELECT private.current_user_role()) = 'desarrollador'
      AND clave = 'portal_colaborador_recepcion'
    )
  );
