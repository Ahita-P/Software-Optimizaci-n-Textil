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
await fs.writeFile(path.join(destination,'LEEME.txt'),`${productName} ${version} · Windows x64

CONTENIDO
Portátil: portable\\${productName}.exe, con la carpeta Moldes a su lado.
${setup?'Instalador: '+path.basename(setup):'Esta distribución permite ejecutar DoliOp sin instalarlo.'}
Requiere Microsoft Edge WebView2 Runtime.
Extrae todo el ZIP antes de abrir el portátil y conserva su carpeta Moldes.

DATOS DEL USUARIO
La base central se guarda en %APPDATA%\\com.doliop.studio\\doliop.db.
El portátil actual usa el perfil de Windows para los datos; no es una edición
que lleve todos los datos junto al ejecutable. Portátil e instalador comparten
la misma base cuando se abren con el mismo usuario de Windows.
No se guarda la base de datos en Archivos de programa. Esta ubicación del perfil
permite escribir sin permisos de administrador y conservar los datos al actualizar.
Mover la carpeta portátil a otro equipo no traslada el catálogo ni el historial.

No se incluye la base personal, los reportes ni el inventario del desarrollador.
En un equipo nuevo, importa los SVG incluidos desde Productos y registra tus telas
y rollos. Revisa las cantidades de piezas por prenda y sus giros antes de calcular.
Las versiones anteriores se conservan. No se sustituye la base del usuario.
Abre DoliOp desde el Explorador de archivos o su acceso directo.

FUNCIONES INCLUIDAS
- Catálogo por producto y talla, con moldes de dimensiones reales.
- Portada del producto con delantero, otro molde o imagen propia.
- Preparación del pedido, telas y rollos vinculados al inventario.
- Acomodo normal, disposición armónica y regla opcional de giros y encaje.
- Rescate de prendas completas en los espacios compatibles.
- Línea de corte optimizada también en los planos con varias capas, según
  la regla guardada. Los registros anteriores conservan su resultado original.
- Evaluación de planos SVG preacomodados.
- Historial, confirmación del corte, visor PDF y guardado del reporte.
- Vinculación de un Excel local, visor y registro en la hoja Corte.

MEDIDAS E INVENTARIO
Las medidas del lienzo son totales. Los márgenes se restan por dentro:
150 x 150 cm con 2 cm por borde dejan 146 x 146 cm útiles.
Las capas son las veces que se repite un plano. El consumo incluye los márgenes
y las capas; la franja que queda sin cortar se calcula según la regla elegida.
Calcular, guardar y exportar no descuentan tela. Solo la confirmación del corte
registra el consumo del rollo, una vez por ejecución.

RECURSOS
La carpeta Moldes contiene los SVG preparados para distribución: se retiran
metadatos del editor y perfiles de color; se mantienen los trazos y las medidas.
La licencia OFL de Plus Jakarta Sans acompaña a la tipografía incluida.
Las notas de esta entrega están en docs/ENTREGA-${version}.md.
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
