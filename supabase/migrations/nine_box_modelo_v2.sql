-- =============================================================================
-- EVOLU: Etapa 1 - Modelo Nine Box v2, Competencias Maestras, Perfiles Objetivo,
--        Configuración Metodológica Versionada, Ciclos, KPIs Operativos,
--        Snapshots Históricos y PDI Estructurado (pdi_acciones)
-- Archivo: supabase/migrations/nine_box_modelo_v2.sql
-- Migración aditiva e idempotente: NO elimina tablas ni datos existentes.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Diccionario maestro de competencias y mapeo anti-duplicación
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.competencias_maestras (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo text NOT NULL UNIQUE CHECK (length(btrim(codigo)) > 0),
  nombre text NOT NULL CHECK (length(btrim(nombre)) > 0),
  descripcion text,
  categoria text NOT NULL CHECK (
    categoria IN ('potencial', 'conductual', 'tecnica', 'barrera', 'desempeno')
  ),
  activa boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_competencias_maestras_categoria
  ON public.competencias_maestras (categoria);
CREATE INDEX IF NOT EXISTS idx_competencias_maestras_activa
  ON public.competencias_maestras (activa);

DROP TRIGGER IF EXISTS trg_competencias_maestras_updated_at ON public.competencias_maestras;
CREATE TRIGGER trg_competencias_maestras_updated_at
  BEFORE UPDATE ON public.competencias_maestras
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

COMMENT ON TABLE public.competencias_maestras IS
  'Catálogo maestro de competencias para alinear perfiles objetivo, evitar doble conteo entre instrumentos EVA y vincular brechas con pdi_acciones.';

CREATE TABLE IF NOT EXISTS public.competencias_dimension_mapeo (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  competencia_id uuid NOT NULL REFERENCES public.competencias_maestras(id) ON DELETE CASCADE,
  instrumento_id uuid NOT NULL REFERENCES public.evaluaciones_instrumentos(id) ON DELETE RESTRICT,
  dimension_normalizada text,
  subdimension_normalizada text,
  peso_en_competencia numeric(6, 4) CHECK (
    peso_en_competencia IS NULL OR peso_en_competencia >= 0
  ),
  rol_aporte text NOT NULL CHECK (
    rol_aporte IN ('eje_x', 'eje_y', 'brecha_pdi', 'control_riesgo', 'informativo')
  ),
  activo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_comp_dim_mapeo UNIQUE NULLS NOT DISTINCT (
    competencia_id,
    instrumento_id,
    dimension_normalizada,
    subdimension_normalizada
  )
);

CREATE INDEX IF NOT EXISTS idx_comp_dim_mapeo_competencia_id
  ON public.competencias_dimension_mapeo (competencia_id);
CREATE INDEX IF NOT EXISTS idx_comp_dim_mapeo_instrumento_id
  ON public.competencias_dimension_mapeo (instrumento_id);
CREATE INDEX IF NOT EXISTS idx_comp_dim_mapeo_rol_aporte
  ON public.competencias_dimension_mapeo (rol_aporte);
CREATE INDEX IF NOT EXISTS idx_comp_dim_mapeo_activo
  ON public.competencias_dimension_mapeo (activo);

DROP TRIGGER IF EXISTS trg_competencias_dimension_mapeo_updated_at ON public.competencias_dimension_mapeo;
CREATE TRIGGER trg_competencias_dimension_mapeo_updated_at
  BEFORE UPDATE ON public.competencias_dimension_mapeo
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

COMMENT ON TABLE public.competencias_dimension_mapeo IS
  'Mapea dimensiones/subdimensiones (admitiendo NULL para EVA-005 sin dimensión en origen) hacia competencias_maestras para evitar doble contabilización.';

-- -----------------------------------------------------------------------------
-- 2. Programas de talento y perfiles objetivo por competencia
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.programas_talento (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo text NOT NULL UNIQUE CHECK (codigo ~ '^[A-Z0-9_]+$'),
  nombre text NOT NULL CHECK (length(btrim(nombre)) > 0),
  puesto_origen text NOT NULL CHECK (length(btrim(puesto_origen)) > 0),
  puesto_destino text NOT NULL CHECK (length(btrim(puesto_destino)) > 0),
  ruta_id uuid REFERENCES public.rutas_carrera(id) ON DELETE SET NULL,
  estado text NOT NULL DEFAULT 'borrador' CHECK (estado IN ('borrador', 'activo', 'inactivo')),
  descripcion text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_programas_talento_ruta_id
  ON public.programas_talento (ruta_id);
CREATE INDEX IF NOT EXISTS idx_programas_talento_estado
  ON public.programas_talento (estado);
CREATE INDEX IF NOT EXISTS idx_programas_talento_puesto_destino
  ON public.programas_talento (puesto_destino);

DROP TRIGGER IF EXISTS trg_programas_talento_updated_at ON public.programas_talento;
CREATE TRIGGER trg_programas_talento_updated_at
  BEFORE UPDATE ON public.programas_talento
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.perfiles_objetivo_competencias (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  programa_id uuid NOT NULL REFERENCES public.programas_talento(id) ON DELETE CASCADE,
  competencia_id uuid NOT NULL REFERENCES public.competencias_maestras(id) ON DELETE RESTRICT,
  nivel_esperado_pct numeric(5, 2) CHECK (
    nivel_esperado_pct IS NULL OR (nivel_esperado_pct >= 0 AND nivel_esperado_pct <= 100)
  ),
  es_critica boolean NOT NULL DEFAULT false,
  prioridad text NOT NULL DEFAULT 'media' CHECK (prioridad IN ('alta', 'media', 'baja')),
  activo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_perfiles_objetivo_prog_comp UNIQUE (programa_id, competencia_id)
);

CREATE INDEX IF NOT EXISTS idx_perfiles_objetivo_programa_id
  ON public.perfiles_objetivo_competencias (programa_id);
CREATE INDEX IF NOT EXISTS idx_perfiles_objetivo_competencia_id
  ON public.perfiles_objetivo_competencias (competencia_id);
CREATE INDEX IF NOT EXISTS idx_perfiles_objetivo_activo
  ON public.perfiles_objetivo_competencias (activo);

DROP TRIGGER IF EXISTS trg_perfiles_objetivo_comp_updated_at ON public.perfiles_objetivo_competencias;
CREATE TRIGGER trg_perfiles_objetivo_comp_updated_at
  BEFORE UPDATE ON public.perfiles_objetivo_competencias
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 3. Configuración metodológica Nine Box versionada por programa
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.nine_box_configuraciones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  programa_id uuid NOT NULL REFERENCES public.programas_talento(id) ON DELETE CASCADE,
  version integer NOT NULL CHECK (version >= 1),
  estado_definicion text NOT NULL DEFAULT 'pendiente_definicion' CHECK (
    estado_definicion IN ('borrador', 'pendiente_definicion', 'validado', 'archivado')
  ),
  formula_escala text CHECK (
    formula_escala IS NULL OR formula_escala IN ('normalizado', 'bruto')
  ),
  tratamiento_eva002 text CHECK (
    tratamiento_eva002 IS NULL
    OR tratamiento_eva002 IN ('complemento_en_potencial', 'modificador_riesgo', 'solo_alerta')
  ),
  incluir_control_eva001 boolean NOT NULL DEFAULT false,
  politica_datos_faltantes text CHECK (
    politica_datos_faltantes IS NULL
    OR politica_datos_faltantes IN ('no_ubicar', 'ubicar_con_bandera', 'renormalizar_si_minimo')
  ),
  min_completitud_eje_pct numeric(5, 2) CHECK (
    min_completitud_eje_pct IS NULL
    OR (min_completitud_eje_pct >= 0 AND min_completitud_eje_pct <= 100)
  ),
  pesos_eje_x jsonb,
  pesos_eje_y jsonb,
  cortes_eje_x jsonb,
  cortes_eje_y jsonb,
  reglas_readiness jsonb,
  reglas_brecha jsonb,
  validado_por uuid REFERENCES public.usuarios_sistema(id) ON DELETE SET NULL,
  validado_at timestamptz,
  notas_comite text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_nine_box_config_prog_version UNIQUE (programa_id, version)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_nine_box_config_prog_validado
  ON public.nine_box_configuraciones (programa_id)
  WHERE estado_definicion = 'validado';

CREATE INDEX IF NOT EXISTS idx_nine_box_config_programa_id
  ON public.nine_box_configuraciones (programa_id);
CREATE INDEX IF NOT EXISTS idx_nine_box_config_estado
  ON public.nine_box_configuraciones (estado_definicion);
CREATE INDEX IF NOT EXISTS idx_nine_box_config_validado_por
  ON public.nine_box_configuraciones (validado_por);

DROP TRIGGER IF EXISTS trg_nine_box_config_updated_at ON public.nine_box_configuraciones;
CREATE TRIGGER trg_nine_box_config_updated_at
  BEFORE UPDATE ON public.nine_box_configuraciones
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.nine_box_config_instrumentos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  configuracion_id uuid NOT NULL REFERENCES public.nine_box_configuraciones(id) ON DELETE CASCADE,
  instrumento_id uuid NOT NULL REFERENCES public.evaluaciones_instrumentos(id) ON DELETE RESTRICT,
  rol_en_modelo text NOT NULL CHECK (
    rol_en_modelo IN ('eje_x', 'eje_y', 'solo_brechas_pdi', 'alerta_riesgo', 'excluido')
  ),
  peso numeric(6, 4) CHECK (peso IS NULL OR peso >= 0),
  obligatorio_para_ubicar boolean NOT NULL DEFAULT false,
  notas text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_nine_box_cfg_inst UNIQUE (configuracion_id, instrumento_id)
);

CREATE INDEX IF NOT EXISTS idx_nine_box_cfg_inst_config_id
  ON public.nine_box_config_instrumentos (configuracion_id);
CREATE INDEX IF NOT EXISTS idx_nine_box_cfg_inst_instrumento_id
  ON public.nine_box_config_instrumentos (instrumento_id);
CREATE INDEX IF NOT EXISTS idx_nine_box_cfg_inst_rol
  ON public.nine_box_config_instrumentos (rol_en_modelo);

DROP TRIGGER IF EXISTS trg_nine_box_cfg_inst_updated_at ON public.nine_box_config_instrumentos;
CREATE TRIGGER trg_nine_box_cfg_inst_updated_at
  BEFORE UPDATE ON public.nine_box_config_instrumentos
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Frontera explícita de responsabilidades entre tablas de configuración
COMMENT ON TABLE public.evaluaciones_puesto_config IS
  'Gobierna la operación de asignación de evaluaciones por puesto objetivo: orden, plazos (días), responsable_rol, obligatoriedad y activación en el flujo operativo.';

COMMENT ON TABLE public.nine_box_config_instrumentos IS
  'Gobierna el rol de cálculo analítico de cada instrumento EVA en una versión de configuración del modelo Nine Box (eje_x, eje_y, solo_brechas_pdi, alerta_riesgo, excluido, peso y obligatorio_para_ubicar). No reemplaza a evaluaciones_puesto_config.';

-- -----------------------------------------------------------------------------
-- 4. Ciclos de evaluación y KPIs operativos externos
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.evaluacion_ciclos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  programa_id uuid NOT NULL REFERENCES public.programas_talento(id) ON DELETE RESTRICT,
  codigo text NOT NULL UNIQUE CHECK (length(btrim(codigo)) > 0),
  nombre text NOT NULL CHECK (length(btrim(nombre)) > 0),
  tipo text NOT NULL CHECK (tipo IN ('seleccion', 'reevaluacion', 'calibracion')),
  fecha_inicio date NOT NULL,
  fecha_fin date NOT NULL,
  estado text NOT NULL DEFAULT 'planificado' CHECK (
    estado IN ('planificado', 'abierto', 'cerrado')
  ),
  descripcion text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_evaluacion_ciclos_fechas CHECK (fecha_fin >= fecha_inicio)
);

