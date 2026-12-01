import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import './VistaTelefono.css';

export default function VistaTelefono({ accesos, nombre, alNavegar }) {
  return (
    <section className="telefono-inicio" aria-label="Inicio para teléfono">
      <header className="telefono-inicio__encabezado">
        <div>
          <h1>📱 Mis pantallas</h1>
          {nombre && <div className="telefono-inicio__usuario">{nombre}</div>}
        </div>
      </header>
      {accesos.length ? (
        <>
          <p className="telefono-inicio__rotulo">¿Qué necesitas gestionar?</p>
          <nav aria-label="Pantallas de teléfono" className="telefono-inicio__pantallas">
            {accesos.map(({ to, etiqueta, descripcion, icon: Icono = ShieldCheck }, indice) => (
              <Link
                key={to}
                to={to + (to.includes('?') ? '&' : '?') + 'telefono=1'}
                onClick={alNavegar}
                className={`telefono-inicio__pantalla ${indice === 0 ? 'primario' : ''}`}
              >
                <span className="telefono-inicio__icono-wrap" aria-hidden="true">
                  <Icono className="telefono-inicio__icono" strokeWidth={1.8} />
                </span>
                <span>{etiqueta}</span>
                {descripcion && <small>{descripcion}</small>}
              </Link>
            ))}
          </nav>
        </>
      ) : (
        <p className="telefono-inicio__aviso" role="status">
          📵 Tu rol todavía no tiene pantallas de teléfono asignadas. Consulta a un administrador en{' '}
          <strong>Usuarios → Roles y Permisos</strong>.
        </p>
      )}
    </section>
  );
}
