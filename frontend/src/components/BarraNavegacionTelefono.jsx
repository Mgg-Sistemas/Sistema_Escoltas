import React, { useState } from 'react';
import { Menu } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { Modal } from './ui.jsx';

const ETIQUETAS = { '/': 'Inicio', '/escoltas': 'Personal', '/permisos': 'Descansos', '/nomina': 'Nómina' };

export default function BarraNavegacionTelefono({ inicio, modulos, rutaActual }) {
  const [menu, setMenu] = useState(false);
  const visibles = [inicio, ...modulos];
  const principales = visibles.slice(0, visibles.length > 5 ? 4 : 5);
  const adicionales = visibles.slice(principales.length);

  return (
    <>
      <nav className="telefono-navegacion" aria-label="Navegación del teléfono">
        {principales.map(({ to, label, icon: Icono }) => (
          <NavLink key={to} to={`${to}?telefono=1`} end={to === '/'} aria-label={ETIQUETAS[to] || label}
            className="telefono-navegacion__opcion" data-activo={rutaActual === to || undefined}>
            <Icono size={20} aria-hidden="true" />
            <span>{ETIQUETAS[to] || label}</span>
          </NavLink>
        ))}
        {adicionales.length > 0 && <button type="button" className="telefono-navegacion__opcion"
          data-activo={adicionales.some(({ to }) => rutaActual === to) || undefined}
          aria-haspopup="dialog" aria-expanded={menu} onClick={() => setMenu(true)}>
          <Menu size={20} aria-hidden="true" />
          <span>Más</span>
        </button>}
      </nav>
      {menu && <Modal open size="sm" title="Más módulos" onClose={() => setMenu(false)}>
        <nav aria-label="Más módulos" className="grid gap-2">
          {adicionales.map(({ to, label, icon: Icono }) => (
            <NavLink key={to} to={`${to}?telefono=1`} onClick={() => setMenu(false)}
              className={({ isActive }) => `flex min-h-12 items-center gap-3 rounded-xl border px-3 text-sm font-semibold
                ${isActive ? 'border-orange-500/50 bg-orange-500/10 text-orange-200' : 'border-slate-700 text-slate-200 hover:bg-slate-800'}`}>
              <Icono size={19} aria-hidden="true" />{label}
            </NavLink>
          ))}
        </nav>
      </Modal>}
    </>
  );
}
