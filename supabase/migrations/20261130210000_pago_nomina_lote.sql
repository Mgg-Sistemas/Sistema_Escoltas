CREATE OR REPLACE FUNCTION public.registrar_pago_nomina_lote(
  p_periodo_id uuid,
  p_usuario_id uuid,
  p_confirmacion text,
  p_fecha_pago date,
  p_metodo text,
  p_referencia text
)
RETURNS jsonb
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_estado text;
  v_confirmacion text;
  v_nuevos integer;
  v_existentes integer;
  v_incompatibles integer;
  v_total numeric;
  v_insertados integer;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = p_usuario_id AND active AND role IN ('admin', 'contador')
  ) THEN
    RAISE EXCEPTION 'Solo un administrador o contador activo puede registrar el lote.';
  END IF;

  SELECT estado INTO v_estado FROM public.periodos_nomina
  WHERE id = p_periodo_id FOR UPDATE;
  IF v_estado IS DISTINCT FROM 'cerrado' THEN
    RAISE EXCEPTION 'Selecciona un periodo de nomina cerrado y sin liquidar.';
  END IF;

  PERFORM 1 FROM public.nomina_detalles
  WHERE periodo_id = p_periodo_id FOR UPDATE;
  PERFORM 1 FROM public.pagos
  WHERE periodo_id = p_periodo_id FOR UPDATE;

  SELECT
    md5(coalesce(jsonb_agg(jsonb_build_array(d.id, d.total, d.estado, p.id, p.estado, p.monto)
      ORDER BY d.id)::text, '[]')),
    count(*) FILTER (WHERE p.id IS NULL),
    count(*) FILTER (WHERE p.id IS NOT NULL),
    count(*) FILTER (WHERE coalesce(d.total, 0) <= 0 OR p.estado = 'anulado'
      OR (p.id IS NOT NULL AND p.monto IS DISTINCT FROM d.total)),
    coalesce(sum(d.total) FILTER (WHERE p.id IS NULL), 0)
  INTO v_confirmacion, v_nuevos, v_existentes, v_incompatibles, v_total
  FROM public.nomina_detalles d
  LEFT JOIN public.pagos p USING (periodo_id, escolta_id)
  WHERE d.periodo_id = p_periodo_id AND d.estado <> 'pagado';

  IF v_incompatibles > 0 THEN
    RAISE EXCEPTION 'Hay recibos con neto no positivo o pagos anteriores anulados o de monto distinto. Revisa esos casos antes de registrar el lote.';
  END IF;
  IF v_nuevos + v_existentes = 0 THEN
    RAISE EXCEPTION 'El periodo no tiene recibos pendientes de liquidar.';
  END IF;

  IF p_confirmacion IS NULL THEN
    RETURN jsonb_build_object('confirmacion', v_confirmacion, 'nuevos', v_nuevos,
      'existentes', v_existentes, 'total_nuevo', v_total);
  END IF;
  IF p_confirmacion <> v_confirmacion THEN
    RAISE EXCEPTION 'El lote cambio desde la revision. Cierra la ventana y revisa de nuevo.';
  END IF;
  IF p_fecha_pago IS NULL OR p_fecha_pago > (now() AT TIME ZONE 'America/Caracas')::date
    OR p_metodo IS NULL OR p_metodo NOT IN ('transferencia', 'efectivo', 'cheque') THEN
    RAISE EXCEPTION 'Indica un metodo y una fecha de pago valida.';
  END IF;

  INSERT INTO public.pagos (periodo_id, escolta_id, monto, fecha_pago, metodo, referencia, estado, registrado_por)
  SELECT d.periodo_id, d.escolta_id, d.total, p_fecha_pago, p_metodo, p_referencia, 'confirmado', p_usuario_id
  FROM public.nomina_detalles d
  WHERE d.periodo_id = p_periodo_id AND d.estado <> 'pagado' AND NOT EXISTS (
    SELECT 1 FROM public.pagos p WHERE p.periodo_id = d.periodo_id AND p.escolta_id = d.escolta_id
  );
  GET DIAGNOSTICS v_insertados = ROW_COUNT;
  IF v_insertados <> v_nuevos THEN
    RAISE EXCEPTION 'El lote cambio durante el registro. Vuelve a revisarlo.';
  END IF;

  UPDATE public.pagos p SET estado = 'confirmado'
  FROM public.nomina_detalles d
  WHERE d.periodo_id = p_periodo_id AND d.estado <> 'pagado'
    AND p.periodo_id = d.periodo_id AND p.escolta_id = d.escolta_id AND p.estado = 'registrado';

  UPDATE public.nomina_detalles d SET estado = 'pagado',
    pagado_at = p.fecha_pago::timestamp AT TIME ZONE 'America/Caracas',
    pago_referencia = p.referencia
  FROM public.pagos p
  WHERE d.periodo_id = p_periodo_id AND d.estado <> 'pagado'
    AND p.periodo_id = d.periodo_id AND p.escolta_id = d.escolta_id;

  UPDATE public.periodos_nomina SET estado = 'pagado' WHERE id = p_periodo_id;
  RETURN jsonb_build_object('pagos_creados', v_nuevos, 'pagos_conciliados', v_existentes, 'total_pagado', v_total);
END;
$$;

REVOKE ALL ON FUNCTION public.registrar_pago_nomina_lote(uuid, uuid, text, date, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.registrar_pago_nomina_lote(uuid, uuid, text, date, text, text) TO service_role;
