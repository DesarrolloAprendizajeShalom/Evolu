-- ============================================================================
-- Export idempotente desde BD viva (horitqdtfnyttcoxqkur)
-- Función: public.sync_padron_lote(...)
-- Sin alterar firma, seguridad (SECURITY DEFINER, search_path='') ni grants.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.sync_padron_lote(p_rows jsonb, p_origen text DEFAULT 'google_apps_script'::text, p_batch_id uuid DEFAULT gen_random_uuid(), p_lote_numero integer DEFAULT 1, p_total_lotes integer DEFAULT 1, p_errores_previos jsonb DEFAULT '[]'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_now timestamptz := now();
  v_batch_id uuid := COALESCE(p_batch_id, pg_catalog.gen_random_uuid());
  v_origen text := COALESCE(NULLIF(pg_catalog.btrim(p_origen), ''), 'google_apps_script');
  v_lote_numero integer := GREATEST(COALESCE(p_lote_numero, 1), 1);
  v_total_lotes integer := GREATEST(COALESCE(p_total_lotes, 1), 1);
  v_recibidas integer := 0;
  v_insertados integer := 0;
  v_actualizados integer := 0;
  v_cesados_padron integer := 0;
  v_usuarios_desactivados integer := 0;
  v_auth_ids_desactivar uuid[] := '{}';
  v_errores_sql jsonb := '[]'::jsonb;
  v_errores_prev jsonb := CASE WHEN p_errores_previos IS NOT NULL AND pg_catalog.jsonb_typeof(p_errores_previos) = 'array' THEN p_errores_previos ELSE '[]'::jsonb END;
  v_errores_totales jsonb := '[]'::jsonb;
  v_errores_count integer := 0;
BEGIN
  IF p_rows IS NULL OR pg_catalog.jsonb_typeof(p_rows) <> 'array' THEN
    RAISE EXCEPTION 'p_rows debe ser un arreglo JSON válido';
  END IF;

  v_recibidas := pg_catalog.jsonb_array_length(p_rows);

  WITH raw_rows AS (
    SELECT
      elem.ord,
      NULLIF(pg_catalog.regexp_replace(pg_catalog.btrim(COALESCE(elem.val->>'dni', '')), '\\s+', '', 'g'), '') AS dni,
      NULLIF(pg_catalog.btrim(COALESCE(elem.val->>'nombres_apellidos', '')), '') AS raw_nombre,
      NULLIF(pg_catalog.btrim(COALESCE(elem.val->>'primer_nombre', '')), '') AS primer_nombre,
      NULLIF(pg_catalog.btrim(COALESCE(elem.val->>'segundo_nombre', '')), '') AS segundo_nombre,
      NULLIF(pg_catalog.btrim(COALESCE(elem.val->>'apellido_paterno', '')), '') AS apellido_paterno,
      NULLIF(pg_catalog.btrim(COALESCE(elem.val->>'apellido_materno', '')), '') AS apellido_materno,
      NULLIF(pg_catalog.btrim(COALESCE(elem.val->>'puesto_actual', '')), '') AS raw_puesto,
      NULLIF(pg_catalog.btrim(COALESCE(elem.val->>'agencia_sede', '')), '') AS raw_agencia,
      NULLIF(pg_catalog.btrim(COALESCE(elem.val->>'area', '')), '') AS raw_area,
      NULLIF(pg_catalog.btrim(COALESCE(elem.val->>'departamento', '')), '') AS departamento,
      NULLIF(pg_catalog.btrim(COALESCE(elem.val->>'telefono', '')), '') AS telefono,
      NULLIF(pg_catalog.btrim(COALESCE(elem.val->>'genero', '')), '') AS genero,
      NULLIF(pg_catalog.btrim(COALESCE(elem.val->>'tipo_relevo', '')), '') AS tipo_relevo,
      NULLIF(pg_catalog.btrim(COALESCE(elem.val->>'fecha_nacimiento', '')), '') AS raw_fecha_nac,
      NULLIF(pg_catalog.btrim(COALESCE(elem.val->>'fecha_ingreso', '')), '') AS raw_fecha_ing,
      NULLIF(pg_catalog.btrim(COALESCE(elem.val->>'fecha_relevo', '')), '') AS raw_fecha_rel,
      NULLIF(pg_catalog.btrim(COALESCE(elem.val->>'edad', '')), '') AS raw_edad,
      NULLIF(pg_catalog.btrim(COALESCE(elem.val->>'remuneracion_mensual', '')), '') AS raw_remuneracion,
      pg_catalog.lower(pg_catalog.regexp_replace(pg_catalog.btrim(COALESCE(elem.val->>'status_erp', 'active')), '\\.+$', '')) AS clean_status
    FROM pg_catalog.jsonb_array_elements(p_rows) WITH ORDINALITY AS elem(val, ord)
  ),
  normalized AS (
    SELECT
      ord,
      dni,
      COALESCE(
        raw_nombre,
        NULLIF(pg_catalog.btrim(pg_catalog.concat_ws(' ', apellido_paterno, apellido_materno, primer_nombre, segundo_nombre)), '')
      ) AS nombres_apellidos,
      primer_nombre,
      segundo_nombre,
      apellido_paterno,
      apellido_materno,
      COALESCE(raw_puesto, 'SIN ASIGNAR') AS puesto_actual,
      COALESCE(raw_agencia, 'SIN ASIGNAR') AS agencia_sede,
      COALESCE(raw_area, COALESCE(departamento, 'SIN ASIGNAR')) AS area,
      departamento,
      telefono,
      genero,
      tipo_relevo,
      CASE WHEN raw_fecha_nac ~ '^\\d{4}-\\d{2}-\\d{2}$' THEN raw_fecha_nac::date ELSE NULL END AS fecha_nacimiento,
      CASE WHEN raw_fecha_ing ~ '^\\d{4}-\\d{2}-\\d{2}$' THEN raw_fecha_ing::date ELSE NULL END AS fecha_ingreso,
      CASE WHEN raw_fecha_rel ~ '^\\d{4}-\\d{2}-\\d{2}$' THEN raw_fecha_rel::date ELSE NULL END AS fecha_relevo,
      CASE
        WHEN raw_edad ~ '^\\d+$' AND raw_edad::integer BETWEEN 15 AND 95 THEN raw_edad::integer
        WHEN raw_fecha_nac ~ '^\\d{4}-\\d{2}-\\d{2}$'
          AND pg_catalog.date_part('year', pg_catalog.age(CURRENT_DATE, raw_fecha_nac::date))::integer BETWEEN 15 AND 95
          THEN pg_catalog.date_part('year', pg_catalog.age(CURRENT_DATE, raw_fecha_nac::date))::integer
        ELSE NULL
      END AS edad,
      CASE
        WHEN raw_remuneracion ~ '^\\d+(\\.\\d+)?$' THEN raw_remuneracion::numeric(12, 2)
        ELSE NULL
      END AS remuneracion_mensual,
      CASE
        WHEN clean_status IN ('active', 'activo') THEN 'active'
        WHEN clean_status IN ('inactive', 'inactivo', 'cesado') THEN 'inactive'
        WHEN clean_status IN ('no reportado', 'no_reportado') THEN 'no reportado'
        WHEN clean_status IN ('no inicio laboral', 'no_inicio_laboral') THEN 'no inicio laboral'
        ELSE 'no reportado'
      END AS status_erp
    FROM raw_rows
  ),
  invalid_rows AS (
    SELECT
      ord,
      dni,
      CASE
        WHEN dni IS NULL THEN 'Documento vacío'
        WHEN NOT (dni ~ '^[A-Za-z0-9]{6,20}$') THEN 'Documento con formato inválido'
        WHEN nombres_apellidos IS NULL THEN 'Nombre completo vacío'
        ELSE 'Error de validación'
      END AS motivo
    FROM normalized
    WHERE dni IS NULL
       OR NOT (dni ~ '^[A-Za-z0-9]{6,20}$')
       OR nombres_apellidos IS NULL
  ),
  dedup_valid AS (
    SELECT DISTINCT ON (dni)
      *
    FROM normalized
    WHERE dni IS NOT NULL
      AND dni ~ '^[A-Za-z0-9]{6,20}$'
      AND nombres_apellidos IS NOT NULL
    ORDER BY dni, ord DESC
  ),
  evaluador_unico_agencia AS (
    SELECT
      pg_catalog.lower(pg_catalog.btrim(agencia_sede)) AS agencia_norm,
      (pg_catalog.array_agg(id))[1] AS evaluador_id
    FROM public.usuarios_sistema
    WHERE rol = 'evaluador'
      AND activo = true
      AND agencia_sede IS NOT NULL
      AND pg_catalog.btrim(agencia_sede) <> ''
    GROUP BY pg_catalog.lower(pg_catalog.btrim(agencia_sede))
    HAVING pg_catalog.count(*) = 1
  ),
  existing_before AS (
    SELECT p.dni, p.activo_erp
    FROM public.padron_colaboradores p
    INNER JOIN dedup_valid d ON d.dni = p.dni
  ),
  upserted AS (
    INSERT INTO public.padron_colaboradores (
      usuario_id,
      dni,
      nombres_apellidos,
      primer_nombre,
      segundo_nombre,
      apellido_paterno,
      apellido_materno,
      fecha_nacimiento,
      edad,
      fecha_ingreso,
      telefono,
      agencia_sede,
      puesto_actual,
      area,
      departamento,
      genero,
      fecha_relevo,
      tipo_relevo,
      status_erp,
      activo_erp,
      encargado_id,
      ultima_sync_at
    )
    SELECT
      u_match.id,
      d.dni,
      d.nombres_apellidos,
      d.primer_nombre,
      d.segundo_nombre,
      d.apellido_paterno,
      d.apellido_materno,
      d.fecha_nacimiento,
      d.edad,
      d.fecha_ingreso,
      d.telefono,
      d.agencia_sede,
      d.puesto_actual,
      d.area,
      d.departamento,
      d.genero,
      d.fecha_relevo,
      d.tipo_relevo,
      d.status_erp,
      (d.status_erp = 'active'),
      ev.evaluador_id,
      v_now
    FROM dedup_valid d
    LEFT JOIN public.usuarios_sistema u_match ON u_match.dni = d.dni
    LEFT JOIN evaluador_unico_agencia ev ON ev.agencia_norm = pg_catalog.lower(d.agencia_sede)
    ON CONFLICT (dni) DO UPDATE SET
      usuario_id = COALESCE(public.padron_colaboradores.usuario_id, EXCLUDED.usuario_id),
      nombres_apellidos = EXCLUDED.nombres_apellidos,
      primer_nombre = EXCLUDED.primer_nombre,
      segundo_nombre = EXCLUDED.segundo_nombre,
      apellido_paterno = EXCLUDED.apellido_paterno,
      apellido_materno = EXCLUDED.apellido_materno,
      fecha_nacimiento = EXCLUDED.fecha_nacimiento,
      edad = EXCLUDED.edad,
      fecha_ingreso = EXCLUDED.fecha_ingreso,
      telefono = EXCLUDED.telefono,
      agencia_sede = EXCLUDED.agencia_sede,
      puesto_actual = EXCLUDED.puesto_actual,
      area = EXCLUDED.area,
      departamento = EXCLUDED.departamento,
      genero = EXCLUDED.genero,
      fecha_relevo = EXCLUDED.fecha_relevo,
      tipo_relevo = EXCLUDED.tipo_relevo,
      status_erp = EXCLUDED.status_erp,
      activo_erp = EXCLUDED.activo_erp,
      encargado_id = COALESCE(public.padron_colaboradores.encargado_id, EXCLUDED.encargado_id),
      ultima_sync_at = v_now
    RETURNING id, dni, activo_erp, usuario_id
  ),
  upserted_comp AS (
    INSERT INTO public.padron_compensaciones (
      colaborador_id,
      remuneracion_mensual,
      moneda,
      updated_at
    )
    SELECT
      up.id,
      d.remuneracion_mensual,
      'PEN',
      v_now
    FROM upserted up
    INNER JOIN dedup_valid d ON d.dni = up.dni
    WHERE d.remuneracion_mensual IS NOT NULL
    ON CONFLICT (colaborador_id) DO UPDATE SET
      remuneracion_mensual = EXCLUDED.remuneracion_mensual,
      updated_at = v_now
    RETURNING colaborador_id
  ),
  deactivated_users AS (
    UPDATE public.usuarios_sistema usr
    SET activo = false
    FROM upserted up
    WHERE (usr.dni = up.dni OR (up.usuario_id IS NOT NULL AND usr.id = up.usuario_id))
      AND up.activo_erp = false
      AND usr.activo = true
      AND usr.rol <> 'admin'
    RETURNING usr.id, usr.auth_user_id
  ),
  stats AS (
    SELECT
      COUNT(*) FILTER (WHERE eb.dni IS NULL)::integer AS ins_count,
      COUNT(*) FILTER (WHERE eb.dni IS NOT NULL)::integer AS upd_count,
      COUNT(*) FILTER (WHERE eb.activo_erp = true AND up.activo_erp = false)::integer AS ces_count
    FROM upserted up
    LEFT JOIN existing_before eb ON eb.dni = up.dni
  ),
  comp_touch AS (
    SELECT COUNT(*)::integer AS comp_count FROM upserted_comp
  ),
  deact_agg AS (
    SELECT
      COUNT(*)::integer AS deact_count,
      COALESCE(pg_catalog.array_agg(auth_user_id) FILTER (WHERE auth_user_id IS NOT NULL), '{}') AS auth_ids
    FROM deactivated_users
  ),
  err_agg AS (
    SELECT COALESCE(
      pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object(
          'fila_lote', ord,
          'dni', dni,
          'motivo', motivo
        )
      ),
      '[]'::jsonb
    ) AS errores_sql
    FROM invalid_rows
  )
  SELECT
    st.ins_count,
    st.upd_count,
    st.ces_count,
    da.deact_count,
    da.auth_ids,
    ea.errores_sql
  INTO
    v_insertados,
    v_actualizados,
    v_cesados_padron,
    v_usuarios_desactivados,
    v_auth_ids_desactivar,
    v_errores_sql
  FROM stats st
  CROSS JOIN comp_touch ct
  CROSS JOIN deact_agg da
  CROSS JOIN err_agg ea;

  v_errores_totales := v_errores_prev || v_errores_sql;
  v_errores_count := pg_catalog.jsonb_array_length(v_errores_totales);

  INSERT INTO public.sync_padron_logs (
    batch_id,
    origen,
    lote_numero,
    total_lotes,
    total_recibidas,
    insertados,
    actualizados,
    cesados_desactivados,
    errores_count,
    detalles_error
  )
  VALUES (
    v_batch_id,
    v_origen,
    v_lote_numero,
    v_total_lotes,
    v_recibidas,
    v_insertados,
    v_actualizados,
    v_cesados_padron,
    v_errores_count,
    v_errores_totales
  );

  RETURN pg_catalog.jsonb_build_object(
    'batch_id', v_batch_id,
    'lote_numero', v_lote_numero,
    'total_lotes', v_total_lotes,
    'recibidas', v_recibidas,
    'insertados', v_insertados,
    'actualizados', v_actualizados,
    'cesados_padron', v_cesados_padron,
    'usuarios_desactivados', v_usuarios_desactivados,
    'errores_count', v_errores_count,
    'auth_user_ids_desactivar', v_auth_ids_desactivar
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.sync_padron_lote(jsonb, text, uuid, integer, integer, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sync_padron_lote(jsonb, text, uuid, integer, integer, jsonb) TO service_role;
