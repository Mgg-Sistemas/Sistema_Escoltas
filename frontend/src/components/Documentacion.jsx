import React, { useEffect, useState } from 'react';
import { FileText, FolderOpen, Plus, X } from 'lucide-react';
import { Badge, Button, Card, Input, Modal, Select, Textarea, useToast } from './ui.jsx';
import VistaPreviaPdf from './VistaPreviaPdf.jsx';
import ImportarCarpetaDocumentos from './ImportarCarpetaDocumentos.jsx';
import { apiFetch } from '../lib/api.js';
import { formatearFecha, hoyISO } from '../lib/data.js';
import { generarPdf } from '../lib/reportes.js';
import { fechaRotacion } from '../lib/rotacion.js';

const camposDestino = [['razon_social', 'Razón social'], ['rif', 'RIF'], ['direccion', 'Dirección'], ['atencion_a', 'Atención a'], ['condicion', 'Condición']];
const destinoVacio = Object.fromEntries(camposDestino.map(([id]) => [id, '']));
const renglonVacio = () => ({ descripcion: '', cantidad: '1' });
const base = '/documentacion';
const formatos = 'application/pdf,image/jpeg,image/png,image/webp';
const formatosTexto = 'PDF, JPG, PNG o WebP · Hasta 10 MB';
const etiquetasEstado = { emitido: 'Emitida', recibido: 'Recibida', anulado: 'Anulada' };
const tituloNota = (fila) => 'NE-' + String(fila.numero).padStart(5, '0');

