import React, { useEffect, useState } from 'react';
import { ImageDown, Printer } from 'lucide-react';
import { Button, Input, Select, useToast } from './ui.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { generarImagenCalendarioDescansos, ESTADOS_CALENDARIO } from '../lib/calendarioImagen.js';
import { listar, TABLAS } from '../lib/data.js';
import { descargarArchivo } from '../lib/reportes.js';
import { supabase } from '../lib/supabase.js';

export default function PanelCalendarioImagen({ rotacion, grupoId = 'todos', onGrupo, grupos, filtrosCalendario, onFiltrosCalendario }) {
  const toast = useToast();
  const { mes, busqueda, filtroEstado } = filtrosCalendario;
  const { role, user } = useAuth();
  const [cargando, setCargando] = useState(true);
  const [generando, setGenerando] = useState(false);
  const [datos, setDatos] = useState({ escoltas: [], permisos: [], tiposPermiso: {} });
  const [consulta, setConsulta] = useState(null);
  const asignacionesDelMes = consulta?.mes === mes ? consulta : null;

  useEffect(() => {
    let vigente = true;
    setCargando(true);
    Promise.all([
      listar(TABLAS.escoltas, { select: 'id,user_id,nombres,apellidos,codigo,notas,estado', ordenarPor: 'nombres' }),
      listar(TABLAS.permisos, { select: 'id,escolta_id,tipo_id,fecha_inicio,fecha_fin,estado', ordenarPor: 'fecha_inicio', ascendente: false }),
      listar(TABLAS.tiposPermiso, { select: 'id,nombre,descripcion' }),
    ])
      .then(([escoltas, permisos, tipos]) => {
        if (!vigente) return;
        const personal = role === 'escolta' ? escoltas.filter((item) => item.user_id === user?.id) : escoltas;
        setDatos({ escoltas: personal, permisos, tiposPermiso: Object.fromEntries(tipos.map((tipo) => [tipo.id, tipo])) });
      })
      .catch((err) => {
        if (vigente) toast.error(err?.message || 'No se pudieron cargar los datos del calendario.');
      })
      .finally(() => {
        if (vigente) setCargando(false);
      });
    return () => { vigente = false; };
  }, [role, user?.id, toast]);

  useEffect(() => {
    let vigente = true;
    if (!/^\d{4}-\d{2}$/.test(mes)) return undefined;
    const [anioStr, mesStr] = mes.split('-');
    const ultimoDia = new Date(Date.UTC(Number(anioStr), Number(mesStr), 0)).getUTCDate();
    (async () => {
      try {
        const filas = [];
        const tamano = 500;
        for (let inicio = 0; ; inicio += tamano) {
          const { data, error } = await supabase
            .from(TABLAS.asignaciones)
            .select('escolta_id,fecha_inicio,fecha_fin,estado')
            .in('estado', ['activa', 'activo', 'planificada', 'finalizada'])
            .lte('fecha_inicio', `${mes}-${ultimoDia}`)
            .or(`fecha_fin.is.null,fecha_fin.gte.${mes}-01`)
            .order('id')
            .range(inicio, inicio + tamano - 1);
          if (!vigente) return;
          if (error) throw error;
          filas.push(...(data || []));
          if (!data || data.length < tamano) break;
        }
        setConsulta({ mes, filas });
      } catch {
        if (vigente) setConsulta({ mes, filas: [], error: true });
      }
    })();
    return () => { vigente = false; };
  }, [mes]);

  const opcionesGrupo = grupos.map((g) => ({
    value: g.id,
    label: g.id === 'todos' ? 'Todos los grupos (agrupado por equipo)' : g.label,
  }));

  async function generar(accion) {
    try {
      setGenerando(true);
      const { blob, nombreArchivo } = await generarImagenCalendarioDescansos({
        escoltas: datos.escoltas,
        permisos: datos.permisos,
        asignaciones: asignacionesDelMes?.filas,
        asignacionesConfirmadas: !asignacionesDelMes?.error,
        rotacion,
        categorias: grupos,
        tiposPermiso: datos.tiposPermiso,
        busqueda,
        filtroEstado,
        mes,
        grupoId,
      });

      if (accion === 'descargar') {
        descargarArchivo(blob, 'image/png', nombreArchivo);
        toast.success('Imagen del calendario descargada.');
        return;
      }

      const url = URL.createObjectURL(blob);
      const ventana = window.open('', '_blank');
      if (!ventana) {
        URL.revokeObjectURL(url);
        toast.error('El navegador bloqueó la ventana de impresión. Permite las ventanas emergentes.');
        return;
      }
      ventana.document.write(`<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Calendario de Descansos - ${mes}</title>
  <style>
    @page { size: landscape; margin: 8mm; }
    body { margin: 0; background: #0f141b; display: flex; justify-content: center; align-items: flex-start; }
    img { max-width: 100%; height: auto; display: block; }
  </style>
</head>
<body>
  <img id="cal" src="${url}" alt="Calendario de descansos" />
  <script>
    const img = document.getElementById('cal');
    img.onload = () => { setTimeout(() => { window.print(); }, 150); };
  </script>
</body>
</html>`);
      ventana.document.close();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (err) {
      toast.error(err?.message || 'No se pudo generar la imagen del calendario.');
    } finally {
      setGenerando(false);
    }
  }

  return (
    <div className="space-y-3 rounded-xl border border-amber-500/30 bg-slate-900/70 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-amber-300">Calendario visual como imagen (por grupos de Personal)</h3>
          <p className="text-xs text-slate-400">
            Descarga o imprime el calendario con los filtros aplicados.
          </p>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Input
          label="Mes del calendario"
          type="month"
          value={mes}
          onChange={(e) => {
            const nuevoMes = e.target.value;
            if (nuevoMes) onFiltrosCalendario((actual) => ({ ...actual, mes: nuevoMes }));
          }}
        />
        <Select
          label="Grupo de Personal"
          value={grupoId}
          options={opcionesGrupo}
          onChange={(e) => onGrupo?.(e.target.value)}
        />
      </div>
      {(busqueda.trim() || filtroEstado) && <p className="text-xs text-slate-400">
        {[busqueda.trim() && 'Nombre: ' + busqueda.trim(), ESTADOS_CALENDARIO[filtroEstado]?.texto].filter(Boolean).join(' · ')}
      </p>}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant="primary"
          leftIcon={ImageDown}
          disabled={cargando || generando || !asignacionesDelMes || !datos.escoltas.length}
          onClick={() => generar('descargar')}
        >
          {generando ? 'Generando imagen…' : 'Descargar imagen (PNG)'}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          leftIcon={Printer}
          disabled={cargando || generando || !asignacionesDelMes || !datos.escoltas.length}
          onClick={() => generar('imprimir')}
        >
          Imprimir por grupos
        </Button>
      </div>
    </div>
  );
}
