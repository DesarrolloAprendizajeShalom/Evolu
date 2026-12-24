-- =============================================================================
-- EVOLU — Plataforma Interna de Gestión del Talento, People Analytics y
-- Movilidad Interna (Shalom Empresarial)
-- Esquema SQL definitivo para Supabase (PostgreSQL 15+)
-- =============================================================================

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
-- 2. TABLAS PRINCIPALES (10 TABLAS)
-- =============================================================================

-- 2.1 Usuarios del sistema y control de accesos (4 perfiles)
CREATE TABLE IF NOT EXISTS public.usuarios_sistema (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id uuid UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
  dni text UNIQUE CHECK (dni IS NULL OR dni ~ '^[0-9]{8}$'),
  email text NOT NULL UNIQUE,
  nombre_completo text NOT NULL,
  rol text NOT NULL CHECK (rol IN ('admin', 'desarrollador', 'evaluador', 'postulante')),
  agencia_sede text,
  activo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_usuarios_sistema_rol ON public.usuarios_sistema (rol);
CREATE INDEX IF NOT EXISTS idx_usuarios_sistema_activo ON public.usuarios_sistema (activo);
CREATE INDEX IF NOT EXISTS idx_usuarios_sistema_agencia_sede ON public.usuarios_sistema (agencia_sede);

CREATE TRIGGER trg_usuarios_sistema_updated_at
  BEFORE UPDATE ON public.usuarios_sistema
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2.2 Padrón RR. HH. / ERP de colaboradores
CREATE TABLE IF NOT EXISTS public.padron_colaboradores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id uuid REFERENCES public.usuarios_sistema(id) ON DELETE SET NULL,
  dni text NOT NULL UNIQUE,
  nombres_apellidos text NOT NULL,
  fecha_ingreso date,
  edad integer CHECK (edad IS NULL OR (edad >= 18 AND edad <= 85)),
  puesto_actual text NOT NULL,
  area text NOT NULL,
  agencia_sede text NOT NULL,
  encargado_id uuid REFERENCES public.usuarios_sistema(id) ON DELETE SET NULL,
  activo_erp boolean NOT NULL DEFAULT true,
  tiene_memo_grave boolean NOT NULL DEFAULT false,
  tiene_memo_leve_6m boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_padron_colaboradores_usuario_id ON public.padron_colaboradores (usuario_id);
CREATE INDEX IF NOT EXISTS idx_padron_colaboradores_activo_erp ON public.padron_colaboradores (activo_erp);
CREATE INDEX IF NOT EXISTS idx_padron_colaboradores_area ON public.padron_colaboradores (area);
CREATE INDEX IF NOT EXISTS idx_padron_colaboradores_agencia_sede ON public.padron_colaboradores (agencia_sede);
CREATE INDEX IF NOT EXISTS idx_padron_colaboradores_puesto_actual ON public.padron_colaboradores (puesto_actual);
CREATE INDEX IF NOT EXISTS idx_padron_colaboradores_encargado_id ON public.padron_colaboradores (encargado_id);

CREATE TRIGGER trg_padron_colaboradores_updated_at
  BEFORE UPDATE ON public.padron_colaboradores
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2.3 Rutas de carrera y criterios mínimos de elegibilidad
CREATE TABLE IF NOT EXISTS public.rutas_carrera (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  puesto_origen text NOT NULL,
  puesto_destino text NOT NULL,
  antiguedad_min_meses integer NOT NULL DEFAULT 12 CHECK (antiguedad_min_meses >= 0),
  edad_min integer NOT NULL DEFAULT 20 CHECK (edad_min >= 18),
  edad_max integer NOT NULL DEFAULT 40,
  activa boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_rutas_carrera_edad_rango CHECK (edad_max >= edad_min),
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
  preguntas_filtro jsonb NOT NULL DEFAULT '[]'::jsonb,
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
  agencia_snapshot text,
  encargado_asignado_id uuid REFERENCES public.usuarios_sistema(id) ON DELETE SET NULL,
  cumple_criterios_auto boolean NOT NULL DEFAULT false,
  detalle_validacion_auto jsonb NOT NULL DEFAULT '{}'::jsonb,
  respuestas_filtro jsonb NOT NULL DEFAULT '[]'::jsonb,
  estado text NOT NULL DEFAULT 'pendiente_validacion'
    CHECK (estado IN ('pendiente_validacion', 'aprobada', 'rechazada')),
  motivo_descarte text CHECK (
    motivo_descarte IS NULL
    OR motivo_descarte IN (
      'antiguedad', 'puesto', 'memorandum_grave', 'memorandum_leve_6m', 'edad', 'formacion', 'otro'
    )
  ),
  observacion_da text,
  created_at timestamptz NOT NULL DEFAULT now(),
  revisado_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_postulaciones_oportunidad_colaborador UNIQUE (oportunidad_id, colaborador_id)
);

CREATE INDEX IF NOT EXISTS idx_postulaciones_oportunidad_id ON public.postulaciones (oportunidad_id);
CREATE INDEX IF NOT EXISTS idx_postulaciones_colaborador_id ON public.postulaciones (colaborador_id);
CREATE INDEX IF NOT EXISTS idx_postulaciones_estado ON public.postulaciones (estado);
CREATE INDEX IF NOT EXISTS idx_postulaciones_created_at ON public.postulaciones (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_postulaciones_encargado_asignado_id ON public.postulaciones (encargado_asignado_id);
CREATE INDEX IF NOT EXISTS idx_postulaciones_agencia_snapshot ON public.postulaciones (agencia_snapshot);

CREATE TRIGGER trg_postulaciones_updated_at
  BEFORE UPDATE ON public.postulaciones
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2.6 Catálogo fijo de instrumentos de evaluación (EVA-001 a EVA-006)
CREATE TABLE IF NOT EXISTS public.evaluaciones_instrumentos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo text NOT NULL UNIQUE CHECK (
    codigo IN ('EVA-001', 'EVA-002', 'EVA-003', 'EVA-004', 'EVA-005', 'EVA-006')
  ),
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
  responsable_rol text NOT NULL CHECK (
    responsable_rol IN ('postulante', 'evaluador', 'desarrollador', 'sistema')
  ),
  finalidad text NOT NULL CHECK (finalidad IN ('actual', 'destino')),
  duracion_minutos integer CHECK (duracion_minutos IS NULL OR duracion_minutos > 0),
  activo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_evaluaciones_instrumentos_tipo ON public.evaluaciones_instrumentos (tipo);
CREATE INDEX IF NOT EXISTS idx_evaluaciones_instrumentos_activo ON public.evaluaciones_instrumentos (activo);

CREATE TRIGGER trg_evaluaciones_instrumentos_updated_at
  BEFORE UPDATE ON public.evaluaciones_instrumentos
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2.7 Asignaciones de evaluaciones (ventana estándar +7 días)
CREATE TABLE IF NOT EXISTS public.evaluaciones_asignaciones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  postulacion_id uuid REFERENCES public.postulaciones(id) ON DELETE CASCADE,
  colaborador_id uuid NOT NULL REFERENCES public.padron_colaboradores(id) ON DELETE CASCADE,
  instrumento_id uuid NOT NULL REFERENCES public.evaluaciones_instrumentos(id) ON DELETE RESTRICT,
  evaluador_id uuid REFERENCES public.usuarios_sistema(id) ON DELETE SET NULL,
  estado text NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'completada', 'vencida')),
  puntaje_porcentaje numeric(5, 2) CHECK (puntaje_porcentaje >= 0 AND puntaje_porcentaje <= 100),
  fecha_inicio_habilitacion timestamptz NOT NULL DEFAULT now(),
  fecha_limite timestamptz DEFAULT (now() + interval '7 days'),
  respuestas_detalle jsonb NOT NULL DEFAULT '{}'::jsonb,
  completado_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_evaluaciones_asignaciones_postulacion_id ON public.evaluaciones_asignaciones (postulacion_id);
