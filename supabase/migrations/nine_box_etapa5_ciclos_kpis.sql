-- =============================================================================
-- EVOLU: Etapa 5 - Ciclos de reevaluación, inmutabilidad de KPIs externos,
--        3 índices parciales en evaluaciones_asignaciones y RPC atómico
--        emitir_nine_box_snapshot
-- Archivo: supabase/migrations/nine_box_etapa5_ciclos_kpis.sql
-- Migración aditiva e idempotente. Sin datos ficticios de prueba.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Reemplazo seguro de uq_asignaciones_postulacion_instrumento por 3 índices
--    parciales (legacy sin ciclo + con postulación/ciclo + directo sin postulación)
-- -----------------------------------------------------------------------------
DROP INDEX IF EXISTS public.uq_asignaciones_postulacion_instrumento;

CREATE UNIQUE INDEX IF NOT EXISTS uq_asignaciones_postulacion_instrumento_legacy
  ON public.evaluaciones_asignaciones (postulacion_id, instrumento_id)
  WHERE postulacion_id IS NOT NULL AND ciclo_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_asignaciones_postulacion_instrumento_ciclo
  ON public.evaluaciones_asignaciones (postulacion_id, instrumento_id, ciclo_id)
  WHERE postulacion_id IS NOT NULL AND ciclo_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_asignaciones_colaborador_instrumento_ciclo
  ON public.evaluaciones_asignaciones (colaborador_id, instrumento_id, ciclo_id)
  WHERE postulacion_id IS NULL AND ciclo_id IS NOT NULL;

COMMENT ON COLUMN public.evaluaciones_asignaciones.ciclo_id IS
  'Vínculo opcional al ciclo de evaluación. Protegido por 3 índices parciales únicos: legacy (postulacion_id, instrumento_id | ciclo_id IS NULL), expediente por ciclo (postulacion_id, instrumento_id, ciclo_id | ambos NOT NULL) y directo por ciclo (colaborador_id, instrumento_id, ciclo_id | postulacion_id IS NULL AND ciclo_id IS NOT NULL).';

-- -----------------------------------------------------------------------------
-- 2. Reafirmar inmutabilidad estricta en nine_box_snapshots sobre ciclo cerrado
--    (permite ÚNICAMENTE es_vigente: true -> false sin alterar ninguna otra columna)
-- -----------------------------------------------------------------------------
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
    IF OLD.es_vigente = true
       AND NEW.es_vigente = false
       AND (pg_catalog.to_jsonb(NEW) - ARRAY['es_vigente', 'updated_at'])
           = (pg_catalog.to_jsonb(OLD) - ARRAY['es_vigente', 'updated_at'])
    THEN
      RETURN NEW;
    END IF;

    RAISE EXCEPTION 'No se puede modificar un snapshot de Nine Box de un ciclo cerrado (ciclo_id=%). Solo se permite desmarcar es_vigente=false sin cambiar ninguna otra columna.', OLD.ciclo_id;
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

-- -----------------------------------------------------------------------------
-- 3. Protección de participantes_kpis_operativos cuando el ciclo está cerrado
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.prevent_mutate_closed_cycle_kpi()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_old_estado text;
  v_new_estado text;
