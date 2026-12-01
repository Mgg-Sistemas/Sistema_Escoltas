import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, ChevronDown, ClipboardCheck, ShieldCheck, UsersRound, WalletCards } from 'lucide-react';
import { Badge, Button, Modal } from './ui.jsx';
import { listar, TABLAS } from '../lib/data.js';
import { apiFetch } from '../lib/api.js';
import NotificacionesPushCard from './NotificacionesPushCard.jsx';

export default function NotificacionesAgrupadasModal({ open, onClose }) {
  const [cargando, setCargando] = useState(false);
  const [grupos, setGrupos] = useState([]);

  useEffect(() => {
    if (!open) return;
    let vigente = true;
    setCargando(true);
    Promise.allSettled([
      listar(TABLAS.permisos, { select: 'id,estado,fecha_inicio,motivo', orden: 'created_at', ascendente: false, limite: 15 }),
      listar(TABLAS.pagos, { select: 'id,monto,fecha_pago,metodo,estado', orden: 'fecha_pago', ascendente: false, limite: 15 }),
      apiFetch('/escoltas/rotaciones').catch(() => []),
    ])
      .then(([resPermisos, resPagos, resRotaciones]) => {
        if (!vigente) return;
        const permisos = resPermisos.status === 'fulfilled' ? resPermisos.value || [] : [];
        const pagos = resPagos.status === 'fulfilled' ? resPagos.value || [] : [];
        const rotaciones = resRotaciones.status === 'fulfilled' && Array.isArray(resRotaciones.value) ? resRotaciones.value.slice(0, 10) : [];

        const pendientes = permisos.filter((p) => p.estado === 'pendiente');
        const lista = [
          {
            id: 'permisos',
            titulo: 'Descansos y Permisos',
            icono: ClipboardCheck,
            ruta: '/permisos?vista=solicitudes',
            tone: pendientes.length ? 'amber' : 'azul',
            resumen: pendientes.length
              ? `${pendientes.length} solicitud(es) pendiente(s) de revisión`
              : `${permisos.length} movimiento(s) recientes`,
            items: permisos.slice(0, 5).map((p) => ({
              id: p.id,
              texto: `${p.estado?.toUpperCase()} · ${p.fecha_inicio} — ${p.motivo || 'Sin motivo'}`,
            })),
          },
          {
            id: 'personal',
            titulo: 'Cambios y Rotación de Personal',
            icono: UsersRound,
            ruta: '/escoltas',
            tone: 'naranja',
            resumen: `${rotaciones.length} movimiento(s) recientes`,
            items: rotaciones.slice(0, 5).map((r) => ({
              id: r.id,
              texto: `${r.escolta_nombre}: ${r.grupo_origen} → ${r.grupo_destino} (${r.motivo})`,
            })),
          },
          {
            id: 'nomina',
            titulo: 'Nómina y Pagos',
            icono: WalletCards,
            ruta: '/nomina',
            tone: 'verde',
            resumen: `${pagos.length} pago(s) recientes`,
            items: pagos.slice(0, 5).map((p) => ({
              id: p.id,
              texto: `${p.fecha_pago} · $${Number(p.monto || 0).toFixed(2)} USD (${p.metodo || 'Pago'})`,
            })),
          },
        ];
        setGrupos(lista);
      })
      .finally(() => {
        if (vigente) setCargando(false);
      });
    return () => { vigente = false; };
  }, [open]);

  return (
    <Modal open={open} onClose={onClose} title="Centro de Notificaciones Agrupadas" size="lg">
      <div className="space-y-4">
        <NotificacionesPushCard />

        {cargando ? (
          <p role="status" className="py-4 text-center text-sm text-slate-400">Cargando notificaciones agrupadas…</p>
        ) : (
          <div className="space-y-2.5">
            {grupos.map(({ id, titulo, icono: Icono, ruta, tone, resumen, items }) => (
              <details key={id} open={items.length > 0} className="group rounded-xl border border-slate-700/80 bg-slate-900/60">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-3.5 py-2.5">
                  <div className="flex items-center gap-2.5">
                    <Icono className="h-4 w-4 text-[#ff8a00]" aria-hidden="true" />
                    <span className="text-sm font-bold text-slate-100">{titulo}</span>
                    <Badge tone={tone}>{resumen}</Badge>
                  </div>
                  <ChevronDown className="h-4 w-4 text-slate-400 transition-transform group-open:rotate-180" aria-hidden="true" />
                </summary>
                <div className="space-y-2 border-t border-slate-800 px-3.5 py-2.5 text-xs">
                  {items.length ? (
                    <ul className="space-y-1.5 text-slate-300">
                      {items.map((item) => (
                        <li key={item.id} className="flex items-start gap-2 rounded-lg bg-slate-950/60 px-2.5 py-1.5">
                          <Bell className="mt-0.5 h-3 w-3 shrink-0 text-[#ff8a00]" aria-hidden="true" />
                          <span>{item.texto}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-slate-400">Sin novedades recientes en este módulo.</p>
                  )}
                  <div className="pt-1">
                    <Link
                      to={ruta}
                      onClick={onClose}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#ff8a00]/40 bg-[#ff8a00]/10 px-2.5 py-1 font-semibold text-[#ffd07a] hover:bg-[#ff8a00]/20"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" /> Ir al módulo
                    </Link>
                  </div>
                </div>
              </details>
            ))}
          </div>
        )}

        <div className="flex justify-end">
          <Button variant="ghost" onClick={onClose}>Cerrar</Button>
        </div>
      </div>
    </Modal>
  );
}
