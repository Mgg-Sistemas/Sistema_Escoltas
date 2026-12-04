# Calendario bancario

Paquete ESM para Node 20+ y navegador. No usa red, almacenamiento ni credenciales.

```js
import { crearCalendarioBancario } from '@sistemas/calendario-bancario';
import { feriadosVE } from '@sistemas/calendario-bancario/feriados-ve';

const calendario = crearCalendarioBancario({
  zonaHoraria: 'America/Caracas',
  buscarFeriado: (fecha) => feriadosVE[fecha],
});
const resultado = calendario.consultar('2026-11-21');
```

El contrato usa fechas civiles `AAAA-MM-DD` y acepta ese prefijo en un texto más largo.
`consultar()` usa la fecha civil en la zona indicada. El resultado incluye fecha,
feriado, fin de semana, motivo, nombres de día y fecha efectiva. `noBancario`
es verdadero en feriados o fines de semana. `proximoDiaHabil()` empieza al día
siguiente y conserva la entrada si no logra interpretarla o no encuentra un día hábil
en 15 días. Para texto no interpretable, el nombre del día es vacío y la consulta
conserva el prefijo recibido. El contrato garantiza fechas civiles válidas y
documenta el respaldo legado, sin prometer validación estricta de fechas.

`buscarFeriado` devuelve un motivo o un valor vacío. Un reloj opcional permite
evaluar el cambio de fecha sin depender del reloj del equipo. La declaración
`index.d.ts` enumera las operaciones públicas.

`./feriados-ve` exporta el catálogo histórico inicial del piloto. Es un dato
versionado e independiente del cálculo. Su inclusión conserva lo que usaba
Escoltas y no certifica las fechas contra una fuente oficial.
