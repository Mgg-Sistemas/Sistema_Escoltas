import React, { useState } from 'react';
import { Bell, BellOff, BellRing } from 'lucide-react';
import { Button, useToast } from './ui.jsx';
import {
  MODULOS_NOTIFICACION,
  estadoPermisoNotif,
  getModulosNotifActivos,
  isPushHabilitado,
  probarNotificacionPush,
  setModuloNotifActivo,
  soportaPush,
  togglePushHabilitado,
} from '../lib/webpush.js';

export default function NotificacionesPushCard() {
  const toast = useToast();
  const soportado = soportaPush();
  const [habilitado, setHabilitado] = useState(() => isPushHabilitado());
  const [permiso, setPermiso] = useState(() => estadoPermisoNotif());
  const [modulos, setModulos] = useState(() => getModulosNotifActivos());
  const [ocupado, setOcupado] = useState(false);

  const manejarTogglePrincipal = async () => {
    setOcupado(true);
    try {
      const nuevoEstado = !habilitado;
      const res = await togglePushHabilitado(nuevoEstado);
      setPermiso(estadoPermisoNotif());
      if (res.ok) {
        setHabilitado(nuevoEstado);
        toast.success(
          nuevoEstado ? 'Notificaciones push activadas' : 'Notificaciones push desactivadas',
          nuevoEstado ? 'Recibirás alertas en este dispositivo.' : undefined,
        );
      } else {
        setHabilitado(false);
        toast.error('No se pudieron activar las notificaciones', res.motivo);
      }
    } finally {
      setOcupado(false);
    }
  };

  const manejarPrueba = async () => {
    setOcupado(true);
    try {
      const res = await probarNotificacionPush();
      setPermiso(estadoPermisoNotif());
      if (res.ok) {
        setHabilitado(true);
        toast.success('Notificación de prueba enviada');
      } else {
        toast.error('No se pudo enviar la prueba', res.motivo);
      }
    } finally {
      setOcupado(false);
    }
  };

  const alternarModulo = (key) => {
    const actualizado = setModuloNotifActivo(key, !modulos[key]);
    setModulos({ ...actualizado });
  };

  return (
    <div className="space-y-3 rounded-xl border border-slate-700/80 bg-slate-900/60 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {habilitado ? (
            <BellRing className="h-4 w-4 text-[#ff8a00]" aria-hidden="true" />
          ) : (
            <BellOff className="h-4 w-4 text-slate-400" aria-hidden="true" />
          )}
          <div>
            <p className="text-sm font-semibold text-slate-100">Notificaciones Push (estilo GT)</p>
            <p className="text-xs text-slate-400">
              {!soportado
                ? 'Este navegador no soporta Web Push.'
                : permiso === 'denied'
                  ? 'Permiso bloqueado en el navegador. Habilítalo en los ajustes del sitio.'
                  : habilitado
                    ? 'Activas en este dispositivo.'
                    : 'Desactivadas en este dispositivo.'}
            </p>
          </div>
        </div>
        {soportado && (
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant={habilitado ? 'outline' : 'primary'}
              leftIcon={habilitado ? BellOff : Bell}
              disabled={ocupado}
              onClick={manejarTogglePrincipal}
            >
              {habilitado ? 'Desactivar' : 'Activar'}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={ocupado}
              onClick={manejarPrueba}
            >
              Probar
            </Button>
          </div>
        )}
      </div>

      {soportado && habilitado && (
        <div className="grid gap-2 border-t border-slate-800 pt-2.5 sm:grid-cols-2">
          {MODULOS_NOTIFICACION.map((m) => (
            <label
              key={m.key}
              className="flex cursor-pointer items-start gap-2 rounded-lg border border-slate-800 bg-slate-950/50 p-2 text-xs hover:border-slate-700"
            >
              <input
                type="checkbox"
                checked={modulos[m.key] ?? true}
                onChange={() => alternarModulo(m.key)}
                className="mt-0.5 accent-[#ff8a00]"
              />
              <span>
                <span className="font-semibold text-slate-200">{m.icono} {m.label}</span>
                <span className="block text-[11px] text-slate-400">{m.hint}</span>
              </span>
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
