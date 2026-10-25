const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.DOLIOP_PLAYWRIGHT_MODULE||'playwright');
const version=require('../package.json').version;
const output=path.resolve(process.env.DOLIOP_QA_OUTPUT||'output/verification/v'+version);
const normalize=value=>value.replace(/^\\\\\?\\/,'').replaceAll('\\','/').toLowerCase();
fs.mkdirSync(output,{recursive:true});
(async()=>{
 const browser=await chromium.connectOverCDP(process.env.DOLIOP_CDP_ENDPOINT||'http://127.0.0.1:9224');
 try {
  const page=browser.contexts()[0].pages().find(p=>!p.url().includes('engine-host'));
  const settle=()=>page.evaluate(async()=>{
   await Promise.all(document.getAnimations().filter(a=>a.effect?.getComputedTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{})));
   await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  });
  const origin=new URL(page.url()).origin,errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',e=>{if(e.type()==='error'&&!e.location().url.endsWith('/favicon.ico'))errors.push(e.text());});
  await page.goto(origin+'/doliop-bento-dashboard.html');
  await page.waitForFunction(()=>window.__DOLIOP_CATALOG_READY__&&window.DoliopJobs);
  await page.evaluate(async()=>{await __DOLIOP_CATALOG_READY__;await DoliopJobs.ready;});
  const initialTheme=await page.evaluate(()=>document.documentElement.dataset.theme);
  assert.equal(await page.evaluate(()=>__TAURI__.app.getVersion()),version);
  const sql=await page.evaluate(async()=>{
   const db=await DoliOpDBService.getDb();
   return {physical:(await db.select('PRAGMA database_list')).find(r=>r.name==='main').file,
    expected:await __TAURI__.core.invoke('verificar_almacenamiento_central'),
    counts:(await db.select('SELECT (SELECT COUNT(*) FROM Producto WHERE activo=1) products,(SELECT COUNT(*) FROM Molde WHERE activo=1) molds,(SELECT COUNT(*) FROM v_reportes) reports,(SELECT SUM(restante) FROM Rollo WHERE activo=1) stock'))[0],
    catalog:await DoliOpDB.getProducts(),history:await DoliOpHistory.dashboard()};
  });
  assert.equal(normalize(sql.physical),normalize(sql.expected));
  const expectedBest=await page.evaluate(summary=>{
   const best=DoliopResults.fromHistory(summary).best;if(!best)return null;
   const svg=new DOMParser().parseFromString(best.svg,'image/svg+xml').documentElement;
   return {product:best.product,usage:new Intl.NumberFormat('es-PE',{maximumFractionDigits:1}).format(best.utilization)+'%',viewBox:svg.getAttribute('viewBox'),paths:[...svg.querySelectorAll('path')].map(p=>p.getAttribute('d'))};
  },sql.history);
  const expectedProducts=Math.min(6,sql.catalog.length),expectedRecent=Math.min(8,sql.history.rows.length);
  await page.waitForFunction(({products,recent})=>document.querySelectorAll('#homeGarments .home-garment').length===products&&document.querySelectorAll('#homeRecentList .home-recent-row').length===recent,{products:expectedProducts,recent:expectedRecent});
  const verify=async()=>{
   const current=await page.evaluate(()=>({products:[...document.querySelectorAll('#homeGarments .home-garment')].map(a=>({name:a.querySelector('h3').textContent,href:a.getAttribute('href')})),
    recent:[...document.querySelectorAll('#homeRecentList .home-recent-row')].map(a=>a.getAttribute('href')),best:document.querySelector('#homeLayoutImage svg')?.getAttribute('viewBox')||null,
    fallback:!document.getElementById('homeLayoutFallback').hidden,totalProducts:document.getElementById('homeProductCount').textContent,
    totalRuns:document.getElementById('homeRunCount').textContent,status:document.getElementById('homeStatus').textContent,usage:document.getElementById('homeBestUsage').textContent,
    bestProduct:document.getElementById('homeBestHint').textContent,paths:[...document.querySelectorAll('#homeLayoutImage svg path')].map(p=>p.getAttribute('d'))}));
   assert.equal(current.products.length,expectedProducts);assert.equal(Number(current.totalProducts),sql.catalog.length);
   for(const p of current.products){const id=new URL(p.href,origin).searchParams.get('producto');assert.equal(p.name,sql.catalog.find(c=>String(c.id)===id).name);}
   assert.deepEqual(current.recent,sql.history.rows.map(r=>'doliop-reportes.html?id='+r.id));
   assert.equal(Number(current.totalRuns),sql.history.total);assert.equal(current.fallback,!expectedBest);assert.equal(current.status,'');
   if(expectedBest){assert.equal(current.best,expectedBest.viewBox);assert.equal(current.bestProduct,expectedBest.product);assert.equal(current.usage,expectedBest.usage);assert.deepEqual(current.paths,expectedBest.paths);}
   else assert.equal(current.best,null);
   return {...current,paths:current.paths.length};
  };
  const first=await verify();
  assert.equal(await page.locator('.job-bell').getAttribute('href'),'#');
  await page.locator('.job-bell').click();assert.ok(await page.locator('.job-dialog').isVisible());await page.locator('.job-close').click();
  const themes=[];
  for(const theme of ['dark','light','warm','cold']){await page.evaluate(theme=>DoliopPreferences.applyTheme(theme),theme);await settle();await page.screenshot({path:path.join(output,'home-'+theme+'.png')});themes.push({theme,...await verify()});}
  if(expectedBest){await page.locator('#homeViewLayout').click();assert.ok(await page.locator('#homeDialogImage svg').count());await page.locator('#homeCloseLayout').click();}
  const roundTrips=[];
  for(const route of ['doliop-productos.html','doliop-rollos.html','doliop-reportes.html','doliop-nesting.html']){
   await page.evaluate(route=>DoliopDesktop.navigate(route),route);await page.waitForURL('**/'+route);await page.waitForFunction(()=>window.DoliopJobs);await page.evaluate(()=>DoliopJobs.ready);
   const physical=await page.evaluate(async()=>(await (await DoliOpDBService.getDb()).select('PRAGMA database_list')).find(r=>r.name==='main').file);
   assert.equal(normalize(physical),normalize(sql.expected));
   await page.evaluate(()=>DoliopDesktop.navigate('doliop-bento-dashboard.html'));await page.waitForURL('**/doliop-bento-dashboard.html');
   await page.waitForFunction(({products,recent})=>
    document.querySelectorAll('#homeGarments .home-garment').length===products&&
    document.querySelectorAll('#homeRecentList .home-recent-row').length===recent,
    {products:expectedProducts,recent:expectedRecent});
   roundTrips.push({from:route,physical,...await verify()});
  }
  if(sql.history.bestDetail){
   // Only the completion event is simulated; rendering reads real saved SQLite records.
   await page.evaluate(id=>{document.getElementById('homeRecentList').replaceChildren();window.dispatchEvent(new CustomEvent('doliop:job-state',{detail:{state:'done',history_id:id}}));},sql.history.bestDetail.row.id);
   await page.waitForFunction(n=>document.querySelectorAll('#homeRecentList .home-recent-row').length===n,expectedRecent);await verify();
  }
  const after=await page.evaluate(async()=>(await (await DoliOpDBService.getDb()).select('SELECT (SELECT COUNT(*) FROM Producto WHERE activo=1) products,(SELECT COUNT(*) FROM Molde WHERE activo=1) molds,(SELECT COUNT(*) FROM v_reportes) reports,(SELECT SUM(restante) FROM Rollo WHERE activo=1) stock'))[0]);
  assert.deepEqual(after,sql.counts);assert.deepEqual(errors,[]);
  await page.evaluate(theme=>DoliopPreferences.applyTheme(theme),initialTheme);await settle();await page.screenshot({path:path.join(output,'home.png')});
  await page.locator('#homeGarments').screenshot({path:path.join(output,'collection.png')});await page.locator('#homeRecent').screenshot({path:path.join(output,'activity.png')});
  fs.writeFileSync(path.join(output,'desktop-smoke.json'),JSON.stringify({version,physical:sql.physical,expected:sql.expected,before:sql.counts,first,themes,roundTrips,after,errors},null,2));
  console.log('Tauri '+version+': ruta física central, catálogo, mejor SVG, historial, cuatro temas y cinco módulos verificados.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
