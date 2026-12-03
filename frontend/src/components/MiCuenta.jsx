import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Fingerprint, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { apiFetch } from '../lib/api.js';
import { subirFotoPersonal } from '../lib/fotosPersonal.js';
import { isWebAuthnSupported } from '../lib/webauthn.js';
import HuellaModal from './HuellaModal.jsx';
import NotificacionesPushCard from './NotificacionesPushCard.jsx';
import PreguntaSeguridadModal from './PreguntaSeguridadModal.jsx';
import SelectorFotoPersonal from './SelectorFotoPersonal.jsx';
import { Button, Input, Modal, buttonClasses, useToast } from './ui.jsx';

export default function MiCuenta({ onClose }) {
  const { user, profile, roleLabel, recargarPerfil } = useAuth();
  const toast = useToast();
  const [nombre, setNombre] = useState(profile?.full_name || '');
  const [usuario, setUsuario] = useState(profile?.usuario || '');
  const [telefono, setTelefono] = useState(profile?.phone || '');
  const [archivo, setArchivo] = useState(null);
  const [quitarFoto, setQuitarFoto] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [huellaAbierta, setHuellaAbierta] = useState(false);
  const [preguntaAbierta, setPreguntaAbierta] = useState(false);
  const soportaHuella = isWebAuthnSupported();
  const subida = useRef(null);
  const cambios = nombre.trim() !== (profile?.full_name || '') || usuario.trim() !== (profile?.usuario || '')
    || telefono.trim() !== (profile?.phone || '') || archivo || quitarFoto;

  const guardar = async () => {
    if (guardando || !cambios || !nombre.trim() || !usuario.trim()) return;
    setGuardando(true);
    try {
      if (archivo && subida.current?.archivo !== archivo) {
        subida.current = { archivo, referencia: await subirFotoPersonal(archivo, user?.id) };
      }
      await apiFetch('/me', {
        method: 'PATCH',
        body: { nombre, usuario, telefono, ...(archivo ? { avatar_url: subida.current.referencia } : quitarFoto ? { avatar_url: null } : {}) },
      });
      await recargarPerfil();
      toast.success('Perfil actualizado');
      onClose();
    } catch (error) {
      toast.error('No se pudo actualizar el perfil', error.message);
    } finally {
      setGuardando(false);
    }
  };

  if (huellaAbierta) {
    return <HuellaModal onClose={() => setHuellaAbierta(false)} />;
  }
  if (preguntaAbierta) return <PreguntaSeguridadModal onClose={() => setPreguntaAbierta(false)} />;

  return (
    <Modal open title="Mi cuenta" onClose={() => { if (!guardando) onClose(); }}
      footer={<div className="flex flex-wrap justify-end gap-2">
        {soportaHuella && !guardando && (
          <Button type="button" variant="outline" leftIcon={Fingerprint} onClick={() => setHuellaAbierta(true)}>
            Entrar con huella
          </Button>
        )}
        {!guardando && <Link to="/cambiar-clave" className={buttonClasses({ variant: 'outline' })}>Cambiar contraseña</Link>}
        <Button onClick={guardar} loading={guardando} disabled={!cambios || !nombre.trim() || !usuario.trim()}>Guardar cambios</Button>
      </div>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="Nombre completo" conservarFormato value={nombre} required maxLength={120} disabled={guardando}
          onChange={(e) => setNombre(e.target.value)} />
        <Input label="Usuario" conservarFormato value={usuario} required maxLength={120} disabled={guardando}
          help="Es el nombre que usas para iniciar sesión." onChange={(e) => setUsuario(e.target.value)} />
        <Input label="Teléfono" type="tel" value={telefono} disabled={guardando} onChange={(e) => setTelefono(e.target.value)} />
        <div className="self-center">
          <p className="text-sm">Rol</p>
          <p className="font-semibold text-slate-100">{roleLabel}</p>
        </div>
        <SelectorFotoPersonal label="Foto de perfil" referencia={quitarFoto ? null : profile?.avatar_url}
          archivo={archivo} disabled={guardando} onSeleccionar={(elegida) => { setArchivo(elegida); if (elegida) setQuitarFoto(false); }}
          onError={(mensaje) => toast.error(mensaje)} />
        {profile?.avatar_url && !archivo && (
          <Button size="sm" variant="ghost" disabled={guardando} onClick={() => setQuitarFoto((prev) => !prev)}>
            {quitarFoto ? 'Conservar foto actual' : 'Quitar foto'}
          </Button>
        )}
      </div>
      <div className="mt-4">
        <Button type="button" variant="outline" leftIcon={ShieldCheck} disabled={guardando}
          onClick={() => setPreguntaAbierta(true)}>Pregunta de seguridad</Button>
      </div>
      <div className="mt-4">
        <NotificacionesPushCard />
      </div>
    </Modal>
  );
}
