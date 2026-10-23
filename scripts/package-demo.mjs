import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
const project=path.resolve(import.meta.dirname,'..');
const readJson=async file=>JSON.parse(await fs.readFile(path.join(project,file),'utf8'));
const {version}=await readJson('package.json');
const {productName}=await readJson('src-tauri/tauri.conf.json');
const args=process.argv.slice(2),portableOnly=args.includes('--portable-only');
if(args.some(arg=>arg!=='--portable-only'))throw new Error('Opción de empaquetado desconocida.');
if (!/^\d+\.\d+\.\d+(?:-[\w.-]+)?$/.test(version)) throw new Error('Versión de distribución inválida.');
const output=path.join(project,'output/demo'), destination=path.join(output,'v'+version);
if((await readJson('src-tauri/tauri.conf.json')).version!==version)throw new Error('Las versiones de Tauri y Node no coinciden.');
if(await fs.stat(destination).catch(()=>null))throw new Error('Ya existe esta distribución; se conserva sin sobrescribir: '+destination);
const hash=async file=>createHash('sha256').update(await fs.readFile(file)).digest('hex').toUpperCase();
async function exeFiles(dir) {
  const files=[];
  for (const entry of await fs.readdir(dir,{withFileTypes:true}).catch(()=>[])) {
    const file=path.join(dir,entry.name);
    if (entry.isDirectory()) files.push(...await exeFiles(file));
    else if (entry.name.endsWith('.exe')) files.push(file);
  }
  return files;
}
const preserved=new Map();
for (const entry of await fs.readdir(output,{withFileTypes:true}).catch(()=>[])) {
  if (entry.isDirectory() && entry.name!=='v'+version) {
    for (const file of await exeFiles(path.join(output,entry.name))) preserved.set(file,await hash(file));
  }
}
const portable=path.join(destination,'portable');
const release=path.join(project,'src-tauri/target/release/app.exe');
const portableExe=path.join(portable,productName+'.exe');
const verified=await readJson('output/verification/v'+version+'/build-summary.json').catch(()=>null);
const sha=await hash(release);
if(verified&&verified.sha256.toUpperCase()!==sha)throw new Error('El ejecutable no coincide con la versión verificada.');
const installerSource=path.join(project,'src-tauri/target/release/bundle/nsis',`${productName}_${version}_x64-setup.exe`);
if(!portableOnly)await fs.access(installerSource);
await fs.mkdir(portable,{recursive:true});
await fs.copyFile(release,portableExe);
await fs.cp(path.join(project,'demo-resources/Moldes'),path.join(portable,'Moldes'),{recursive:true});
await fs.copyFile(path.join(project,'assets/fonts/OFL-PlusJakartaSans.txt'),path.join(portable,'OFL-PlusJakartaSans.txt'));
const setup=portableOnly?null:path.join(destination,productName.replaceAll(' ','-')+'-Demo-v'+version+'-setup.exe');
if(setup)await fs.copyFile(installerSource,setup);
await fs.mkdir(path.join(destination,'docs'),{recursive:true});
await fs.copyFile(path.join(project,'docs/MARGENES-INTERIORES-Y-CAPAS.md'),path.join(destination,'docs/MARGENES-INTERIORES-Y-CAPAS.md'));
await fs.copyFile(path.join(project,'docs/NAVEGACION-FLUIDA-0.3.22.md'),path.join(destination,'docs/NAVEGACION-FLUIDA-0.3.22.md'));
await fs.copyFile(path.join(project,'docs/CORRECCION-INICIO-NESTING-0.3.21.md'),path.join(destination,'docs/CORRECCION-INICIO-NESTING-0.3.21.md'));
await fs.copyFile(path.join(project,'docs/CONFIRMACION-CORTE-Y-VINCULACION-0.3.20.md'),path.join(destination,'docs/CONFIRMACION-CORTE-Y-VINCULACION-0.3.20.md'));
await fs.copyFile(path.join(project,'docs/CENTRADO-LIENZO-0.3.15.md'),path.join(destination,'docs/CENTRADO-LIENZO-0.3.15.md'));
await fs.copyFile(path.join(project,'docs/PLAN-PROGRESO-Y-RESCATE-0.3.16.md'),path.join(destination,'docs/PLAN-PROGRESO-Y-RESCATE-0.3.16.md'));
await fs.copyFile(path.join(project,'docs/USABILIDAD-INTERFACES-0.3.14.md'),path.join(destination,'docs/USABILIDAD-INTERFACES-0.3.14.md'));
await fs.copyFile(path.join(project,'docs/SINCRONIZACION-ROLLOS-NESTING-0.3.13.md'),path.join(destination,'docs/SINCRONIZACION-ROLLOS-NESTING-0.3.13.md'));
await fs.copyFile(path.join(project,'docs/SESION-Y-NAVEGACION-0.3.12.md'),path.join(destination,'docs/SESION-Y-NAVEGACION-0.3.12.md'));
for (const document of ['RESULTADOS-OPTIMIZACION-MOTOR.md','RESULTADOS-OPTIMIZACION-REGLAS.md','PLAN-OPTIMIZACION-MOTOR.md','PLAN-REGLAS-NESTING-MCM-MULTILIENZO.md','CAMBIOS-FRANJA-Y-PROGRESO.md','CAMBIOS-PRIORIDADES-Y-SEGUNDO-PLANO.md','CORRECCION-INICIO-0.3.7.md','CENTRALIZACION-SQLITE-0.3.8.md','EVALUACION-DEEPNEST-Y-CORRECCION-MOTORES.md','INTEGRACION-LOGO-0.3.10.md','CONSUMO-ROLLOS-Y-CONTINUIDAD-0.3.11.md']) {
  await fs.copyFile(path.join(project,'docs',document),path.join(destination,'docs',document));
}
for (const document of ['GUIA-DE-USO.md','REFERENCIA-FUENTE-OFL.txt']) {
  await fs.copyFile(path.join(project,'assets/brand',document),path.join(destination,'docs','LOGO-'+document));
}
for(const document of await fs.readdir(path.join(project,'docs'))){
  if(document.endsWith('-'+version+'.md'))await fs.copyFile(path.join(project,'docs',document),path.join(destination,'docs',document));
}
if (sha!==await hash(portableExe)) throw new Error('El portátil no coincide con release.');
for (const [file,digest] of preserved) if (await hash(file)!==digest) throw new Error('Cambió una distribución anterior: '+file);
await fs.writeFile(path.join(destination,'version.json'),JSON.stringify({Version:version,Platform:'windows-x64',Distribution:portableOnly?'portable':'portable-and-installer',SHA256:sha,Built:(await fs.stat(release)).mtime.toISOString(),PreviousExecutablesPreserved:preserved.size,SQLite:'APPDATA/com.doliop.studio/doliop.db',UserDatabaseIncluded:false},null,2));
await fs.writeFile(path.join(destination,'LEEME.txt'),`${productName} ${version}

Ejecutable actual del proyecto: ${release}
Portátil: portable\\${productName}.exe, con Moldes a su lado.
${setup?'Instalador: '+path.basename(setup):'Esta distribución no requiere instalar DoliOp.'}
Requiere Microsoft Edge WebView2 Runtime en Windows x64.
Extrae todo el ZIP antes de abrir la aplicación. Conserva Moldes junto al ejecutable.
Base de datos: %APPDATA%\\com.doliop.studio\\doliop.db
Catálogo, moldes, inventario, resultados y preferencias usan esta única base central.
La aplicación comprueba la ubicación física de SQLite al abrir cada módulo.
Abre el ejecutable desde el Explorador o su acceso directo.
Las versiones anteriores se conservan. No se reemplaza la base del usuario.
En otro equipo, importa la carpeta Moldes desde Productos y registra telas/rollos.
Esta distribución incluye los SVG para importar; no contiene la base ni el historial
personal del equipo de desarrollo. SQLite se crea en el perfil de cada usuario.

La versión 0.3.23 presenta la comparación sin/con rescate en Nesting e Historial,
con área recuperada, peso estimado, valor de la tela en soles y ayudas para leer
cada cifra. El PDF incorpora resumen del pedido, comparaciones, balance por tela
y guía de planos y capas. Cada plano distinto ocupa una hoja A4 con sus capas.
Los reportes usan los datos de la ejecución guardada y no descuentan inventario.
Detalles: docs/RESULTADOS-Y-REPORTES-0.3.23.md.

La versión 0.3.22 reduce consultas repetidas al navegar, incorpora la tipografía
local y corrige las transiciones rápidas y la alineación de Detener Motor.
Detalles: docs/NAVEGACION-FLUIDA-0.3.22.md.

Las nuevas ejecuciones vinculan el rollo elegido en Telas si sigue disponible y
cubre el corte. Calcular, guardar o vincular un resultado conserva el inventario.
Confirmar corte aparece en Nesting y Reportes. En resultados anteriores sin rollo,
abre primero la selección y pulsa Vincular rollos y revisar consumo.
Solo Confirmar y descontar tela registra el consumo físico, una vez por ejecución.
Detalles: docs/CONFIRMACION-CORTE-Y-VINCULACION-0.3.20.md.

En Reglas, Lanzar Nesting Textil en la barra inferior inicia el cálculo directamente.
La preparación informa su progreso y evita clics duplicados. La talla de rescate
usa los mismos moldes que se registran en el historial y en el plan de corte.
Detalles: docs/CORRECCION-INICIO-NESTING-0.3.21.md.

La orientación se configura en Nesting > Reglas > Orientación del acomodo.
Superior reduce el largo de P1. Con una capa, el rescate conserva ese largo;
con varias capas puede ocupar todo el largo útil. Izquierda y Derecha son
preferencias subordinadas al largo.
Inferior está disponible para lienzos fijos. Automático conserva el criterio anterior.
Los borradores antiguos se abren en Automático: elige Superior para probar la regla.
Las reglas elegidas se conservan en SQLite e Historial. El PDF muestra sus efectos
en las cantidades, los cortes y los planos, sin incluir parámetros del motor.
Los precios se presentan en soles, sin convertir las cantidades guardadas.

En 0.3.16, Detalle del proceso muestra los mensajes reales durante el cálculo
y los recupera al volver al módulo. El paso 5 abre el resultado terminado
sin tener que entrar desde la campana.
El rescate explora estándar y residual en todos los lienzos de material compatible,
respeta sus giros e incluye únicamente prendas P2 completas. Su cantidad fija es
global, contando las repeticiones de cada corte.
Detalles: docs/PLAN-PROGRESO-Y-RESCATE-0.3.16.md.

La identidad DoliOp Studio se incorpora a los cinco módulos, al icono del programa
y a cada página de los nuevos reportes PDF. Se adapta a los cuatro temas.
Detalles: docs/INTEGRACION-LOGO-0.3.10.md.

Para descontar tela: calcula el acomodo, guarda el plan con sus rollos y pulsa
Confirmar corte. Cada ejecución se descuenta una sola vez, incluidos los márgenes
de todas sus capas. Guardar o exportar conserva el inventario.
Los avisos de metraje se configuran en Rollos y aparecen en la campana.
La preparación y el resultado de Nesting se recuperan al cambiar de módulo.
Las medidas de Telas son el tamaño total. Los márgenes se descuentan por dentro:
150 x 150 cm con 2 cm en cada borde dejan 146 x 146 cm útiles. Los moldes
conservan sus dimensiones reales. La devolución de franja solo se aplica a un
plano de una capa; con varias capas se usa el largo completo.
Detalles de estas reglas: docs/MARGENES-INTERIORES-Y-CAPAS.md.
Detalles: docs/CONSUMO-ROLLOS-Y-CONTINUIDAD-0.3.11.md.

La navegación conserva el tema desde el primer dibujo y evita vaciar la pantalla.
Nuevo proceso limpia el visor del pedido anterior. Puedes calcular otro producto
en la misma sesión; cancelar libera los workers antes del siguiente cálculo.
Detalles: docs/SESION-Y-NAVEGACION-0.3.12.md.

Nesting muestra el lote, ancho y metraje disponible del rollo elegido para cada
lienzo. Conserva tus dimensiones útiles y avisa si los márgenes exceden el rollo.
El inventario se vuelve a consultar antes del cálculo y al cambiar de módulo.
Los materiales y rollos se registran desde los formularios únicos de Rollos.
Detalles: docs/SINCRONIZACION-ROLLOS-NESTING-0.3.13.md.

Esta versión reutiliza geometría y relaciones de colisión sin cambiar medidas,
cantidades ni reglas textiles. Mantiene cancelación manual, sin límite por tiempo.
Los modos disponibles son SVGnest estándar y SVGnest con huecos.
El nombre anterior Deepnest correspondía al segundo modo; no era el motor original.
Se corrigió la pérdida de caché, opciones y campos del resultado en ese adaptador.
Las nuevas ejecuciones registran qué implementación y modo se utilizaron.
Evaluación del Deepnest original: docs/EVALUACION-DEEPNEST-Y-CORRECCION-MOTORES.md.
Guardar/exportar un cálculo no confirma un corte físico ni descuenta rollos.
Las vistas Principal, Espacio libre y Plan final usan el mismo acomodo optimizado.
P1 y P2 se distinguen por relleno y contorno también en el PDF.
El motor continúa al cambiar de módulo; sigue el proceso desde la campana.
Inicio carga la colección, el mejor plano y la actividad de la misma base SQLite.
También se actualiza al terminar un cálculo mientras permaneces en Inicio.
Corrección de Inicio: docs/CORRECCION-INICIO-0.3.7.md.
Base central y limpieza: docs/CENTRALIZACION-SQLITE-0.3.8.md.
Notas de esta actualización: docs/CAMBIOS-PRIORIDADES-Y-SEGUNDO-PLANO.md.
Rendimiento y comprobaciones: docs/RESULTADOS-OPTIMIZACION-MOTOR.md.
`);
async function files(dir){
  const result=[];
  for(const entry of await fs.readdir(dir,{withFileTypes:true})){
    const file=path.join(dir,entry.name);
    if(entry.isDirectory())result.push(...await files(file));else if(entry.isFile())result.push(file);
    else throw new Error('Recurso no regular en la distribución: '+file);
  }
  return result;
}
const checksums=[];
for(const file of (await files(destination)).sort())checksums.push((await hash(file))+'  '+path.relative(destination,file).replaceAll('\\','/'));
await fs.writeFile(path.join(destination,'SHA256SUMS.txt'),checksums.join('\n')+'\n');
console.log(JSON.stringify({destination,portableExe,setup,sha,previousExecutablesPreserved:preserved.size},null,2));