CREATE INDEX IF NOT EXISTS idx_evaluaciones_asignaciones_colaborador_id ON public.evaluaciones_asignaciones (colaborador_id);
CREATE INDEX IF NOT EXISTS idx_evaluaciones_asignaciones_instrumento_id ON public.evaluaciones_asignaciones (instrumento_id);
CREATE INDEX IF NOT EXISTS idx_evaluaciones_asignaciones_evaluador_id ON public.evaluaciones_asignaciones (evaluador_id);
CREATE INDEX IF NOT EXISTS idx_evaluaciones_asignaciones_estado ON public.evaluaciones_asignaciones (estado);
CREATE INDEX IF NOT EXISTS idx_evaluaciones_asignaciones_fecha_limite ON public.evaluaciones_asignaciones (fecha_limite);
CREATE UNIQUE INDEX IF NOT EXISTS uq_asignaciones_postulacion_instrumento
  ON public.evaluaciones_asignaciones (postulacion_id, instrumento_id)
  WHERE postulacion_id IS NOT NULL;

CREATE TRIGGER trg_evaluaciones_asignaciones_updated_at
  BEFORE UPDATE ON public.evaluaciones_asignaciones
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2.8 Configuración parametrizable del modelo (pesos EVA, cortes Nine Box, Readiness)
CREATE TABLE IF NOT EXISTS public.configuracion_modelo (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clave text NOT NULL UNIQUE,
  valor jsonb NOT NULL,
  descripcion text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_configuracion_modelo_updated_at
  BEFORE UPDATE ON public.configuracion_modelo
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2.9 Resultados consolidados de talento (Nine Box, Readiness y Brecha)
CREATE TABLE IF NOT EXISTS public.resultados_talento (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  colaborador_id uuid NOT NULL REFERENCES public.padron_colaboradores(id) ON DELETE CASCADE,
  postulacion_id uuid REFERENCES public.postulaciones(id) ON DELETE SET NULL,
  puesto_objetivo text NOT NULL,
  potencial_pct numeric(5, 2) CHECK (potencial_pct >= 0 AND potencial_pct <= 100),
  desempeno_pct numeric(5, 2) CHECK (desempeno_pct >= 0 AND desempeno_pct <= 100),
  cuadrante_nine_box text,
  readiness text CHECK (readiness IN ('ready_now', 'ready_soon', 'ready_later', 'not_ready')),
  brecha text CHECK (brecha IN ('sin_brecha', 'moderada', 'critica')),
  ajustado_manual boolean NOT NULL DEFAULT false,
  justificacion_ajuste text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_resultados_ajuste_justificacion CHECK (
    ajustado_manual = false
    OR (justificacion_ajuste IS NOT NULL AND length(trim(justificacion_ajuste)) > 0)
  )
);

CREATE INDEX IF NOT EXISTS idx_resultados_talento_colaborador_id ON public.resultados_talento (colaborador_id);
CREATE INDEX IF NOT EXISTS idx_resultados_talento_postulacion_id ON public.resultados_talento (postulacion_id);
CREATE INDEX IF NOT EXISTS idx_resultados_talento_readiness ON public.resultados_talento (readiness);
CREATE INDEX IF NOT EXISTS idx_resultados_talento_brecha ON public.resultados_talento (brecha);
CREATE INDEX IF NOT EXISTS idx_resultados_talento_cuadrante ON public.resultados_talento (cuadrante_nine_box);

CREATE TRIGGER trg_resultados_talento_updated_at
  BEFORE UPDATE ON public.resultados_talento
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2.10 Planes de Desarrollo Individual (PDI 70/20/10)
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

CREATE OR REPLACE FUNCTION private.current_usuario_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT u.id
  FROM public.usuarios_sistema u
  WHERE u.auth_user_id = (SELECT auth.uid())
    AND u.activo = true
  LIMIT 1;
$$;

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

CREATE OR REPLACE FUNCTION private.current_user_agencia()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT u.agencia_sede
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
    AND p.activo_erp = true
  LIMIT 1;
$$;

REVOKE ALL ON SCHEMA private FROM PUBLIC;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;
REVOKE ALL ON FUNCTION private.current_usuario_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.current_usuario_id() TO authenticated, service_role;
REVOKE ALL ON FUNCTION private.current_user_role() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.current_user_role() TO authenticated, service_role;
REVOKE ALL ON FUNCTION private.current_user_agencia() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.current_user_agencia() TO authenticated, service_role;
REVOKE ALL ON FUNCTION private.current_colaborador_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.current_colaborador_id() TO authenticated, service_role;

-- Permisos de acceso Data API (RLS controla el acceso fila por fila)
GRANT USAGE ON SCHEMA public TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO authenticated, service_role;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;

-- =============================================================================
-- 4. ROW LEVEL SECURITY (RLS) PARA LOS 4 ROLES
-- =============================================================================

ALTER TABLE public.usuarios_sistema ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.padron_colaboradores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rutas_carrera ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.oportunidades_internas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.postulaciones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.evaluaciones_instrumentos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.evaluaciones_asignaciones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.configuracion_modelo ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.resultados_talento ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.planes_desarrollo ENABLE ROW LEVEL SECURITY;

-- usuarios_sistema
CREATE POLICY "usuarios_select_by_role"
  ON public.usuarios_sistema FOR SELECT
  TO authenticated
  USING (
    auth_user_id = (SELECT auth.uid())
    OR (SELECT private.current_user_role()) IN ('admin', 'desarrollador')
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
    (SELECT private.current_user_role()) IN ('admin', 'desarrollador')
    OR (
      (SELECT private.current_user_role()) = 'evaluador'
      AND (
        encargado_id = (SELECT private.current_usuario_id())
        OR (
          (SELECT private.current_user_agencia()) IS NOT NULL
          AND agencia_sede = (SELECT private.current_user_agencia())
        )
      )
    )
    OR id = (SELECT private.current_colaborador_id())
  );

CREATE POLICY "padron_staff_insert"
  ON public.padron_colaboradores FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.current_user_role()) IN ('admin', 'desarrollador'));

