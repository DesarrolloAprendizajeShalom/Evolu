-- =============================================================================
-- EVOLU — Plataforma Interna de Gestión del Talento, People Analytics y
-- Movilidad Interna (Shalom Empresarial)
-- Esquema inicial para Supabase (PostgreSQL 15+)
-- =============================================================================

-- Esquema privado no expuesto por la Data API para funciones auxiliares de RLS
CREATE SCHEMA IF NOT EXISTS private;

-- =============================================================================
-- 1. FUNCIÓN GENÉRICA PARA ACTUALIZAR updated_at
-- =============================================================================
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- =============================================================================
-- 2. TABLAS PRINCIPALES
-- =============================================================================

-- 2.1 Usuarios del sistema y control de accesos
CREATE TABLE IF NOT EXISTS public.usuarios_sistema (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id uuid UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
  dni text UNIQUE CHECK (dni IS NULL OR dni ~ '^[0-9]{8}$'),
  email text NOT NULL UNIQUE,
  nombre_completo text NOT NULL,
  rol text NOT NULL CHECK (rol IN ('admin', 'evaluador', 'colaborador')),
  activo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_usuarios_sistema_rol ON public.usuarios_sistema (rol);
CREATE INDEX IF NOT EXISTS idx_usuarios_sistema_activo ON public.usuarios_sistema (activo);

CREATE TRIGGER trg_usuarios_sistema_updated_at
  BEFORE UPDATE ON public.usuarios_sistema
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2.2 Padrón RR. HH. de colaboradores
CREATE TABLE IF NOT EXISTS public.padron_colaboradores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id uuid REFERENCES public.usuarios_sistema(id) ON DELETE SET NULL,
  dni text NOT NULL UNIQUE,
  nombres_apellidos text NOT NULL,
  agencia_sede text NOT NULL,
  puesto_actual text NOT NULL,
  area text NOT NULL,
  estado text NOT NULL DEFAULT 'activo' CHECK (estado IN ('activo', 'inactivo', 'cesado')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_padron_colaboradores_usuario_id ON public.padron_colaboradores (usuario_id);
CREATE INDEX IF NOT EXISTS idx_padron_colaboradores_estado ON public.padron_colaboradores (estado);
CREATE INDEX IF NOT EXISTS idx_padron_colaboradores_area ON public.padron_colaboradores (area);
CREATE INDEX IF NOT EXISTS idx_padron_colaboradores_puesto_actual ON public.padron_colaboradores (puesto_actual);

CREATE TRIGGER trg_padron_colaboradores_updated_at
  BEFORE UPDATE ON public.padron_colaboradores
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2.3 Rutas de carrera (movilidad permitida origen -> destino)
CREATE TABLE IF NOT EXISTS public.rutas_carrera (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  puesto_origen text NOT NULL,
  puesto_destino text NOT NULL,
  activa boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_rutas_carrera_origen_destino UNIQUE (puesto_origen, puesto_destino)
);

CREATE INDEX IF NOT EXISTS idx_rutas_carrera_activa ON public.rutas_carrera (activa);
CREATE INDEX IF NOT EXISTS idx_rutas_carrera_destino ON public.rutas_carrera (puesto_destino);

CREATE TRIGGER trg_rutas_carrera_updated_at
  BEFORE UPDATE ON public.rutas_carrera
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2.4 Oportunidades internas / convocatorias
CREATE TABLE IF NOT EXISTS public.oportunidades_internas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo_vacante text NOT NULL UNIQUE CHECK (codigo_vacante LIKE 'VAC-%'),
  titulo text NOT NULL,
  puesto_objetivo text NOT NULL,
  area_sede text NOT NULL,
  fecha_inicio date NOT NULL,
  fecha_fin date NOT NULL,
  cupos integer NOT NULL DEFAULT 1 CHECK (cupos > 0),
  estado text NOT NULL DEFAULT 'abierta' CHECK (estado IN ('abierta', 'cerrada')),
  ruta_id uuid REFERENCES public.rutas_carrera(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_oportunidades_fechas CHECK (fecha_fin >= fecha_inicio)
);

CREATE INDEX IF NOT EXISTS idx_oportunidades_internas_estado ON public.oportunidades_internas (estado);
CREATE INDEX IF NOT EXISTS idx_oportunidades_internas_ruta_id ON public.oportunidades_internas (ruta_id);
CREATE INDEX IF NOT EXISTS idx_oportunidades_internas_fecha_fin ON public.oportunidades_internas (fecha_fin);

CREATE TRIGGER trg_oportunidades_internas_updated_at
  BEFORE UPDATE ON public.oportunidades_internas
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2.5 Postulaciones internas (Solicitudes D&A)
CREATE TABLE IF NOT EXISTS public.postulaciones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo_solicitud text NOT NULL UNIQUE CHECK (codigo_solicitud LIKE 'SOL-%'),
  oportunidad_id uuid NOT NULL REFERENCES public.oportunidades_internas(id) ON DELETE RESTRICT,
  colaborador_id uuid NOT NULL REFERENCES public.padron_colaboradores(id) ON DELETE RESTRICT,
  estado text NOT NULL DEFAULT 'pendiente_validacion'
    CHECK (estado IN ('pendiente_validacion', 'aprobada', 'rechazada')),
  motivo_descarte text,
  observacion_da text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_postulaciones_oportunidad_colaborador UNIQUE (oportunidad_id, colaborador_id)
);

CREATE INDEX IF NOT EXISTS idx_postulaciones_oportunidad_id ON public.postulaciones (oportunidad_id);
CREATE INDEX IF NOT EXISTS idx_postulaciones_colaborador_id ON public.postulaciones (colaborador_id);
CREATE INDEX IF NOT EXISTS idx_postulaciones_estado ON public.postulaciones (estado);
CREATE INDEX IF NOT EXISTS idx_postulaciones_created_at ON public.postulaciones (created_at DESC);

CREATE TRIGGER trg_postulaciones_updated_at
  BEFORE UPDATE ON public.postulaciones
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2.6 Catálogo de instrumentos de evaluación (EVA-001 a EVA-006)
CREATE TABLE IF NOT EXISTS public.evaluaciones_instrumentos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo text NOT NULL UNIQUE CHECK (codigo ~ '^EVA-[0-9]{3}$'),
  nombre text NOT NULL,
  tipo text NOT NULL CHECK (
    tipo IN (
      'potencial',
      'barreras',
      'comportamientos',
      'competencias',
      'conocimiento',
      'desempeno'
    )
  ),
  finalidad text NOT NULL CHECK (finalidad IN ('actual', 'destino')),
  activo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_evaluaciones_instrumentos_tipo ON public.evaluaciones_instrumentos (tipo);
CREATE INDEX IF NOT EXISTS idx_evaluaciones_instrumentos_activo ON public.evaluaciones_instrumentos (activo);

CREATE TRIGGER trg_evaluaciones_instrumentos_updated_at
  BEFORE UPDATE ON public.evaluaciones_instrumentos
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2.7 Asignaciones de evaluaciones por postulación / colaborador
CREATE TABLE IF NOT EXISTS public.evaluaciones_asignaciones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  postulacion_id uuid REFERENCES public.postulaciones(id) ON DELETE CASCADE,
  colaborador_id uuid NOT NULL REFERENCES public.padron_colaboradores(id) ON DELETE CASCADE,
  instrumento_id uuid NOT NULL REFERENCES public.evaluaciones_instrumentos(id) ON DELETE RESTRICT,
  estado text NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'completada', 'vencida')),
  puntaje_porcentaje numeric(5, 2) CHECK (puntaje_porcentaje >= 0 AND puntaje_porcentaje <= 100),
  fecha_limite timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_evaluaciones_asignaciones_postulacion_id ON public.evaluaciones_asignaciones (postulacion_id);
