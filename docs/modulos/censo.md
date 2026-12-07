# Módulo: Censo ovino

## Propósito
Censo del rebaño de ovejas, en la pestaña **Censo** de la barra inferior. Es independiente de los registros de la pestaña **Documentación**: no los usa ni ellos lo usan a él. Su código está en `src/modules/census/` y no figura en `src/modules/registry.ts` (que lista los módulos de Documentación); su entrada (`censusSection`) se usa para el color de las cabeceras y para la copia de seguridad.

## Identificación de los animales
Cada animal se identifica por su microchip (ISO 11784/11785): 15 cifras, las 3 primeras el código de país (`724` = España) y las 12 siguientes el número nacional. Los códigos se tratan siempre como texto.

| Dato | Ejemplo | Origen |
| --- | --- | --- |
| Código electrónico | `724010022935095` | Leído del fichero. Único en el censo. |
| País | `724` | 3 primeras cifras. |
| Número nacional | `010022935095` | 12 últimas cifras. |
| Código visual (crotal) | `ES010022935095`, se muestra `ES 0100 2293 5095` | `ES` + número nacional. |

## Datos de cada animal
| Campo | Notas |
| --- | --- |
| Sexo | Hembra, macho o desconocido (por defecto). |
| Raza, lote o grupo, notas | Opcionales. |
| Fecha de nacimiento | Opcional, no futura. |
| Ha parido | Casilla; por defecto sin marcar. Cuando se registren los partos, se marcará sola. |
| Madre, padre | Opcionales; se escriben con el código de otro animal del censo. |
| Estado | Activa, pendiente de revisar o baja. |
| Alta | Fecha y origen: importación, nacimiento o compra. |
| Baja | Fecha y causa: muerte, venta, sacrificio o desaparecida. Los animales no se borran nunca. |
| Última lectura | Fecha de la lectura más reciente que lo incluyó. Nunca retrocede al importar un fichero antiguo. |

## Importar una lectura
El lector de microchips genera un `.txt` con un código por línea; el nombre lleva la fecha de lectura (`Microchips 04-12-2026.txt`).

El fichero se elige con `expo-document-picker`, que devuelve el nombre visible del fichero. `File.pickFileAsync` de `expo-file-system` no sirve aquí, porque con muchos proveedores de Android solo conoce la URI (p. ej. `msf:20`) y se perdería la fecha.

Preprocesado (`microchips.ts`, funciones puras con tests):
1. Se lee como UTF-8 (con o sin BOM); si no es UTF-8 válido, como Latin-1.
2. De cada línea se quitan saltos de línea (`\r`), tabuladores y espacios; las líneas vacías se ignoran.
3. Cada código debe cumplir `^724\d{12}$`. Los inválidos se listan como errores con su número de línea, el valor original y el motivo (caracteres no numéricos, longitud, país).
4. Los códigos repetidos en el fichero cuentan una vez y se informa de cuántas repeticiones había.
5. La fecha de lectura se toma del nombre (`DD-MM-AAAA`); si no la tiene, se usa la de hoy y se avisa para que se revise. Siempre se puede cambiar antes de confirmar.

Conciliación con el censo (`reconciliation.ts`), mostrada antes de confirmar:

| Grupo | Qué pasa al confirmar |
| --- | --- |
| Confirmadas | Leídas y en el censo (activas o pendientes): se actualiza su última lectura y quedan activas. |
| Nuevas | Leídas y no en el censo: se dan de alta como activas, origen «Importación», con la fecha de lectura. |
| No leídas | Activas o pendientes que no están en el fichero: quedan **pendientes de revisar**. Nunca se dan de baja solas. |
| Leídas con baja | Leídas pero dadas de baja: se actualiza su última lectura y siguen de baja; el usuario decide en su ficha. |
| Errores | Líneas inválidas: no se importan. |

Todo se aplica en una transacción. Cada importación queda en el historial de lecturas con su fecha, el nombre del fichero, los recuentos de cada grupo, errores y duplicados, y los animales leídos (tabla `census_reading_sheep`), que forman el historial de lecturas de cada ficha.

## Exportar el censo
Exporta un recensado para declararlo y lo comparte con el menú del sistema (correo, WhatsApp, Drive…). Se abre desde el icono de exportar de la cabecera del listado. Reproduce el proceso oficial de la explotación:

1. El lector de microchips da `Microchips DD-MM-AAAA.txt`, que se importa como lectura.
2. Con él se prepara `Recensado_DD-MM-AAAA_para_unitransfer.txt` para la aplicación UNITRANSFER.
3. UNITRANSFER genera `AAAAMMDD_HHMM.txt`, que se sube a PIGGAN.

La app genera los dos ficheros de los pasos 2 y 3 (control «Censo (PIGGAN)» / «UNITRANSFER»). Los dos son ASCII, separados por `;`, con las filas acabadas en `;` y saltos de línea CRLF.

- **Recensado**: por defecto, la última lectura. Van los animales leídos en ella, menos los que estén de baja. También se puede exportar «Todo el censo, sin lectura»: las activas y, si se marca, las pendientes de revisar.
- **Seleccionadas**: al exportar desde la selección del listado, la opción por defecto es «Seleccionadas en el listado (N)»: van esas, menos las de baja, y FId es la fecha de la lectura más reciente de entre ellas.
- **FId**: la fecha de la lectura (en los ficheros oficiales es la del recensado, no la del día en que se exporta); con todo el censo, hoy.

