import { Router } from 'express';
import { supabase } from '../lib/supabase.js';
import { audit } from '../lib/audit.js';
import { ApiError, mapSupabaseError } from '../lib/errors.js';
import { asyncHandler, ok } from '../lib/http.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { hoyVE, infoDiaBancario } from '../lib/calendarioBancario.js';

const router = Router();
const CLAVE_HISTORIAL = 'tasas_historial_v1';
const MONEDAS_VALIDAS = new Set(['USD', 'EUR', 'USDT']);

let cacheApi = {
  bcv_usd: 924.35,
  bcv_eur: 1011.73,
  pmp_binance: 1094.0,
  actualizado: new Date().toISOString(),
  expira: 0,
};

async function leerHistorial() {
  try {
    const { data, error } = await supabase
      .from('ajustes_sistema')
      .select('id, valor')
      .eq('clave', CLAVE_HISTORIAL)
      .maybeSingle();
    if (error || !data?.valor) return [];
    const parsed = JSON.parse(data.valor);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function guardarHistorial(lista, actorId = null) {
  // Conservar últimos 1500 registros ordenados por fecha descendente
  const ordenados = [...lista]
    .sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)) || String(a.moneda).localeCompare(String(b.moneda)))
    .slice(0, 1500);

  const { error } = await supabase.from('ajustes_sistema').upsert({
    clave: CLAVE_HISTORIAL,
    valor: JSON.stringify(ordenados),
    categoria: 'tasas',
    tipo: 'texto',
    publico: false,
    editable: false,
    ...(actorId ? { updated_by: actorId } : {}),
  }, { onConflict: 'clave' });

  if (error) throw mapSupabaseError(error, 'No fue posible guardar el historial de tasas.');
  return ordenados;
}

async function consultarApisEnVivo(forzar = false) {
  const ahora = Date.now();
  if (!forzar && cacheApi.expira > ahora) {
    return cacheApi;
  }

  let bcv_usd = cacheApi.bcv_usd;
  let bcv_eur = cacheApi.bcv_eur;
  let pmp_binance = cacheApi.pmp_binance;

  // 1. Consultar BCV Dólar
  try {
    const resUsd = await fetch('https://ve.dolarapi.com/v1/dolares', { signal: AbortSignal.timeout(5000) });
    if (resUsd.ok) {
      const datosUsd = await resUsd.json();
      const oficial = Array.isArray(datosUsd) ? datosUsd.find((d) => d.fuente === 'oficial') : null;
      if (oficial && oficial.promedio) {
        bcv_usd = Number(Number(oficial.promedio).toFixed(4));
      }
    }
  } catch (err) {
    console.warn('[TASAS] Error consultando BCV Dólar:', err.message);
  }

  // 2. Consultar BCV Euro
  try {
    const resEur = await fetch('https://ve.dolarapi.com/v1/euros', { signal: AbortSignal.timeout(5000) });
    if (resEur.ok) {
      const datosEur = await resEur.json();
      const oficialEur = Array.isArray(datosEur) ? datosEur.find((d) => d.fuente === 'oficial') : null;
      if (oficialEur && oficialEur.promedio) {
        bcv_eur = Number(Number(oficialEur.promedio).toFixed(4));
      }
    }
  } catch (err) {
    console.warn('[TASAS] Error consultando BCV Euro:', err.message);
  }

  // 3. Consultar PMP Binance (P2P USDT/VES)
  try {
    const resBinance = await fetch('https://p2p.binance.com/bapi/c2c/v2/friendly/c2c/adv/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fiat: 'VES',
        page: 1,
        rows: 10,
        tradeType: 'BUY',
        asset: 'USDT',
        countries: [],
        proMerchantAds: false,
        shieldMerchantAds: false,
        filterType: 'all',
        periods: [],
        additionalKycVerifyFilter: 0,
        publisherType: null,
        payTypes: [],
      }),
      signal: AbortSignal.timeout(5000),
    });

    if (resBinance.ok) {
      const jsonBinance = await resBinance.json();
      const anuncios = jsonBinance?.data || [];
      const preciosValidos = anuncios
        .map((a) => Number(a?.adv?.price))
        .filter((p) => !Number.isNaN(p) && p > 0);

      if (preciosValidos.length > 0) {
        const suma = preciosValidos.reduce((acc, val) => acc + val, 0);
        pmp_binance = Number((suma / preciosValidos.length).toFixed(2));
      }
    }
  } catch (err) {
    console.warn('[TASAS] Error consultando Binance P2P:', err.message);
  }

  cacheApi = {
    bcv_usd,
    bcv_eur,
    pmp_binance,
    actualizado: new Date().toISOString(),
    expira: ahora + 60_000,
  };

  return cacheApi;
}