CREATE INDEX IF NOT EXISTS idx_evaluacion_ciclos_programa_id
  ON public.evaluacion_ciclos (programa_id);
CREATE INDEX IF NOT EXISTS idx_evaluacion_ciclos_estado
  ON public.evaluacion_ciclos (estado);
CREATE INDEX IF NOT EXISTS idx_evaluacion_ciclos_tipo
  ON public.evaluacion_ciclos (tipo);

DROP TRIGGER IF EXISTS trg_evaluacion_ciclos_updated_at ON public.evaluacion_ciclos;
CREATE TRIGGER trg_evaluacion_ciclos_updated_at
  BEFORE UPDATE ON public.evaluacion_ciclos
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.participantes_kpis_operativos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  colaborador_id uuid NOT NULL REFERENCES public.padron_colaboradores(id) ON DELETE CASCADE,
  ciclo_id uuid NOT NULL REFERENCES public.evaluacion_ciclos(id) ON DELETE CASCADE,
  postulacion_id uuid REFERENCES public.postulaciones(id) ON DELETE SET NULL,
  codigo_kpi text NOT NULL CHECK (
    codigo_kpi IN ('cumplimiento', 'calidad', 'autonomia', 'evolucion', 'tickets', 'otro')
  ),
  nombre_kpi text NOT NULL CHECK (length(btrim(nombre_kpi)) > 0),
  valor_obtenido numeric(14, 4),
  meta numeric(14, 4),
  porcentaje_cumplimiento numeric(6, 2) NOT NULL CHECK (porcentaje_cumplimiento >= 0),
  porcentaje_normalizado numeric(5, 2) CHECK (
    porcentaje_normalizado IS NULL
    OR (porcentaje_normalizado >= 0 AND porcentaje_normalizado <= 100)
  ),
  fuente text,
  registrado_por uuid REFERENCES public.usuarios_sistema(id) ON DELETE SET NULL,
  observaciones text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_kpis_op_colaborador_ciclo
  ON public.participantes_kpis_operativos (colaborador_id, ciclo_id);