BEGIN
  IF TG_OP = 'INSERT' THEN
    SELECT c.estado INTO v_new_estado
    FROM public.evaluacion_ciclos c
    WHERE c.id = NEW.ciclo_id;

    IF v_new_estado = 'cerrado' THEN
      RAISE EXCEPTION 'No se pueden registrar KPIs operativos en un ciclo cerrado (ciclo_id=%).', NEW.ciclo_id;
    END IF;
    RETURN NEW;
  END IF;

  SELECT c.estado INTO v_old_estado
  FROM public.evaluacion_ciclos c
  WHERE c.id = OLD.ciclo_id;

  IF TG_OP = 'DELETE' THEN
    IF v_old_estado = 'cerrado' THEN
      RAISE EXCEPTION 'No se pueden eliminar KPIs operativos de un ciclo cerrado (ciclo_id=%).', OLD.ciclo_id;
    END IF;
    RETURN OLD;
  END IF;

  -- TG_OP = 'UPDATE'
  IF v_old_estado = 'cerrado' THEN
    RAISE EXCEPTION 'No se pueden modificar KPIs operativos de un ciclo cerrado (ciclo_id=%).', OLD.ciclo_id;
  END IF;

  IF NEW.ciclo_id IS DISTINCT FROM OLD.ciclo_id THEN
    SELECT c.estado INTO v_new_estado
    FROM public.evaluacion_ciclos c
    WHERE c.id = NEW.ciclo_id;

    IF v_new_estado = 'cerrado' THEN
      RAISE EXCEPTION 'No se puede mover un KPI operativo hacia un ciclo cerrado (ciclo_id=%).', NEW.ciclo_id;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.prevent_mutate_closed_cycle_kpi() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.prevent_mutate_closed_cycle_kpi() TO authenticated, service_role;

DROP TRIGGER IF EXISTS trg_kpis_operativos_inmutabilidad ON public.participantes_kpis_operativos;
CREATE TRIGGER trg_kpis_operativos_inmutabilidad
  BEFORE INSERT OR UPDATE OR DELETE ON public.participantes_kpis_operativos
  FOR EACH ROW EXECUTE FUNCTION public.prevent_mutate_closed_cycle_kpi();

COMMENT ON FUNCTION public.prevent_mutate_closed_cycle_kpi() IS
  'Impide INSERT/UPDATE/DELETE en participantes_kpis_operativos cuando el evaluacion_ciclos asociado tiene estado cerrado.';

-- -----------------------------------------------------------------------------
-- 4. RPC atómico para emitir un snapshot Nine Box (SECURITY INVOKER)
--    Retira es_vigente=true previo e inserta el nuevo en UNA sola transacción.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.emitir_nine_box_snapshot(
  p_programa_id uuid,
  p_ciclo_id uuid,
  p_configuracion_id uuid,
  p_colaborador_id uuid,
  p_postulacion_id uuid DEFAULT NULL,
  p_agencia_snapshot text DEFAULT NULL,
  p_evaluador_snapshot_id uuid DEFAULT NULL,
  p_desempeno_pct numeric DEFAULT NULL,
  p_potencial_pct numeric DEFAULT NULL,
  p_riesgo_barreras_pct numeric DEFAULT NULL,
  p_barreras_favorable_pct numeric DEFAULT NULL,
  p_cuadrante_calculado text DEFAULT NULL,
  p_readiness_calculado text DEFAULT NULL,
  p_estado_completitud text DEFAULT 'sin_datos',
  p_confianza_evidencia_pct numeric DEFAULT NULL,
  p_faltantes jsonb DEFAULT '[]'::jsonb,
  p_detalle_por_instrumento jsonb DEFAULT '{}'::jsonb,
  p_detalle_por_competencia jsonb DEFAULT '{}'::jsonb
)
RETURNS TABLE(snapshot_id uuid, retiro_vigente_previo boolean)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_ciclo_estado text;
  v_ciclo_programa uuid;
  v_cfg_estado text;
  v_cfg_programa uuid;
  v_retired_count integer := 0;
  v_new_id uuid;
