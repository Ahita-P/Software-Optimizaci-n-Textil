import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
const project=path.resolve(import.meta.dirname,'..');
const readJson=async file=>JSON.parse(await fs.readFile(path.join(project,file),'utf8'));
const {version}=await readJson('package.json');
const {productName}=await readJson('src-tauri/tauri.conf.json');
if (!/^\d+\.\d+\.\d+(?:-[\w.-]+)?$/.test(version)) throw new Error('Versión de distribución inválida.');
const output=path.join(project,'output/demo'), destination=path.join(output,'v'+version);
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
await fs.mkdir(portable,{recursive:true});
const release=path.join(project,'src-tauri/target/release/app.exe');
const portableExe=path.join(portable,productName+'.exe');
await fs.copyFile(release,portableExe);
await fs.cp(path.join(project,'demo-resources/Moldes'),path.join(portable,'Moldes'),{recursive:true});
const setup=path.join(destination,productName.replaceAll(' ','-')+'-Demo-v'+version+'-setup.exe');
await fs.copyFile(path.join(project,'src-tauri/target/release/bundle/nsis',`${productName}_${version}_x64-setup.exe`),setup);
await fs.mkdir(path.join(destination,'docs'),{recursive:true});
for (const document of ['RESULTADOS-OPTIMIZACION-MOTOR.md','RESULTADOS-OPTIMIZACION-REGLAS.md','PLAN-OPTIMIZACION-MOTOR.md','PLAN-REGLAS-NESTING-MCM-MULTILIENZO.md','CAMBIOS-FRANJA-Y-PROGRESO.md','CAMBIOS-PRIORIDADES-Y-SEGUNDO-PLANO.md','CORRECCION-INICIO-0.3.7.md','CENTRALIZACION-SQLITE-0.3.8.md']) {
  await fs.copyFile(path.join(project,'docs',document),path.join(destination,'docs',document));
}
const sha=await hash(release);
if (sha!==await hash(portableExe)) throw new Error('El portátil no coincide con release.');
for (const [file,digest] of preserved) if (await hash(file)!==digest) throw new Error('Cambió una distribución anterior: '+file);
await fs.writeFile(path.join(destination,'version.json'),JSON.stringify({Version:version,SHA256:sha,Built:(await fs.stat(release)).mtime.toISOString(),PreviousExecutablesPreserved:preserved.size,SQLite:'APPDATA/com.doliop.studio/doliop.db'},null,2));
await fs.writeFile(path.join(destination,'LEEME.txt'),`${productName} ${version}

Ejecutable actual del proyecto: ${release}
Portátil: portable\\${productName}.exe, con Moldes a su lado.
Instalador: ${path.basename(setup)}
Base de datos: %APPDATA%\\com.doliop.studio\\doliop.db
Catálogo, moldes, inventario, resultados y preferencias usan esta única base central.
La aplicación comprueba la ubicación física de SQLite al abrir cada módulo.
Abre el ejecutable desde el Explorador o su acceso directo.
Las versiones anteriores se conservan. No se reemplaza la base del usuario.
En otro equipo, importa la carpeta Moldes desde Productos y registra telas/rollos.

Esta versión reutiliza geometría y relaciones de colisión sin cambiar medidas,
cantidades ni reglas textiles. Mantiene cancelación manual, sin límite por tiempo.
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
console.log(JSON.stringify({destination,portableExe,setup,sha,previousExecutablesPreserved:preserved.size},null,2));