CREATE INDEX IF NOT EXISTS idx_kpis_op_ciclo_id
  ON public.participantes_kpis_operativos (ciclo_id);
CREATE INDEX IF NOT EXISTS idx_kpis_op_postulacion_id
  ON public.participantes_kpis_operativos (postulacion_id);
CREATE INDEX IF NOT EXISTS idx_kpis_op_codigo_kpi
  ON public.participantes_kpis_operativos (codigo_kpi);
CREATE INDEX IF NOT EXISTS idx_kpis_op_registrado_por
  ON public.participantes_kpis_operativos (registrado_por);

DROP TRIGGER IF EXISTS trg_participantes_kpis_updated_at ON public.participantes_kpis_operativos;
CREATE TRIGGER trg_participantes_kpis_updated_at
  BEFORE UPDATE ON public.participantes_kpis_operativos
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

COMMENT ON COLUMN public.participantes_kpis_operativos.porcentaje_cumplimiento IS
  'Porcentaje real de cumplimiento respecto a la meta sin tope superior de 100% para soportar sobrecumplimientos.';
COMMENT ON COLUMN public.participantes_kpis_operativos.porcentaje_normalizado IS
  'Escala opcional acotada 0–100% cuando el modelo requiera normalizar el indicador antes de consolidarlo.';