CREATE POLICY "padron_staff_update"
  ON public.padron_colaboradores FOR UPDATE
  TO authenticated
  USING ((SELECT private.current_user_role()) IN ('admin', 'desarrollador'))
  WITH CHECK ((SELECT private.current_user_role()) IN ('admin', 'desarrollador'));

CREATE POLICY "padron_admin_delete"
  ON public.padron_colaboradores FOR DELETE
  TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin');

-- rutas_carrera
CREATE POLICY "rutas_select_by_role"
  ON public.rutas_carrera FOR SELECT
  TO authenticated
  USING (
    (SELECT private.current_user_role()) IN ('admin', 'desarrollador')
    OR (
      activa = true
      AND (SELECT private.current_user_role()) = 'postulante'
    )
  );

CREATE POLICY "rutas_staff_insert"
  ON public.rutas_carrera FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.current_user_role()) IN ('admin', 'desarrollador'));

CREATE POLICY "rutas_staff_update"
  ON public.rutas_carrera FOR UPDATE
  TO authenticated
  USING ((SELECT private.current_user_role()) IN ('admin', 'desarrollador'))
  WITH CHECK ((SELECT private.current_user_role()) IN ('admin', 'desarrollador'));

CREATE POLICY "rutas_admin_delete"
  ON public.rutas_carrera FOR DELETE
  TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin');

