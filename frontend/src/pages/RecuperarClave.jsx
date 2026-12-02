import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Info, ShieldCheck, KeyRound } from 'lucide-react';
import { Button, Input, Select } from '../components/ui.jsx';
import { useAuth } from '../context/AuthContext.jsx';

import { CampoClave } from './CambiarClave.jsx';
import { PREGUNTAS_SEGURIDAD } from '../lib/recuperacionSeguridad.js';

export default function RecuperarClave() {
  const { recuperarClave } = useAuth();
  const [datos, setDatos] = useState({ usuario: '', pregunta: '', respuesta: '', codigo: '', clave: '', confirmacion: '' });
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');
  const [resultado, setResultado] = useState('');
  const cambiar = (campo) => (e) => setDatos((actual) => ({ ...actual, [campo]: e.target.value }));

  const enviar = async (evento) => {
    evento.preventDefault();
    setError('');
    if (datos.clave.length < 8 || datos.clave !== datos.confirmacion) {
      setError('Las contraseñas deben coincidir y tener al menos 8 caracteres.');
      return;
    }
    try {
      setCargando(true);
      setResultado(await recuperarClave(datos));
      setDatos({ usuario: '', pregunta: '', respuesta: '', codigo: '', clave: '', confirmacion: '' });
    } catch (errorEnvio) {
      setError(errorEnvio.message || 'No se pudo recuperar la contraseña.');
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
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand-400">Recuperación</p>
        </div>

        <div className="rounded-2xl border border-slate-700/60 bg-[#161b22] p-6 shadow-panel sm:p-8">
          <h1 className="text-2xl font-bold text-slate-100">Recupera tu contraseña</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-400">
            Ingresa tu usuario, responde la pregunta que elegiste y usa el código que guardaste al configurar la recuperación.
          </p>

          {resultado ? (
            <div role="status" className="mt-6 flex gap-2 rounded-xl border border-emerald-500/30 bg-emerald-950/40 p-4 text-sm text-emerald-200">
              <ShieldCheck className="h-5 w-5 shrink-0" aria-hidden="true" />
              <p>{resultado}</p>
            </div>
          ) : (
            <form onSubmit={enviar} className="mt-6 space-y-4">
              {error && (
                <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-950/40 p-3 text-sm font-medium text-rose-300">
                  <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <p>{error}</p>
                </div>
              )}
              <Input label="Usuario" maxLength={120} autoComplete="username" value={datos.usuario}
                onChange={cambiar('usuario')} required disabled={cargando} />
              <Select label="Pregunta de seguridad" required value={datos.pregunta} onChange={cambiar('pregunta')}
                options={[{ value: '', label: 'Escoge tu pregunta' }, ...PREGUNTAS_SEGURIDAD]} disabled={cargando} />
              <CampoClave etiqueta="Respuesta secreta" valor={datos.respuesta} onChange={cambiar('respuesta')}
                placeholder="Escribe tu respuesta" maxLength={120} autoComplete="off" deshabilitado={cargando} />
              <CampoClave etiqueta="Código de recuperación" valor={datos.codigo} onChange={cambiar('codigo')}
                placeholder="Código guardado" maxLength={80} autoComplete="off" deshabilitado={cargando} />
              <CampoClave etiqueta="Nueva contraseña" valor={datos.clave} onChange={cambiar('clave')}
                autoComplete="new-password" deshabilitado={cargando} />
              <CampoClave etiqueta="Confirma la nueva contraseña" valor={datos.confirmacion} onChange={cambiar('confirmacion')}
                autoComplete="new-password" deshabilitado={cargando} />
              <Button type="submit" size="lg" fullWidth loading={cargando} leftIcon={KeyRound}>Cambiar contraseña</Button>
              <p className="text-xs text-slate-400">Si aún no configuraste la recuperación o perdiste el código, contacta al administrador.</p>
            </form>
          )}

          <Link
            to="/login"
            className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-brand-400 hover:text-brand-300 hover:underline"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Volver al inicio de sesión
          </Link>
        </div>
      </div>
    </div>
  );
}