-- -----------------------------------------------------------------------------
-- 5. Snapshots históricos de Nine Box + protección de ciclos cerrados
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.nine_box_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  programa_id uuid NOT NULL REFERENCES public.programas_talento(id) ON DELETE RESTRICT,
  ciclo_id uuid NOT NULL REFERENCES public.evaluacion_ciclos(id) ON DELETE RESTRICT,
  configuracion_id uuid NOT NULL REFERENCES public.nine_box_configuraciones(id) ON DELETE RESTRICT,
  colaborador_id uuid NOT NULL REFERENCES public.padron_colaboradores(id) ON DELETE CASCADE,
  postulacion_id uuid REFERENCES public.postulaciones(id) ON DELETE SET NULL,
  agencia_snapshot text,
  evaluador_snapshot_id uuid REFERENCES public.usuarios_sistema(id) ON DELETE SET NULL,
  desempeno_pct numeric(5, 2) CHECK (
    desempeno_pct IS NULL OR (desempeno_pct >= 0 AND desempeno_pct <= 100)
  ),
  potencial_pct numeric(5, 2) CHECK (
    potencial_pct IS NULL OR (potencial_pct >= 0 AND potencial_pct <= 100)
  ),
  riesgo_barreras_pct numeric(5, 2) CHECK (
    riesgo_barreras_pct IS NULL OR (riesgo_barreras_pct >= 0 AND riesgo_barreras_pct <= 100)
  ),
  barreras_favorable_pct numeric(5, 2) CHECK (
    barreras_favorable_pct IS NULL OR (barreras_favorable_pct >= 0 AND barreras_favorable_pct <= 100)
  ),
  cuadrante_calculado text,
  cuadrante_ajustado text,
  justificacion_ajuste text,
  ajustado_por uuid REFERENCES public.usuarios_sistema(id) ON DELETE SET NULL,
  ajustado_at timestamptz,
  readiness_calculado text CHECK (
    readiness_calculado IS NULL
    OR readiness_calculado IN ('ready_now', 'ready_soon', 'ready_later', 'not_ready')
  ),
  readiness_ajustado text CHECK (
    readiness_ajustado IS NULL
    OR readiness_ajustado IN ('ready_now', 'ready_soon', 'ready_later', 'not_ready')
  ),
  estado_completitud text NOT NULL DEFAULT 'sin_datos' CHECK (
    estado_completitud IN ('completo', 'incompleto', 'sin_datos')
  ),
  confianza_evidencia_pct numeric(5, 2) CHECK (
    confianza_evidencia_pct IS NULL
    OR (confianza_evidencia_pct >= 0 AND confianza_evidencia_pct <= 100)
  ),
  faltantes jsonb NOT NULL DEFAULT '[]'::jsonb,
  detalle_por_instrumento jsonb NOT NULL DEFAULT '{}'::jsonb,
  detalle_por_competencia jsonb NOT NULL DEFAULT '{}'::jsonb,
  es_vigente boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_nine_box_snap_ajuste_justificacion CHECK (
    (cuadrante_ajustado IS NULL AND readiness_ajustado IS NULL)
    OR (justificacion_ajuste IS NOT NULL AND length(btrim(justificacion_ajuste)) > 0)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_nine_box_snapshots_vigente
  ON public.nine_box_snapshots (programa_id, colaborador_id)
  WHERE es_vigente = true;

CREATE INDEX IF NOT EXISTS idx_nine_box_snap_ciclo_id
  ON public.nine_box_snapshots (ciclo_id);
CREATE INDEX IF NOT EXISTS idx_nine_box_snap_configuracion_id
  ON public.nine_box_snapshots (configuracion_id);
CREATE INDEX IF NOT EXISTS idx_nine_box_snap_colaborador_created
  ON public.nine_box_snapshots (colaborador_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_nine_box_snap_postulacion_id
  ON public.nine_box_snapshots (postulacion_id);
CREATE INDEX IF NOT EXISTS idx_nine_box_snap_evaluador_id
  ON public.nine_box_snapshots (evaluador_snapshot_id);
CREATE INDEX IF NOT EXISTS idx_nine_box_snap_agencia_snapshot
  ON public.nine_box_snapshots (agencia_snapshot);
CREATE INDEX IF NOT EXISTS idx_nine_box_snap_completitud
  ON public.nine_box_snapshots (estado_completitud);
CREATE INDEX IF NOT EXISTS idx_nine_box_snap_ajustado_por
  ON public.nine_box_snapshots (ajustado_por);

CREATE OR REPLACE FUNCTION public.prevent_mutate_closed_cycle_snapshot()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_old_estado text;
  v_new_estado text;
BEGIN
  SELECT c.estado INTO v_old_estado
  FROM public.evaluacion_ciclos c
  WHERE c.id = OLD.ciclo_id;

  IF TG_OP = 'DELETE' THEN
    IF v_old_estado = 'cerrado' THEN
      RAISE EXCEPTION 'No se puede eliminar un snapshot de Nine Box perteneciente a un ciclo cerrado (ciclo_id=%).', OLD.ciclo_id;
    END IF;
    RETURN OLD;
  END IF;

  IF v_old_estado = 'cerrado' THEN
    -- Única transición permitida sobre ciclo cerrado: retirar la marca es_vigente
    -- al emitirse un nuevo snapshot vigente en un ciclo posterior.
    IF OLD.es_vigente = true
       AND NEW.es_vigente = false
       AND (pg_catalog.to_jsonb(NEW) - ARRAY['es_vigente', 'updated_at'])
           = (pg_catalog.to_jsonb(OLD) - ARRAY['es_vigente', 'updated_at'])
    THEN
      RETURN NEW;
    END IF;

    RAISE EXCEPTION 'No se puede modificar un snapshot de Nine Box de un ciclo cerrado (ciclo_id=%). Los ajustes solo se permiten con el ciclo abierto o creando un nuevo ciclo.', OLD.ciclo_id;
  END IF;

  IF NEW.ciclo_id IS DISTINCT FROM OLD.ciclo_id THEN
    SELECT c.estado INTO v_new_estado
    FROM public.evaluacion_ciclos c
    WHERE c.id = NEW.ciclo_id;

    IF v_new_estado = 'cerrado' THEN
      RAISE EXCEPTION 'No se puede reasignar un snapshot de Nine Box hacia un ciclo cerrado (ciclo_id=%).', NEW.ciclo_id;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.prevent_mutate_closed_cycle_snapshot() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.prevent_mutate_closed_cycle_snapshot() TO authenticated, service_role;

COMMENT ON FUNCTION public.prevent_mutate_closed_cycle_snapshot() IS
  'Impide UPDATE/DELETE sobre nine_box_snapshots cuando el ciclo asociado está en estado cerrado. Excepción única: desmarcar es_vigente true->false sin alterar ningún otro dato.';

DROP TRIGGER IF EXISTS trg_nine_box_snapshots_inmutabilidad ON public.nine_box_snapshots;
CREATE TRIGGER trg_nine_box_snapshots_inmutabilidad
  BEFORE UPDATE OR DELETE ON public.nine_box_snapshots
  FOR EACH ROW EXECUTE FUNCTION public.prevent_mutate_closed_cycle_snapshot();

DROP TRIGGER IF EXISTS trg_nine_box_snapshots_updated_at ON public.nine_box_snapshots;
CREATE TRIGGER trg_nine_box_snapshots_updated_at
  BEFORE UPDATE ON public.nine_box_snapshots
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 6. PDI estructurado por acciones (coexiste con columnas jsonb actuales)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.pdi_acciones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id uuid NOT NULL REFERENCES public.planes_desarrollo(id) ON DELETE CASCADE,
  snapshot_origen_id uuid REFERENCES public.nine_box_snapshots(id) ON DELETE SET NULL,
  competencia_id uuid REFERENCES public.competencias_maestras(id) ON DELETE SET NULL,
  brecha_detectada text NOT NULL CHECK (length(btrim(brecha_detectada)) > 0),
  categoria_70_20_10 text NOT NULL CHECK (categoria_70_20_10 IN ('70', '20', '10')),
  objetivo_desarrollo text NOT NULL CHECK (length(btrim(objetivo_desarrollo)) > 0),
  accion_concreta text NOT NULL CHECK (length(btrim(accion_concreta)) > 0),
  responsable_mentor text NOT NULL CHECK (length(btrim(responsable_mentor)) > 0),
  responsable_id uuid REFERENCES public.usuarios_sistema(id) ON DELETE SET NULL,
  fecha_inicio date NOT NULL,
  fecha_objetivo date NOT NULL,
  indicador_cumplimiento text NOT NULL CHECK (length(btrim(indicador_cumplimiento)) > 0),
  evidencia_avance text,
  estado_accion text NOT NULL DEFAULT 'pendiente' CHECK (
    estado_accion IN ('pendiente', 'en_curso', 'completada', 'en_riesgo', 'cancelada')
  ),
  requiere_reevaluacion boolean NOT NULL DEFAULT true,
  snapshot_reevaluacion_id uuid REFERENCES public.nine_box_snapshots(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_pdi_acciones_fechas CHECK (fecha_objetivo >= fecha_inicio)
);

CREATE INDEX IF NOT EXISTS idx_pdi_acciones_plan_id
  ON public.pdi_acciones (plan_id);
CREATE INDEX IF NOT EXISTS idx_pdi_acciones_snapshot_origen_id
  ON public.pdi_acciones (snapshot_origen_id);
CREATE INDEX IF NOT EXISTS idx_pdi_acciones_snapshot_reeval_id
  ON public.pdi_acciones (snapshot_reevaluacion_id);
CREATE INDEX IF NOT EXISTS idx_pdi_acciones_competencia_id
  ON public.pdi_acciones (competencia_id);
CREATE INDEX IF NOT EXISTS idx_pdi_acciones_responsable_id
  ON public.pdi_acciones (responsable_id);
CREATE INDEX IF NOT EXISTS idx_pdi_acciones_estado
  ON public.pdi_acciones (estado_accion);
CREATE INDEX IF NOT EXISTS idx_pdi_acciones_categoria
  ON public.pdi_acciones (categoria_70_20_10);

DROP TRIGGER IF EXISTS trg_pdi_acciones_updated_at ON public.pdi_acciones;
CREATE TRIGGER trg_pdi_acciones_updated_at
  BEFORE UPDATE ON public.pdi_acciones
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

COMMENT ON TABLE public.pdi_acciones IS
  'Acciones estructuradas del PDI 70/20/10 vinculadas a planes_desarrollo, competencias_maestras y snapshots Nine Box. Coexiste con las columnas jsonb acciones_70/20/10 en planes_desarrollo durante la transición.';

-- -----------------------------------------------------------------------------
-- 7. Extensiones aditivas en tablas existentes (sin eliminar ni romper nada)
-- -----------------------------------------------------------------------------
ALTER TABLE public.evaluaciones_asignaciones
  ADD COLUMN IF NOT EXISTS ciclo_id uuid REFERENCES public.evaluacion_ciclos(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_evaluaciones_asignaciones_ciclo_instrumento
  ON public.evaluaciones_asignaciones (ciclo_id, instrumento_id);

COMMENT ON COLUMN public.evaluaciones_asignaciones.ciclo_id IS
  'Vínculo opcional al ciclo de evaluación. NOTA ETAPA 5: el índice uq_asignaciones_postulacion_instrumento actual impide duplicar (postulacion_id, instrumento_id) entre ciclos distintos; en Etapa 5 reemplazar de forma compatible por dos índices parciales (uno para ciclo_id IS NULL y otro para ciclo_id IS NOT NULL).';

ALTER TABLE public.resultados_talento
  ADD COLUMN IF NOT EXISTS snapshot_vigente_id uuid REFERENCES public.nine_box_snapshots(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS ciclo_id uuid REFERENCES public.evaluacion_ciclos(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_resultados_talento_snapshot_vigente_id
  ON public.resultados_talento (snapshot_vigente_id);
CREATE INDEX IF NOT EXISTS idx_resultados_talento_ciclo_id
  ON public.resultados_talento (ciclo_id);

COMMENT ON COLUMN public.resultados_talento.snapshot_vigente_id IS
  'Proyección compatible hacia el snapshot vigente en nine_box_snapshots para no romper lecturas existentes.';

-- -----------------------------------------------------------------------------
-- 8. Grants y políticas RLS para los 4 roles
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'competencias_maestras',
    'competencias_dimension_mapeo',
    'programas_talento',
    'perfiles_objetivo_competencias',
    'nine_box_configuraciones',
    'nine_box_config_instrumentos',
    'evaluacion_ciclos',
    'participantes_kpis_operativos',
    'nine_box_snapshots',
    'pdi_acciones'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', tbl);
    EXECUTE format('GRANT ALL PRIVILEGES ON public.%I TO service_role', tbl);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon', tbl);
  END LOOP;
END $$;

-- competencias_maestras (sin acceso para evaluador/postulante)
DROP POLICY IF EXISTS "comp_maestras_select_staff" ON public.competencias_maestras;
CREATE POLICY "comp_maestras_select_staff"
  ON public.competencias_maestras FOR SELECT
  TO authenticated
  USING ((SELECT private.current_user_role()) IN ('admin', 'desarrollador'));

DROP POLICY IF EXISTS "comp_maestras_admin_insert" ON public.competencias_maestras;
CREATE POLICY "comp_maestras_admin_insert"
  ON public.competencias_maestras FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.current_user_role()) = 'admin');

DROP POLICY IF EXISTS "comp_maestras_admin_update" ON public.competencias_maestras;
CREATE POLICY "comp_maestras_admin_update"
  ON public.competencias_maestras FOR UPDATE
  TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin')
  WITH CHECK ((SELECT private.current_user_role()) = 'admin');

DROP POLICY IF EXISTS "comp_maestras_admin_delete" ON public.competencias_maestras;
CREATE POLICY "comp_maestras_admin_delete"
  ON public.competencias_maestras FOR DELETE
  TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin');

-- competencias_dimension_mapeo (sin acceso para evaluador/postulante)
DROP POLICY IF EXISTS "comp_dim_mapeo_select_staff" ON public.competencias_dimension_mapeo;
CREATE POLICY "comp_dim_mapeo_select_staff"
  ON public.competencias_dimension_mapeo FOR SELECT
  TO authenticated
  USING ((SELECT private.current_user_role()) IN ('admin', 'desarrollador'));

DROP POLICY IF EXISTS "comp_dim_mapeo_admin_insert" ON public.competencias_dimension_mapeo;
CREATE POLICY "comp_dim_mapeo_admin_insert"
  ON public.competencias_dimension_mapeo FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.current_user_role()) = 'admin');

DROP POLICY IF EXISTS "comp_dim_mapeo_admin_update" ON public.competencias_dimension_mapeo;
CREATE POLICY "comp_dim_mapeo_admin_update"
  ON public.competencias_dimension_mapeo FOR UPDATE
  TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin')
  WITH CHECK ((SELECT private.current_user_role()) = 'admin');

DROP POLICY IF EXISTS "comp_dim_mapeo_admin_delete" ON public.competencias_dimension_mapeo;
CREATE POLICY "comp_dim_mapeo_admin_delete"
  ON public.competencias_dimension_mapeo FOR DELETE
  TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin');

-- programas_talento (sin acceso para postulante)
DROP POLICY IF EXISTS "programas_talento_select_by_role" ON public.programas_talento;
CREATE POLICY "programas_talento_select_by_role"
  ON public.programas_talento FOR SELECT
  TO authenticated
  USING (
    (SELECT private.current_user_role()) IN ('admin', 'desarrollador')
    OR (
      estado = 'activo'
      AND (SELECT private.current_user_role()) = 'evaluador'
    )
  );

DROP POLICY IF EXISTS "programas_talento_admin_insert" ON public.programas_talento;
CREATE POLICY "programas_talento_admin_insert"
  ON public.programas_talento FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.current_user_role()) = 'admin');

