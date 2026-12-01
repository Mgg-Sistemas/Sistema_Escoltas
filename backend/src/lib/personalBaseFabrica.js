// Snapshot oficial de fábrica de los 23 integrantes base (Alianza MGG / Golden Lion 1127).
// Utilizado exclusivamente para restaurar su estado base sin borrar nunca la data oficial del personal.

export const ADMIN_STORAGE_PREFIX = 'storage:fotos/1f53c41f-9262-46a4-89bb-a9621e5fbcfa';

export const CLASIFICACIONES_BASE_FABRICA = [
  { clave: 'personal.categoria.escolta', valor: 'LANCERO' },
  { clave: 'personal.categoria.seguridad', valor: 'KAIBIL' },
  { clave: 'personal.categoria.chofer', valor: 'PACHACUTE' },
];

export const PERSONAL_BASE_FABRICA = [
  // LANCERO (cat = 'escolta')
  { codigo: 'LAN-0001', cat: 'escolta', unidad: 'LANCERO', grado: 'MY', apellidos: 'BLANCO QUINTERO', nombres: 'SIMÓN JOSÉ', cedula: '20162798', direccion: 'APTO N° 2 PISO N°1 EDIF LOS APAMATES BARRIO PRIMERO DE MAYO GUÁCARA EDO CARABOBO' },
  { codigo: 'LAN-0002', cat: 'escolta', unidad: 'LANCERO', grado: 'S/S', apellidos: 'SALAZAR GUILARTE', nombres: 'JONY RODOLFO', cedula: '11725709', direccion: 'CASA Nº 34 CALLE PRINCIPAL RIVERA DEL ORINOCO SECTOR LOS PRÓCERES CIUDAD BOLÍVAR EDO BOLÍVAR' },
  { codigo: 'LAN-0003', cat: 'escolta', unidad: 'LANCERO', grado: 'S/A', apellidos: 'ROJAS SANCHEZ', nombres: 'RONNY RODNET', cedula: '12608285', direccion: 'CASA SIN NUMERO BARRIO BELLA VISTA CALLE TEMEREMOS MUNICIPIO PIAR UPATA EDO BOLIVAR' },
  { codigo: 'LAN-0004', cat: 'escolta', unidad: 'LANCERO', grado: 'SM/1ERA', apellidos: 'INFANTE BRETO', nombres: 'RAFAEL ANTONIO', cedula: '14436085', direccion: 'APTO 3-4H PISO 3 URB NÚÑEZ TENORIO PARROQUIA SAN PEDRO MUNICIPIO LIBERTADOR LOS SÍMBOLOS DTTO CAPITAL' },
  { codigo: 'LAN-0005', cat: 'escolta', unidad: 'LANCERO', grado: 'SM/3ERA', apellidos: 'OROZCO GRATEROL', nombres: 'HERNÁN JAVIER', cedula: '26877660', direccion: 'CASA 67-40 2DA CALLE SECTOR MESA DE SANTO DOMINGO MUNICIPIO PAMPANITO EDO TRUJILLO' },
  { codigo: 'LAN-0006', cat: 'escolta', unidad: 'LANCERO', grado: 'S/1ERO', apellidos: 'SUCRE SALAZAR', nombres: 'JOSÉ VICENTE', cedula: '28390090', direccion: 'CASA SIN NUMERO CALLE EL ALVINO MUNICIPIO MONTES EDO SUCRE' },
  { codigo: 'LAN-0007', cat: 'escolta', unidad: 'LANCERO', grado: 'SM/3ERA', apellidos: 'PEDRIQUE CANACHE', nombres: 'FRANCISCO JOSÉ', cedula: '20997224', direccion: 'CASA Nº 26 CALLE Nº 72 LA MORITA MARACAY EDO ARAGUA' },
  { codigo: 'LAN-0008', cat: 'escolta', unidad: 'LANCERO', grado: 'SM/3ERA', apellidos: 'MORA SOTILLO', nombres: 'YOSSUE ALEXANDER', cedula: '25005557', direccion: 'CASA Nº 14 SECTOR JOSE ANTONIO PAEZ CALLE Nº 05 DE JULIO CIUDAD BOLIVAR EDO BOLÍVAR' },
  { codigo: 'LAN-0009', cat: 'escolta', unidad: 'LANCERO', grado: 'SM/3ERA', apellidos: 'RODRIGUEZ CORDOVA', nombres: 'BREAYAMN JESUS', cedula: '22631675', direccion: 'CASA SIN NUMERO CALLE LA CONEJA URBANIZACIÓN SANTÍSIMO SACRAMENTO 3 SECTOR LA PALOMAS MUNICIPIO SUCRE EDO SUCRE' },
  { codigo: 'LAN-0010', cat: 'escolta', unidad: 'LANCERO', grado: 'S/1ERO', apellidos: 'GARCIA ESPINOZA', nombres: 'BRAYAN ALEXANDER', cedula: '25511624', direccion: 'CASA Nº 3 CALLE BELLAVISTA SECTOR SABANA DE PIEDRA MUNICIPIO CARONI EDO BOLÍVAR' },
  { codigo: 'LAN-0011', cat: 'escolta', unidad: 'LANCERO', grado: 'S/1ERO', apellidos: 'OLIVO OJEDA', nombres: 'ELIAS JOSUE', cedula: '28299404', direccion: 'CASA Nº 07 SECTOR LA ESPERANZA CALLE PRINCIPAL EL CALLAO EDO BOLIVAR' },

  // KAIBIL (cat = 'seguridad')
  { codigo: 'KAI-0012', cat: 'seguridad', unidad: 'KAIBIL', grado: 'SM/2DA', apellidos: 'ZERPA RONDÓN', nombres: 'YERFENSO BLADIMIR', cedula: '20248043', direccion: 'CASA Nº 24 CALLE Nº 2 AV EL EJERCITO URBANIZACIÓN HUGO CHAVEZ MATURIN EDO MONAGAS' },
  { codigo: 'KAI-0013', cat: 'seguridad', unidad: 'KAIBIL', grado: 'SM/3ERA', apellidos: 'PETIT GUZMÁN', nombres: 'EMMANUEL JESÚS', cedula: '25067203', direccion: 'CASA 19 CALLE ARAGUANEY SECTOR VALLECITO PARROQUIA PEDRO AREVALO APONTE TURMERO EDO ARAGUA' },
  { codigo: 'KAI-0014', cat: 'seguridad', unidad: 'KAIBIL', grado: 'S/1ERO', apellidos: 'BARRETO SALAZAR', nombres: 'KELVIS ALEJANDRO', cedula: '27201523', direccion: 'ASENTAMIENTO CAMPESINO 5 DE MARZO PARROQUIA POZO VERDE VIA AL RETUMBO MUNICIPIO CARONI EDO BOLIVAR' },
  { codigo: 'KAI-0015', cat: 'seguridad', unidad: 'KAIBIL', grado: 'SM/3ERA', apellidos: 'FLORES PRADO', nombres: 'ERICK DANIEL', cedula: '25542211', direccion: 'CASA Nº 13 CASERÍO CAMPO ALEGRE CARRETERA NACIONAL VALLE LA PASCUA-TUCUPIDO VALLE LA PASCUA MUNICIPIO LEONARDO INFANTE EDO GUARICO' },
  { codigo: 'KAI-0016', cat: 'seguridad', unidad: 'KAIBIL', grado: 'S/2DO', apellidos: 'RODRÍGUEZ MORENO', nombres: 'HECTOR JHOEL', cedula: '26455857', direccion: 'CASA Nº 11 GUAIPARITO PARROQUIA DALLA COSTA MUNICIPIO CARONI EDO BOLÍVAR' },
  { codigo: 'KAI-0017', cat: 'seguridad', unidad: 'KAIBIL', grado: 'C/1ERO', apellidos: 'URRIETA VARGAS', nombres: 'MARTIN JOSE', cedula: '30579204', direccion: 'CASA Nº 17 SECTOR 1 MATANZA 2 LA VICTORIA MUNICIPIO CARONI EDO BOLÍVAR' },

  // PACHACUTE (cat = 'chofer')
  { codigo: 'PAC-0018', cat: 'chofer', unidad: 'PACHACUTE', grado: 'S/S', apellidos: 'ARAY RIVERO', nombres: 'JOSÉ FELIX', cedula: '12359830', direccion: 'CASA EÑ5 URB VILLA MIRANDA CALLE SION MUNICIPIO CARONI PUERTO ORDAZ EDO BOLIVAR' },
  { codigo: 'PAC-0019', cat: 'chofer', unidad: 'PACHACUTE', grado: 'SM/2DA', apellidos: 'VALERO ROA', nombres: 'CIRO ALFONSO', cedula: '16721119', direccion: 'TOWNHUSE Nº 35 CONJUNTO RESIDENCIAL CAYAURIMA MANZANA 15 CALLE 17 SECTOR 4 CIUDAD BOLIVAR EDO BOLÍVAR' },
  { codigo: 'PAC-0020', cat: 'chofer', unidad: 'PACHACUTE', grado: 'SM/3ERA', apellidos: 'MACK JIMENEZ', nombres: 'ELVIS DANIEL', cedula: '24856711', direccion: 'CASA 84 CALLE MAGALLANES SECTOR ALTAMIRA Nº 01 SAN FELIX EDO BOLÍVAR' },
  { codigo: 'PAC-0021', cat: 'chofer', unidad: 'PACHACUTE', grado: 'S/1ERO', apellidos: 'SALAZAR PERALES', nombres: 'EDGAR ALEXANDER', cedula: '28373602', direccion: 'CASA Nº 16 BRISAS DEL ORINOCO UD 128 PARROQUIA 11 DE ABRIL MUNICIPIO CARONI EDO BOLÍVAR' },
  { codigo: 'PAC-0022', cat: 'chofer', unidad: 'PACHACUTE', grado: 'C/1ERO', apellidos: 'FLORES SUBERO', nombres: 'DIOMAR JESUS', cedula: '27506938', direccion: 'CASA Nº 25 URBANIZACIÓN LA VICTORIA SECTOR 2 MATANZA Nº 5 PARROQUIA VISTA AL SOL MUNICIPIO CARONI EDO BOLÍVAR' },
  { codigo: 'PAC-0023', cat: 'chofer', unidad: 'PACHACUTE', grado: 'C/1ERO', apellidos: 'PALMA ROJAS', nombres: 'WILLIAMS JOSE', cedula: '34642552', direccion: 'CASA Nº 05 CALLE PEDRO CAMEJO SECTOR LIBERTADOR CIUDAD GUAYANA EDO BOLÍVAR' },
];