CREATE INDEX IF NOT EXISTS idx_evaluaciones_asignaciones_colaborador_id ON public.evaluaciones_asignaciones (colaborador_id);
CREATE INDEX IF NOT EXISTS idx_evaluaciones_asignaciones_instrumento_id ON public.evaluaciones_asignaciones (instrumento_id);
CREATE INDEX IF NOT EXISTS idx_evaluaciones_asignaciones_estado ON public.evaluaciones_asignaciones (estado);
CREATE INDEX IF NOT EXISTS idx_evaluaciones_asignaciones_fecha_limite ON public.evaluaciones_asignaciones (fecha_limite);

CREATE TRIGGER trg_evaluaciones_asignaciones_updated_at
  BEFORE UPDATE ON public.evaluaciones_asignaciones
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2.8 Resultados consolidados de talento (Nine Box, Readiness y Brecha)
CREATE TABLE IF NOT EXISTS public.resultados_talento (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  colaborador_id uuid NOT NULL REFERENCES public.padron_colaboradores(id) ON DELETE CASCADE,
  puesto_objetivo text NOT NULL,
  potencial_pct numeric(5, 2) CHECK (potencial_pct >= 0 AND potencial_pct <= 100),
  desempeno_pct numeric(5, 2) CHECK (desempeno_pct >= 0 AND desempeno_pct <= 100),
  cuadrante_nine_box text,
  readiness text CHECK (readiness IN ('ready_now', 'ready_soon', 'ready_later', 'not_ready')),
  brecha text CHECK (brecha IN ('sin_brecha', 'moderada', 'critica')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_resultados_talento_colaborador_id ON public.resultados_talento (colaborador_id);
CREATE INDEX IF NOT EXISTS idx_resultados_talento_readiness ON public.resultados_talento (readiness);
CREATE INDEX IF NOT EXISTS idx_resultados_talento_brecha ON public.resultados_talento (brecha);
CREATE INDEX IF NOT EXISTS idx_resultados_talento_cuadrante ON public.resultados_talento (cuadrante_nine_box);

CREATE TRIGGER trg_resultados_talento_updated_at
  BEFORE UPDATE ON public.resultados_talento
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2.9 Planes de Desarrollo Individual (PDI 70/20/10)
CREATE TABLE IF NOT EXISTS public.planes_desarrollo (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  colaborador_id uuid NOT NULL REFERENCES public.padron_colaboradores(id) ON DELETE CASCADE,
  estado text NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'activo', 'en_riesgo', 'cerrado')),
  avance_pct numeric(5, 2) NOT NULL DEFAULT 0 CHECK (avance_pct >= 0 AND avance_pct <= 100),
  fecha_inicio date,
  fecha_fin date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_planes_desarrollo_fechas CHECK (fecha_fin IS NULL OR fecha_inicio IS NULL OR fecha_fin >= fecha_inicio)
);