DROP POLICY IF EXISTS "programas_talento_admin_update" ON public.programas_talento;
CREATE POLICY "programas_talento_admin_update"
  ON public.programas_talento FOR UPDATE
  TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin')
  WITH CHECK ((SELECT private.current_user_role()) = 'admin');

DROP POLICY IF EXISTS "programas_talento_admin_delete" ON public.programas_talento;
CREATE POLICY "programas_talento_admin_delete"
  ON public.programas_talento FOR DELETE
  TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin');

-- perfiles_objetivo_competencias (sin acceso para evaluador/postulante)
DROP POLICY IF EXISTS "perfiles_objetivo_select_staff" ON public.perfiles_objetivo_competencias;
CREATE POLICY "perfiles_objetivo_select_staff"
  ON public.perfiles_objetivo_competencias FOR SELECT
  TO authenticated
  USING ((SELECT private.current_user_role()) IN ('admin', 'desarrollador'));

DROP POLICY IF EXISTS "perfiles_objetivo_admin_insert" ON public.perfiles_objetivo_competencias;
CREATE POLICY "perfiles_objetivo_admin_insert"
  ON public.perfiles_objetivo_competencias FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.current_user_role()) = 'admin');

DROP POLICY IF EXISTS "perfiles_objetivo_admin_update" ON public.perfiles_objetivo_competencias;
CREATE POLICY "perfiles_objetivo_admin_update"
  ON public.perfiles_objetivo_competencias FOR UPDATE
  TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin')
  WITH CHECK ((SELECT private.current_user_role()) = 'admin');