-- oportunidades_internas
CREATE POLICY "oportunidades_select_by_role"
  ON public.oportunidades_internas FOR SELECT
  TO authenticated
  USING (
    (SELECT private.current_user_role()) IN ('admin', 'desarrollador')
    OR (
      estado = 'abierta'
      AND (SELECT private.current_user_role()) IN ('postulante', 'evaluador')
    )
  );

CREATE POLICY "oportunidades_staff_insert"
  ON public.oportunidades_internas FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.current_user_role()) IN ('admin', 'desarrollador'));

CREATE POLICY "oportunidades_staff_update"
  ON public.oportunidades_internas FOR UPDATE
  TO authenticated
  USING ((SELECT private.current_user_role()) IN ('admin', 'desarrollador'))
  WITH CHECK ((SELECT private.current_user_role()) IN ('admin', 'desarrollador'));

CREATE POLICY "oportunidades_admin_delete"
  ON public.oportunidades_internas FOR DELETE
  TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin');

-- postulaciones
CREATE POLICY "postulaciones_select_by_role"
  ON public.postulaciones FOR SELECT
  TO authenticated
  USING (
    (SELECT private.current_user_role()) IN ('admin', 'desarrollador')
    OR (
      (SELECT private.current_user_role()) = 'evaluador'
      AND (
        encargado_asignado_id = (SELECT private.current_usuario_id())
        OR (
          (SELECT private.current_user_agencia()) IS NOT NULL
          AND agencia_snapshot = (SELECT private.current_user_agencia())
        )
      )
    )
    OR colaborador_id = (SELECT private.current_colaborador_id())
  );

CREATE POLICY "postulaciones_insert_by_role"
  ON public.postulaciones FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT private.current_user_role()) IN ('admin', 'desarrollador')
    OR (
      (SELECT private.current_user_role()) = 'postulante'
      AND colaborador_id = (SELECT private.current_colaborador_id())
      AND estado = 'pendiente_validacion'
      AND motivo_descarte IS NULL
      AND observacion_da IS NULL
      AND revisado_at IS NULL
      AND EXISTS (
        SELECT 1
        FROM public.oportunidades_internas o
        WHERE o.id = oportunidad_id
          AND o.estado = 'abierta'
          AND (timezone('America/Lima', now()))::date BETWEEN o.fecha_inicio AND o.fecha_fin
      )
    )
  );

CREATE POLICY "postulaciones_staff_update"
  ON public.postulaciones FOR UPDATE
  TO authenticated
  USING ((SELECT private.current_user_role()) IN ('admin', 'desarrollador'))
  WITH CHECK ((SELECT private.current_user_role()) IN ('admin', 'desarrollador'));

CREATE POLICY "postulaciones_admin_delete"
  ON public.postulaciones FOR DELETE
  TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin');

-- evaluaciones_instrumentos
CREATE POLICY "instrumentos_select_by_role"
  ON public.evaluaciones_instrumentos FOR SELECT
  TO authenticated
  USING (
    activo = true
    OR (SELECT private.current_user_role()) IN ('admin', 'desarrollador')
  );

CREATE POLICY "instrumentos_staff_insert"
  ON public.evaluaciones_instrumentos FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.current_user_role()) IN ('admin', 'desarrollador'));

CREATE POLICY "instrumentos_staff_update"
  ON public.evaluaciones_instrumentos FOR UPDATE
  TO authenticated
  USING ((SELECT private.current_user_role()) IN ('admin', 'desarrollador'))
  WITH CHECK ((SELECT private.current_user_role()) IN ('admin', 'desarrollador'));

CREATE POLICY "instrumentos_admin_delete"
  ON public.evaluaciones_instrumentos FOR DELETE
  TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin');