CREATE INDEX IF NOT EXISTS idx_planes_desarrollo_colaborador_id ON public.planes_desarrollo (colaborador_id);
CREATE INDEX IF NOT EXISTS idx_planes_desarrollo_estado ON public.planes_desarrollo (estado);

CREATE TRIGGER trg_planes_desarrollo_updated_at
  BEFORE UPDATE ON public.planes_desarrollo
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- =============================================================================
-- 3. FUNCIONES AUXILIARES DE AUTORIZACIÓN (EN ESQUEMA PRIVADO)
-- =============================================================================

CREATE OR REPLACE FUNCTION private.current_user_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT u.rol
  FROM public.usuarios_sistema u
  WHERE u.auth_user_id = (SELECT auth.uid())
    AND u.activo = true
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION private.current_colaborador_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT p.id
  FROM public.padron_colaboradores p
  INNER JOIN public.usuarios_sistema u ON u.id = p.usuario_id
  WHERE u.auth_user_id = (SELECT auth.uid())
    AND u.activo = true
    AND p.estado = 'activo'
  LIMIT 1;
$$;

REVOKE ALL ON SCHEMA private FROM PUBLIC;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;
REVOKE ALL ON FUNCTION private.current_user_role() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.current_user_role() TO authenticated, service_role;
REVOKE ALL ON FUNCTION private.current_colaborador_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.current_colaborador_id() TO authenticated, service_role;

-- Permisos de acceso Data API (RLS controla el acceso fila por fila)
GRANT USAGE ON SCHEMA public TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO authenticated, service_role;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;

-- =============================================================================
-- 4. ROW LEVEL SECURITY (RLS) EN TODAS LAS TABLAS DE public
-- =============================================================================

ALTER TABLE public.usuarios_sistema ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.padron_colaboradores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rutas_carrera ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.oportunidades_internas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.postulaciones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.evaluaciones_instrumentos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.evaluaciones_asignaciones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.resultados_talento ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.planes_desarrollo ENABLE ROW LEVEL SECURITY;

