-- ============================================================================
-- Export idempotente desde BD viva (horitqdtfnyttcoxqkur)
-- Función: public.get_catalogo_posiciones_padron()
-- Sin alterar firma, seguridad (SECURITY INVOKER) ni grants existentes.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_catalogo_posiciones_padron()
 RETURNS TABLE(departamento text, puesto_actual text, total_colaboradores bigint, activos bigint, activos_globales_puesto bigint)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
BEGIN
  IF current_user NOT IN ('service_role', 'postgres', 'supabase_admin')
     AND COALESCE((SELECT private.current_user_role()), '') NOT IN ('admin', 'desarrollador') THEN
    RAISE EXCEPTION 'Acceso denegado: solo Administrador o Equipo D&A.';
  END IF;

  RETURN QUERY
  WITH base AS (
    SELECT
      COALESCE(NULLIF(pg_catalog.btrim(p.departamento), ''), 'SIN DEPARTAMENTO') AS dept,
      pg_catalog.btrim(p.puesto_actual) AS puesto,
      pg_catalog.count(*)::bigint AS total_cnt,
      (pg_catalog.count(*) FILTER (WHERE p.activo_erp = true))::bigint AS act_cnt
    FROM public.padron_colaboradores p
    WHERE NULLIF(pg_catalog.btrim(p.puesto_actual), '') IS NOT NULL
      AND pg_catalog.btrim(p.puesto_actual) <> 'SIN ASIGNAR'
    GROUP BY 1, 2
  )
  SELECT
    b.dept AS departamento,
    b.puesto AS puesto_actual,
    b.total_cnt AS total_colaboradores,
    b.act_cnt AS activos,
    (SUM(b.act_cnt) OVER (PARTITION BY pg_catalog.upper(b.puesto)))::bigint AS activos_globales_puesto
  FROM base b
  ORDER BY b.dept ASC, b.act_cnt DESC, b.total_cnt DESC, b.puesto ASC;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_catalogo_posiciones_padron() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_catalogo_posiciones_padron() TO authenticated, service_role;
