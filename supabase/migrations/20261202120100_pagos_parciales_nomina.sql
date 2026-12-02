ALTER TABLE public.pagos DROP CONSTRAINT IF EXISTS pagos_periodo_escolta_uq;

CREATE INDEX IF NOT EXISTS idx_pagos_periodo_escolta
  ON public.pagos (periodo_id, escolta_id);

CREATE OR REPLACE FUNCTION public.serializar_pago_nomina()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  -- El mismo período se bloquea al preparar o ejecutar un pago en lote.
  PERFORM 1 FROM public.periodos_nomina
    WHERE id = NEW.periodo_id FOR NO KEY UPDATE;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.conciliar_pago_nomina()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  detalle public.nomina_detalles%ROWTYPE;
  abonado numeric;
  confirmado numeric;
  confirmado_anterior numeric := 0;
  confirmado_nuevo numeric := 0;
  abono_anterior numeric := 0;
  abono_nuevo numeric := 0;
  ultimo public.pagos%ROWTYPE;
BEGIN
  SELECT * INTO detalle FROM public.nomina_detalles
  WHERE periodo_id = NEW.periodo_id AND escolta_id = NEW.escolta_id FOR UPDATE;
  IF NOT FOUND OR detalle.total IS NULL OR detalle.total <= 0 THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.estado <> 'anulado' THEN
    abono_anterior := OLD.monto;
    IF OLD.estado = 'confirmado' THEN confirmado_anterior := OLD.monto; END IF;
  END IF;
  IF NEW.estado <> 'anulado' THEN
    abono_nuevo := NEW.monto;
    IF NEW.estado = 'confirmado' THEN confirmado_nuevo := NEW.monto; END IF;
  END IF;

  SELECT coalesce(sum(monto), 0), coalesce(sum(monto) FILTER (WHERE estado = 'confirmado'), 0)
  INTO abonado, confirmado FROM public.pagos
  WHERE periodo_id = NEW.periodo_id AND escolta_id = NEW.escolta_id
    AND estado <> 'anulado';

  IF abono_nuevo > abono_anterior AND (abonado > detalle.total OR detalle.estado = 'pagado') THEN
    RAISE EXCEPTION 'El abono supera el saldo pendiente de la nómina.';
  END IF;

  IF detalle.estado <> 'pagado' AND confirmado >= detalle.total THEN
    SELECT * INTO ultimo FROM public.pagos
    WHERE periodo_id = NEW.periodo_id AND escolta_id = NEW.escolta_id AND estado = 'confirmado'
    ORDER BY fecha_pago DESC, created_at DESC, id DESC LIMIT 1;

    UPDATE public.nomina_detalles SET estado = 'pagado',
      pagado_at = ultimo.fecha_pago::timestamp AT TIME ZONE 'America/Caracas',
      pago_referencia = ultimo.referencia
    WHERE id = detalle.id;

    UPDATE public.periodos_nomina SET estado = 'pagado'
    WHERE id = NEW.periodo_id AND estado = 'cerrado' AND NOT EXISTS (
      SELECT 1 FROM public.nomina_detalles
      WHERE periodo_id = NEW.periodo_id AND estado <> 'pagado'
    );
  ELSIF detalle.estado = 'pagado' AND confirmado < detalle.total
    AND confirmado - confirmado_nuevo + confirmado_anterior >= detalle.total THEN
    UPDATE public.nomina_detalles SET estado = 'pendiente', pagado_at = NULL, pago_referencia = NULL
    WHERE id = detalle.id;

    UPDATE public.periodos_nomina SET estado = 'cerrado'
    WHERE id = NEW.periodo_id AND estado = 'pagado';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.serializar_pago_nomina() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.conciliar_pago_nomina() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_serializar_pago_nomina ON public.pagos;
CREATE TRIGGER trg_serializar_pago_nomina
  BEFORE INSERT OR UPDATE OF monto, estado ON public.pagos
  FOR EACH ROW EXECUTE FUNCTION public.serializar_pago_nomina();

