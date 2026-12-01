import React, { useCallback, useEffect, useState } from 'react';
import { Fingerprint, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import {
  eliminarDispositivo,
  enrolarHuella,
  etiquetaDispositivo,
  isWebAuthnSupported,
  listarDispositivos,
} from '../lib/webauthn.js';
import { Button, ConfirmDialog, Modal, useToast } from './ui.jsx';

/** Gestión del login con huella del propio usuario (diseño portado de Golden Touch). */
export default function HuellaModal({ onClose }) {
  const { profile, user } = useAuth();
  const toast = useToast();
  const soporta = isWebAuthnSupported();
  const [dispositivos, setDispositivos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [enrolando, setEnrolando] = useState(false);
  const [borrarId, setBorrarId] = useState(null);

  const recargar = useCallback(async () => {
    setCargando(true);
    try {
      setDispositivos(await listarDispositivos());
    } catch {
      setDispositivos([]);
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void recargar();
  }, [recargar]);

  const activar = async () => {
    setEnrolando(true);
    try {
      const usuarioVisible = profile?.usuario || profile?.full_name || user?.email;
      await enrolarHuella(etiquetaDispositivo(), usuarioVisible);
      toast.success('Huella activada en este equipo');
      await recargar();
    } catch (e) {
      toast.error('No se pudo activar la huella', e instanceof Error ? e.message : undefined);
    } finally {
      setEnrolando(false);
    }
  };

  const borrar = async (id) => {
    try {
      await eliminarDispositivo(id);
      toast.success('Dispositivo eliminado');
      await recargar();
    } catch (e) {
      toast.error('No se pudo eliminar', e instanceof Error ? e.message : undefined);
    }
  };

  const fmtFecha = (s) =>
    s
      ? new Date(s).toLocaleString('es-VE', { dateStyle: 'short', timeStyle: 'short' }).replace(/\//g, '-')
      : '—';

  return (
    <>
      <Modal
        open
        title="Entrar con huella"
        description="Acceso biométrico rápido en este dispositivo (Windows Hello, Touch ID / Face ID o huella)."
        size="md"
        onClose={() => {
          if (!enrolando) onClose();
        }}
        footer={
          <div className="flex justify-end">
            <Button variant="primary" onClick={onClose} disabled={enrolando}>
              Cerrar
            </Button>
          </div>
        }
      >
        {!soporta ? (
          <p className="text-sm text-slate-300">
            Este equipo o navegador no soporta el inicio de sesión con huella (WebAuthn).
          </p>
        ) : (
          <div className="space-y-4">
            <div className="rounded-xl border border-brand-500/30 bg-brand-950/20 p-3.5 text-sm text-slate-300 leading-relaxed">
              <p>
                Activa la huella (o Face ID / Windows Hello) <strong className="text-slate-100">en este equipo</strong> para
                entrar más rápido. La huella nunca sale del dispositivo; tu{' '}
                <strong className="text-slate-100">contraseña sigue funcionando</strong> como respaldo y queda{' '}
                <strong className="text-slate-100">atada a este equipo</strong> (en otro tendrás que activarla de nuevo).
              </p>
            </div>

            <div>
              <Button
                variant="primary"
                leftIcon={enrolando ? Fingerprint : Plus}
                loading={enrolando}
                onClick={() => void activar()}
              >
                {enrolando ? 'Activando…' : 'Activar huella en este equipo'}
              </Button>
            </div>

            <div className="max-h-64 overflow-auto rounded-xl border border-slate-700/70">
              <table className="w-full text-left text-sm text-slate-200">
                <thead className="bg-slate-800/80 text-xs uppercase text-slate-400">
                  <tr>
                    <th className="px-3 py-2.5">Dispositivo</th>
                    <th className="px-3 py-2.5">Registrado</th>
                    <th className="px-3 py-2.5">Último uso</th>
                    <th className="px-3 py-2.5 text-right"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {cargando && (
                    <tr>
                      <td colSpan={4} className="px-3 py-5 text-center text-slate-400">
                        Cargando dispositivos…
                      </td>
                    </tr>
                  )}
                  {!cargando && !dispositivos.length && (
                    <tr>
                      <td colSpan={4} className="px-3 py-5 text-center text-slate-400">
                        Sin dispositivos con huella registrados.
                      </td>
                    </tr>
                  )}
                  {dispositivos.map((d) => (
                    <tr key={d.id} className="hover:bg-slate-800/40">
                      <td className="px-3 py-2.5 font-medium text-slate-100">
                        <span className="inline-flex items-center gap-1.5">
                          <Fingerprint className="h-4 w-4 text-brand-400 shrink-0" />
                          {d.device_label || 'Equipo'}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-xs text-slate-400">{fmtFecha(d.created_at)}</td>
                      <td className="px-3 py-2.5 text-xs text-slate-400">{fmtFecha(d.last_used_at)}</td>
                      <td className="px-3 py-2.5 text-right">
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-rose-400 hover:text-rose-300"
                          title="Quitar dispositivo"
                          onClick={() => setBorrarId(d.id)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(borrarId)}
        onClose={() => setBorrarId(null)}
        title="Quitar dispositivo"
        description="¿Quitar la huella de este dispositivo? Ya no podrás entrar con huella desde él (la contraseña sigue funcionando)."
        confirmLabel="Quitar"
        variant="danger"
        onConfirm={() => {
          const id = borrarId;
          setBorrarId(null);
          if (id) void borrar(id);
        }}
      />
    </>
  );
}