/**
 * Resuelve las tasas activas aplicando la regla de precedencia:
 * 1) Tasa editada manualmente para hoy (o para la fecha valor hábil si hoy es bancario/fin de semana) GOBIERNA sobre la API.
 * 2) Si no existe tasa manual, usa el valor en vivo de la API y registra/actualiza el snapshot diario automático.
 */
async function obtenerTasasConPrecedencia(forzarApi = false) {
  const hoy = hoyVE();
  const infoBanc = infoDiaBancario(hoy);
  const [apiDatos, historial] = await Promise.all([
    consultarApisEnVivo(forzarApi),
    leerHistorial(),
  ]);

  const buscar = (fecha, moneda, fuente = null) =>
    historial.find((r) => r.fecha === fecha && r.moneda === moneda && (!fuente || r.fuente === fuente));

  const buscarManualActiva = (moneda) => {
    const manualHoy = buscar(hoy, moneda, 'manual');
    if (manualHoy) return manualHoy;
    if (infoBanc.esBancario && infoBanc.fechaEfectivaBcv !== hoy) {
      const manualProx = buscar(infoBanc.fechaEfectivaBcv, moneda, 'manual');
      if (manualProx) return manualProx;
    }
    return null;
  };

  const manualUsd = buscarManualActiva('USD');
  const manualEur = buscarManualActiva('EUR');
  const manualUsdt = buscarManualActiva('USDT');

  // Guardar snapshot automático de la API para hoy si aún no existe o si cambió (sin pisar nunca un registro manual)
  let cambioHistorial = false;
  const siguiente = [...historial];
  const asegurarSnapshotApi = (moneda, valor, fuenteApi) => {
    if (!Number.isFinite(valor) || valor <= 0) return;
    const idx = siguiente.findIndex((r) => r.fecha === hoy && r.moneda === moneda);
    if (idx >= 0) {
      if (siguiente[idx].fuente === 'manual') return; // Manual SIEMPRE gobierna
      if (Number(siguiente[idx].tasa) !== Number(valor)) {
        siguiente[idx] = { ...siguiente[idx], tasa: valor, fuente: fuenteApi, updated_at: apiDatos.actualizado };
        cambioHistorial = true;
      }
    } else {
      siguiente.push({
        id: `${hoy}-${moneda}`,
        fecha: hoy,
        moneda,
        tasa: valor,
        fuente: fuenteApi,
        updated_at: apiDatos.actualizado,
      });
      cambioHistorial = true;
    }
  };

  asegurarSnapshotApi('USD', apiDatos.bcv_usd, 'bcv');
  asegurarSnapshotApi('EUR', apiDatos.bcv_eur, 'bcv');
  asegurarSnapshotApi('USDT', apiDatos.pmp_binance, 'binance_p2p');

  if (cambioHistorial) {
    try {
      await guardarHistorial(siguiente);
    } catch (err) {
      console.warn('[TASAS] No se pudo persistir snapshot diario:', err.message);
    }
  }

  const bcv_usd = manualUsd ? Number(manualUsd.tasa) : apiDatos.bcv_usd;
  const bcv_eur = manualEur ? Number(manualEur.tasa) : apiDatos.bcv_eur;
  const pmp_binance = manualUsdt ? Number(manualUsdt.tasa) : apiDatos.pmp_binance;

  const fuente_usd = manualUsd ? 'manual' : 'bcv';
  const fuente_eur = manualEur ? 'manual' : 'bcv';
  const fuente_binance = manualUsdt ? 'manual' : 'binance_p2p';
  const algunaManual = Boolean(manualUsd || manualEur || manualUsdt);

  return {
    bcv_usd,
    bcv_eur,
    pmp_binance,
    api_bcv_usd: apiDatos.bcv_usd,
    api_bcv_eur: apiDatos.bcv_eur,
    api_pmp_binance: apiDatos.pmp_binance,
    fuente_usd,
    fuente_eur,
    fuente_binance,
    fuente: algunaManual ? 'manual' : 'api',
    fecha: hoy,
    fecha_valor: infoBanc.fechaEfectivaBcv,
    esBancario: infoBanc.esBancario,
    esFeriado: infoBanc.esFeriado,
    esFinDeSemana: infoBanc.esFinDeSemana,
    motivoBancario: infoBanc.motivo,
    diaNombre: infoBanc.diaNombre,
    diaEfectivoNombre: infoBanc.diaEfectivoNombre,
    actualizado: apiDatos.actualizado,
  };
}

/** GET /api/tasas — Tasas activas con calendario SUDEBAN y prioridad manual sobre API. */
router.get('/', asyncHandler(async (req, res) => {
  const tasas = await obtenerTasasConPrecedencia(false);
  return ok(res, tasas);
}));

