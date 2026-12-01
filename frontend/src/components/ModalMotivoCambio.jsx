import React, { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { Button, Input, Modal, Select, Textarea } from './ui.jsx';

export const MOTIVOS_ROTACION = [
  'Rotación operativa programada',
  'Necesidad del servicio / cobertura',
  'Cambio de guardia o turno',
  'Solicitud del cliente / destino',
  'Permiso / Reposo / Vacaciones',
  'Reestructuración de equipo',
  'Evaluación de desempeño',
  'Otro motivo',
];

const hoyCaracas = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Caracas' }).format(new Date());

export default function ModalMotivoCambio({
  open,
  personaNombre,
  origenLabel,
  destinoLabel,
  titulo = 'Motivo del cambio / rotación',
  cargando = false,
  onClose,
  onConfirm,
}) {
  const [motivoBase, setMotivoBase] = useState(MOTIVOS_ROTACION[0]);
  const [detalle, setDetalle] = useState('');
  const [fechaEfectiva, setFechaEfectiva] = useState(hoyCaracas);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setMotivoBase(MOTIVOS_ROTACION[0]);
    setDetalle('');
    setFechaEfectiva(hoyCaracas());
    setError('');
  }, [open]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const esOtro = motivoBase === 'Otro motivo';
    const motivoFinal = esOtro ? detalle.trim() : motivoBase;
    if (motivoFinal.length < 3) {
      setError('Escribe el motivo específico del cambio (mínimo 3 caracteres).');
      return;
    }
    onConfirm({
      motivo: motivoFinal,
      detalle: esOtro ? '' : detalle.trim(),
      fecha_efectiva: fechaEfectiva || hoyCaracas(),
    });
  };

  return (
    <Modal
      open={open}
      onClose={() => { if (!cargando) onClose(); }}
      title={titulo}
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="rounded-xl border border-slate-700/80 bg-slate-900/70 p-3.5 text-sm">
          <p className="font-bold text-slate-100">{personaNombre || 'Integrante'}</p>
          <p className="mt-1.5 flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-300">
            <span className="rounded-lg bg-slate-800 px-2.5 py-1 text-slate-300">{origenLabel || 'Origen'}</span>
            <ArrowRight className="h-3.5 w-3.5 text-[#ff8a00]" aria-hidden="true" />
            <span className="rounded-lg border border-[#ff8a00]/40 bg-[#ff8a00]/15 px-2.5 py-1 text-[#ffd07a]">{destinoLabel || 'Destino'}</span>
          </p>
        </div>

        <Select
          label="Motivo del cambio"
          required
          value={motivoBase}
          onChange={(e) => {
            setMotivoBase(e.target.value);
            setError('');
          }}
          options={MOTIVOS_ROTACION.map((m) => ({ value: m, label: m }))}
        />

        <Input
          label="Fecha efectiva"
          type="date"
          required
          value={fechaEfectiva}
          onChange={(e) => setFechaEfectiva(e.target.value)}
        />

        <Textarea
          label={motivoBase === 'Otro motivo' ? 'Especifica el motivo *' : 'Observación o detalle (opcional)'}
          rows={3}
          required={motivoBase === 'Otro motivo'}
          value={detalle}
          error={error}
          onChange={(e) => {
            setDetalle(e.target.value);
            setError('');
          }}
          placeholder="Indica el motivo o respaldo de este cambio o rotación…"
        />

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" disabled={cargando} onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" disabled={cargando}>
            {cargando ? 'Guardando…' : 'Confirmar cambio'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
