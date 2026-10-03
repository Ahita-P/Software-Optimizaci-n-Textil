import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
const {version}=JSON.parse(await fs.readFile('package.json','utf8'));
const destination=path.resolve('output/demo','v'+version);
const portable=path.join(destination,'portable');
const previous=JSON.parse(await fs.readFile('output/demo/v0.3.1/version.json','utf8'));
const digest=async file=>createHash('sha256').update(await fs.readFile(file)).digest('hex').toUpperCase();
const previousBefore=await digest('output/demo/v0.3.1/portable/DoliOp Studio.exe');
if(previousBefore!==previous.SHA256)throw new Error('La demo anterior no coincide con su registro.');
await fs.mkdir(portable,{recursive:true});
await fs.copyFile('src-tauri/target/release/app.exe',path.join(portable,'DoliOp Studio.exe'));
await fs.cp('demo-resources/Moldes',path.join(portable,'Moldes'),{recursive:true});
await fs.copyFile('Moldes/GORROS/README.md',path.join(portable,'Moldes/GORROS/README.md'));
await fs.copyFile(`src-tauri/target/release/bundle/nsis/DoliOp Studio_${version}_x64-setup.exe`,path.join(destination,`DoliOp-Studio-Demo-v${version}-setup.exe`));
const sha=await digest('src-tauri/target/release/app.exe');
if(await digest(path.join(portable,'DoliOp Studio.exe'))!==sha)throw new Error('El portátil no coincide con release.');
if(await digest('output/demo/v0.3.1/portable/DoliOp Studio.exe')!==previousBefore)throw new Error('Se alteró la demo anterior.');
const stats=await fs.stat('src-tauri/target/release/app.exe');
await fs.writeFile(path.join(destination,'version.json'),JSON.stringify({Version:version,Built:stats.mtime.toISOString(),SHA256:sha,PreviousDemoPreserved:true,SQLite:'APPDATA/com.doliop.studio/doliop.db',EngineOptimizations:'Pending user review'},null,2));
await fs.writeFile(path.join(destination,'LEEME.txt'),`DoliOp Studio ${version}

PDF: cada plantilla distinta tiene su propia hoja A4, con orientación adecuada,
dimensiones, aprovechamiento y cantidad de repeticiones. El SVG conserva su escala real.
Se incluyen tres tallas de GORROS: cuatro paneles por gorro, doce SVG en total.
Son moldes para probar el rescate de retazos, sin márgenes de costura.

Ejecutable actual del proyecto:
D:\\Proyecto Practicas-Pre\\src-tauri\\target\\release\\app.exe

Instalador: DoliOp-Studio-Demo-v${version}-setup.exe
Portátil: portable\\DoliOp Studio.exe, conservando la carpeta Moldes a su lado.
Las demos anteriores se conservan en sus propias carpetas.

La aplicación utiliza la misma base SQLite del usuario:
%APPDATA%\\com.doliop.studio\\doliop.db
En este equipo los gorros ya están importados. En otro equipo, sin datos,
usa Productos > Sincronizar carpeta Moldes para importar los archivos incluidos
y registra las telas y rollos para preparar un pedido. No se crean datos al iniciar.

Para probar el rescate, elige una prenda distinta como P1 y GORROS como P2.
Cada gorro completo debe incluir una unidad de sus cuatro paneles.

El motor y sus reglas no se han modificado en esta entrega.
El plan de optimización está pendiente de revisión en:
D:\\Proyecto Practicas-Pre\\docs\\PLAN-OPTIMIZACION-MOTOR.md
`,'utf8');
console.log(JSON.stringify({destination,version,sha,previousPreserved:true},null,2));
