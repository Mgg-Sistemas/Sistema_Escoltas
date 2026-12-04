# Módulos compartidos

## Catálogo

| Módulo | API pública | Responsable propuesto | Consumidores | Esquema |
| --- | --- | --- | --- | --- |
| Calendario bancario | `@sistemas/calendario-bancario` y catálogo opcional `@sistemas/calendario-bancario/feriados-ve` | Sistemas mantiene el contrato. Tesorería valida las reglas y fechas antes de publicar cambios. | Escoltas web y API, ambos en 1.0.0 local. MGG y GT son referentes, con adopción pendiente de evaluación. | Sin tablas, RPC, RLS, credenciales ni migraciones. |

El contrato y el historial de cambios están en
[packages/calendario-bancario](../packages/calendario-bancario/README.md).
El paquete es independiente de los workspaces de la aplicación. Los manifiestos
y los lockfiles fijan el mismo tarball local para navegador y servidor. Esto
ejercita el límite de distribución que tendrá un consumidor en otro repositorio.

## Capas y variaciones

- El núcleo calcula la fecha efectiva a partir de la fecha civil y un catálogo explícito.
- El catálogo inicial reproduce las 77 fechas de los dos consumidores de Escoltas.
  El subpath opcional lo distribuye como datos. El núcleo no lo importa.
- Los adaptadores de Escoltas conservan el reloj de Caracas y la respuesta existente.
  `esBancario` sigue indicando un día no hábil en esa respuesta.
- El navegador conserva su registro de feriados en memoria y la presentación del
  listado. La API conserva su propio catálogo en memoria, los proveedores de tasas,
  la persistencia, los permisos y la decisión de aplicar una tasa manual.
- MGG representa feriados con metadatos de traslado. GT y MGG tienen sincronización
  externa y variantes para Edge. El dato de San José de 2025 difiere de Escoltas.
  Antes de adoptar, cada producto debe validar las fechas, los formatos y la
  salida de su adaptador con pruebas propias. Estas observaciones no acreditan una
  integración de MGG o GT.

## Verificar el piloto

Desde la raíz, con las dependencias instaladas:

```sh
npm run test:calendario
npm run verificar:version-calendario
```

La segunda prueba instala 1.0.0 en un consumidor temporal sin red, verifica el
artefacto contra el código fuente, genera 1.0.1 con un feriado sintético, comprueba
el cambio de resultado y del lockfile, y revierte a 1.0.0. La versión sintética
se elimina al finalizar. Ambos comandos funcionan sin Supabase.

## Publicación, adopción y despliegue

1. Clasificar el cambio como regla compartida, dato de calendario o extensión de producto.
2. Corregir en su origen y ejecutar pruebas del contrato y de los consumidores disponibles.
3. Elegir versión SemVer y actualizar el changelog. Generar un artefacto inmutable
   con `npm pack ./packages/calendario-bancario --pack-destination ./packages/releases`.
   Cada cambio de contenido tiene una versión nueva, incluso si solo cambia el catálogo.
4. Proponer la adopción actualizando la ruta versionada en los manifiestos web y
   API. Regenerar `package-lock.json` y los lockfiles independientes de
   `backend` y `frontend`. Revisar en el diff la versión y la integridad de ambos.
5. Verificar la aplicación y los requisitos de esquema en un entorno aislado.
   Desplegar cada producto mediante su proceso autorizado.
6. Registrar versión y entorno adoptados, fecha del despliegue y actualizaciones pendientes.

La distribución actual es local. Al aprobar un registro npm privado y un
responsable de publicación, publicar el mismo contenido bajo su versión y fijar
la dependencia por versión exacta y lockfile. Cada nuevo consumidor adopta con su
propio cambio y pruebas. Los productos conservan sus bases de datos, credenciales
y despliegues por separado.

Para revertir el piloto, restaurar ambos manifiestos y los tres lockfiles a la
versión anterior, reinstalar, probar y reconstruir los artefactos de aplicación.
Si se revierte la primera adopción completa, revertir también los adaptadores.
Para un futuro módulo con persistencia, desplegar primero migraciones aditivas
compatibles con ambas versiones, adoptar la aplicación y retirar el esquema
anterior en un cambio posterior. Probar la recuperación del esquema y los datos
por separado de la reversión del paquete.
