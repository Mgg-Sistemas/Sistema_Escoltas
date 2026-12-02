import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Info, KeyRound, LogOut, RefreshCw, ShieldCheck } from 'lucide-react';
import { Button, Input, Select, useToast } from '../components/ui.jsx';
import { useAuth } from '../context/AuthContext.jsx';

import { apiFetch } from '../lib/api.js';
import { generarCodigoRecuperacion, PREGUNTAS_SEGURIDAD } from '../lib/recuperacionSeguridad.js';

export function CampoClave({ etiqueta, valor, onChange, deshabilitado, autoComplete, placeholder = 'Mínimo 8 caracteres', maxLength = 128 }) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <Input
        label={etiqueta}
        type={visible ? 'text' : 'password'}
        autoComplete={autoComplete}
        placeholder={placeholder}
        maxLength={maxLength}
        value={valor}
        onChange={onChange}
        required
        disabled={deshabilitado}
        className="pr-12"
      />
      <button
        type="button"
        onClick={() => setVisible((actual) => !actual)}
        aria-label={visible ? `Ocultar ${etiqueta}` : `Mostrar ${etiqueta}`}
        className="absolute right-2 top-[30px] inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800"
      >
        {visible ? <EyeOff className="h-5 w-5" aria-hidden="true" /> : <Eye className="h-5 w-5" aria-hidden="true" />}
      </button>
    </div>
  );
}