export default function Documentacion({ editable }) {
  const toast = useToast();
  const [vista, setVista] = useState('envios');
  const [datos, setDatos] = useState({ archivos: [], categorias: [], destinatarios: [], envios: [] });
  const [criterio, setCriterio] = useState('');
  const [categoria, setCategoria] = useState('');
  const [vigencia, setVigencia] = useState('');
  const [estado, setEstado] = useState('');
  const [editor, setEditor] = useState(null);
  const [archivo, setArchivo] = useState(null);
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(true);
  const [ocupado, setOcupado] = useState(false);
  const [pdf, setPdf] = useState(null);
  const hoy = hoyISO();
  const vencePronto = fechaRotacion(hoy, 30);

  async function cargar(senal) {
    setCargando(true);
    setError('');
    try {
      const claves = ['archivos', 'categorias', 'destinatarios', 'envios'];
      const listas = await Promise.all(claves.map((clave) => apiFetch(base + '/' + clave, { senal })));
      if (!senal?.aborted) setDatos(Object.fromEntries(claves.map((clave, i) => [clave, listas[i]])));
    } catch (err) {
      if (!senal?.aborted) setError(err.message);
    } finally {
      if (!senal?.aborted) setCargando(false);
    }
  }

  useEffect(() => {
    const consulta = new AbortController();
    void cargar(consulta.signal);
    return () => consulta.abort();
  }, []);

  function abrir(tipo, fila) {
    const valores = fila || (tipo === 'envios'
      ? { ...destinoVacio, fecha: hoy, items: [renglonVacio()] }
      : tipo === 'destinatarios' ? { ...destinoVacio } : { categoria_id: datos.categorias[0]?.id || '' });
    setArchivo(null);
    setEditor({ tipo, fila, valores });
  }

  function campo(clave, valor) {
    setEditor((actual) => ({ ...actual, valores: { ...actual.valores, [clave]: valor } }));
  }

  async function operar(trabajo) {
    setOcupado(true);
    try {
      await trabajo();
      setEditor(null);
      await cargar();
    } catch (err) {
      toast.error('No se pudo completar la operación', err.message);
    } finally {
      setOcupado(false);
    }
  }

  async function subir(ruta, fichero) {
    if (!fichero) return;
    await apiFetch(ruta + '?nombre=' + encodeURIComponent(fichero.name), { method: 'PUT', body: fichero });
  }

  async function guardar() {
    const { tipo, fila, valores } = editor;
    await operar(async () => {
      const ruta = base + '/' + tipo;
      if (tipo === 'recibir' || tipo === 'anular' || tipo === 'constancia') {
        const destino = base + '/envios/' + fila.id;
        if (tipo === 'constancia') await subir(destino + '/constancia', archivo);
        else await apiFetch(destino + '/' + tipo, { method: 'POST', body: valores });
        if (tipo === 'recibir' && archivo) {
          try { await subir(destino + '/constancia', archivo); }
          catch (err) { toast.warning('Recepción guardada', 'Puedes adjuntar la copia firmada desde el historial. ' + err.message); }
        }
        return;
      }
      const body = tipo === 'archivos' ? { ...valores, vencimiento: valores.vencimiento || null } : valores;
      const guardado = await apiFetch(ruta + (fila ? '/' + fila.id : ''), { method: fila ? 'PATCH' : 'POST', body });
      if (tipo === 'archivos' && archivo) {
        try { await subir(ruta + '/' + guardado.id + '/archivo', archivo); }
        catch (err) { toast.warning('Ficha guardada', 'Edita la ficha para reintentar el adjunto. ' + err.message); }
      }
    });
  }

  function eliminar(tipo, fila) {
    if (!window.confirm('¿Eliminar este registro?')) return;
    void operar(() => apiFetch(base + '/' + tipo + '/' + fila.id, { method: 'DELETE' }));
  }

  async function verArchivo(tipo, fila) {
    const ventana = window.open('about:blank', '_blank');
    if (!ventana) return toast.warning('Permite las ventanas emergentes para abrir el archivo.');
    ventana.opener = null;
    try {
      const { url } = await apiFetch(base + '/' + tipo + '/' + fila.id + '/enlace');
      ventana.location.replace(url);
    } catch (err) {
      ventana.close();
      toast.error('No se pudo abrir el archivo', err.message);
    }
  }

  async function verNota(fila) {
    try {
      const nota = await generarPdf({
        titulo: 'Nota de envío · ' + tituloNota(fila),
        orientacion: 'portrait',
        columnas: ['N.º', 'Documento entregado', 'Cantidad'],
        filas: fila.items.map(({ descripcion, cantidad }, indice) => [indice + 1, descripcion, cantidad]),
        totales: ['', fila.total_etiqueta || 'Total de documentos', fila.items.reduce((total, item) => total + Number(item.cantidad), 0)],
        metadatos: [
          ['Estado', etiquetasEstado[fila.estado]], ['Fecha', formatearFecha(fila.fecha)],
          ...camposDestino.map(([id, titulo]) => [titulo, fila[id]]),
          ['Entregado por', fila.entregado_por], ['Recibido por', fila.recibido_por],
          ['Fecha de recepción', fila.recibido_en ? formatearFecha(fila.recibido_en) : null],
          ['Motivo de anulación', fila.anulado_motivo], ['Observaciones', fila.notas],
        ].filter(([, valor]) => valor),
        firmas: fila.estado === 'anulado' ? [] : ['Entregado por · Firma', 'Recibido por · Firma y sello'],
      });
      setPdf({ pdf: nota, archivo: tituloNota(fila).toLowerCase() + '.pdf' });
    } catch (err) { toast.error('No se pudo generar el PDF', err.message); }
  }

  const estadoArchivo = (f) => !f.vencimiento ? 'Sin vencimiento' : f.vencimiento < hoy
    ? 'Vencido' : f.vencimiento <= vencePronto ? 'Por vencer' : 'Vigente';
  const coincide = (...v) => v.filter(Boolean).join(' ').toLocaleLowerCase('es').includes(criterio.trim().toLocaleLowerCase('es'));
  const filas = datos[vista].filter((fila) => {
    if (vista === 'archivos') return (!categoria || fila.categoria_id === categoria)
      && (!vigencia || estadoArchivo(fila) === vigencia) && coincide(fila.titulo, fila.referencia, fila.notas);
    if (vista === 'envios') return (!estado || fila.estado === estado) && coincide(tituloNota(fila), fila.razon_social, fila.rif);
    return coincide(fila.nombre, fila.razon_social, fila.rif);
  });
  const opcionesCategorias = datos.categorias.map(({ id, nombre }) => ({ value: id, label: nombre }));
  const campoEditor = (id, label, tipo = 'text', required = false) => (
    <Input key={id} label={label} type={tipo} required={required} value={editor.valores[id] ?? ''} onChange={(e) => campo(id, e.target.value)} />
  );

  return (
    <Card title="Documentación">
      <div className="space-y-4">
        <div role="group" aria-label="Apartados de documentación" className="flex flex-wrap gap-2">
          {[['envios', 'Notas de envío'], ['archivos', 'Documentos'], ['destinatarios', 'Destinatarios'], ['categorias', 'Categorías']].map(([id, texto]) => (
            <Button key={id} size="sm" variant={vista === id ? 'primary' : 'outline'} aria-pressed={vista === id}
              onClick={() => { setVista(id); setCriterio(''); }}>{texto}</Button>
          ))}
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <Input label="Buscar" type="search" value={criterio} onChange={(e) => setCriterio(e.target.value)} />
          {vista === 'archivos' && <>
            <Select label="Categoría" value={categoria} onChange={(e) => setCategoria(e.target.value)}
              options={[{ value: '', label: 'Todas' }, ...opcionesCategorias]} />
            <Select label="Vencimiento" value={vigencia} onChange={(e) => setVigencia(e.target.value)}
              options={['', 'Vigente', 'Por vencer', 'Vencido', 'Sin vencimiento'].map((v) => ({ value: v, label: v || 'Todos' }))} />
          </>}
          {vista === 'envios' && <Select label="Estado" value={estado} onChange={(e) => setEstado(e.target.value)}
            options={[{ value: '', label: 'Todos' }, ...Object.entries(etiquetasEstado).map(([value, label]) => ({ value, label }))]} />}
          {editable && <Button leftIcon={Plus} className="ml-auto" disabled={cargando} onClick={() => abrir(vista)}>
            {{ archivos: 'Nuevo documento', envios: 'Nueva nota', destinatarios: 'Nuevo destinatario', categorias: 'Nueva categoría' }[vista]}
          </Button>}
        </div>
        {editable && vista === 'archivos' && <ImportarCarpetaDocumentos categorias={opcionesCategorias}
          categoriaInicial={categoria} onImportado={() => cargar()} />}
        {error && <div role="alert" className="flex items-center gap-2"><span>{error}</span><Button size="sm" onClick={() => cargar()}>Reintentar</Button></div>}
        {cargando ? <p role="status">Cargando documentación…</p> : !error && (
          <ul className="grid gap-3 lg:grid-cols-2">
            {!filas.length && <li className="text-sm text-slate-400">No hay registros para estos filtros.</li>}
            {filas.map((fila) => (
              <li key={fila.id} className="min-w-0 space-y-2 rounded-xl border border-slate-700 bg-slate-900/40 p-4">
                <div className="flex items-start justify-between gap-2">
                  <p className="break-words font-semibold">{vista === 'envios' ? tituloNota(fila) + ' · ' + fila.razon_social : fila.titulo || fila.razon_social || fila.nombre}</p>
                  {vista === 'envios' && <Badge tone={fila.estado === 'recibido' ? 'verde' : fila.estado === 'anulado' ? 'rojo' : 'azul'}>{etiquetasEstado[fila.estado]}</Badge>}
                  {vista === 'archivos' && <Badge tone={estadoArchivo(fila) === 'Vencido' ? 'rojo' : estadoArchivo(fila) === 'Por vencer' ? 'amarillo' : 'gris'}>{estadoArchivo(fila)}</Badge>}
                </div>
                {vista === 'archivos' && <p className="text-xs text-slate-400">
                  {[datos.categorias.find(({ id }) => id === fila.categoria_id)?.nombre, fila.referencia,
                    fila.vencimiento && 'Vence ' + formatearFecha(fila.vencimiento), fila.archivo_nombre].filter(Boolean).join(' · ')}
                </p>}
                {vista === 'archivos' && fila.notas?.startsWith('Ruta de carpeta: ') &&
                  <p className="break-all text-xs text-slate-400">{fila.notas.slice('Ruta de carpeta: '.length)}</p>}
                {vista === 'envios' && <p className="text-xs text-slate-400">
                  {[formatearFecha(fila.fecha), fila.items.length + ' renglón(es)', fila.recibido_por && 'Recibió ' + fila.recibido_por,
                    fila.anulado_motivo].filter(Boolean).join(' · ')}
                </p>}
                {vista === 'destinatarios' && <p className="text-xs text-slate-400">{[fila.rif, fila.direccion, fila.atencion_a].filter(Boolean).join(' · ')}</p>}
                <div className="flex flex-wrap gap-2">
                  {vista === 'envios' && <Button size="sm" variant="outline" leftIcon={FileText} onClick={() => verNota(fila)}>PDF</Button>}
                  {(fila.archivo_path || fila.recibido_path) && <Button size="sm" variant="outline" leftIcon={FolderOpen}
                    onClick={() => verArchivo(vista, fila)}>{vista === 'envios' ? 'Copia firmada' : 'Abrir archivo'}</Button>}
                  {editable && (vista !== 'envios' || fila.estado === 'emitido') &&
                    <Button size="sm" variant="outline" onClick={() => abrir(vista, fila)}>Editar</Button>}
                  {editable && vista === 'envios' && fila.estado === 'emitido' &&
                    <Button size="sm" onClick={() => { setArchivo(null); setEditor({ tipo: 'recibir', fila, valores: {} }); }}>Registrar recepción</Button>}
                  {editable && vista === 'envios' && fila.estado === 'recibido' &&
                    <Button size="sm" variant="outline" onClick={() => { setArchivo(null); setEditor({ tipo: 'constancia', fila, valores: {} }); }}>Adjuntar copia firmada</Button>}
                  {editable && vista === 'envios' && fila.estado !== 'anulado' &&
                    <Button size="sm" variant="outline" onClick={() => setEditor({ tipo: 'anular', fila, valores: {} })}>Anular</Button>}
                  {editable && vista !== 'envios' && <Button size="sm" variant="outline" onClick={() => eliminar(vista, fila)}>Eliminar</Button>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
      {editor && <Modal open onClose={() => { if (!ocupado) setEditor(null); }} size="lg"
        title={{ archivos: 'Documento', envios: 'Nota de envío', destinatarios: 'Destinatario', categorias: 'Categoría',
          recibir: 'Registrar recepción', anular: 'Anular nota', constancia: 'Adjuntar copia firmada' }[editor.tipo]}>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (!ocupado) void guardar(); }}>
          {editor.tipo === 'categorias' && campoEditor('nombre', 'Nombre', 'text', true)}
          {['destinatarios', 'envios'].includes(editor.tipo) && <div className="grid gap-3 sm:grid-cols-2">
            {editor.tipo === 'envios' && <>
              {campoEditor('fecha', 'Fecha de la nota', 'date', true)}
              <Select label="Destinatario guardado" value={editor.valores.destinatario || ''}
                options={[{ value: '', label: 'Completar manualmente' }, ...datos.destinatarios.map(({ id, razon_social }) => ({ value: id, label: razon_social }))]}
                onChange={(e) => {
                  const fila = datos.destinatarios.find(({ id }) => id === e.target.value);
                  const seleccion = Object.fromEntries(camposDestino.map(([id]) => [id, fila?.[id] || '']));
                  setEditor((actual) => ({ ...actual, valores: { ...actual.valores, ...seleccion, destinatario: e.target.value } }));
                }} />
            </>}
            {camposDestino.map(([id, titulo]) => campoEditor(id, titulo, 'text', id === 'razon_social'))}
          </div>}
          {editor.tipo === 'archivos' && <div className="grid gap-3 sm:grid-cols-2">
            {campoEditor('titulo', 'Título', 'text', true)}
            <Select label="Categoría" required options={opcionesCategorias} value={editor.valores.categoria_id} onChange={(e) => campo('categoria_id', e.target.value)} />
            {campoEditor('referencia', 'Referencia')}
            {campoEditor('vencimiento', 'Vencimiento', 'date')}
          </div>}
          {editor.tipo === 'envios' && <>
            <div className="space-y-2">
              {editor.valores.items.map((item, i) => (
                <div key={i} className="grid grid-cols-[minmax(0,1fr)_6rem_auto] items-end gap-2">
                  <Input label={'Documento ' + (i + 1)} required value={item.descripcion}
                    onChange={(e) => campo('items', editor.valores.items.map((v, j) => j === i ? { ...v, descripcion: e.target.value } : v))} />
                  <Input label="Cantidad" type="number" required min="1" step="1" value={item.cantidad}
                    onChange={(e) => campo('items', editor.valores.items.map((v, j) => j === i ? { ...v, cantidad: e.target.value } : v))} />
                  <Button type="button" size="sm" variant="outline" aria-label={'Quitar documento ' + (i + 1)} disabled={editor.valores.items.length < 2}
                    onClick={() => campo('items', editor.valores.items.filter((_, j) => j !== i))}><X size={16} /></Button>
                </div>
              ))}
              <Button type="button" size="sm" variant="outline" leftIcon={Plus} disabled={editor.valores.items.length >= 40}
                onClick={() => campo('items', [...editor.valores.items, renglonVacio()])}>Añadir documento</Button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {campoEditor('total_etiqueta', 'Etiqueta del total')}
              {campoEditor('entregado_por', 'Entregado por')}
            </div>
          </>}
          {['archivos', 'envios'].includes(editor.tipo) && <Textarea label="Observaciones" value={editor.valores.notas || ''} onChange={(e) => campo('notas', e.target.value)} />}
          {editor.tipo === 'recibir' && campoEditor('recibido_por', 'Recibido por', 'text', true)}
          {editor.tipo === 'anular' && campoEditor('motivo', 'Motivo de anulación', 'text', true)}
          {['archivos', 'recibir', 'constancia'].includes(editor.tipo) &&
            <Input label={editor.tipo === 'archivos' ? 'Archivo del documento' : 'Copia firmada'} type="file" accept={formatos}
              required={editor.tipo === 'constancia'} help={formatosTexto} onChange={(e) => setArchivo(e.target.files[0])} />}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={ocupado} onClick={() => setEditor(null)}>Cancelar</Button>
            <Button type="submit" loading={ocupado}>{editor.tipo === 'anular' ? 'Anular nota' : 'Guardar'}</Button>
          </div>
        </form>
      </Modal>}
      {pdf && <VistaPreviaPdf documento={pdf} onClose={() => setPdf(null)} />}
    </Card>
  );
}
