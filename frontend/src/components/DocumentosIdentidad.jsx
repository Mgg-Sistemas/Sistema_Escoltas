import React, { useEffect, useRef, useState } from 'react';
import { Download, FilePlus2, Printer } from 'lucide-react';
import { formatearFecha, nombreCompleto } from '../lib/data.js';
import { apiFetch } from '../lib/api.js';
import { Button, Input, Select, useToast } from './ui.jsx';
import VistaPreviaPdf from './VistaPreviaPdf.jsx';
import { esErrorCargaReporte } from '../reportes/exportarModulo.ts';

const RUTA = '/escoltas/documentos-identidad';
const FORMATOS = 'application/pdf,image/jpeg,image/png,image/webp,image/avif';
const LIMITE = 5 * 1024 * 1024;

export default function DocumentosIdentidad({ ficha, puedeCrearCategoria }) {
  const toast = useToast();
  const selector = useRef(null);
  const [categorias, setCategorias] = useState([]);
  const [categoria, setCategoria] = useState('');
  const [listado, setListado] = useState(null);
  const [nueva, setNueva] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const [previa, setPrevia] = useState(null);
  const [errorCargaFicha, setErrorCargaFicha] = useState(false);
  const ruta = RUTA + '/' + ficha.id + '/' + categoria;
  const archivos = listado?.categoria === categoria ? listado.archivos : null;

  useEffect(() => {
    const consulta = new AbortController();
    apiFetch(RUTA + '/categorias', { senal: consulta.signal }).then((tipos) => {
      if (consulta.signal.aborted) return;
      setCategorias(tipos);
      setCategoria(tipos[0]?.id || '');
    }).catch((error) => {
      if (!consulta.signal.aborted) toast.error('No se pudieron cargar las categorías', error.message);
    });
    return () => consulta.abort();
  }, [toast]);

  useEffect(() => {
    if (!categoria) return;
    const consulta = new AbortController();
    apiFetch(ruta, { senal: consulta.signal }).then((datos) => {
      if (!consulta.signal.aborted) setListado({ categoria, archivos: datos });
    }).catch((error) => {
      if (!consulta.signal.aborted) {
        setListado({ categoria, archivos: null, error: true });
        toast.error('No se pudieron cargar los archivos', error.message);
      }
    });
    return () => consulta.abort();
  }, [categoria, ruta, toast]);

  useEffect(() => () => { if (previa?.url) URL.revokeObjectURL(previa.url); }, [previa]);

  const crearCategoria = async () => {
    if (!nueva?.trim() || ocupado) return;
    setOcupado(true);
    try {
      const creada = await apiFetch(RUTA + '/categorias', { method: 'POST', body: { nombre: nueva } });
      setCategorias((anteriores) => [...anteriores, creada]);
      setCategoria(creada.id);
      setNueva(null);
    } catch (error) {
      toast.error('No se pudo crear la categoría', error.message);
    } finally {
      setOcupado(false);
    }
  };

  const subir = async (seleccionados) => {
    const elegidos = [...seleccionados];
    if (!archivos || ocupado || !elegidos.length) return;
    const pdf = elegidos.filter((archivo) => archivo.type === 'application/pdf').length;
    const pdfExistentes = archivos.filter(({ id }) => id.startsWith('pdf-')).length;
    if (pdf + pdfExistentes > 4 || elegidos.length - pdf + archivos.length - pdfExistentes > 6) {
      toast.error('Máximo 4 PDF y 6 fotos por categoría en cada expediente.');
      return;
    }
    if (elegidos.some(({ size, type }) => !size || size > LIMITE || !FORMATOS.split(',').includes(type))) {
      toast.error('Usa PDF, JPG, PNG, WebP o AVIF de hasta 5 MB por archivo.');
      return;
    }
    setOcupado(true);
    try {
      for (const archivo of elegidos) {
        const creado = await apiFetch(ruta, { method: 'POST', body: archivo });
        setListado((prev) => ({ ...prev, archivos: [...prev.archivos, creado] }));
      }
      toast.success('Documentos cargados');
    } catch (error) {
      toast.error('No se completó la carga', error.message);
    } finally {
      setOcupado(false);
    }
  };

  const ver = async (archivo) => {
    if (ocupado) return;
    setOcupado(true);
    try {
      const datos = await apiFetch(ruta + '/' + archivo.id);
      const respuesta = await fetch(datos.url, { cache: 'no-store' });
      if (!respuesta.ok) throw new Error('No se pudo descargar el archivo privado.');
      const blob = await respuesta.blob();
      const bytes = datos.mime === 'application/pdf' ? await blob.arrayBuffer() : null;
      setPrevia({ archivo: datos.nombre, bytes, url: URL.createObjectURL(blob) });
    } catch (error) {
      toast.error('No se pudo abrir el documento', error.message);
    } finally {
      setOcupado(false);
    }
  };

  const generarFicha = async () => {
    if (ocupado) return;
    setOcupado(true);
    setErrorCargaFicha(false);
    try {
      const { generarPdf } = await import('../lib/reportes.js');
      const pdf = await generarPdf({
        titulo: 'Ficha de identificación del personal',
        columnas: ['Campo', 'Detalle'],
        filas: [
          ['Nombre', nombreCompleto(ficha)], ['Cédula', ficha.cedula || ''],
          ['Código', ficha.codigo || ''], ['Fecha de ingreso', formatearFecha(ficha.fecha_ingreso)],
        ],
      });
      setPrevia({ pdf, archivo: 'ficha-identificacion-' + (ficha.codigo || ficha.id) + '.pdf' });
    } catch (error) {
      if (esErrorCargaReporte(error)) setErrorCargaFicha(true);
      else toast.error('No se pudo generar la ficha', error.message);
    } finally {
      setOcupado(false);
    }
  };

  const imprimirFoto = () => {
    const ventana = window.open('', '_blank');
    if (!ventana) return toast.error('El navegador bloqueó la ventana de impresión.');
    ventana.opener = null;
    const imagen = ventana.document.createElement('img');
    imagen.style.maxWidth = '100%';
    ventana.document.body.append(imagen);
    imagen.src = previa.url;
    imagen.decode().then(() => ventana.print()).catch(() => toast.error('No se pudo preparar la imagen.'));
  };

  if (previa?.bytes || previa?.pdf) return <VistaPreviaPdf integrada documento={previa} onClose={() => setPrevia(null)} />;

  if (previa) return (
    <section aria-label="Vista previa de imagen" className="space-y-3 rounded-xl border border-slate-700 p-3">
      <h3 className="break-all text-sm font-semibold">{previa.archivo}</h3>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" onClick={() => setPrevia(null)}>Volver a documentos</Button>
        <Button variant="outline" leftIcon={Printer} onClick={imprimirFoto}>Imprimir</Button>
        <a href={previa.url} download={previa.archivo} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-naranja-cromado px-4 text-sm font-semibold text-white">
          <Download className="h-4 w-4" aria-hidden="true" /> Descargar
        </a>
      </div>
      <img src={previa.url} alt={previa.archivo} className="mx-auto max-h-[65vh] max-w-full object-contain" />
    </section>
  );

  return (
    <section aria-label="Documentos de identidad" className="space-y-4 rounded-xl border border-slate-700 p-4">
        <h3 className="text-sm font-semibold">Documentos de identidad</h3>
        <Button variant="outline" size="sm" disabled={ocupado || errorCargaFicha} onClick={generarFicha}>Generar ficha de identificación</Button>
        {errorCargaFicha && <div role="alert" className="flex flex-wrap items-center gap-2 text-sm">
          <p>No se pudo cargar el generador PDF. Actualiza la página y vuelve a abrir la ficha.</p>
          <Button size="sm" variant="outline" onClick={() => window.location.reload()}>Actualizar página</Button>
        </div>}
        <Select label="Categoría del documento" value={categoria} disabled={ocupado || !categorias.length}
          options={categorias.map(({ id, nombre }) => ({ value: id, label: nombre }))} onChange={(e) => {
            setListado(null);
            setCategoria(e.target.value);
          }} />
        {puedeCrearCategoria && (nueva === null
          ? <Button size="sm" variant="outline" leftIcon={FilePlus2} disabled={ocupado} onClick={() => setNueva('')}>Nueva categoría</Button>
          : <div className="space-y-2">
            <Input label="Nombre de la categoría" value={nueva} maxLength={60} disabled={ocupado} onChange={(e) => setNueva(e.target.value)} />
            <div className="flex gap-2">
              <Button size="sm" onClick={crearCategoria} disabled={ocupado || !nueva.trim()}>Guardar categoría</Button>
              <Button size="sm" variant="outline" disabled={ocupado} onClick={() => setNueva(null)}>Cancelar</Button>
            </div>
          </div>)}
        {!archivos && <p role="status">{listado?.error ? 'No se pudo consultar esta categoría.' : 'Cargando documentos…'}</p>}
        {archivos && (
          <>
            <div className="space-y-2 rounded-xl border border-dashed border-slate-600 p-4"
              onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); }}
              onDrop={(e) => { e.preventDefault(); void subir(e.dataTransfer.files); }}>
              <p className="text-sm">Arrastra tus documentos aquí. Hasta 4 PDF y 6 fotos, con un máximo de 5 MB por archivo.</p>
              <input ref={selector} type="file" accept={FORMATOS} multiple hidden onChange={(e) => {
                void subir(e.currentTarget.files);
                e.currentTarget.value = '';
              }} />
              <Button size="sm" variant="outline" leftIcon={FilePlus2} loading={ocupado} disabled={archivos.length >= 10}
                onClick={() => selector.current?.click()}>Seleccionar archivos</Button>
            </div>
            <ul className="space-y-2">
              {archivos.map((archivo) => (
                <li key={archivo.id} className="flex items-center justify-between rounded-xl border border-slate-700 px-3 py-2">
                  <span>{archivo.id.replace('pdf-', 'PDF ').replace('foto-', 'Foto ')}</span>
                  <Button size="sm" variant="outline" disabled={ocupado} onClick={() => ver(archivo)}>Vista previa</Button>
                </li>
              ))}
            </ul>
          </>
        )}
    </section>
  );
}
