import fs from 'node:fs/promises';
import path from 'node:path';
const project=path.resolve(import.meta.dirname,'..');
const routes=['doliop-bento-dashboard.html','doliop-productos.html','doliop-rollos.html','doliop-nesting.html','doliop-reportes.html'];
const copied=new Set();
async function copy(relative){
  relative=relative.replaceAll('\\','/');
  if(copied.has(relative))return;copied.add(relative);
  const source=path.resolve(project,relative),dest=path.resolve(project,'dist',relative);
  if(!source.startsWith(project+path.sep)||!dest.startsWith(path.resolve(project,'dist')+path.sep))throw new Error('Asset outside the project: '+relative);
  await fs.mkdir(path.dirname(dest),{recursive:true});await fs.copyFile(source,dest);
  const content=await fs.readFile(source,'utf8');
  const refs=[...content.matchAll(/(?:src|href)=["']((?:src|SVGnest-master)\/[^"']+)["']/g)].map(m=>m[1]);
  // Worker dependencies are JavaScript strings, so they never appear in HTML.
  if(relative.endsWith('.js'))for(const m of content.matchAll(/["']\/?((?:SVGnest-master|src)\/[^"'?#\s]+\.js)["']/g))refs.push(m[1]);
  if(relative.endsWith('.css'))for(const m of content.matchAll(/(?:url\(["']?|@import\s+["'])([^)'"\s]+)/g)){if(!/^(?:data:|https?:|#)/.test(m[1]))refs.push(path.posix.join(path.posix.dirname(relative),m[1]));}
  for(const ref of refs)await copy(ref);
}
for(const route of routes){const html=await fs.readFile(path.join(project,'dist',route),'utf8');for(const m of html.matchAll(/(?:src|href)=["']((?:src|SVGnest-master)\/[^"']+)["']/g))await copy(m[1]);}
// Classic worker library resolves these scripts dynamically in its own directory.
for(const f of ['SVGnest-master/util/eval.js','src/scripts/catalog-import.js'])if(await fs.stat(path.join(project,f)).catch(()=>null))await copy(f);
await fs.copyFile(path.join(project,'SVGnest-master/LICENSE.txt'),path.join(project,'dist/SVGnest-master/LICENSE.txt'));
await fs.mkdir(path.join(project,'dist/assets/fonts'),{recursive:true});
await fs.copyFile(path.join(project,'assets/fonts/OFL-PlusJakartaSans.txt'),path.join(project,'dist/assets/fonts/OFL-PlusJakartaSans.txt'));
const pages=(await fs.readdir(path.join(project,'dist'))).filter(f=>f.endsWith('.html'));
if(pages.length!==5||pages.some(p=>!routes.includes(p)))throw new Error('The build contains an unexpected app interface.');
console.log('Runtime: five app interfaces; only referenced assets, no legacy catalogs or test interfaces.');