### Fichero de PIGGAN (`AAAAMMDD_HHMM.txt`)
Nombre con la fecha y hora de la exportación. Cabecera (sin `;` al final) y una fila por animal, ordenadas por número nacional.

| Columna | Valor |
| --- | --- |
| `ID` | Número nacional (12 cifras). |
| `Iden_elec` | Código ISO 11784 de 64 bits en hexadecimal: bandera de animal, especie (`Espe`) en el campo de información de usuario, país (10 bits) y número nacional (38 bits). |
| `Pais` | Código de país a 4 cifras (`0724`). |
| `NumExplo` | Código de explotación (REGA) de la pestaña Explotación; sin él no se exporta. |
| `FNaci` | Fecha de nacimiento de la ficha o, si no tiene, la fecha por defecto de la exportación (`2016-10-27`, como el fichero oficial de la explotación). |
| `FId` | Fecha de identificación (ver arriba). |
| `Espe`, `Espe_ID`, `Raza`, `Tipo_Iden`, `Tec` | Iguales para todos; se editan al exportar y se guardan (`census_export_settings`, incluidos en la copia). Por defecto, los del fichero oficial de la explotación: `04`, `3`, `1`, `02` y `Tec` `030205842B`. Si se vacía un valor, vuelve al de por defecto. `Tec` se completa con ceros a la izquierda hasta 10 caracteres, como hace UNITRANSFER. |
| `Dupli`, `Cr`, `Cebo` | `0`, vacío y `0`. |
| `Sexo` | `01` macho, `02` hembra; sin sexo indicado se exporta como `02` y se avisa. |

### Fichero para UNITRANSFER (`Recensado_DD-MM-AAAA_para_unitransfer.txt`)
Nombre con la FId. Sin cabecera; filas ordenadas por código electrónico:

`10040000724010000562478;;04/12/2026;12345678T;000000000001;0;Merina;Bl Celt;BCr;27/10/2016;H;`

| Campo | Valor |
| --- | --- |
| Identificador | `1`, la especie a 3 cifras (`004`), `0000` y el código de 15 cifras. |
| (vacío) | |
| Fecha | FId como `dd/mm/aaaa`. |
| Técnico | `Tec` sin los ceros de la izquierda. |
| Explotación | REGA sin `ES`. |
| `0` | Fijo. |
| `Merina`, `Bl Celt`, `BCr` | Fijos, como en los ficheros de la explotación (UNITRANSFER convierte `Merina` en `Raza` `1`). |
| Nacimiento | `FNaci` como `dd/mm/aaaa`. |
| Sexo | `H` hembra (también sin sexo indicado) o `M` macho. |

Tests: `censusExport.test.ts` reproduce byte a byte una exportación oficial (`__tests__/fixtures/20251102_1911.txt`), y `exportSettings.test.ts` hace un recensado real completo: importa `Microchips 04-12-2026.txt` y obtiene los mismos dos ficheros que el proceso oficial. Los códigos de explotación y de técnico de los fixtures son inventados.

## Pantallas
1. **Listado** (pestaña Censo): búsqueda por parte del código electrónico o visual; chips de estado (Activas, Pendientes y Bajas, con recuento las dos últimas; sin ninguno marcado se ven todas); en la barra superior, «Lecturas» (historial) y «Filtros», que abre un panel con sexo, raza y lote (con «Sin raza» / «Sin lote»; raza y lote solo aparecen si algún animal los tiene) «Sin leer desde hace» más de 1, 3 o 6 meses (incluye los que nunca se han leído), «Ha parido» (Han parido / No han parido) y fecha de nacimiento desde / hasta (los que no la tienen quedan fuera al usarlo), con un número en el icono si hay filtros en uso; recuento de activas flotando abajo a la izquierda y botón flotante «Importar» a la derecha; lista virtualizada; estado vacío con «Importar desde fichero».
   - **Selección**: pulsación larga sobre un animal, o el icono «Seleccionar» de la barra. Cada toque marca o desmarca; la barra muestra «N seleccionadas», «Seleccionar las del listado» (las que se ven con la búsqueda y los filtros actuales; otra vez, las quita), «Editar» y «Exportar». La X o el botón atrás del sistema dejan de seleccionar.
   - **Editar las seleccionadas**: sexo, raza, lote, fecha de nacimiento y «Ha parido» a la vez. Lo que se deja vacío o en «Sin cambiar» no cambia en ningún animal; se confirma con un resumen de los cambios. Sirve, p. ej., para poner raza Merina a todo el censo.
2. **Importar**: selector del fichero, fecha de lectura, resumen por grupos (cada uno se despliega con sus códigos), Confirmar / Cancelar.
3. **Ficha**: identificación y estado; editar datos; dar de baja con fecha y causa; reactivar (pendientes que siguen en la explotación o bajas por error); historial de lecturas.
4. **Historial de lecturas**: lecturas anteriores con su resumen.

## Ampliaciones previstas (no implementadas)
Los eventos irán en tablas propias con `sheep_id` → `sheep.id`, sin cambiar la tabla `sheep`:
- **Sanitarios**: vacunas y tratamientos (producto, dosis, fecha, periodo de supresión y fecha de fin de supresión).
- **Reproductivos**: cubriciones (macho, fecha) y partos (fecha, crías, que se darán de alta con origen «Nacimiento» y su madre).
- **Movimientos**: guías de entrada y salida; una entrada dará de alta con origen «Compra» y una salida rellenará la baja (venta, sacrificio).

Las lecturas podrían asociarse a un lote o a un movimiento añadiendo una columna a `census_readings`.
