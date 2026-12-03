import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Fingerprint, Info, LockKeyhole, ShieldCheck, X } from 'lucide-react';
import { Button, Input } from '../components/ui.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { supabaseConfigurado } from '../lib/supabase.js';
import { INICIO_TELEFONO } from '../lib/vistasTelefono.js';
import {
  hayHuellaEnEsteEquipo,
  huellaHint,
  isWebAuthnSupported,
  olvidarUltimoUsuarioUsado,
  ultimoUsuarioUsado,
} from '../lib/webauthn.js';

function Emblema({ className = 'h-16 w-16' }) {
  return (
    <img
      src="/logo-escoltas.png"
      alt="Emblema de Seguridad Escoltas"
      className={`${className} object-contain`}
    />
  );
}

export default function Login() {
  const { signIn, signInConHuella } = useAuth();
  const navigate = useNavigate();
  const [usuario, setUsuario] = useState('');
  const [clave, setClave] = useState('');
  const [mostrarClave, setMostrarClave] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [huellaCargando, setHuellaCargando] = useState(false);
  const [cachedUsuario, setCachedUsuario] = useState(null);
  const [error, setError] = useState('');

  const soportaHuella = isWebAuthnSupported();
  const hint = huellaHint();
  const huellaLocal = hayHuellaEnEsteEquipo((usuario || cachedUsuario || hint || '').trim());

  useEffect(() => {
    const ultimo = ultimoUsuarioUsado();
    if (ultimo) {
      setCachedUsuario(ultimo);
      setUsuario(ultimo);
    } else if (hint) {
      setUsuario(hint);
    }
  }, [hint]);

  const enviar = async (evento) => {
    evento.preventDefault();
    setError('');

    if (!usuario.trim() || !clave) {
      setError('Escribe tu usuario y tu contraseña para continuar.');
      return;
    }

    try {
      setCargando(true);
      await signIn({ usuario, password: clave, mantenerSesion: true });
      navigate(INICIO_TELEFONO, { replace: true });
    } catch (errorIngreso) {
      setError(errorIngreso.message || 'No se pudo iniciar sesión. Intenta de nuevo.');
    } finally {
      setCargando(false);
    }
  };

  const entrarConHuella = async () => {
    const objetivo = (usuario || cachedUsuario || hint || '').trim();
    if (!objetivo) {
      setError('Escribe tu usuario para entrar con huella.');
      return;
    }
    if (!hayHuellaEnEsteEquipo(objetivo)) {
      setError('No hay huella activa en este equipo para ese usuario. Entra con tu contraseña y actívala desde Mi cuenta.');
      return;
    }
    if (!usuario && (cachedUsuario || hint)) {
      setUsuario(cachedUsuario || hint || '');
    }
    setError('');
    setHuellaCargando(true);
    try {
      await signInConHuella({ usuario: objetivo, mantenerSesion: true });
      navigate(INICIO_TELEFONO, { replace: true });
    } catch (errHuella) {
      setError(errHuella?.message || 'No se pudo entrar con huella.');
    } finally {
      setHuellaCargando(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0e1217] lg:grid lg:grid-cols-[1.05fr_1fr]">
      {/* Panel institucional / escritorio */}
      <div className="relative hidden overflow-hidden bg-metal-oscuro px-12 py-14 text-white ring-1 ring-white/10 lg:flex lg:flex-col lg:justify-between">
        <div className="pointer-events-none absolute -right-32 -top-40 h-[28rem] w-[28rem] rounded-full bg-gold-500/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-48 -left-32 h-[30rem] w-[30rem] rounded-full bg-brand-500/20 blur-3xl" />
        <div className="relative flex items-center gap-4">
          <div className="inline-flex h-16 w-16 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/20 shadow-lg">
            <Emblema className="h-14 w-14" />
          </div>
          <div>
            <p className="text-xl font-extrabold tracking-tight text-metalico">ESCOLTAS</p>
            <p className="text-xs uppercase tracking-[0.2em] text-oro">Seguridad y Vigilancia</p>
          </div>
        </div>

        <div className="relative max-w-xl">
          <h1 className="text-4xl font-extrabold leading-tight text-emblem-gray xl:text-5xl text-metalico">
            Sistema de Escoltas
          </h1>
        </div>

        <p className="relative text-xs text-slate-400">
          ESCOLTAS · Seguridad y Vigilancia · Acceso restringido por rol
        </p>
      </div>

      {/* Formulario */}
      <div className="flex min-h-screen items-center justify-center px-4 py-10 sm:px-8 lg:min-h-0">
        <div className="w-full max-w-md">
          <div className="mb-8 flex flex-col items-center gap-3 text-center lg:hidden">
            <Emblema className="h-20 w-20" />
            <div>
              <p className="text-lg font-extrabold text-metalico">ESCOLTAS</p>
              <p className="text-xs text-slate-400">Seguridad & Vigilancia Operativa</p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-700/60 bg-[#161b22] p-6 shadow-panel sm:p-8">
            <h2 className="text-2xl font-bold text-slate-100">Inicia sesión</h2>

            {!supabaseConfigurado && (
              <div className="mt-5 flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-950/40 p-3 text-sm text-amber-200">
                <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <p>
                  El acceso no está disponible en este momento. Contacta al administrador del sistema.
                </p>
              </div>
            )}

            {error && (
              <div role="alert" className="mt-5 flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-950/40 p-3 text-sm font-medium text-rose-300">
                <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <p>{error}</p>
              </div>
            )}

            {cachedUsuario && (
              <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                <span>Último usuario:</span>
                <div className="inline-flex items-center gap-1 rounded-full border border-slate-700 bg-slate-900/70 px-2.5 py-0.5">
                  <button
                    type="button"
                    onClick={() => setUsuario(cachedUsuario)}
                    className="font-semibold text-brand-400 hover:underline"
                    title="Usar este usuario"
                  >
                    {cachedUsuario}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      olvidarUltimoUsuarioUsado();
                      setCachedUsuario(null);
                    }}
                    title="Olvidar este usuario"
                    aria-label="Olvidar último usuario"
                    className="text-slate-400 hover:text-slate-200"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              </div>
            )}

            <form onSubmit={enviar} className="mt-6 space-y-5">
              <Input
                label="Usuario" maxLength={120}
                type="text"
                autoComplete="username"
                inputMode="text"
                placeholder="ADMINISTRADOR"
                value={usuario}
                onChange={(evento) => setUsuario(evento.target.value)}
                required
                disabled={cargando || huellaCargando}
              />
              <div className="relative">
                <Input
                  label="Contraseña"
                  type={mostrarClave ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Tu contraseña"
                  value={clave}
                  onChange={(evento) => setClave(evento.target.value)}
                  required
                  disabled={cargando || huellaCargando}
                  className="pr-12"
                />
                <button
                  type="button"
                  onClick={() => setMostrarClave((valor) => !valor)}
                  aria-label={mostrarClave ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  className="absolute right-2 top-[30px] inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800"
                >
                  {mostrarClave ? <EyeOff className="h-5 w-5" aria-hidden="true" /> : <Eye className="h-5 w-5" aria-hidden="true" />}
                </button>
              </div>

              <div className="flex items-center justify-end">
                <Link
                  to="/recuperar-clave"
                  className="text-sm font-semibold text-brand-400 hover:text-brand-300 hover:underline"
                >
                  ¿Olvidaste tu contraseña?
                </Link>
              </div>

              <Button type="submit" size="lg" fullWidth loading={cargando} disabled={huellaCargando} leftIcon={LockKeyhole}>
                {cargando ? 'Verificando datos…' : 'Entrar al sistema'}
              </Button>

              {soportaHuella && (
                <div className="space-y-2.5 pt-1">
                  <div className="flex items-center gap-3 text-xs text-slate-500">
                    <span className="h-px flex-1 bg-slate-700/70" />
                    <span>o</span>
                    <span className="h-px flex-1 bg-slate-700/70" />
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    fullWidth
                    loading={huellaCargando}
                    disabled={cargando}
                    leftIcon={Fingerprint}
                    onClick={() => void entrarConHuella()}
                    title="Entrar con la huella registrada en este equipo"
                  >
                    {huellaCargando ? 'Verificando huella…' : 'Entrar con huella'}
                  </Button>
                  <p className="text-center text-xs text-slate-400">
                    {huellaLocal
                      ? 'Huella configurada en este navegador para el usuario seleccionado.'
                      : <>No hay huella activa en este equipo para ese usuario. Actívala desde <strong className="text-slate-200">Mi cuenta</strong> después de entrar con tu contraseña.</>}
                  </p>
                </div>
              )}
            </form>

            <div className="mt-6 rounded-xl border border-brand-500/20 bg-brand-950/30 p-4 text-sm text-brand-200">
              <p className="flex items-start gap-2 font-bold">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                ¿Es tu primera vez?
              </p>
              <p className="mt-1.5 pl-6 leading-relaxed text-brand-200/80">
                El administrador crea tu usuario con una clave temporal. Al entrar deberás crear una
                nueva y confirmarla dos veces. Tu menú se mostrará según tu rol.
              </p>
            </div>
          </div>
          <p className="mt-6 text-center text-xs text-slate-500">
            Al ingresar aceptas usar la información únicamente para fines operativos autorizados.
          </p>
        </div>
      </div>
    </div>
  );
}