/** GET /api/tasas/historial — Historial buscable por fecha, rango y moneda. */
router.get('/historial', asyncHandler(async (req, res) => {
  // Asegurar que exista snapshot del día actual antes de listar
  await obtenerTasasConPrecedencia(false);
  let lista = await leerHistorial();

  const fechaExacta = String(req.query.fecha || '').trim();
  const desde = String(req.query.desde || '').trim();
  const hasta = String(req.query.hasta || '').trim();
  const moneda = String(req.query.moneda || '').trim().toUpperCase();

  if (fechaExacta) {
    lista = lista.filter((r) => r.fecha === fechaExacta);
  } else {
    if (desde) lista = lista.filter((r) => r.fecha >= desde);
    if (hasta) lista = lista.filter((r) => r.fecha <= hasta);
  }
  if (moneda && MONEDAS_VALIDAS.has(moneda)) {
    lista = lista.filter((r) => r.moneda === moneda);
  }

  const enriquecidas = lista
    .sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)) || String(a.moneda).localeCompare(String(b.moneda)))
    .map((r) => {
      const info = infoDiaBancario(r.fecha);
      return {
        ...r,
        esBancario: info.esBancario,
        esFeriado: info.esFeriado,
        motivoBancario: info.motivo,
      };
    });

  return ok(res, enriquecidas);
}));

/** POST /api/tasas/refrescar — Fuerza consulta fresca de APIs (respetando tasas manuales). */
router.post('/refrescar', authenticate, asyncHandler(async (req, res) => {
  const tasas = await obtenerTasasConPrecedencia(true);
  return ok(res, tasas);
}));

/** POST /api/tasas/manual — Registra o edita una tasa manual que GOBIERNA sobre la API. */
router.post('/manual', authenticate, requireRole('admin', 'contador'), asyncHandler(async (req, res) => {
  const fecha = String(req.body?.fecha || hoyVE()).trim().slice(0, 10);
  const moneda = String(req.body?.moneda || '').trim().toUpperCase();
  const tasa = Number(req.body?.tasa);

  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
    throw new ApiError(400, 'Indica una fecha válida (YYYY-MM-DD).', 'VALIDACION');
  }
  if (!MONEDAS_VALIDAS.has(moneda)) {
    throw new ApiError(400, 'Moneda inválida. Usa USD, EUR o USDT.', 'VALIDACION');
  }
  if (!Number.isFinite(tasa) || tasa <= 0) {
    throw new ApiError(400, 'Indica un monto de tasa válido mayor a cero.', 'VALIDACION');
  }

  const historial = await leerHistorial();
  const ahora = new Date().toISOString();
  const idx = historial.findIndex((r) => r.fecha === fecha && r.moneda === moneda);
  const registro = {
    id: `${fecha}-${moneda}`,
    fecha,
    moneda,
    tasa: Number(tasa.toFixed(4)),
    fuente: 'manual',
    updated_at: ahora,
    updated_by: req.user.id,
  };

  if (idx >= 0) historial[idx] = registro;
  else historial.push(registro);

  await guardarHistorial(historial, req.user.id);
  cacheApi.expira = 0; // Invalidar caché para aplicar inmediatamente

  await audit({
    tabla: 'tasas',
    operacion: 'UPDATE',
    registro_id: req.user.id,
    cambios: { fecha, moneda, tasa: registro.tasa, fuente: 'manual' },
    usuario_id: req.user.id,
  });

  const activas = await obtenerTasasConPrecedencia(false);
  return ok(res, { registro, activas });
}));

/** DELETE /api/tasas/manual — Elimina una tasa manual para devolver el control a la API. */
router.delete('/manual', authenticate, requireRole('admin', 'contador'), asyncHandler(async (req, res) => {
  const fecha = String(req.body?.fecha || '').trim().slice(0, 10);
  const moneda = String(req.body?.moneda || '').trim().toUpperCase();

  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || !MONEDAS_VALIDAS.has(moneda)) {
    throw new ApiError(400, 'Indica fecha y moneda válidas.', 'VALIDACION');
  }

  const historial = await leerHistorial();
  const filtrado = historial.filter((r) => !(r.fecha === fecha && r.moneda === moneda && r.fuente === 'manual'));
  await guardarHistorial(filtrado, req.user.id);
  cacheApi.expira = 0;

  await audit({
    tabla: 'tasas',
    operacion: 'DELETE',
    registro_id: req.user.id,
    cambios: { fecha, moneda, accion: 'volver_a_api' },
    usuario_id: req.user.id,
  });

  const activas = await obtenerTasasConPrecedencia(false);
  return ok(res, { activas });
}));

export default router;
