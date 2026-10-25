// Uses the real native catalog; cover preferences are restored after testing. No production job is saved.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.DOLIOP_PLAYWRIGHT_MODULE||'playwright');
const out=path.resolve(process.env.DOLIOP_QA_OUTPUT||'output/verification/product-art');fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.connectOverCDP(process.env.DOLIOP_CDP_ENDPOINT||'http://127.0.0.1:9225');
 const page=browser.contexts()[0].pages().find(p=>!p.url().includes('engine-host')),errors=[];let saved;
 page.on('pageerror',e=>errors.push(e.message));
 const navigate=async file=>{await page.goto(new URL('/'+file,page.url()).href);await page.waitForFunction(()=>!!window.__DOLIOP_CATALOG_READY__&&window.DoliopJobs);await page.evaluate(async()=>{await __DOLIOP_CATALOG_READY__;await window.DoliopWorkspace?.ready;await DoliopJobs.ready;});};
 const counts=()=>page.evaluate(async()=>(await(await DoliOpDBService.getDb()).select('SELECT (SELECT COUNT(*) FROM Producto WHERE activo=1) products,(SELECT COUNT(*) FROM Molde WHERE activo=1) molds,(SELECT COUNT(*) FROM Ejecucion) reports,(SELECT SUM(restante) FROM Rollo WHERE activo=1) stock,(SELECT COUNT(*) FROM MovimientoRollo) movements'))[0]);
 try{
  await page.waitForFunction(()=>!!window.__DOLIOP_CATALOG_READY__);await page.evaluate(()=>__DOLIOP_CATALOG_READY__);
  const before=await counts(),initialRepair=await page.evaluate(()=>window.DoliopCatalogGeometry);
  await navigate('doliop-productos.html');
  const catalog=await page.evaluate(async()=>{
   const db=await DoliOpDBService.getDb(),products=await DoliOpDB.getProducts(),p=products.find(p=>/enterizo/i.test(p.name));
   return {id:p.id,name:p.name,sizes:p.sizes,art:await db.select('SELECT * FROM ProductoImagen WHERE idProducto=$1',[Number(p.id)]),
    theme:document.documentElement.dataset.theme,workspace:await DoliOpDBService.SettingsService.get('nesting.workspace'),front:DoliopProductArt.choose(p).mold.id,
    molds:(await db.select('SELECT idMolde,svgPath,Ancho,Alto,Cantidad,Rotaciones,rotaciones_json,geometria_version FROM Molde WHERE activo=1')),
    archive:(await db.select('SELECT COUNT(*) n FROM MoldeGeometriaRevision'))[0].n};
  });saved=catalog;
  assert.ok(catalog.molds.length>0);assert.ok(catalog.molds.every(m=>m.geometria_version===1&&m.svgPath.length>0));
  await page.locator('[data-product-id="'+catalog.id+'"] .product-open-details').click();
  await page.waitForFunction(()=>document.getElementById('modalProductIconBox').querySelector('svg path'));
  assert.match(await page.locator('#modalProductIconBox svg').getAttribute('aria-label'),/delantero/i);
  const geometry=[];
  for(const size of catalog.sizes){
   await page.locator('#modalTallasSelectorRow button').filter({hasText:new RegExp('^'+size+'$')}).click();
   await page.waitForFunction(s=>document.getElementById('modalMoldesHeaderTitle').textContent.includes('· '+s+' ·'),size);
   const view=await page.locator('#modalMoldesGrid .molde-pattern-card').evaluateAll(cards=>cards.map(c=>({name:c.querySelector('.molde-name').textContent,dimensions:c.querySelector('.molde-spec-data').textContent,bounds:(()=>{const r=c.querySelector('svg path').getBBox();return {width:r.width,height:r.height};})()})));
   assert.ok(view.every(v=>v.bounds.width>0&&v.bounds.height>0));assert.ok(view.every(v=>!/[.,]\d{5}/.test(v.dimensions)));geometry.push({size,pieces:view});
  }
  await page.locator('#modalTallasSelectorRow button').filter({hasText:'T-4',exact:true}).click();
  for(const theme of ['dark','light','warm','cold']){
   await page.evaluate(t=>document.documentElement.dataset.theme=t,theme);
   await page.locator('#modalProductDetail').screenshot({path:path.join(out,'enterizo-'+theme+'.png')});
   await page.locator('#btnCambiarPortada').click();await page.locator('.product-art-dialog[open]').screenshot({path:path.join(out,'cover-'+theme+'.png')});await page.locator('#artworkCancel').click();
  }
  await page.evaluate(()=>document.documentElement.dataset.theme='dark');
  await page.locator('#btnCambiarPortada').click();await page.locator('[name="productArtworkMode"][value="molde"]').check();
  const back=await page.locator('#artworkMold option').evaluateAll(options=>options.find(o=>/espaldar/i.test(o.textContent)).value);
  await page.locator('#artworkMold').selectOption(back);await page.locator('#artworkSave').click();await page.waitForFunction(()=>!document.querySelector('.product-art-dialog[open]'));
  await page.waitForFunction(()=>/espaldar/i.test(document.querySelector('#modalProductIconBox svg')?.getAttribute('aria-label')||''));
  assert.match(await page.locator('#modalProductIconBox svg').getAttribute('aria-label'),/espaldar/i);
  await page.locator('#btnCambiarPortada').click();await page.locator('[name="productArtworkMode"][value="imagen"]').check();
  await page.locator('#artworkFile').setInputFiles({name:'portada.svg',mimeType:'image/svg+xml',buffer:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="160"><rect x="10" y="10" width="100" height="140" rx="20" fill="#38bdf8"/></svg>')});
  await page.waitForFunction(()=>document.querySelector('#artworkPreview img')?.src.startsWith('data:image/webp;'));
  await page.locator('#artworkSave').click();await page.waitForFunction(()=>!document.querySelector('.product-art-dialog[open]'));
  await page.waitForFunction(()=>document.querySelector('#modalProductIconBox img'));
  assert.equal(await page.locator('#modalProductIconBox img').count(),1);
  await navigate('doliop-bento-dashboard.html');await page.waitForFunction(()=>document.querySelector('#homeGarments img'));
  await navigate('doliop-nesting.html');await page.waitForFunction(()=>document.querySelector('#gridCatalogoProductos img'));
  const engine=await page.evaluate(async id=>{
   const p=(await DoliOpDB.getProducts()).find(p=>p.id===id),molds=p.moldesPorTalla['T-4'];
   DoliopPreflight.product({moldes:molds});
   const motor=NestingTextil.crearMotorNesting({engine:'svgnest',iteracionesMax:1,r15_activo:false});
   const canvas={ancho:1500,alto:2500},r=await motor.nestear(molds.map(m=>({...m,cantidad_total:m.qty_per_unit||1})),canvas);
   NestingTextil.validarPlano(r,canvas);
   return {fits:r.fitsCompletely,pieces:r.piezas_colocadas,area:r.area_piezas_mm2,expected:molds.reduce((n,m)=>n+(m.qty_per_unit||1),0)};
  },catalog.id);
  assert.ok(engine.fits&&engine.area>0);assert.equal(engine.pieces,engine.expected);
  assert.deepEqual(await counts(),before);assert.deepEqual(errors,[]);
  fs.writeFileSync(path.join(out,'checks.json'),JSON.stringify({initialRepair,before,archive:catalog.archive,geometry,engine,errors},null,2));
  console.log(JSON.stringify({initialRepair,before,archive:catalog.archive,sizes:geometry.length,engine,errors}));
 }finally{
  if(saved)await page.evaluate(async saved=>{
   const db=await DoliOpDBService.getDb();
   if(saved.art.length){const a=saved.art[0];await db.execute('UPDATE ProductoImagen SET modo=$1,idMolde=$2,imagen_data=$3,actualizado_en=$4 WHERE idProducto=$5',[a.modo,a.idMolde,a.imagen_data,a.actualizado_en,Number(saved.id)]);}
   else await db.execute('DELETE FROM ProductoImagen WHERE idProducto=$1',[Number(saved.id)]);
   if(saved.workspace)await DoliOpDBService.SettingsService.set('nesting.workspace',saved.workspace);
   document.documentElement.dataset.theme=saved.theme;
  },saved).catch(()=>{});
  await navigate('doliop-productos.html').catch(()=>{});await browser.close();
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