DROP POLICY IF EXISTS "perfiles_objetivo_admin_delete" ON public.perfiles_objetivo_competencias;
CREATE POLICY "perfiles_objetivo_admin_delete"
  ON public.perfiles_objetivo_competencias FOR DELETE
  TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin');

-- nine_box_configuraciones (validar/archivar/escribir exclusivo de admin; sin acceso evaluador/postulante)
DROP POLICY IF EXISTS "nine_box_config_select_staff" ON public.nine_box_configuraciones;
CREATE POLICY "nine_box_config_select_staff"
  ON public.nine_box_configuraciones FOR SELECT
  TO authenticated
  USING ((SELECT private.current_user_role()) IN ('admin', 'desarrollador'));

DROP POLICY IF EXISTS "nine_box_config_admin_insert" ON public.nine_box_configuraciones;
CREATE POLICY "nine_box_config_admin_insert"
  ON public.nine_box_configuraciones FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.current_user_role()) = 'admin');

DROP POLICY IF EXISTS "nine_box_config_admin_update" ON public.nine_box_configuraciones;
CREATE POLICY "nine_box_config_admin_update"
  ON public.nine_box_configuraciones FOR UPDATE
  TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin')
  WITH CHECK ((SELECT private.current_user_role()) = 'admin');

DROP POLICY IF EXISTS "nine_box_config_admin_delete" ON public.nine_box_configuraciones;
CREATE POLICY "nine_box_config_admin_delete"
  ON public.nine_box_configuraciones FOR DELETE
  TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin');

-- nine_box_config_instrumentos (escritura exclusiva de admin; sin acceso evaluador/postulante)
DROP POLICY IF EXISTS "nine_box_cfg_inst_select_staff" ON public.nine_box_config_instrumentos;
CREATE POLICY "nine_box_cfg_inst_select_staff"
  ON public.nine_box_config_instrumentos FOR SELECT
  TO authenticated
  USING ((SELECT private.current_user_role()) IN ('admin', 'desarrollador'));

DROP POLICY IF EXISTS "nine_box_cfg_inst_admin_insert" ON public.nine_box_config_instrumentos;
CREATE POLICY "nine_box_cfg_inst_admin_insert"
  ON public.nine_box_config_instrumentos FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.current_user_role()) = 'admin');

DROP POLICY IF EXISTS "nine_box_cfg_inst_admin_update" ON public.nine_box_config_instrumentos;
CREATE POLICY "nine_box_cfg_inst_admin_update"
  ON public.nine_box_config_instrumentos FOR UPDATE
  TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin')
  WITH CHECK ((SELECT private.current_user_role()) = 'admin');

DROP POLICY IF EXISTS "nine_box_cfg_inst_admin_delete" ON public.nine_box_config_instrumentos;
CREATE POLICY "nine_box_cfg_inst_admin_delete"
  ON public.nine_box_config_instrumentos FOR DELETE
  TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin');

-- evaluacion_ciclos (sin acceso para postulante)
DROP POLICY IF EXISTS "eval_ciclos_select_by_role" ON public.evaluacion_ciclos;
CREATE POLICY "eval_ciclos_select_by_role"
  ON public.evaluacion_ciclos FOR SELECT
  TO authenticated
  USING (
    (SELECT private.current_user_role()) IN ('admin', 'desarrollador')
    OR (
      (SELECT private.current_user_role()) = 'evaluador'
      AND estado IN ('abierto', 'cerrado')
    )
  );

DROP POLICY IF EXISTS "eval_ciclos_staff_insert" ON public.evaluacion_ciclos;
CREATE POLICY "eval_ciclos_staff_insert"
  ON public.evaluacion_ciclos FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.current_user_role()) IN ('admin', 'desarrollador'));

DROP POLICY IF EXISTS "eval_ciclos_staff_update" ON public.evaluacion_ciclos;
CREATE POLICY "eval_ciclos_staff_update"
  ON public.evaluacion_ciclos FOR UPDATE
  TO authenticated
  USING ((SELECT private.current_user_role()) IN ('admin', 'desarrollador'))
  WITH CHECK ((SELECT private.current_user_role()) IN ('admin', 'desarrollador'));

DROP POLICY IF EXISTS "eval_ciclos_admin_delete" ON public.evaluacion_ciclos;
CREATE POLICY "eval_ciclos_admin_delete"
  ON public.evaluacion_ciclos FOR DELETE
  TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin');