-- evaluaciones_asignaciones
CREATE POLICY "asignaciones_select_by_role"
  ON public.evaluaciones_asignaciones FOR SELECT
  TO authenticated
  USING (
    (SELECT private.current_user_role()) IN ('admin', 'desarrollador')
    OR (
      (SELECT private.current_user_role()) = 'evaluador'
      AND EXISTS (
        SELECT 1
        FROM public.evaluaciones_instrumentos i
        WHERE i.id = instrumento_id
          AND i.codigo = 'EVA-003'
          AND i.responsable_rol = 'evaluador'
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

CREATE POLICY "asignaciones_staff_insert"
  ON public.evaluaciones_asignaciones FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.current_user_role()) IN ('admin', 'desarrollador'));

CREATE POLICY "asignaciones_update_by_role"
  ON public.evaluaciones_asignaciones FOR UPDATE
  TO authenticated
  USING (
    (SELECT private.current_user_role()) IN ('admin', 'desarrollador')
    OR (
      (SELECT private.current_user_role()) = 'evaluador'
      AND estado = 'pendiente'
      AND EXISTS (
        SELECT 1
        FROM public.evaluaciones_instrumentos i
        WHERE i.id = instrumento_id
          AND i.codigo = 'EVA-003'
          AND i.responsable_rol = 'evaluador'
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
      AND EXISTS (
        SELECT 1
        FROM public.evaluaciones_instrumentos i
        WHERE i.id = instrumento_id
          AND i.responsable_rol = 'postulante'
      )
    )
  )
  WITH CHECK (
    (SELECT private.current_user_role()) IN ('admin', 'desarrollador')
    OR (
      (SELECT private.current_user_role()) = 'evaluador'
      AND estado IN ('pendiente', 'completada')
      AND EXISTS (
        SELECT 1
        FROM public.evaluaciones_instrumentos i
        WHERE i.id = instrumento_id
          AND i.codigo = 'EVA-003'
          AND i.responsable_rol = 'evaluador'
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
      AND EXISTS (
        SELECT 1
        FROM public.evaluaciones_instrumentos i
        WHERE i.id = instrumento_id
          AND i.responsable_rol = 'postulante'
      )
    )
  );

CREATE POLICY "asignaciones_admin_delete"
  ON public.evaluaciones_asignaciones FOR DELETE
  TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin');

-- configuracion_modelo
CREATE POLICY "configuracion_select_by_role"
  ON public.configuracion_modelo FOR SELECT
  TO authenticated
  USING ((SELECT private.current_user_role()) IN ('admin', 'desarrollador'));

CREATE POLICY "configuracion_admin_insert"
  ON public.configuracion_modelo FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.current_user_role()) = 'admin');

CREATE POLICY "configuracion_admin_update"
  ON public.configuracion_modelo FOR UPDATE
  TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin')
  WITH CHECK ((SELECT private.current_user_role()) = 'admin');

CREATE POLICY "configuracion_admin_delete"
  ON public.configuracion_modelo FOR DELETE
  TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin');

-- resultados_talento
CREATE POLICY "resultados_select_by_role"
  ON public.resultados_talento FOR SELECT
  TO authenticated
  USING (
    (SELECT private.current_user_role()) IN ('admin', 'desarrollador')
    OR colaborador_id = (SELECT private.current_colaborador_id())
  );

CREATE POLICY "resultados_staff_insert"
  ON public.resultados_talento FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT private.current_user_role()) = 'admin'
    OR (
      (SELECT private.current_user_role()) = 'desarrollador'
      AND ajustado_manual = false
      AND justificacion_ajuste IS NULL
    )
  );

CREATE POLICY "resultados_staff_update"
  ON public.resultados_talento FOR UPDATE
  TO authenticated
  USING ((SELECT private.current_user_role()) IN ('admin', 'desarrollador'))
  WITH CHECK (
    (SELECT private.current_user_role()) = 'admin'
    OR (
      (SELECT private.current_user_role()) = 'desarrollador'
      AND ajustado_manual = false
      AND justificacion_ajuste IS NULL
    )
  );

CREATE POLICY "resultados_admin_delete"
  ON public.resultados_talento FOR DELETE
  TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin');

-- planes_desarrollo
CREATE POLICY "planes_select_by_role"
  ON public.planes_desarrollo FOR SELECT
  TO authenticated
  USING (
    (SELECT private.current_user_role()) IN ('admin', 'desarrollador')
    OR colaborador_id = (SELECT private.current_colaborador_id())
  );

CREATE POLICY "planes_staff_insert"
  ON public.planes_desarrollo FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.current_user_role()) IN ('admin', 'desarrollador'));

CREATE POLICY "planes_staff_update"
  ON public.planes_desarrollo FOR UPDATE
  TO authenticated
  USING ((SELECT private.current_user_role()) IN ('admin', 'desarrollador'))
  WITH CHECK ((SELECT private.current_user_role()) IN ('admin', 'desarrollador'));

