// Native replacement flow against an isolated temporary product, removed in finally.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.DOLIOP_PLAYWRIGHT_MODULE||'playwright');
const out=path.resolve('output/verification/svg-upload');fs.mkdirSync(out,{recursive:true});
const svg=(w,h,d)=>`<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}"><path d="${d}"/></svg>`;
const a=path.join(out,'pieza-a.svg'),b=path.join(out,'pieza-b.svg'),bad=path.join(out,'invalido.svg');
fs.writeFileSync(a,svg(100,200,'M0 0H100V200H0Z'));fs.writeFileSync(b,svg(300,400,'M0 0H300L150 400Z'));fs.writeFileSync(bad,'<svg><path');
(async()=>{
 const browser=await chromium.connectOverCDP(process.env.DOLIOP_CDP_ENDPOINT||'http://127.0.0.1:9225');
 const page=browser.contexts()[0].pages().find(p=>!p.url().includes('engine-host')),errors=[];let fixture,before,base;
 page.on('pageerror',e=>errors.push(e.message));
 const ready=async()=>{await page.waitForFunction(()=>window.__DOLIOP_CATALOG_READY__&&window.DoliopJobs);await page.evaluate(async()=>{await __DOLIOP_CATALOG_READY__;await DoliopJobs.ready;});};
 const row=()=>page.evaluate(async id=>(await(await DoliOpDBService.getDb()).select('SELECT * FROM Molde WHERE idMolde=$1',[id]))[0],fixture.mold);
 const counts=()=>page.evaluate(async()=>(await(await DoliOpDBService.getDb()).select('SELECT (SELECT COUNT(*) FROM Producto WHERE activo=1) products,(SELECT COUNT(*) FROM Molde WHERE activo=1) molds,(SELECT COUNT(*) FROM Ejecucion) reports,(SELECT COUNT(*) FROM MovimientoRollo) movements,(SELECT SUM(restante) FROM Rollo WHERE activo=1) stock'))[0]);
 const edit=async()=>{await page.locator('#modalMoldesGrid .btn-edit-molde').click();await page.waitForFunction(()=>document.querySelector('#modalMoldeEditor.open'));};
 const loaded=()=>page.waitForFunction(()=>document.getElementById('editorSvgStatus').dataset.state==='ready'&&!document.getElementById('btnSaveMoldeEditor').disabled);
 const saved=()=>page.waitForFunction(()=>!document.querySelector('#modalMoldeEditor.open'));
 try{
  await ready();assert.ok(!['running','saving','save_error'].includes((await page.evaluate(()=>DoliopJobs.state))?.state));before=await counts();
  base=await page.evaluate(()=>__TAURI__.core.invoke('cmd_get_moldes_base_dir'));
  fixture=await page.evaluate(async original=>{
   const name='QA_SVG_'+Date.now(),size=name,service=DoliOpDBService.ProductoService;
   const product=await service.create({nomProd:name,tallas:[size]});
   const mold=await service.addMolde(product,size,{name:'Panel delantero',qty:2,width_cm:10,height_cm:20,rotaciones:[0,180],fabric_id:'secundaria',
    svgPath:'M0 0H100V200H0Z',svgViewBox:'0 0 100 200',svgShape:original,geometryVersion:1});
   const db=await DoliOpDBService.getDb(),link=(await db.select('SELECT idProdTalla,idTalla FROM ProductoTalla WHERE idProducto=$1',[product]))[0];
   return {name,size,product,mold,link};
  },fs.readFileSync(a,'utf8'));
  await page.goto(new URL('/doliop-productos.html',page.url()).href);await ready();
  await page.getByRole('button',{name:'Abrir ficha de '+fixture.name,exact:true}).click();await edit();
  await page.evaluate(async()=>{await DoliopSvgReader.ready();window.__normalizations=0;const normalize=DoliopPatternSvg.normalize;DoliopPatternSvg.normalize=(...args)=>{window.__normalizations++;return normalize(...args);};});
  for(const expected of [1,2]){await page.locator('#editorFileInput').setInputFiles(a);await loaded();assert.equal(await page.evaluate(()=>__normalizations),expected);}
  const bounds=await page.locator('#editorMoldeDropBox').boundingBox(),cdp=await page.context().newCDPSession(page);
  const data={items:[],files:[b],dragOperationsMask:1},point={x:bounds.x+bounds.width/2,y:bounds.y+bounds.height/2};
  for(const type of ['dragEnter','dragOver','drop'])await cdp.send('Input.dispatchDragEvent',{type,...point,data});
  await loaded();await page.waitForFunction(()=>document.getElementById('editorMoldeAncho').value==='30');
  assert.equal(await page.evaluate(()=>__normalizations),3);assert.equal(await page.locator('#editorMoldeAlto').inputValue(),'40');
  assert.equal(await page.locator('#editorMoldeQty').inputValue(),'2');assert.equal(await page.locator('#editorMoldeRotaciones').inputValue(),'0,180');
  await page.locator('#modalMoldeEditor').screenshot({path:path.join(out,'replacement-loaded.png')});
  await page.locator('#btnSaveMoldeEditor').click();await saved();const first=await row();
  assert.equal(first.Ancho,30);assert.equal(first.Alto,40);assert.equal(first.Cantidad,2);assert.equal(first.fabric_id,'secundaria');assert.equal(first.idProductoTalla,fixture.link.idProdTalla);
  await page.reload();await ready();await page.getByRole('button',{name:'Abrir ficha de '+fixture.name,exact:true}).click();await edit();
  assert.equal(await page.locator('#editorSvgPreviewBox path').getAttribute('d'),first.svgPath,'The saved replacement survives reloading SQLite');
  await page.locator('#editorFileInput').setInputFiles(bad);await page.waitForFunction(()=>document.getElementById('editorSvgStatus').dataset.state==='error');
  assert.equal(await page.locator('#btnSaveMoldeEditor').isEnabled(),false);assert.deepEqual(await row(),first);
  await page.locator('#editorFileInput').setInputFiles(a);await loaded();
  await page.evaluate(()=>{
   window.__originalUpdate=DoliOpDB.updatePattern;
   DoliOpDB.updatePattern=async()=>{throw Error('Fallo de escritura simulado');};
  });
  await page.locator('#btnSaveMoldeEditor').click();await page.waitForFunction(()=>document.getElementById('editorSvgStatus').dataset.state==='error');
  assert.deepEqual(await row(),first);assert.ok(await page.locator('#btnSaveMoldeEditor').isEnabled());
  await page.evaluate(()=>DoliOpDB.updatePattern=__originalUpdate);await page.locator('#btnSaveMoldeEditor').click();await saved();const second=await row();
  assert.equal(second.Ancho,10);assert.equal(second.Alto,20);assert.equal(second.Cantidad,2);assert.equal(second.idMolde,fixture.mold);
  assert.match(await page.locator('#modalProductDetail .detail-footer-note').innerText(),/Molde guardado/);
  assert.deepEqual(errors,[]);
  fs.writeFileSync(path.join(out,'checks.json'),JSON.stringify({before,fixture,first:{id:first.idMolde,width:first.Ancho,height:first.Alto},second:{id:second.idMolde,width:second.Ancho,height:second.Alto},errors},null,2));
  console.log('Tauri: mismo archivo dos veces, arrastre real con archivo local, reemplazo persistente, SVG inválido y reintento de guardado comprobados.');
 }finally{
  if(fixture){
   await page.evaluate(async f=>{if(window.__originalUpdate)DoliOpDB.updatePattern=__originalUpdate;
    const db=await DoliOpDBService.getDb();
    await db.execute('DELETE FROM MoldeGeometriaRevision WHERE idMolde=$1',[f.mold]);await db.execute('DELETE FROM Molde WHERE idMolde=$1',[f.mold]);
    await db.execute('DELETE FROM ProductoTalla WHERE idProdTalla=$1',[f.link.idProdTalla]);await db.execute('DELETE FROM Producto WHERE idProducto=$1',[f.product]);
    await db.execute('DELETE FROM Talla WHERE idTalla=$1 AND NOT EXISTS(SELECT 1 FROM ProductoTalla WHERE idTalla=$1)',[f.link.idTalla]);
   },fixture);
   const target=path.resolve(base,fixture.name);
   assert.equal(path.dirname(target),path.resolve(base));assert.match(path.basename(target),/^QA_SVG_\d+$/);
   if(fs.existsSync(target))fs.rmSync(target,{recursive:true,force:true});
  }
  if(before)assert.deepEqual(await counts(),before,'The real catalog, stock and executions must remain intact');
  await page.goto(new URL('/doliop-productos.html',page.url()).href);await browser.close();
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
