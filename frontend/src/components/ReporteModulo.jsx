import React, { useState } from 'react';
import { FileText } from 'lucide-react';
import { Button } from './ui.jsx';
import ExportarModuloModal from '../reportes/ExportarModuloModal.tsx';
import { definirAmbito } from '../reportes/catalogoReportes.ts';

export default function ReporteModulo({ titulo, archivo, columnas, filas, ambitos, cargarAmbitos, deshabilitado = false, extraSeccion = null }) {
  const [abierto, setAbierto] = useState(false);
  return (
    <>
      <Button type="button" size="sm" variant="outline" leftIcon={FileText} aria-haspopup="dialog" onClick={() => setAbierto(true)}>
        Reporte
      </Button>
      {abierto && <ExportarModuloModal archivo={archivo} onClose={() => setAbierto(false)}
        ambitos={ambitos ?? (cargarAmbitos ? [] : [definirAmbito(archivo, titulo, columnas, filas)])}
        cargarAmbitos={cargarAmbitos} deshabilitado={deshabilitado} extraSeccion={extraSeccion} />}
    </>
  );
}