BEGIN
  -- 1. Validar ciclo abierto y perteneciente al programa
  SELECT c.estado, c.programa_id
    INTO v_ciclo_estado, v_ciclo_programa
  FROM public.evaluacion_ciclos c
  WHERE c.id = p_ciclo_id;

  IF v_ciclo_estado IS NULL THEN
    RAISE EXCEPTION 'El ciclo indicado no existe (ciclo_id=%).', p_ciclo_id;
  END IF;
  IF v_ciclo_programa IS DISTINCT FROM p_programa_id THEN
    RAISE EXCEPTION 'El ciclo no pertenece al programa indicado.';
  END IF;
  IF v_ciclo_estado <> 'abierto' THEN
    RAISE EXCEPTION 'Solo se pueden emitir snapshots oficiales en ciclos con estado abierto (actual: %).', v_ciclo_estado;
  END IF;

  -- 2. Validar configuración metodológica oficialmente validada
  SELECT cfg.estado_definicion, cfg.programa_id
    INTO v_cfg_estado, v_cfg_programa
  FROM public.nine_box_configuraciones cfg
  WHERE cfg.id = p_configuracion_id;

  IF v_cfg_estado IS NULL THEN
    RAISE EXCEPTION 'La configuración metodológica indicada no existe (configuracion_id=%).', p_configuracion_id;
  END IF;
  IF v_cfg_programa IS DISTINCT FROM p_programa_id THEN
    RAISE EXCEPTION 'La configuración metodológica no pertenece al programa indicado.';
  END IF;
  IF v_cfg_estado <> 'validado' THEN
    RAISE EXCEPTION 'Solo se pueden emitir snapshots oficiales con una configuración en estado validado (actual: %).', v_cfg_estado;
  END IF;

  -- 3. Retirar marca es_vigente previa (atómico; permitido incluso si pertenece a ciclo cerrado)
  UPDATE public.nine_box_snapshots s
  SET es_vigente = false
  WHERE s.programa_id = p_programa_id
    AND s.colaborador_id = p_colaborador_id
    AND s.es_vigente = true;

  GET DIAGNOSTICS v_retired_count = ROW_COUNT;

  -- 4. Insertar nuevo snapshot vigente dentro de la misma transacción
  INSERT INTO public.nine_box_snapshots (
    programa_id,
    ciclo_id,
    configuracion_id,
    colaborador_id,
    postulacion_id,
    agencia_snapshot,
    evaluador_snapshot_id,
    desempeno_pct,
    potencial_pct,
    riesgo_barreras_pct,
    barreras_favorable_pct,
    cuadrante_calculado,
    readiness_calculado,
    estado_completitud,
    confianza_evidencia_pct,
    faltantes,
    detalle_por_instrumento,
    detalle_por_competencia,
    es_vigente
  )
  VALUES (
    p_programa_id,
    p_ciclo_id,
    p_configuracion_id,
    p_colaborador_id,
    p_postulacion_id,
    p_agencia_snapshot,
    p_evaluador_snapshot_id,
    p_desempeno_pct,
    p_potencial_pct,
    p_riesgo_barreras_pct,
    p_barreras_favorable_pct,
    p_cuadrante_calculado,
    p_readiness_calculado,
    p_estado_completitud,
    p_confianza_evidencia_pct,
    COALESCE(p_faltantes, '[]'::jsonb),
    COALESCE(p_detalle_por_instrumento, '{}'::jsonb),
    COALESCE(p_detalle_por_competencia, '{}'::jsonb),
    true
  )
  RETURNING id INTO v_new_id;

  RETURN QUERY SELECT v_new_id, (v_retired_count > 0);
END;
$$;

REVOKE ALL ON FUNCTION public.emitir_nine_box_snapshot(
  uuid, uuid, uuid, uuid, uuid, text, uuid,
  numeric, numeric, numeric, numeric, text, text, text, numeric,
  jsonb, jsonb, jsonb
) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.emitir_nine_box_snapshot(
  uuid, uuid, uuid, uuid, uuid, text, uuid,
  numeric, numeric, numeric, numeric, text, text, text, numeric,
  jsonb, jsonb, jsonb
) TO authenticated, service_role;

COMMENT ON FUNCTION public.emitir_nine_box_snapshot IS
  'Emite de forma atómica un snapshot vigente en nine_box_snapshots (retirando es_vigente=true previo en la misma transacción). Exige ciclo abierto y configuración validada.';