-- participantes_kpis_operativos (sin acceso para evaluador/postulante)
DROP POLICY IF EXISTS "kpis_op_select_staff" ON public.participantes_kpis_operativos;
CREATE POLICY "kpis_op_select_staff"
  ON public.participantes_kpis_operativos FOR SELECT
  TO authenticated
  USING ((SELECT private.current_user_role()) IN ('admin', 'desarrollador'));

DROP POLICY IF EXISTS "kpis_op_staff_insert" ON public.participantes_kpis_operativos;
CREATE POLICY "kpis_op_staff_insert"
  ON public.participantes_kpis_operativos FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.current_user_role()) IN ('admin', 'desarrollador'));

DROP POLICY IF EXISTS "kpis_op_staff_update" ON public.participantes_kpis_operativos;
CREATE POLICY "kpis_op_staff_update"
  ON public.participantes_kpis_operativos FOR UPDATE
  TO authenticated
  USING ((SELECT private.current_user_role()) IN ('admin', 'desarrollador'))
  WITH CHECK ((SELECT private.current_user_role()) IN ('admin', 'desarrollador'));

DROP POLICY IF EXISTS "kpis_op_admin_delete" ON public.participantes_kpis_operativos;
CREATE POLICY "kpis_op_admin_delete"
  ON public.participantes_kpis_operativos FOR DELETE
  TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin');

-- nine_box_snapshots (evaluador solo su agencia; postulante sin acceso)
DROP POLICY IF EXISTS "nine_box_snap_select_by_role" ON public.nine_box_snapshots;
CREATE POLICY "nine_box_snap_select_by_role"
  ON public.nine_box_snapshots FOR SELECT
  TO authenticated
  USING (
    (SELECT private.current_user_role()) IN ('admin', 'desarrollador')
    OR (
      (SELECT private.current_user_role()) = 'evaluador'
      AND (
        evaluador_snapshot_id = (SELECT private.current_usuario_id())
        OR (
          (SELECT private.current_user_agencia()) IS NOT NULL
          AND agencia_snapshot = (SELECT private.current_user_agencia())
        )
      )
    )
  );

DROP POLICY IF EXISTS "nine_box_snap_staff_insert" ON public.nine_box_snapshots;
CREATE POLICY "nine_box_snap_staff_insert"
  ON public.nine_box_snapshots FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.current_user_role()) IN ('admin', 'desarrollador'));

DROP POLICY IF EXISTS "nine_box_snap_staff_update" ON public.nine_box_snapshots;
CREATE POLICY "nine_box_snap_staff_update"
  ON public.nine_box_snapshots FOR UPDATE
  TO authenticated
  USING ((SELECT private.current_user_role()) IN ('admin', 'desarrollador'))
  WITH CHECK ((SELECT private.current_user_role()) IN ('admin', 'desarrollador'));

DROP POLICY IF EXISTS "nine_box_snap_admin_delete" ON public.nine_box_snapshots;
CREATE POLICY "nine_box_snap_admin_delete"
  ON public.nine_box_snapshots FOR DELETE
  TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin');

-- planes_desarrollo: ampliar SELECT para evaluador acotado a su agencia (mismo patrón que postulaciones)
DROP POLICY IF EXISTS "planes_select_by_role" ON public.planes_desarrollo;
CREATE POLICY "planes_select_by_role"
  ON public.planes_desarrollo FOR SELECT
  TO authenticated
  USING (
    (SELECT private.current_user_role()) IN ('admin', 'desarrollador')
    OR (
      (SELECT private.current_user_role()) = 'evaluador'
      AND (
        EXISTS (
          SELECT 1
          FROM public.postulaciones p
          WHERE p.id = planes_desarrollo.postulacion_id
            AND (
              p.encargado_asignado_id = (SELECT private.current_usuario_id())
              OR (
                (SELECT private.current_user_agencia()) IS NOT NULL
                AND p.agencia_snapshot = (SELECT private.current_user_agencia())
              )
            )
        )
        OR (
          planes_desarrollo.postulacion_id IS NULL
          AND EXISTS (
            SELECT 1
            FROM public.padron_colaboradores pc
            WHERE pc.id = planes_desarrollo.colaborador_id
              AND (
                pc.encargado_id = (SELECT private.current_usuario_id())
                OR (
                  (SELECT private.current_user_agencia()) IS NOT NULL
                  AND pc.agencia_sede = (SELECT private.current_user_agencia())
                )
              )
          )
        )
      )
    )
    OR colaborador_id = (SELECT private.current_colaborador_id())
  );

-- pdi_acciones (evaluador solo planes de su agencia; postulante sin acceso hasta confirmación D&A)
DROP POLICY IF EXISTS "pdi_acciones_select_by_role" ON public.pdi_acciones;
CREATE POLICY "pdi_acciones_select_by_role"
  ON public.pdi_acciones FOR SELECT
  TO authenticated
  USING (
    (SELECT private.current_user_role()) IN ('admin', 'desarrollador')
    OR (
      (SELECT private.current_user_role()) = 'evaluador'
      AND EXISTS (
        SELECT 1
        FROM public.planes_desarrollo pd
        WHERE pd.id = pdi_acciones.plan_id
          AND (
            EXISTS (
              SELECT 1
              FROM public.postulaciones p
              WHERE p.id = pd.postulacion_id
                AND (
                  p.encargado_asignado_id = (SELECT private.current_usuario_id())
                  OR (
                    (SELECT private.current_user_agencia()) IS NOT NULL
                    AND p.agencia_snapshot = (SELECT private.current_user_agencia())
                  )
                )
            )
            OR (
              pd.postulacion_id IS NULL
              AND EXISTS (
                SELECT 1
                FROM public.padron_colaboradores pc
                WHERE pc.id = pd.colaborador_id
                  AND (
                    pc.encargado_id = (SELECT private.current_usuario_id())
                    OR (
                      (SELECT private.current_user_agencia()) IS NOT NULL
                      AND pc.agencia_sede = (SELECT private.current_user_agencia())
                    )
                  )
              )
            )
          )
      )
    )
  );