CREATE POLICY "planes_admin_delete"
  ON public.planes_desarrollo FOR DELETE
  TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin');

-- =============================================================================
-- 5. DATOS SEMILLA FIJOS (EVA-001 A EVA-006 Y CONFIGURACIÓN DEL MODELO)
-- =============================================================================

INSERT INTO public.evaluaciones_instrumentos (
  codigo, nombre, tipo, responsable_rol, finalidad, duracion_minutos, activo
)
VALUES
  ('EVA-001', 'Evaluación de Potencial', 'potencial', 'postulante', 'destino', 20, true),
  ('EVA-002', 'Identificación de Barreras', 'barreras', 'postulante', 'actual', 20, true),
  ('EVA-003', 'Evaluación de Comportamientos', 'comportamientos', 'evaluador', 'actual', NULL, true),
  ('EVA-004', 'Evaluación de Competencias', 'competencias', 'desarrollador', 'destino', NULL, true),
  ('EVA-005', 'Evaluación de Conocimientos', 'conocimiento', 'desarrollador', 'destino', NULL, true),
  ('EVA-006', 'Evaluación de Desempeño', 'desempeno', 'desarrollador', 'actual', NULL, true)
ON CONFLICT (codigo) DO UPDATE
SET
  nombre = EXCLUDED.nombre,
  tipo = EXCLUDED.tipo,
  responsable_rol = EXCLUDED.responsable_rol,
  finalidad = EXCLUDED.finalidad,
  duracion_minutos = EXCLUDED.duracion_minutos,
  activo = EXCLUDED.activo;

INSERT INTO public.configuracion_modelo (clave, valor, descripcion)
VALUES
  (
    'pesos_evaluaciones',
    '{"potencial": {"EVA-001": 0.4, "EVA-004": 0.4, "EVA-003": 0.2}, "desempeno": {"EVA-006": 0.7, "EVA-005": 0.3}}'::jsonb,
    'Pesos relativos de cada instrumento EVA en los ejes de Potencial y Desempeño'
  ),
  (
    'cortes_nine_box',
    '{"potencial": {"bajo_max": 59.99, "medio_max": 79.99}, "desempeno": {"bajo_max": 59.99, "medio_max": 79.99}}'::jsonb,
    'Cortes porcentuales Bajo / Medio / Alto para ubicación automática en matriz Nine Box 3x3'
  ),
  (
    'umbrales_readiness',
    '{"ready_now": {"potencial_min": 80, "desempeno_min": 80, "eva_005_min": 75}, "ready_soon": {"potencial_min": 70, "desempeno_min": 70}, "ready_later": {"potencial_min": 60, "desempeno_min": 60}}'::jsonb,
    'Umbrales mínimos para clasificar Readiness automático'
  ),
  (
    'umbrales_brecha',
    '{"sin_brecha_min": 80, "moderada_min": 60}'::jsonb,
    'Umbrales porcentuales para clasificar brecha sin_brecha / moderada / critica'
  )
ON CONFLICT (clave) DO NOTHING;

-- =============================================================================
-- 6. EVOLUCIÓN v3: SINCRONIZACIÓN PLANILLA GOOGLE SHEET (~21,000 FILAS)
-- =============================================================================
-- Incluye soporte de DNI (8 dígitos) y CE / Pasaporte con ceros a la izquierda,
-- campos completos del ERP en padron_colaboradores, aislamiento estricto de
-- remuneracion_mensual para admin, auditoría de lotes e índices trigrama.

ALTER TABLE public.usuarios_sistema
  DROP CONSTRAINT IF EXISTS chk_usuarios_sistema_dni;
ALTER TABLE public.usuarios_sistema
  ADD CONSTRAINT chk_usuarios_sistema_dni
  CHECK (dni IS NULL OR dni ~ '^[A-Za-z0-9]{6,20}$');

ALTER TABLE public.padron_colaboradores
  DROP CONSTRAINT IF EXISTS chk_padron_colaboradores_dni;
ALTER TABLE public.padron_colaboradores
  ADD CONSTRAINT chk_padron_colaboradores_dni
  CHECK (dni ~ '^[A-Za-z0-9]{6,20}$');

ALTER TABLE public.padron_colaboradores
  DROP CONSTRAINT IF EXISTS padron_colaboradores_edad_check;
ALTER TABLE public.padron_colaboradores
  ADD CONSTRAINT padron_colaboradores_edad_check
  CHECK (edad IS NULL OR (edad >= 15 AND edad <= 95));

