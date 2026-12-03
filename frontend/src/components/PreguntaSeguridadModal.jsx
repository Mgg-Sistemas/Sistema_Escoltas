import React, { useEffect, useId, useState } from 'react';
import { apiFetch } from '../lib/api.js';
import { generarCodigoRecuperacion, PREGUNTAS_SEGURIDAD } from '../lib/recuperacionSeguridad.js';
import { CampoClave } from '../pages/CambiarClave.jsx';
import { Button, Modal, Select, useToast } from './ui.jsx';

const ruta = '/auth/pregunta-seguridad';

export default function PreguntaSeguridadModal({ onClose }) {
  const toast = useToast();
  const formulario = useId();
  const [configuracion, setConfiguracion] = useState(null);
  const [pregunta, setPregunta] = useState('');
  const [respuesta, setRespuesta] = useState('');
  const [confirmacionRespuesta, setConfirmacion] = useState('');
  const [claveActual, setClaveActual] = useState('');
  const [codigoGuardado, setCodigoGuardado] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const consulta = new AbortController();
    apiFetch(ruta, { senal: consulta.signal }).then(({ pregunta, requiereConfiguracion }) => {
      if (consulta.signal.aborted) return;
      setPregunta(pregunta || '');
      setConfiguracion({ codigo: requiereConfiguracion ? generarCodigoRecuperacion() : null });
    }).catch((err) => { if (!consulta.signal.aborted) setError(err.message); });
    return () => consulta.abort();
  }, []);

  const codigo = configuracion?.codigo;
  const coincide = respuesta.trim() === confirmacionRespuesta.trim();
  const listo = configuracion && pregunta && respuesta.trim().length >= 2 && coincide && claveActual
    && (!codigo || codigoGuardado);

  async function guardar(evento) {
    evento.preventDefault();
    if (!listo || guardando) return;
    setGuardando(true);
    setError('');
    try {
      await apiFetch(ruta, { method: 'PATCH', body: {
        pregunta, respuesta, confirmacionRespuesta, claveActual, ...(codigo ? { codigo } : {}),
      } });
      toast.success('Pregunta de seguridad actualizada');
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setClaveActual('');
      setGuardando(false);
    }
  }

  return <Modal open title="Pregunta de seguridad" subtitle="Recuperación de tu cuenta"
    onClose={() => { if (!guardando) onClose(); }}
    footer={<div className="flex flex-wrap justify-end gap-2">
      <Button type="button" variant="outline" disabled={guardando} onClick={onClose}>Volver a Mi cuenta</Button>
      <Button type="submit" form={formulario} loading={guardando} disabled={!listo || guardando}>Guardar pregunta</Button>
    </div>}>
    <div className="space-y-3">
      {error && <p role="alert" className="rounded-xl border border-rose-700 p-3 text-sm text-rose-300">{error}</p>}
      {!configuracion && !error && <p role="status">Consultando la configuración…</p>}
      {configuracion && <form id={formulario} onSubmit={guardar} className="space-y-4">
        <Select label="Pregunta de seguridad" required value={pregunta} disabled={guardando}
          onChange={(e) => setPregunta(e.target.value)}
          options={[{ value: '', label: 'Escoge una pregunta' }, ...PREGUNTAS_SEGURIDAD]} />
        <CampoClave etiqueta="Nueva respuesta" valor={respuesta} autoComplete="off" placeholder="Escribe tu respuesta"
          maxLength={120} deshabilitado={guardando} onChange={(e) => setRespuesta(e.target.value)} />
        <CampoClave etiqueta="Confirma la respuesta" valor={confirmacionRespuesta} autoComplete="off" placeholder="Repite tu respuesta"
          maxLength={120} deshabilitado={guardando} onChange={(e) => setConfirmacion(e.target.value)} />
        {confirmacionRespuesta && !coincide && <p className="text-sm text-rose-300">Las respuestas deben coincidir.</p>}
        <CampoClave etiqueta="Contraseña actual" valor={claveActual} autoComplete="current-password"
          placeholder="Confirma tu identidad" deshabilitado={guardando} onChange={(e) => setClaveActual(e.target.value)} />
        {codigo && <div className="space-y-2 rounded-xl border border-slate-700 p-3">
          <p className="text-sm">Guarda este código de un solo uso. Lo necesitarás para recuperar tu cuenta.</p>
          <p className="select-all break-all rounded-lg bg-slate-900/60 p-2 font-mono text-sm text-brand-200">{codigo}</p>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" required checked={codigoGuardado} disabled={guardando}
              onChange={(e) => setCodigoGuardado(e.target.checked)} /> Guardé mi código de recuperación
          </label>
        </div>}
      </form>}
    </div>
  </Modal>;
}
