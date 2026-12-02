import { spawn } from 'node:child_process';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdtemp, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import yazl from 'yazl';
import { ApiError } from './errors.js';
import { audit } from './audit.js';

let ocupado = false;

function ejecutarDump(conexion, archivo, signal) {
  const url = new URL(conexion);
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname || !url.pathname.slice(1)) {
    throw new Error('Configuración PostgreSQL inválida');
  }
  const env = {
    ...process.env,
    PGHOST: url.hostname,
    PGPORT: url.port || '5432',
    PGUSER: decodeURIComponent(url.username),
    PGPASSWORD: decodeURIComponent(url.password),
    PGDATABASE: decodeURIComponent(url.pathname.slice(1)),
    PGSSLMODE: url.searchParams.get('sslmode') || 'require',
    PGCONNECT_TIMEOUT: '15',
  };
  return new Promise((resolve, reject) => {
    const proceso = spawn(process.env.PG_DUMP_PATH || 'pg_dump',
      ['--no-password', '--no-owner', '--no-privileges', '--file', archivo],
      { env, signal, stdio: 'ignore', windowsHide: true });
    let error;
    proceso.once('error', (causa) => { error = causa; });
    proceso.once('close', (code) => {
      if (code === 0 && !error) resolve();
      else reject(error || new Error('pg_dump terminó con código ' + code));
    });
  });
}

export async function descargarRespaldo(req, res) {
  const conexion = process.env.BACKUP_DATABASE_URL;
  if (!conexion?.trim()) {
    throw new ApiError(424, 'Falta configurar BACKUP_DATABASE_URL en el servidor para activar la descarga.', 'RESPALDO_SIN_CONEXION');
  }
  if (ocupado) throw new ApiError(409, 'Ya se está generando o descargando un respaldo.');
  ocupado = true;
  const control = new AbortController();
  const desconectar = () => { if (!res.writableFinished) control.abort(); };
  res.once('close', desconectar);
  const signal = AbortSignal.any([control.signal, AbortSignal.timeout(5 * 60 * 1000)]);
  let carpeta;
  try {
    carpeta = await mkdtemp(join(tmpdir(), 'escoltas-respaldo-'));
    const nombre = 'escoltas-' + new Date().toISOString().replace(/[:.]/g, '-');
    const sql = join(carpeta, nombre + '.sql');
    await ejecutarDump(conexion, sql, signal);
    let archivo = sql;
    let { size } = await stat(sql);
    if (size >= 10 * 1024 * 1024) {
      archivo = join(carpeta, nombre + '.zip');
      const zip = new yazl.ZipFile();
      zip.on('error', (error) => zip.outputStream.destroy(error));
      zip.addFile(sql, nombre + '.sql');
      zip.end();
      await pipeline(zip.outputStream, createWriteStream(archivo), { signal });
      ({ size } = await stat(archivo));
    }
    const formato = archivo === sql ? 'sql' : 'zip';
    await audit({ tabla: 'base_de_datos', operacion: 'DESCARGAR_RESPALDO', usuario_id: req.user.id,
      cambios: { formato, bytes: size } });
    signal.throwIfAborted();
    res.attachment(nombre + '.' + formato);
    res.set({
      'Cache-Control': 'private, no-store, no-transform',
      'Content-Type': formato === 'zip' ? 'application/zip' : 'application/sql',
      'Content-Length': String(size),
      'X-Content-Type-Options': 'nosniff',
    });
    await pipeline(createReadStream(archivo), res, { signal: control.signal });
  } catch (error) {
    if (control.signal.aborted || res.destroyed) return;
    console.warn('[RESPALDO] Error al preparar el respaldo.', error.code || error.name);
    if (res.headersSent) return;
    if (error.code === 'ENOENT' || error.code === 'EACCES') {
      throw new ApiError(424, 'El servidor necesita un pg_dump ejecutable para generar el respaldo.', 'RESPALDO_SIN_PG_DUMP');
    }
    throw new ApiError(424, 'No se pudo preparar el respaldo. Revisa la conexión a PostgreSQL y los registros del servidor.', 'RESPALDO_FALLO');
  } finally {
    res.off('close', desconectar);
    ocupado = false;
    if (carpeta) await rm(carpeta, { recursive: true, force: true }).catch(() => {
      console.warn('[RESPALDO] No se pudo eliminar el archivo temporal.');
    });
  }
}
