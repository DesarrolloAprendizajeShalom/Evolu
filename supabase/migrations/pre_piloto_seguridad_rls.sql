-- ============================================================================
-- EVOLU — Sprint Pre-Piloto: Endurecimiento RLS e Integridad de Evaluaciones
-- Archivo: supabase/migrations/pre_piloto_seguridad_rls.sql
-- ESTADO: PREPARADO PARA REVISIÓN (NO APLICADO EN SUPABASE TODAVÍA)
--
-- Cambios incluidos:
-- 1. evaluaciones_asignaciones:
--    - SELECT: 'postulante' solo puede ver filas asignadas a su propio rol
--      (responsable_rol = 'postulante'; nunca EVA-003/004/005/006/007).
--    - UPDATE: restringido a ('admin', 'desarrollador'). Las mutaciones de
--      inicio/envío de postulante y evaluador se ejecutan exclusivamente en
--      Server Actions verificadas (evaluaciones/actions.ts) con adminClient
--      tras validar pertenencia, rol efectivo y estado vía RLS SELECT.
-- 2. evaluaciones_respuestas:
--    - INSERT / UPDATE: restringidos a ('admin', 'desarrollador'). Impide
--      alteración directa de puntaje_literal, es_alerta_critica o respuestas de
--      asignaciones ya completadas vía PostgREST.
--    - SELECT: hereda el filtro endurecido de evaluaciones_asignaciones.
-- 3. evaluaciones_alternativas:
--    - SELECT directo en tabla restringido a ('admin', 'desarrollador') para
--      impedir exposición de la columna puntaje a postulante/evaluador vía
--      PostgREST. El corredor (getEvaluacionEjecucionData) sirve las opciones
--      server-side y oculta puntaje para postulante.
-- 4. pdi_seguimientos:
--    - SELECT: añade alcance por agencia/encargo para 'evaluador' (igual que
--      pdi_acciones_select_by_role). NO habilita pdi_acciones para postulante.
-- 5. postulaciones:
--    - Sin cambios en postulaciones_insert_by_role (evaluador bloqueado en UI
--      en /oportunidades según decisión del Sprint Pre-Piloto).
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. evaluaciones_asignaciones: SELECT acotado por rol efectivo para postulante
--    y UPDATE exclusivo de staff (admin / desarrollador).
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "asignaciones_select_by_role" ON public.evaluaciones_asignaciones;
CREATE POLICY "asignaciones_select_by_role"
  ON public.evaluaciones_asignaciones FOR SELECT
  TO authenticated
  USING (
    (SELECT private.current_user_role()) IN ('admin', 'desarrollador')
    OR (
      (SELECT private.current_user_role()) = 'evaluador'
      AND COALESCE(
        responsable_rol,
        (SELECT i.responsable_rol FROM public.evaluaciones_instrumentos i WHERE i.id = instrumento_id)
      ) = 'evaluador'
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
      AND COALESCE(
        responsable_rol,
        (SELECT i.responsable_rol FROM public.evaluaciones_instrumentos i WHERE i.id = instrumento_id)
      ) = 'postulante'
    )
  );

DROP POLICY IF EXISTS "asignaciones_update_by_role" ON public.evaluaciones_asignaciones;
CREATE POLICY "asignaciones_update_by_role"
  ON public.evaluaciones_asignaciones FOR UPDATE
  TO authenticated
  USING ((SELECT private.current_user_role()) IN ('admin', 'desarrollador'))
  WITH CHECK ((SELECT private.current_user_role()) IN ('admin', 'desarrollador'));

-- ----------------------------------------------------------------------------
-- 2. evaluaciones_respuestas: INSERT y UPDATE exclusivos de staff
--    (evita manipulación directa de puntaje_literal o respuestas cerradas).
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "respuestas_insert_by_role" ON public.evaluaciones_respuestas;
CREATE POLICY "respuestas_insert_by_role"
  ON public.evaluaciones_respuestas FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.current_user_role()) IN ('admin', 'desarrollador'));

DROP POLICY IF EXISTS "respuestas_update_by_role" ON public.evaluaciones_respuestas;
CREATE POLICY "respuestas_update_by_role"
  ON public.evaluaciones_respuestas FOR UPDATE
  TO authenticated
  USING ((SELECT private.current_user_role()) IN ('admin', 'desarrollador'))
  WITH CHECK ((SELECT private.current_user_role()) IN ('admin', 'desarrollador'));

-- ----------------------------------------------------------------------------
-- 3. evaluaciones_alternativas: SELECT directo solo para staff
--    (bloquea exposición directa de columna 'puntaje' vía PostgREST).
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "alternativas_select_by_role" ON public.evaluaciones_alternativas;
CREATE POLICY "alternativas_select_by_role"
  ON public.evaluaciones_alternativas FOR SELECT
  TO authenticated
  USING ((SELECT private.current_user_role()) IN ('admin', 'desarrollador'));

-- ----------------------------------------------------------------------------
-- 4. pdi_seguimientos: añadir SELECT acotado por agencia/encargo para evaluador
--    (espejo de pdi_acciones_select_by_role; sin abrir pdi_acciones a postulante).
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "pdi_seg_select_by_role" ON public.pdi_seguimientos;
CREATE POLICY "pdi_seg_select_by_role"
  ON public.pdi_seguimientos FOR SELECT
  TO authenticated
  USING (
    (SELECT private.current_user_role()) IN ('admin', 'desarrollador')
    OR (
      (SELECT private.current_user_role()) = 'evaluador'
      AND EXISTS (
        SELECT 1
        FROM public.planes_desarrollo pd
        WHERE pd.id = pdi_seguimientos.plan_id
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
    OR EXISTS (
      SELECT 1
      FROM public.planes_desarrollo pd
      WHERE pd.id = pdi_seguimientos.plan_id
        AND pd.colaborador_id = (SELECT private.current_colaborador_id())
    )
  );

COMMIT;