-- usuarios_sistema
CREATE POLICY "usuarios_select_self_or_admin"
  ON public.usuarios_sistema FOR SELECT
  TO authenticated
  USING (
    auth_user_id = (SELECT auth.uid())
    OR (SELECT private.current_user_role()) = 'admin'
  );

CREATE POLICY "usuarios_admin_insert"
  ON public.usuarios_sistema FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.current_user_role()) = 'admin');

CREATE POLICY "usuarios_admin_update"
  ON public.usuarios_sistema FOR UPDATE
  TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin')
  WITH CHECK ((SELECT private.current_user_role()) = 'admin');

CREATE POLICY "usuarios_admin_delete"
  ON public.usuarios_sistema FOR DELETE
  TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin');

-- padron_colaboradores
CREATE POLICY "padron_select_by_role"
  ON public.padron_colaboradores FOR SELECT
  TO authenticated
  USING (
    (SELECT private.current_user_role()) IN ('admin', 'evaluador')
    OR id = (SELECT private.current_colaborador_id())
  );

CREATE POLICY "padron_admin_insert"
  ON public.padron_colaboradores FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.current_user_role()) = 'admin');

CREATE POLICY "padron_admin_update"
  ON public.padron_colaboradores FOR UPDATE
  TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin')
  WITH CHECK ((SELECT private.current_user_role()) = 'admin');

CREATE POLICY "padron_admin_delete"
  ON public.padron_colaboradores FOR DELETE
  TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin');

-- rutas_carrera
CREATE POLICY "rutas_select_authenticated"
  ON public.rutas_carrera FOR SELECT
  TO authenticated
  USING (
    activa = true
    OR (SELECT private.current_user_role()) IN ('admin', 'evaluador')
  );

CREATE POLICY "rutas_admin_insert"
  ON public.rutas_carrera FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.current_user_role()) = 'admin');

CREATE POLICY "rutas_admin_update"
  ON public.rutas_carrera FOR UPDATE
  TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin')
  WITH CHECK ((SELECT private.current_user_role()) = 'admin');

CREATE POLICY "rutas_admin_delete"
  ON public.rutas_carrera FOR DELETE
  TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin');

-- oportunidades_internas
CREATE POLICY "oportunidades_select_authenticated"
  ON public.oportunidades_internas FOR SELECT
  TO authenticated
  USING (
    estado = 'abierta'
    OR (SELECT private.current_user_role()) IN ('admin', 'evaluador')
  );

CREATE POLICY "oportunidades_admin_insert"
  ON public.oportunidades_internas FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.current_user_role()) = 'admin');

CREATE POLICY "oportunidades_admin_update"
  ON public.oportunidades_internas FOR UPDATE
  TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin')
  WITH CHECK ((SELECT private.current_user_role()) = 'admin');

CREATE POLICY "oportunidades_admin_delete"
  ON public.oportunidades_internas FOR DELETE
  TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin');

-- postulaciones
CREATE POLICY "postulaciones_select_by_role"
  ON public.postulaciones FOR SELECT
  TO authenticated
  USING (
    (SELECT private.current_user_role()) IN ('admin', 'evaluador')
    OR colaborador_id = (SELECT private.current_colaborador_id())
  );

CREATE POLICY "postulaciones_insert_self_or_admin"
  ON public.postulaciones FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT private.current_user_role()) = 'admin'
    OR (
      colaborador_id = (SELECT private.current_colaborador_id())
      AND estado = 'pendiente_validacion'
      AND motivo_descarte IS NULL
      AND observacion_da IS NULL
      AND EXISTS (
        SELECT 1
        FROM public.oportunidades_internas o
        WHERE o.id = oportunidad_id
          AND o.estado = 'abierta'
          AND (timezone('America/Lima', now()))::date BETWEEN o.fecha_inicio AND o.fecha_fin
      )
    )
  );

CREATE POLICY "postulaciones_admin_update_delete"
  ON public.postulaciones FOR UPDATE
  TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin')
  WITH CHECK ((SELECT private.current_user_role()) = 'admin');

CREATE POLICY "postulaciones_admin_delete"
  ON public.postulaciones FOR DELETE
  TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin');

-- evaluaciones_instrumentos
CREATE POLICY "instrumentos_select_authenticated"
  ON public.evaluaciones_instrumentos FOR SELECT
  TO authenticated
  USING (
    activo = true
    OR (SELECT private.current_user_role()) IN ('admin', 'evaluador')
  );

