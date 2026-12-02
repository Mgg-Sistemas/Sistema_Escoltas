import React, { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { apiFetch } from '../lib/api.js';
import { BANCOS_VE } from '../lib/bancosVE.js';
import { Button, Input, Select, useToast } from './ui.jsx';

const tipos = {
  pago_movil: { nombre: 'Pago móvil (Bs)', campos: [['telefono', 'Teléfono', '0414-1234567', 'tel'], ['cedula', 'Cédula', 'V-12345678']] },
  transferencia: { nombre: 'Transferencia bancaria (Bs)', campos: [
    ['cuenta', 'Número de cuenta', '20 dígitos', 'numeric'], ['titular', 'Titular'], ['cedula', 'Cédula o RIF del titular', 'V-12345678'],
  ] },
  binance: { nombre: 'Binance (USDT)', campos: [
    ['nombre', 'Nombre del titular'], ['correo', 'Correo'], ['usuario', 'Usuario o alias'],
    ['binance_id', 'ID de Binance', '', 'numeric'], ['direccion', 'Dirección TRC20', 'T…'],
  ] },
  trc20: { nombre: 'Billetera TRC20 (USDT)', campos: [['direccion', 'Dirección en la red TRON', 'T… (34 caracteres)']] },
};
const opciones = Object.entries(tipos).map(([value, { nombre: label }]) => ({ value, label }));
const bancos = BANCOS_VE.map(({ codigo, nombre }) => ({ value: codigo, label: codigo + ' · ' + nombre }));

export default function DatosPagoPersonal({ escoltaId }) {
  const ruta = '/escoltas/' + escoltaId + '/datos-pago';
  const toast = useToast();
  const [lista, setLista] = useState(null);
  const [error, setError] = useState(false);
  const [editor, setEditor] = useState(null);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    const control = new AbortController();
    apiFetch(ruta, { senal: control.signal }).then(setLista).catch(() => {
      if (!control.signal.aborted) setError(true);
    });
    return () => control.abort();
  }, [ruta]);

  const cambiar = (campo, valor) => setEditor((actual) => ({ ...actual, datos: { ...actual.datos, [campo]: valor } }));

  async function guardar() {
    if (ocupado) return;
    setOcupado(true);
    try {
      const fila = await apiFetch(ruta + (editor.id ? '/' + editor.id : ''), {
        method: editor.id ? 'PATCH' : 'POST',
        body: { tipo: editor.tipo, datos: editor.datos },
      });
      setLista((actual) => editor.id ? actual.map((item) => item.id === fila.id ? fila : item) : [...actual, fila]);
      setEditor(null);
      toast.success('Método de pago guardado');
    } catch (fallo) {
      toast.error('No se pudo guardar el método de pago', fallo.message);
    } finally {
      setOcupado(false);
    }
  }

  const bancario = ['pago_movil', 'transferencia'].includes(editor?.tipo);
  return (
    <section aria-label="Datos de pago" className="space-y-3 rounded-xl border border-slate-700 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">Datos de pago</h3>
        {lista && !editor && <Button size="sm" variant="outline" leftIcon={Plus}
          onClick={() => setEditor({ tipo: 'pago_movil', datos: {} })}>Añadir método</Button>}
      </div>
      {error ? <p role="alert" className="text-sm">No se pudieron cargar los datos de pago.</p>
        : !lista ? <p role="status" className="text-sm">Cargando métodos de pago…</p>
          : lista.length === 0 && !editor ? <p className="text-sm text-slate-400">Sin métodos registrados.</p> : null}
      {lista?.length > 0 && !editor && <ul className="space-y-2">
        {lista.map((item) => {
          const { cuenta, telefono, direccion, binance_id, usuario, correo } = item.datos;
          const identificador = cuenta || telefono || direccion || binance_id || usuario || correo || '';
          return <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-700 px-3 py-2">
            <span className="text-sm">{tipos[item.tipo].nombre}{identificador && ' · •••• ' + identificador.slice(-4)}</span>
            <Button size="sm" variant="outline" onClick={() => setEditor(item)}>Editar</Button>
          </li>;
        })}
      </ul>}
      {editor && <div className="space-y-3">
        <Select label="Método de pago" value={editor.tipo} options={opciones} disabled={ocupado || Boolean(editor.id)}
          onChange={(evento) => {
            const tipo = evento.target.value;
            setEditor({ tipo, datos: tipo === 'transferencia' ? { tipo_cuenta: 'corriente' } : {} });
          }} />
        <div className="grid gap-3 sm:grid-cols-2">
          {bancario && <Select label="Banco" value={editor.datos.banco || ''} disabled={ocupado}
            options={[{ value: '', label: 'Selecciona un banco' }, ...bancos]} onChange={(evento) => cambiar('banco', evento.target.value)} />}
          {tipos[editor.tipo].campos.map(([clave, etiqueta, placeholder, inputMode]) => (
            <Input key={clave} label={etiqueta} conservarFormato maxLength={120} placeholder={placeholder} inputMode={inputMode}
              value={editor.datos[clave] || ''} disabled={ocupado} onChange={(evento) => cambiar(clave, evento.target.value)} />
          ))}
          {editor.tipo === 'transferencia' && <Select label="Tipo de cuenta" value={editor.datos.tipo_cuenta} disabled={ocupado}
            options={[{ value: 'corriente', label: 'Corriente' }, { value: 'ahorro', label: 'Ahorro' }]}
            onChange={(evento) => cambiar('tipo_cuenta', evento.target.value)} />}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" loading={ocupado} onClick={guardar}>Guardar método</Button>
          <Button size="sm" variant="outline" disabled={ocupado} onClick={() => setEditor(null)}>Cancelar</Button>
        </div>
      </div>}
    </section>
  );
}