DROP TRIGGER IF EXISTS trg_conciliar_pago_nomina ON public.pagos;
CREATE TRIGGER trg_conciliar_pago_nomina
  AFTER INSERT OR UPDATE OF monto, estado ON public.pagos
  FOR EACH ROW EXECUTE FUNCTION public.conciliar_pago_nomina();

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
    md5(coalesce(jsonb_agg(jsonb_build_array(d.id, d.total, d.estado, pagos.huella)
      ORDER BY d.id)::text, '[]')),
    count(*) FILTER (WHERE coalesce(pagos.total, 0) < d.total),
    count(*) FILTER (WHERE coalesce(pagos.total, 0) > 0),
    count(*) FILTER (WHERE coalesce(d.total, 0) <= 0 OR coalesce(pagos.total, 0) > d.total),
    coalesce(sum(greatest(d.total - coalesce(pagos.total, 0), 0)), 0)
  INTO v_confirmacion, v_nuevos, v_existentes, v_incompatibles, v_total
  FROM public.nomina_detalles d
  LEFT JOIN LATERAL (
    SELECT sum(p.monto) AS total,
      jsonb_agg(jsonb_build_array(p.id, p.estado, p.monto) ORDER BY p.id) AS huella
    FROM public.pagos p WHERE p.periodo_id = d.periodo_id AND p.escolta_id = d.escolta_id
      AND p.estado <> 'anulado'
  ) pagos ON true
  WHERE d.periodo_id = p_periodo_id AND d.estado <> 'pagado';

  IF v_incompatibles > 0 THEN
    RAISE EXCEPTION 'Hay detalles con neto no positivo o abonos que superan el saldo. Revisa esos casos antes de registrar el lote.';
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
  SELECT d.periodo_id, d.escolta_id, saldo.pendiente, p_fecha_pago, p_metodo, p_referencia, 'confirmado', p_usuario_id
  FROM public.nomina_detalles d
  CROSS JOIN LATERAL (
    SELECT d.total - coalesce(sum(p.monto), 0) AS pendiente
    FROM public.pagos p
    WHERE p.periodo_id = d.periodo_id AND p.escolta_id = d.escolta_id AND p.estado <> 'anulado'
  ) saldo
  WHERE d.periodo_id = p_periodo_id AND d.estado <> 'pagado' AND saldo.pendiente > 0;
  GET DIAGNOSTICS v_insertados = ROW_COUNT;
  IF v_insertados <> v_nuevos THEN
    RAISE EXCEPTION 'El lote cambio durante el registro. Vuelve a revisarlo.';
  END IF;

  UPDATE public.pagos p SET estado = 'confirmado'
  FROM public.nomina_detalles d
  WHERE d.periodo_id = p_periodo_id AND d.estado <> 'pagado'
    AND p.periodo_id = d.periodo_id AND p.escolta_id = d.escolta_id AND p.estado = 'registrado';

  IF EXISTS (
    SELECT 1 FROM public.nomina_detalles WHERE periodo_id = p_periodo_id AND estado <> 'pagado'
  ) THEN
    RAISE EXCEPTION 'Quedaron detalles sin liquidar. Revisa los abonos registrados.';
  END IF;

  UPDATE public.periodos_nomina SET estado = 'pagado' WHERE id = p_periodo_id;
  RETURN jsonb_build_object('pagos_creados', v_nuevos, 'pagos_conciliados', v_existentes, 'total_pagado', v_total);
END;
$$;

REVOKE ALL ON FUNCTION public.registrar_pago_nomina_lote(uuid, uuid, text, date, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.registrar_pago_nomina_lote(uuid, uuid, text, date, text, text) TO service_role;

-- La función anterior también puede existir en instalaciones actualizadas.
CREATE OR REPLACE FUNCTION public.registrar_pago_nomina_periodo(
  p_periodo_id uuid,
  p_metodo text DEFAULT 'transferencia',
  p_referencia text DEFAULT NULL,
  p_fecha_pago date DEFAULT current_date,
  p_user_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  actor uuid := coalesce(auth.uid(), p_user_id);
  previa jsonb;
  resultado jsonb;
BEGIN
  IF (auth.uid() IS NOT NULL AND p_user_id IS NOT NULL AND p_user_id <> auth.uid())
    OR NOT EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = actor AND active AND role IN ('admin', 'contador')
    ) THEN
    RAISE EXCEPTION 'Solo un administrador o contador activo puede registrar la nómina.';
  END IF;

  UPDATE public.periodos_nomina SET estado = 'cerrado', cerrado_at = coalesce(cerrado_at, now())
  WHERE id = p_periodo_id AND estado = 'abierto';

  previa := public.registrar_pago_nomina_lote(p_periodo_id, actor, NULL, NULL, NULL, NULL);
  resultado := public.registrar_pago_nomina_lote(
    p_periodo_id, actor, previa->>'confirmacion', p_fecha_pago, p_metodo, p_referencia
  );
  RETURN jsonb_build_object('periodo_id', p_periodo_id, 'estado', 'pagado',
    'pagos_registrados', resultado->'pagos_creados', 'total_pagado', resultado->'total_pagado');
END;
$$;

REVOKE ALL ON FUNCTION public.registrar_pago_nomina_periodo(uuid, text, text, date, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.registrar_pago_nomina_periodo(uuid, text, text, date, uuid) TO service_role, authenticated;
