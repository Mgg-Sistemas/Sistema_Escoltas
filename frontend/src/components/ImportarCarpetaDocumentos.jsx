import React, { useRef, useState } from 'react';
import { FolderOpen, Upload } from 'lucide-react';
import { apiFetch } from '../lib/api.js';
import { Button, Select } from './ui.jsx';

const tipos = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

async function leerEntrada(entrada, prefijo, archivos) {
  const ruta = prefijo + entrada.name;
  if (entrada.isFile) {
    const archivo = await new Promise((resolve, reject) => entrada.file(resolve, reject));
    archivos.push({ archivo, ruta });
  } else if (entrada.isDirectory) {
    const lector = entrada.createReader();
    while (true) {
      const lote = await new Promise((resolve, reject) => lector.readEntries(resolve, reject));
      if (!lote.length) break;
      for (const hijo of lote) await leerEntrada(hijo, ruta + '/', archivos);
    }
  }
}

export default function ImportarCarpetaDocumentos({ categorias, categoriaInicial, onImportado }) {
  const input = useRef(null);
  const [lote, setLote] = useState([]);
  const [categoria, setCategoria] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const [arrastre, setArrastre] = useState(false);
  const [mensaje, setMensaje] = useState('');
  const destino = categoria ?? categoriaInicial ?? '';
  const pendientes = lote.filter((fila) => ['lista', 'error'].includes(fila.estado));
  const omitidos = lote.filter(({ estado }) => estado === 'omitida').length;

  async function seleccionar(archivos, entradas = []) {
    setOcupado(true);
    setMensaje('');
    try {
      for (const entrada of entradas) await leerEntrada(entrada, '', archivos);
      const rutas = new Set();
      setLote(archivos.map(({ archivo, ruta }) => {
        const extension = archivo.name.split('.').at(-1).toLowerCase();
        const mime = Object.hasOwn(tipos, extension) ? tipos[extension] : undefined;
        let detalle = '';
        if (rutas.has(ruta)) detalle = 'Ruta repetida en la selección';
        else if (!mime) detalle = 'Formato incompatible';
        else if (!archivo.size || archivo.size > 10 * 1024 * 1024) detalle = 'Archivo vacío o mayor de 10 MB';
        else if (ruta.length > 1100 || archivo.name.length > 180) detalle = 'Ruta o nombre demasiado largo';
        rutas.add(ruta);
        return { archivo, ruta, mime, detalle, estado: detalle ? 'omitida' : 'lista' };
      }));
      if (!archivos.length) setMensaje('La carpeta está vacía o el navegador no pudo leerla. Prueba con Elegir carpeta.');
    } catch {
      setLote([]);
      setMensaje('No se pudo leer la carpeta. Prueba con Elegir carpeta.');
    } finally {
      setOcupado(false);
    }
  }

  function soltar(event) {
    event.preventDefault();
    setArrastre(false);
    if (ocupado) return;
    const entradas = Array.from(event.dataTransfer.items || [], (item) => item.webkitGetAsEntry?.()).filter(Boolean);
    const archivos = entradas.length ? [] : desdeArchivos(event.dataTransfer.files);
    void seleccionar(archivos, entradas);
  }

  function desdeArchivos(archivos) {
    return Array.from(archivos, (archivo) => ({ archivo, ruta: archivo.webkitRelativePath || archivo.name }));
  }

  async function importar() {
    if (ocupado || !destino || !pendientes.length) return;
    setOcupado(true);
    let exitos = 0;
    for (const [i, fila] of pendientes.entries()) {
      setMensaje('Subiendo ' + (i + 1) + ' de ' + pendientes.length + ' · ' + fila.ruta);
      let estado = 'subida';
      let detalle = 'Subido';
      try {
        const params = new URLSearchParams({ ruta: fila.ruta, categoria: destino, nombre: fila.archivo.name });
        await apiFetch('/documentacion/archivos/carpeta?' + params, {
          method: 'POST', body: fila.archivo.slice(0, fila.archivo.size, fila.mime),
        });
        exitos += 1;
      } catch (error) {
        estado = 'error';
        detalle = error.message;
      }
      setLote((actual) => actual.map((item) => item.ruta === fila.ruta && item.estado !== 'omitida'
        ? { ...item, estado, detalle } : item));
    }
    const fallidos = pendientes.length - exitos;
    setMensaje(exitos + ' subido(s)' + (fallidos ? ' · ' + fallidos + ' con error' : ''));
    setOcupado(false);
    if (exitos) onImportado();
  }

  return (
    <section aria-label="Importar carpeta" className="rounded-xl border border-slate-700 p-4 space-y-3">
      <div onDrop={soltar} onDragOver={(event) => { event.preventDefault(); if (!ocupado) setArrastre(true); }}
        onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setArrastre(false); }}
        className={'rounded-lg border-2 border-dashed p-5 text-center space-y-2 ' + (arrastre ? 'border-orange-400 bg-orange-500/10' : 'border-slate-600')}>
        <p className="font-semibold">Arrastra y suelta carpetas desde el escritorio</p>
        <p className="text-sm text-slate-400">PDF, JPG, PNG y WebP de hasta 10 MB por archivo.</p>
        <Button variant="outline" leftIcon={FolderOpen} disabled={ocupado} onClick={() => input.current.click()}>Elegir carpeta</Button>
        <input hidden ref={input} type="file" multiple webkitdirectory="" onChange={(event) => {
          void seleccionar(desdeArchivos(event.currentTarget.files));
          event.currentTarget.value = '';
        }} />
      </div>
      {lote.length > 0 && <>
        <div className="flex flex-wrap items-end gap-3">
          <Select label="Categoría de los documentos" value={destino} disabled={ocupado}
            onChange={(event) => setCategoria(event.target.value)}
            options={[{ value: '', label: 'Elige una categoría' }, ...categorias]} />
          <Button leftIcon={Upload} disabled={ocupado || !destino || !pendientes.length} onClick={importar}>
            Subir {pendientes.length} {pendientes.length === 1 ? 'archivo' : 'archivos'}
          </Button>
        </div>
        {!categorias.length && <p className="text-sm text-slate-400">Crea una categoría para poder importar.</p>}
        <p className="text-sm text-slate-400">{lote.length} detectado(s) · {omitidos} omitido(s)</p>
        <ul className="max-h-40 overflow-auto divide-y divide-slate-700 text-sm">
          {lote.map(({ ruta, detalle, estado }, i) => (
            <li className="break-all py-1.5" key={i}>{ruta} <span className={['omitida', 'error'].includes(estado)
              ? 'text-amber-400' : 'text-slate-400'}>· {detalle || 'Listo para subir'}</span></li>
          ))}
        </ul>
      </>}
      {mensaje && <p role="status" className="break-all text-sm">{mensaje}</p>}
    </section>
  );
}
