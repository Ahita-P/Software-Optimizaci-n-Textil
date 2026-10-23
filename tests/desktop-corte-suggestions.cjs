const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {chromium}=require(process.env.DOLIOP_PLAYWRIGHT_MODULE||'playwright');
const file=path.resolve('output/verification/corte/viewer-only.xlsx');
(async()=>{
 const browser=await chromium.connectOverCDP(process.env.DOLIOP_CDP_ENDPOINT||'http://127.0.0.1:9225');const page=browser.contexts()[0].pages().find(p=>!p.url().includes('engine-host'));let original;
 try{
  await page.waitForFunction(()=>window.DoliopJobs&&window.DoliOpHistory);await page.evaluate(()=>DoliopJobs.ready);assert.ok(!['running','saving','save_error'].includes((await page.evaluate(()=>DoliopJobs.state))?.state));
  original=await page.evaluate(async()=>({url:location.href,configuration:await(await DoliOpDBService.getDb()).select("SELECT clave,valor_json FROM Configuracion WHERE clave='corte.ultimo_archivo'")}));
  const selected=await page.evaluate(async file=>{const db=await DoliOpDBService.getDb();await db.execute("INSERT INTO Configuracion(clave,valor_json) VALUES('corte.ultimo_archivo',$1) ON CONFLICT(clave) DO UPDATE SET valor_json=excluded.valor_json",[JSON.stringify(file)]);const rows=await db.select("SELECT idEjecucion id FROM Ejecucion WHERE activo=1 AND COALESCE(estado_registro,estado)='COMPLETADO' AND registro_json LIKE '%GORR%' ORDER BY idEjecucion DESC");for(const row of rows){const c=await __TAURI__.core.invoke('corte_contexto',{id:row.id});if(c.requests.some(q=>q.product.toLowerCase().includes('gorr')))return c;}throw Error('Hace falta un resultado con gorros para esta comprobación.');},file);
  await page.evaluate(id=>DoliopDesktop.navigate('doliop-reportes.html?id='+id),selected.execution);await page.waitForFunction(()=>document.getElementById('detailTitle')?.textContent);
  await page.locator('#reportCorte').click();await page.waitForFunction(()=>document.getElementById('corteLastFile')?.disabled===false);await page.locator('#corteLastFile').click();await page.waitForFunction(()=>document.getElementById('corteFile').textContent.endsWith('viewer-only.xlsx'));
  const card=page.locator('.corte-request').filter({has:page.getByRole('heading',{name:'GORROS',exact:true})}),variant=card.locator('select').nth(1);
  const names=await variant.locator('option').evaluateAll(options=>options.filter(o=>o.value).map(o=>o.textContent));assert.ok(names.length>10);assert.ok(names.every(name=>name.toLowerCase().includes('gorro')));
  assert.ok(names.some(n=>n.includes('GORRO TELA')));assert.equal(await variant.inputValue(),'');
  await card.getByRole('button',{name:'Ver todo el catálogo',exact:true}).click();assert.ok(await variant.locator('option').count()>150);
  await card.getByRole('button',{name:'Ver coincidencias',exact:true}).click();assert.equal(await variant.locator('option').count(),names.length+1);
  assert.equal(await page.locator('#corteLot').inputValue(),selected.lot);assert.equal(await page.locator('#corteLot').getAttribute('readonly'),'');await page.locator('#corteViewFile').click();await page.waitForFunction(()=>document.getElementById('excelViewer')?.dataset.rendered==='true');
  await page.locator('#excelClose').click();assert.equal(await page.locator('#corteLot').inputValue(),selected.lot);assert.equal(await variant.locator('option').count(),names.length+1);
  await card.scrollIntoViewIfNeeded();await page.screenshot({path:path.resolve('output/verification/corte/gorro-suggestions.png')});
  fs.writeFileSync('output/verification/corte/gorro-suggestions.json',JSON.stringify({id:selected.execution,variants:names.length,names,noneAutomaticallySelected:true,previewPreservesLot:true},null,2));console.log(JSON.stringify({id:selected.execution,variants:names.length,noneAutomaticallySelected:true,previewPreservesLot:true}));
 }finally{
  await page.evaluate(async original=>{document.getElementById('excelViewer')?.close();document.getElementById('corteDialog')?.close();if(original){const db=await DoliOpDBService.getDb(),old=original.configuration[0];if(old)await db.execute('UPDATE Configuracion SET valor_json=$1 WHERE clave=$2',[old.valor_json,old.clave]);else await db.execute("DELETE FROM Configuracion WHERE clave='corte.ultimo_archivo'");}},original).catch(console.error);
  if(original)await page.goto(original.url).catch(()=>{});await browser.close();
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