DROP POLICY IF EXISTS "pdi_acciones_staff_insert" ON public.pdi_acciones;
CREATE POLICY "pdi_acciones_staff_insert"
  ON public.pdi_acciones FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.current_user_role()) IN ('admin', 'desarrollador'));

DROP POLICY IF EXISTS "pdi_acciones_staff_update" ON public.pdi_acciones;
CREATE POLICY "pdi_acciones_staff_update"
  ON public.pdi_acciones FOR UPDATE
  TO authenticated
  USING ((SELECT private.current_user_role()) IN ('admin', 'desarrollador'))
  WITH CHECK ((SELECT private.current_user_role()) IN ('admin', 'desarrollador'));

DROP POLICY IF EXISTS "pdi_acciones_admin_delete" ON public.pdi_acciones;
CREATE POLICY "pdi_acciones_admin_delete"
  ON public.pdi_acciones FOR DELETE
  TO authenticated
  USING ((SELECT private.current_user_role()) = 'admin');

-- -----------------------------------------------------------------------------
-- 9. Seeds exclusivamente estructurales (sin pesos, cortes ni reglas definitivas)
-- -----------------------------------------------------------------------------
INSERT INTO public.programas_talento (
  codigo,
  nombre,
  puesto_origen,
  puesto_destino,
  ruta_id,
  estado,
  descripcion
)
VALUES
  (
    'COUNTER_A_ENCARGADO',
    'Programa Counter a Encargado de Agencia',
    'COUNTER - ATC',
    'ENCARGADO DE AGENCIA',
    (
      SELECT r.id
      FROM public.rutas_carrera r
      WHERE r.puesto_origen = 'COUNTER - ATC'
        AND r.puesto_destino = 'ENCARGADO DE AGENCIA'
      LIMIT 1
    ),
    'activo',
    'Programa inicial de movilidad interna desde Counter ATC hacia Encargado de Agencia.'
  ),
  (
    'ENCARGADO_A_SUPERVISOR',
    'Programa Encargado de Agencia a Supervisor de Zona',
    'ENCARGADO DE AGENCIA',
    'SUPERVISOR DE ZONA',
    (
      SELECT r.id
      FROM public.rutas_carrera r
      WHERE upper(r.puesto_origen) = 'ENCARGADO DE AGENCIA'
        AND upper(r.puesto_destino) = 'SUPERVISOR DE ZONA'
      LIMIT 1
    ),
    'borrador',
    'Programa futuro de movilidad desde Encargado de Agencia hacia Supervisor de Zona (en borrador).'
  )
ON CONFLICT (codigo) DO NOTHING;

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
  notas_comite
)
SELECT
  p.id,
  1,
  'pendiente_definicion',
  NULL,
  NULL,
  false,
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  NULL,
  'Versión estructural inicial sin pesos, cortes ni reglas definitivas. Pendiente de validación por D&A.'
FROM public.programas_talento p
WHERE p.codigo IN ('COUNTER_A_ENCARGADO', 'ENCARGADO_A_SUPERVISOR')
ON CONFLICT (programa_id, version) DO NOTHING;

INSERT INTO public.nine_box_config_instrumentos (
  configuracion_id,
  instrumento_id,
  rol_en_modelo,
  peso,
  obligatorio_para_ubicar,
  notas
)
SELECT
  cfg.id,
  inst.id,
  seed.rol_en_modelo,
  NULL,
  false,
  seed.notas
FROM (
  VALUES
    ('COUNTER_A_ENCARGADO', 'EVA-001', 'eje_y', 'Propuesta inicial: Potencial (peso pendiente de D&A).'),
    ('COUNTER_A_ENCARGADO', 'EVA-002', 'alerta_riesgo', 'Propuesta inicial: riesgo de barreras; tratamiento exacto pendiente de D&A.'),
    ('COUNTER_A_ENCARGADO', 'EVA-003', 'solo_brechas_pdi', 'Propuesta inicial: complementaria conductual para brechas/PDI.'),
    ('COUNTER_A_ENCARGADO', 'EVA-004', 'eje_y', 'Propuesta inicial: competencias de Encargado de Agencia.'),
    ('COUNTER_A_ENCARGADO', 'EVA-005', 'solo_brechas_pdi', 'Propuesta inicial: conocimientos técnicos para brechas/PDI.'),
    ('COUNTER_A_ENCARGADO', 'EVA-006', 'eje_x', 'Propuesta inicial: desempeño actual (peso pendiente de D&A).'),
    ('COUNTER_A_ENCARGADO', 'EVA-007', 'excluido', 'Excluido en Counter -> Encargado (corresponde a Supervisor de Zona).'),
    ('ENCARGADO_A_SUPERVISOR', 'EVA-001', 'eje_y', 'Propuesta inicial: Potencial (peso pendiente de D&A).'),
    ('ENCARGADO_A_SUPERVISOR', 'EVA-002', 'alerta_riesgo', 'Propuesta inicial: riesgo de barreras; tratamiento exacto pendiente de D&A.'),
    ('ENCARGADO_A_SUPERVISOR', 'EVA-003', 'solo_brechas_pdi', 'Propuesta inicial: complementaria conductual para brechas/PDI.'),
    ('ENCARGADO_A_SUPERVISOR', 'EVA-004', 'excluido', 'Excluido en Encargado -> Supervisor (corresponde a Encargado de Agencia).'),
    ('ENCARGADO_A_SUPERVISOR', 'EVA-005', 'solo_brechas_pdi', 'Propuesta inicial: conocimientos técnicos para brechas/PDI.'),
    ('ENCARGADO_A_SUPERVISOR', 'EVA-006', 'eje_x', 'Propuesta inicial: desempeño actual (peso pendiente de D&A).'),
    ('ENCARGADO_A_SUPERVISOR', 'EVA-007', 'eje_y', 'Propuesta inicial: competencias de Supervisor de Zona.')
) AS seed(programa_codigo, instrumento_codigo, rol_en_modelo, notas)
JOIN public.programas_talento prog ON prog.codigo = seed.programa_codigo
JOIN public.nine_box_configuraciones cfg ON cfg.programa_id = prog.id AND cfg.version = 1
JOIN public.evaluaciones_instrumentos inst ON inst.codigo = seed.instrumento_codigo
ON CONFLICT (configuracion_id, instrumento_id) DO NOTHING;
