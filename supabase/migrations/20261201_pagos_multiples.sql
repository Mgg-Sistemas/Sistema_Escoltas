-- Permitir múltiples pagos o pagos fraccionados por trabajador y período de nómina
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'pagos_periodo_escolta_uq'
  ) THEN
    ALTER TABLE public.pagos DROP CONSTRAINT pagos_periodo_escolta_uq;
  END IF;
END $$;