export default function CambiarClave() {
  const { cambiarClave, confirmarClave, debeCambiarClave, signOut } = useAuth();
  const navegar = useNavigate();
  const ubicacion = useLocation();
  const toast = useToast();
  const desdeCorreo = new URLSearchParams(ubicacion.search).get('origen') === 'recuperacion';

  const [clave, setClave] = useState('');
  const [confirmacion, setConfirmacion] = useState('');
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');
  const [lista, setLista] = useState(false);
  const [confirmacionPendiente, setConfirmacionPendiente] = useState(false);

  const [requiereSeguridad, setRequiereSeguridad] = useState(null);
  const [pregunta, setPregunta] = useState('');
  const [respuesta, setRespuesta] = useState('');
  const [confirmacionRespuesta, setConfirmacionRespuesta] = useState('');
  const [codigo, setCodigo] = useState('');
  const [codigoGuardado, setCodigoGuardado] = useState(false);

  useEffect(() => {
    const consulta = new AbortController();
    apiFetch('/auth/pregunta-seguridad', { senal: consulta.signal }).then(({ requiereConfiguracion }) => {
      if (consulta.signal.aborted) return;
      if (requiereConfiguracion) setCodigo(generarCodigoRecuperacion());
      setRequiereSeguridad(requiereConfiguracion);
    }).catch((err) => {
      if (!consulta.signal.aborted) setError(err.message || 'No se pudo consultar la seguridad de la cuenta.');
    });
    return () => consulta.abort();
  }, []);

  const enviar = async (evento) => {
    evento.preventDefault();
    setError('');

    if (clave.length < 8) {
      setError('La contraseña debe tener al menos 8 caracteres.');
      return;
    }
    if (clave !== confirmacion) {
      setError('Las contraseñas no coinciden. Revisa el campo de confirmación.');
      return;
    }

    if (requiereSeguridad && (!pregunta || respuesta.trim().length < 2 || respuesta.trim() !== confirmacionRespuesta.trim() || !codigoGuardado)) {
      setError('Elige una pregunta, confirma la respuesta y guarda tu código de recuperación.');
      return;
    }
    try {
      setCargando(true);
      const mensaje = await cambiarClave(clave, confirmacion,
        requiereSeguridad ? { pregunta, respuesta, confirmacionRespuesta, codigo } : undefined);
      toast.success('Contraseña actualizada', mensaje);
      navegar('/', { replace: true });
    } catch (errorCambio) {
      // Si falló la confirmación, la clave ya quedó guardada en Supabase:
      // ofrecemos reintentar solo ese paso sin pedir la clave otra vez.
      setConfirmacionPendiente(errorCambio?.code === 'RED_NO_DISPONIBLE');
      setError(errorCambio.message || 'No se pudo actualizar la contraseña. Intenta de nuevo.');
    } finally {
      setCargando(false);
    }
  };

  const reintentarConfirmacion = async () => {
    setError('');
    setCargando(true);
    try {
      await confirmarClave();
      toast.success('Contraseña actualizada', 'La contraseña quedó confirmada. Ya puedes usar el sistema.');
      navegar('/', { replace: true });
    } catch (errorConfirmacion) {
      setError(errorConfirmacion.message || 'No se pudo confirmar. Revisa el servidor e intenta de nuevo.');
    } finally {
      setCargando(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#0e1217] px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 flex flex-col items-center gap-3 text-center">
          <img
            src="/logo-escoltas.png"
            alt="Emblema de Seguridad Escoltas"
            className="h-20 w-20 object-contain"
          />
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand-400">Seguridad de la cuenta</p>
        </div>

        <div className="rounded-2xl border border-slate-700/60 bg-[#161b22] p-6 shadow-panel sm:p-8">
          <h1 className="text-2xl font-bold text-slate-100">
            {desdeCorreo ? 'Restablece tu contraseña' : 'Cambia tu contraseña'}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-400">
            {debeCambiarClave
              ? 'Estás usando una contraseña temporal. Crea una nueva para continuar; este paso es obligatorio.'
              : 'Elige una contraseña nueva y confírmala para asegurarte de que escribiste correctamente.'}
          </p>

          {(debeCambiarClave || desdeCorreo) && (
            <div className="mt-5 flex items-start gap-2 rounded-xl border border-brand-500/30 bg-brand-950/40 p-3 text-sm text-brand-200">
              <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <p>Escribe la contraseña dos veces: una en cada campo. Deben coincidir exactamente.</p>
            </div>
          )}

          {error && (
            <div role="alert" className="mt-5 flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-950/40 p-3 text-sm font-medium text-rose-300">
              <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <p>{error}</p>
            </div>
          )}

          {confirmacionPendiente && (
            <div className="mt-3 rounded-xl border border-brand-500/30 bg-brand-950/40 p-4 text-sm text-brand-200">
              <p className="font-semibold text-brand-100">Tu contraseña ya se guardó.</p>
              <p className="mt-1 leading-relaxed text-brand-200/90">
                Solo falta confirmarla con el servidor. Comprueba que el backend esté activo y
                reintenta; no tienes que escribir la clave otra vez.
              </p>
              <Button
                type="button"
                size="sm"
                className="mt-3"
                loading={cargando}
                leftIcon={RefreshCw}
                onClick={reintentarConfirmacion}
              >
                Reintentar confirmación
              </Button>
            </div>
          )}

          <form onSubmit={enviar} className="mt-6 space-y-5">
            <CampoClave
              etiqueta="Nueva contraseña"
              valor={clave}
              onChange={(evento) => {
                setClave(evento.target.value);
                setLista(true);
              }}
              deshabilitado={cargando}
              autoComplete="new-password"
            />
            <CampoClave
              etiqueta="Confirma la nueva contraseña"
              valor={confirmacion}
              onChange={(evento) => setConfirmacion(evento.target.value)}
              deshabilitado={cargando}
              autoComplete="new-password"
            />

            {requiereSeguridad && (
              <fieldset className="space-y-3 rounded-xl border border-slate-700 p-3">
                <legend className="px-1 text-sm font-semibold">Recuperación de la cuenta</legend>
                <Select label="Pregunta de seguridad" required value={pregunta} onChange={(e) => setPregunta(e.target.value)}
                  options={[{ value: '', label: 'Escoge una pregunta' }, ...PREGUNTAS_SEGURIDAD]} />
                <CampoClave etiqueta="Respuesta secreta" valor={respuesta} autoComplete="off"
                  placeholder="Escribe tu respuesta" maxLength={120} deshabilitado={cargando} onChange={(e) => setRespuesta(e.target.value)} />
                <CampoClave etiqueta="Confirma la respuesta secreta" valor={confirmacionRespuesta} autoComplete="off"
                  placeholder="Repite tu respuesta" maxLength={120} deshabilitado={cargando} onChange={(e) => setConfirmacionRespuesta(e.target.value)} />
                <p className="text-xs text-slate-300">Guarda este código de un solo uso fuera de este equipo. Lo necesitarás para recuperar la contraseña.</p>
                <p className="select-all break-all rounded-lg bg-slate-900/60 p-2 font-mono text-sm text-brand-200">{codigo}</p>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" required checked={codigoGuardado}
                  onChange={(e) => setCodigoGuardado(e.target.checked)} /> Guardé mi código de recuperación</label>
              </fieldset>
            )}

            {lista && (
              <ul className="space-y-1 rounded-xl border border-slate-800 bg-[#0e1217]/60 p-3 text-xs text-slate-300">
                <li className={clave.length >= 8 ? 'font-semibold text-emerald-400' : ''}>
                  {clave.length >= 8 ? '✓' : '•'} Al menos 8 caracteres
                </li>
                <li className={clave && clave === confirmacion ? 'font-semibold text-emerald-400' : ''}>
                  {clave && clave === confirmacion ? '✓' : '•'} Las contraseñas coinciden
                </li>
              </ul>
            )}

            <Button type="submit" size="lg" fullWidth loading={cargando} disabled={requiereSeguridad === null} leftIcon={KeyRound}>
              {cargando ? 'Guardando contraseña…' : 'Guardar nueva contraseña'}
            </Button>
          </form>

          <div className="mt-6 flex flex-col items-center gap-3 border-t border-slate-800 pt-5 sm:flex-row sm:justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
              <ShieldCheck className="h-4 w-4 text-brand-400" aria-hidden="true" />
              No compartas tu contraseña
            </span>
            {debeCambiarClave && (
              <button
                type="button"
                onClick={() => signOut().then(() => navegar('/login', { replace: true }))}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-brand-400"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                Cerrar sesión
              </button>
            )}
            {!debeCambiarClave && (
              <Link to="/" className="text-xs font-semibold text-brand-400 hover:underline">
                Volver al inicio
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
