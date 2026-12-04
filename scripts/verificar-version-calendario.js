import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = fileURLToPath(new URL('../', import.meta.url));
const fuente = join(raiz, 'packages', 'calendario-bancario');
const manifiesto = JSON.parse(readFileSync(join(fuente, 'package.json'), 'utf8'));
const npm = process.env.npm_execpath;
assert.ok(npm, 'Ejecuta la prueba con npm run verificar:version-calendario');
const temporal = realpathSync(tmpdir());
const trabajo = mkdtempSync(join(temporal, 'escoltas-calendario-'));
const consumidor = join(trabajo, 'consumidor');
const nuevaFuente = join(trabajo, 'nueva-version');
const archivo = (version) => `sistemas-calendario-bancario-${version}.tgz`;
const versionNueva = manifiesto.version.replace(/\d+$/, (parche) => String(Number(parche) + 1));
const paqueteActual = join(raiz, 'packages', 'releases', archivo(manifiesto.version));

assert.doesNotMatch(readFileSync(join(fuente, 'index.js'), 'utf8'), /^\s*import\s|\bimport\s*\(/m,
  'El núcleo del calendario debe quedar libre de dependencias');
for (const consumidorReal of ['backend', 'frontend']) {
  const adaptador = readFileSync(join(raiz, consumidorReal, 'src', 'lib', 'calendarioBancario.js'), 'utf8');
  const modulos = [...adaptador.matchAll(/from ['"]([^'"]+)['"]/g)].map(([, modulo]) => modulo);
  assert.deepEqual(modulos, [manifiesto.name, `${manifiesto.name}/feriados-ve`]);
  const config = JSON.parse(readFileSync(join(raiz, consumidorReal, 'package.json'), 'utf8'));
  assert.equal(config.dependencies[manifiesto.name], `file:../packages/releases/${archivo(manifiesto.version)}`);
}

function ejecutarNpm(cwd, ...args) {
  return execFileSync(process.execPath, [npm, ...args, '--offline', '--ignore-scripts'], { cwd, encoding: 'utf8' });
}

function instalar(paquete) {
  ejecutarNpm(consumidor, 'install', paquete, '--no-audit', '--no-fund');
}

function comprobar(version, noBancario) {
  const texto = execFileSync(process.execPath, ['consulta.mjs'], { cwd: consumidor, encoding: 'utf8' });
  assert.deepEqual(JSON.parse(texto), { version, noBancario });
  const lock = JSON.parse(readFileSync(join(consumidor, 'package-lock.json'), 'utf8'));
  assert.equal(lock.packages[`node_modules/${manifiesto.name}`].version, version);
}

try {
  mkdirSync(consumidor);
  writeFileSync(join(consumidor, 'package.json'), '{"name":"consumidor-calendario","private":true}');
  writeFileSync(join(consumidor, 'consulta.mjs'), `
    import { crearCalendarioBancario } from '${manifiesto.name}';
    import { feriadosVE } from '${manifiesto.name}/feriados-ve';
    import { readFileSync } from 'node:fs';
    const { version } = JSON.parse(readFileSync('node_modules/${manifiesto.name}/package.json', 'utf8'));
    const calendario = crearCalendarioBancario({ zonaHoraria: 'UTC', buscarFeriado: (fecha) => feriadosVE[fecha] });
    console.log(JSON.stringify({ version, noBancario: calendario.consultar('2030-01-02').noBancario }));
  `);

  instalar(paqueteActual);
  comprobar(manifiesto.version, false);
  const instalado = join(consumidor, 'node_modules', manifiesto.name);
  for (const nombre of manifiesto.files) {
    const leer = (base) => readFileSync(join(base, nombre), 'utf8').replace(/\r\n/g, '\n');
    assert.equal(leer(instalado), leer(fuente), `El artefacto difiere del código fuente en ${nombre}`);
  }

  cpSync(fuente, nuevaFuente, { recursive: true });
  writeFileSync(join(nuevaFuente, 'package.json'), JSON.stringify({ ...manifiesto, version: versionNueva }, null, 2));
  const catalogo = join(nuevaFuente, 'feriados-ve.js');
  writeFileSync(catalogo, readFileSync(catalogo, 'utf8').replace('Object.freeze({', "Object.freeze({\n  '2030-01-02': 'Cierre sintético',"));
  ejecutarNpm(nuevaFuente, 'pack', '--pack-destination', trabajo);
  instalar(join(trabajo, archivo(versionNueva)));
  comprobar(versionNueva, true);
  instalar(paqueteActual);
  comprobar(manifiesto.version, false);
  console.log(`Consumo, actualización a ${versionNueva} sintética y reversión a ${manifiesto.version} verificados.`);
} finally {
  const directorio = realpathSync(trabajo);
  assert.equal(dirname(directorio).toLowerCase(), temporal.toLowerCase());
  rmSync(directorio, { recursive: true, force: true });
}
