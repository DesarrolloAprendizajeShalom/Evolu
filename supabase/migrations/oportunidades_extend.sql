-- =============================================================================
-- EVOLU: Extensión aditiva del módulo Oportunidades Internas
-- Archivo: supabase/migrations/oportunidades_extend.sql
-- =============================================================================

-- 1. Campos de convocatoria y Ficha pública para el colaborador
ALTER TABLE public.oportunidades_internas
  ADD COLUMN IF NOT EXISTS ubicacion_cobertura text,
  ADD COLUMN IF NOT EXISTS responsable_convocatoria text,
  ADD COLUMN IF NOT EXISTS descripcion_general text,
  ADD COLUMN IF NOT EXISTS objetivo_proposito text,
  ADD COLUMN IF NOT EXISTS funciones_principales text,
  ADD COLUMN IF NOT EXISTS perfil_experiencia text,
  ADD COLUMN IF NOT EXISTS jornada_turno text,
  ADD COLUMN IF NOT EXISTS beneficios_desarrollo text,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

-- 2. Ampliar estados permitidos a: 'borrador' | 'abierta' | 'cerrada' (default 'borrador')
ALTER TABLE public.oportunidades_internas
  DROP CONSTRAINT IF EXISTS oportunidades_internas_estado_check;

ALTER TABLE public.oportunidades_internas
  ADD CONSTRAINT oportunidades_internas_estado_check
  CHECK (estado IN ('borrador', 'abierta', 'cerrada'));

ALTER TABLE public.oportunidades_internas
  ALTER COLUMN estado SET DEFAULT 'borrador';
