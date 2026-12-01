import React, { useState } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { Button, Modal, useToast } from './ui.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../lib/api.js';

const INFO_MODULO = {
  personal: {
    titulo: 'Restablecer Personal y Escoltas',
    borra: 'Elimina registros extra y grupos de prueba vacíos cuyo nombre empieza por Prueba o Test. Revierte cambios temporales de grupo o papelera.',
    protege: 'Los 23 escoltas oficiales base (LANCERO, KAIBIL, PACHACUTE), sus fotos, fotos de cédula y grados NUNCA se borran; se restauran exactamente a sus valores base.',
  },
  descansos: {
    titulo: 'Restablecer Descansos y Permisos',
    borra: 'Borra permisos, asistencias, asignaciones, destinos y la matriz de rotación/calendario guardada.',
    protege: 'El Personal y Escoltas, turnos y tipos de permiso base permanecen 100% intactos.',
  },
  nomina: {
    titulo: 'Restablecer Nómina, Pagos y Recibos',
    borra: 'Borra todos los períodos de nómina, detalles de cálculo y pagos registrados.',
    protege: 'El Personal y Escoltas y el resto de módulos permanecen 100% intactos.',
  },
  rrhh: {
    titulo: 'Restablecer Recursos Humanos',
    borra: 'Borra anticipos, préstamos, eventos y fichas administrativas de prueba en RRHH.',
    protege: 'El Personal y Escoltas oficial permanece 100% intacto.',
  },
  choferes: {
    titulo: 'Restablecer Choferes y Flota',
    borra: 'Borra viajes, viáticos, pagos de choferes y conductores de prueba.',
    protege: 'El Personal y Escoltas oficial permanece 100% intacto.',
  },
  auditoria: {
    titulo: 'Restablecer Bitácora de Auditoría',
    borra: 'Limpia el historial de eventos de auditoría generados durante pruebas.',
    protege: 'Todos los datos de Personal y demás módulos permanecen intactos.',
  },
};

export default function BotonRestablecerModulo({
  modulo,
  label = 'Restablecer',
  size = 'sm',
  fullWidth = false,
  onRestablecido,
}) {
  const { role } = useAuth();
  const toast = useToast();
  const [abierto, setAbierto] = useState(false);
  const [procesando, setProcesando] = useState(false);

  if (role !== 'admin') return null;

  const info = INFO_MODULO[modulo] || {
    titulo: 'Restablecer módulo',
    borra: 'Restablecerá los datos de prueba de este módulo.',
    protege: 'Los datos base de Personal y Escoltas nunca se borran.',
  };

  const confirmar = async () => {
    if (procesando) return;
    setProcesando(true);
    try {
      const res = await api.restablecerFabrica(modulo);
      setAbierto(false);
      toast.success('Módulo restablecido', res?.mensaje || 'Valores de fábrica aplicados.');
      if (onRestablecido) await onRestablecido(res);
    } catch (err) {
      toast.error('No se pudo restablecer el módulo', err.message || 'Error inesperado');
    } finally {
      setProcesando(false);
    }
  };

  return (
    <>
      <Button
        size={size}
        variant="outline"
        leftIcon={RotateCcw}
        fullWidth={fullWidth}
        onClick={() => setAbierto(true)}
        className="border-rose-500/40 text-rose-300 hover:border-rose-400 hover:bg-rose-950/40 hover:text-rose-200"
        title={info.titulo}
      >
        {label}
      </Button>

      <Modal
        open={abierto}
        onClose={() => { if (!procesando) setAbierto(false); }}
        title={info.titulo}
        description="Acción exclusiva de administrador para limpiar datos de prueba de este módulo."
        footer={
          <div className="flex flex-col gap-2 sm:flex-row-reverse">
            <Button
              variant="danger"
              leftIcon={RotateCcw}
              loading={procesando}
              onClick={confirmar}
              fullWidth
              className="sm:w-auto"
            >
              Sí, restablecer módulo
            </Button>
            <Button
              variant="outline"
              disabled={procesando}
              onClick={() => setAbierto(false)}
              fullWidth
              className="sm:w-auto"
            >
              Cancelar
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <div className="flex items-start gap-3 rounded-xl border border-rose-500/40 bg-rose-950/30 p-3.5 text-xs text-rose-200">
            <AlertTriangle className="h-5 w-5 text-rose-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-rose-300">Qué se restablecerá:</p>
              <p className="mt-1">{info.borra}</p>
            </div>
          </div>

          <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/25 p-3.5 text-xs text-emerald-200">
            <p className="font-bold text-emerald-300">Datos protegidos:</p>
            <p className="mt-1">{info.protege}</p>
          </div>
        </div>
      </Modal>
    </>
  );
}