CREATE POLICY "instrumentos_admin_insert"
  ON public.evaluaciones_instrumentos FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.current_user_role()) = 'admin');

CREATE POLICY "instrumentos_admin_update"
  ON public.evaluaciones_instrumentos FOR UPDATE
  TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin')
  WITH CHECK ((SELECT private.current_user_role()) = 'admin');

CREATE POLICY "instrumentos_admin_delete"
  ON public.evaluaciones_instrumentos FOR DELETE
  TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin');

-- evaluaciones_asignaciones
CREATE POLICY "asignaciones_select_by_role"
  ON public.evaluaciones_asignaciones FOR SELECT
  TO authenticated
  USING (
    (SELECT private.current_user_role()) IN ('admin', 'evaluador')
    OR colaborador_id = (SELECT private.current_colaborador_id())
  );

CREATE POLICY "asignaciones_admin_evaluador_write"
  ON public.evaluaciones_asignaciones FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.current_user_role()) IN ('admin', 'evaluador'));

CREATE POLICY "asignaciones_admin_evaluador_update"
  ON public.evaluaciones_asignaciones FOR UPDATE
  TO authenticated
  USING ((SELECT private.current_user_role()) IN ('admin', 'evaluador'))
  WITH CHECK ((SELECT private.current_user_role()) IN ('admin', 'evaluador'));

CREATE POLICY "asignaciones_admin_delete"
  ON public.evaluaciones_asignaciones FOR DELETE
  TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin');

-- resultados_talento
CREATE POLICY "resultados_select_by_role"
  ON public.resultados_talento FOR SELECT
  TO authenticated
  USING (
    (SELECT private.current_user_role()) IN ('admin', 'evaluador')
    OR colaborador_id = (SELECT private.current_colaborador_id())
  );

CREATE POLICY "resultados_admin_evaluador_insert"
  ON public.resultados_talento FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.current_user_role()) IN ('admin', 'evaluador'));

CREATE POLICY "resultados_admin_evaluador_update"
  ON public.resultados_talento FOR UPDATE
  TO authenticated
  USING ((SELECT private.current_user_role()) IN ('admin', 'evaluador'))
  WITH CHECK ((SELECT private.current_user_role()) IN ('admin', 'evaluador'));

CREATE POLICY "resultados_admin_delete"
  ON public.resultados_talento FOR DELETE
  TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin');

-- planes_desarrollo
CREATE POLICY "planes_select_by_role"
  ON public.planes_desarrollo FOR SELECT
  TO authenticated
  USING (
    (SELECT private.current_user_role()) IN ('admin', 'evaluador')
    OR colaborador_id = (SELECT private.current_colaborador_id())
  );

CREATE POLICY "planes_admin_evaluador_insert"
  ON public.planes_desarrollo FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.current_user_role()) IN ('admin', 'evaluador'));

CREATE POLICY "planes_admin_evaluador_update"
  ON public.planes_desarrollo FOR UPDATE
  TO authenticated
  USING ((SELECT private.current_user_role()) IN ('admin', 'evaluador'))
  WITH CHECK ((SELECT private.current_user_role()) IN ('admin', 'evaluador'));

CREATE POLICY "planes_admin_delete"
  ON public.planes_desarrollo FOR DELETE
  TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin');

-- =============================================================================
-- 5. CATÁLOGO BASE DE INSTRUMENTOS (EVA-001 A EVA-006)
-- =============================================================================

INSERT INTO public.evaluaciones_instrumentos (codigo, nombre, tipo, finalidad, activo)
VALUES
  ('EVA-001', 'Evaluación de Potencial', 'potencial', 'destino', true),
  ('EVA-002', 'Identificación de Barreras', 'barreras', 'actual', true),
  ('EVA-003', 'Evaluación de Comportamientos', 'comportamientos', 'actual', true),
  ('EVA-004', 'Evaluación de Competencias', 'competencias', 'destino', true),
  ('EVA-005', 'Evaluación de Conocimiento Técnico', 'conocimiento', 'destino', true),
  ('EVA-006', 'Evaluación de Desempeño', 'desempeno', 'actual', true)
ON CONFLICT (codigo) DO NOTHING;
