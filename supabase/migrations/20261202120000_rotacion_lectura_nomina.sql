-- Lectura de la rotación para el cálculo de días de nómina por el personal autorizado.
DROP POLICY IF EXISTS rotacion_lectura_nomina ON public.ajustes_sistema;
CREATE POLICY rotacion_lectura_nomina ON public.ajustes_sistema
  FOR SELECT TO authenticated
  USING (clave = 'rotacion_operativa_v1' AND public.get_my_role() IN ('contador', 'supervisor'));