ALTER TABLE public.padron_colaboradores
  ADD COLUMN IF NOT EXISTS primer_nombre text,
  ADD COLUMN IF NOT EXISTS segundo_nombre text,
  ADD COLUMN IF NOT EXISTS apellido_paterno text,
  ADD COLUMN IF NOT EXISTS apellido_materno text,
  ADD COLUMN IF NOT EXISTS fecha_nacimiento date,
  ADD COLUMN IF NOT EXISTS telefono text,
  ADD COLUMN IF NOT EXISTS fecha_relevo date,
  ADD COLUMN IF NOT EXISTS tipo_relevo text,
  ADD COLUMN IF NOT EXISTS status_erp text NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS departamento text,
  ADD COLUMN IF NOT EXISTS genero text,
  ADD COLUMN IF NOT EXISTS ultima_sync_at timestamptz;

ALTER TABLE public.padron_colaboradores
  DROP CONSTRAINT IF EXISTS chk_padron_status_erp;
ALTER TABLE public.padron_colaboradores
  ADD CONSTRAINT chk_padron_status_erp
  CHECK (status_erp IN ('active', 'inactive', 'no reportado', 'no inicio laboral'));

CREATE TABLE IF NOT EXISTS public.padron_compensaciones (
  colaborador_id uuid PRIMARY KEY REFERENCES public.padron_colaboradores(id) ON DELETE CASCADE,
  remuneracion_mensual numeric(12, 2) CHECK (remuneracion_mensual IS NULL OR remuneracion_mensual >= 0),
  moneda text NOT NULL DEFAULT 'PEN',
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_padron_compensaciones_updated_at ON public.padron_compensaciones;
CREATE TRIGGER trg_padron_compensaciones_updated_at
  BEFORE UPDATE ON public.padron_compensaciones
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.padron_compensaciones ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.padron_compensaciones TO authenticated;
GRANT ALL PRIVILEGES ON public.padron_compensaciones TO service_role;
REVOKE ALL ON public.padron_compensaciones FROM anon;

CREATE POLICY "padron_comp_admin_select"
  ON public.padron_compensaciones FOR SELECT TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin');
CREATE POLICY "padron_comp_admin_insert"
  ON public.padron_compensaciones FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.current_user_role()) = 'admin');
CREATE POLICY "padron_comp_admin_update"
  ON public.padron_compensaciones FOR UPDATE TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin')
  WITH CHECK ((SELECT private.current_user_role()) = 'admin');
CREATE POLICY "padron_comp_admin_delete"
  ON public.padron_compensaciones FOR DELETE TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin');

CREATE TABLE IF NOT EXISTS public.sync_padron_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id uuid NOT NULL,
  origen text NOT NULL DEFAULT 'google_apps_script',
  lote_numero integer NOT NULL CHECK (lote_numero >= 1),
  total_lotes integer NOT NULL CHECK (total_lotes >= 1),
  total_recibidas integer NOT NULL DEFAULT 0 CHECK (total_recibidas >= 0),
  insertados integer NOT NULL DEFAULT 0 CHECK (insertados >= 0),
  actualizados integer NOT NULL DEFAULT 0 CHECK (actualizados >= 0),
  cesados_desactivados integer NOT NULL DEFAULT 0 CHECK (cesados_desactivados >= 0),
  errores_count integer NOT NULL DEFAULT 0 CHECK (errores_count >= 0),
  detalles_error jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sync_padron_logs_batch_created
  ON public.sync_padron_logs (batch_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sync_padron_logs_created_at
  ON public.sync_padron_logs (created_at DESC);

ALTER TABLE public.sync_padron_logs ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sync_padron_logs TO authenticated;
GRANT ALL PRIVILEGES ON public.sync_padron_logs TO service_role;
REVOKE ALL ON public.sync_padron_logs FROM anon;

CREATE POLICY "sync_logs_select_staff"
  ON public.sync_padron_logs FOR SELECT TO authenticated
  USING ((SELECT private.current_user_role()) IN ('admin', 'desarrollador'));
CREATE POLICY "sync_logs_admin_insert"
  ON public.sync_padron_logs FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.current_user_role()) = 'admin');
CREATE POLICY "sync_logs_admin_delete"
  ON public.sync_padron_logs FOR DELETE TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin');

CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;
CREATE INDEX IF NOT EXISTS idx_padron_nombres_trgm ON public.padron_colaboradores USING gin (nombres_apellidos extensions.gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_padron_dni_trgm ON public.padron_colaboradores USING gin (dni extensions.gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_padron_agencia_trgm ON public.padron_colaboradores USING gin (agencia_sede extensions.gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_padron_puesto_trgm ON public.padron_colaboradores USING gin (puesto_actual extensions.gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_padron_status_erp ON public.padron_colaboradores (status_erp);
CREATE INDEX IF NOT EXISTS idx_padron_departamento ON public.padron_colaboradores (departamento);
CREATE INDEX IF NOT EXISTS idx_padron_nombres_btree ON public.padron_colaboradores (nombres_apellidos);

-- Ver migración fix_sync_padron_lote_coalesce para la definición completa de public.sync_padron_lote(...).

-- =============================================================================
-- 7. EVOLUCIÓN v4: CATÁLOGO DE POSICIONES Y MATRIZ GLOBAL DE RUTAS POR PUESTO
-- =============================================================================

ALTER TABLE public.rutas_carrera
  ADD COLUMN IF NOT EXISTS requiere_sin_memo_grave boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS requiere_sin_memo_leve_6m boolean NOT NULL DEFAULT true;

DROP POLICY IF EXISTS "rutas_select_by_role" ON public.rutas_carrera;
CREATE POLICY "rutas_select_by_role"
  ON public.rutas_carrera FOR SELECT
  TO authenticated
  USING (
    (SELECT private.current_user_role()) IN ('admin', 'desarrollador')
    OR (
      activa = true
      AND (SELECT private.current_user_role()) IN ('postulante', 'evaluador')
    )
  );

-- Ver migración fix_catalogo_posiciones_security_invoker para public.get_catalogo_posiciones_padron().

-- =============================================================================
-- 8. EVOLUCIÓN v5: MÓDULO POSTULACIONES (4 PESTAÑAS OPERATIVAS)
-- =============================================================================
-- Ver migración completa en supabase/migrations/postulaciones_extend.sql
-- Agrega a public.postulaciones: codigo_expediente, etapa_actual, estado_expediente,
-- es_historico_sin_convocatoria, avance_pct, prioridad, updated_at y semilla
-- portal_colaborador_recepcion en public.configuracion_modelo.

-- =============================================================================
-- 9. EVOLUCIÓN v6: MÓDULO OPORTUNIDADES INTERNAS Y FICHA PÚBLICA
-- =============================================================================
-- Ver migración completa en supabase/migrations/oportunidades_extend.sql
-- Agrega a public.oportunidades_internas: ubicacion_cobertura,
-- responsable_convocatoria, descripcion_general, objetivo_proposito,
-- funciones_principales, perfil_experiencia, jornada_turno, beneficios_desarrollo
-- y amplía estado a ('borrador', 'abierta', 'cerrada') con default 'borrador'.

-- =============================================================================
-- 10. EVOLUCIÓN v7 (FASE 1): BANCO DE EVALUACIONES, MATRIZ POR PUESTO,
--     RESPUESTAS, REGLAS DE CALIFICACIÓN, AUDITORÍA NINE BOX Y PDI 70/20/10
-- =============================================================================
-- Ver migración completa en supabase/migrations/fase1_evaluaciones_core.sql
-- Amplía evaluaciones_instrumentos (EVA-007+, EVA-008+), evaluaciones_asignaciones
-- y planes_desarrollo/resultados_talento; crea evaluaciones_preguntas,
-- evaluaciones_alternativas, evaluaciones_puesto_config, evaluaciones_respuestas,
-- evaluaciones_import_logs, resultados_talento_auditoria y pdi_seguimientos.

-- =============================================================================
-- 11. EVOLUCIÓN v8 (ETAPA 1): MODELO NINE BOX v2, COMPETENCIAS MAESTRAS,
--     PERFILES OBJETIVO, CONFIGURACIÓN VERSIONADA, CICLOS, KPIS, SNAPSHOTS
--     HISTÓRICOS Y PDI ESTRUCTURADO (pdi_acciones)
-- =============================================================================
-- Ver migración completa en supabase/migrations/nine_box_modelo_v2.sql
-- Crea: competencias_maestras, competencias_dimension_mapeo, programas_talento,
-- perfiles_objetivo_competencias, nine_box_configuraciones,
-- nine_box_config_instrumentos, evaluacion_ciclos, participantes_kpis_operativos,
-- nine_box_snapshots (con trigger de inmutabilidad para ciclos cerrados) y
-- pdi_acciones. Agrega columnas aditivas nullable ciclo_id en
-- evaluaciones_asignaciones y snapshot_vigente_id/ciclo_id en resultados_talento.
-- Semillas exclusivamente estructurales en estado 'pendiente_definicion'.

-- =============================================================================
-- 12. EVOLUCIÓN v9 (ETAPA 5): CICLOS, INMUTABILIDAD KPI, 3 ÍNDICES PARCIALES
--     EN evaluaciones_asignaciones Y RPC emitir_nine_box_snapshot
-- =============================================================================
-- Ver migración completa en supabase/migrations/nine_box_etapa5_ciclos_kpis.sql
-- Reemplaza uq_asignaciones_postulacion_instrumento por 3 índices parciales,
-- protege participantes_kpis_operativos sobre ciclos cerrados y define el RPC
-- atómico SECURITY INVOKER public.emitir_nine_box_snapshot(...).
