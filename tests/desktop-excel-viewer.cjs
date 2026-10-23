const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.DOLIOP_PLAYWRIGHT_MODULE||'playwright');
const output=path.resolve('output/verification/corte'),file=path.join(output,'viewer-only.xlsx');
fs.copyFileSync(path.resolve('output/spreadsheets/Catalogo-Berendson-con-Corte.xlsx'),file);
(async()=>{
 const browser=await chromium.connectOverCDP(process.env.DOLIOP_CDP_ENDPOINT||'http://127.0.0.1:9225');
 const page=browser.contexts()[0].pages().find(p=>!p.url().includes('engine-host'));let original;
 const counts=()=>page.evaluate(async()=>(await(await DoliOpDBService.getDb()).select('SELECT (SELECT COUNT(*) FROM Producto WHERE activo=1) products,(SELECT COUNT(*) FROM Ejecucion) reports,(SELECT SUM(restante) FROM Rollo WHERE activo=1) stock,(SELECT COUNT(*) FROM MovimientoRollo) movements,(SELECT COUNT(*) FROM CorteExportacion) exports'))[0]);
 const rendered=index=>page.waitForFunction(index=>{const d=document.getElementById('excelViewer');return d?.open&&d.dataset.rendered==='true'&&(index==null||d.dataset.sheet===String(index));},index);
 try{
  await page.waitForFunction(()=>window.DoliOpHistory&&window.DoliopJobs);await page.evaluate(()=>DoliopJobs.ready);assert.ok(!['running','saving','save_error'].includes((await page.evaluate(()=>DoliopJobs.state))?.state));
  original=await page.evaluate(async()=>({url:location.href,theme:document.documentElement.dataset.theme,configuration:await(await DoliOpDBService.getDb()).select("SELECT clave,valor_json FROM Configuracion WHERE clave='corte.ultimo_archivo'")}));
  const before=await counts(),hash=require('node:crypto').createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  await page.evaluate(async file=>{await(await DoliOpDBService.getDb()).execute("INSERT INTO Configuracion(clave,valor_json) VALUES('corte.ultimo_archivo',$1) ON CONFLICT(clave) DO UPDATE SET valor_json=excluded.valor_json",[JSON.stringify(file)]);await DoliopDesktop.navigate('doliop-reportes.html');},file);
  await page.waitForFunction(()=>document.getElementById('reportExcel'));await page.locator('#reportExcel').click();await rendered(9);
  assert.equal(await page.locator('#excelTabs>button').count(),10);
  assert.equal(await page.locator('[data-address="A5"]').evaluate(n=>getComputedStyle(n).backgroundColor),'rgb(53, 104, 84)');
  for(let index=0;index<10;index++){await page.locator('#excelTabs>button').nth(index).click();await rendered(index);assert.ok(await page.locator('#excelStage tbody tr').count()>0);}
  await page.locator('#excelHidden').check();assert.ok(await page.locator('#excelStage thead th').filter({hasText:/^U$/}).count());await page.locator('#excelHidden').uncheck();
  await page.locator('#excelTabs>button').nth(1).click();await rendered(1);
  await page.locator('#excelSearch').fill('GORRO');await page.waitForFunction(()=>document.querySelector('#excelStage tbody tr')?.textContent.includes('GORRO'));await rendered(1);
  assert.ok(await page.locator('#excelStage tbody tr').count()>10);assert.ok((await page.locator('#excelStage').innerText()).includes('GORRO'));
  await page.locator('#excelAddress').fill('A1000');await page.locator('#excelAddress').press('Enter');await page.waitForFunction(()=>document.querySelector('[data-address="A1000"].is-selected'));
  await page.locator('#excelAddress').fill('J2');await page.locator('#excelAddress').press('Enter');await page.waitForFunction(()=>document.querySelector('[data-address="J2"].is-selected'));
  assert.ok((await page.locator('#excelFormula').inputValue()).startsWith('='));
  await page.locator('#excelTabs>button').nth(9).click();await rendered(9);
  for(const width of [1100,1440])for(const theme of ['dark','light','warm','cold']){
   await page.setViewportSize({width,height:800});await page.evaluate(t=>document.documentElement.dataset.theme=t,theme);
   const overflow=await page.evaluate(()=>[document.getElementById('excelViewer'),...document.querySelectorAll('.excel-head,.excel-toolbar,.excel-formula,.excel-footer')].filter(n=>n.scrollWidth>n.clientWidth+2).map(n=>n.id||n.className));assert.deepEqual(overflow,[]);
   if(width===1440&&theme==='light')await page.screenshot({path:path.join(output,'viewer-light.png')});
   if(width===1100&&theme==='dark')await page.screenshot({path:path.join(output,'viewer-dark.png')});
  }
  await page.locator('#excelZoom').selectOption('1.5');assert.equal(await page.locator('#excelStage').evaluate(n=>getComputedStyle(n).getPropertyValue('--sheet-zoom')),'1.5');
  await page.locator('#excelClose').click();assert.equal(await page.locator('#excelStage table').count(),0);
  await page.locator('#reportExcel').click();await rendered(9);await page.locator('#excelClose').click();
  assert.equal(require('node:crypto').createHash('sha256').update(fs.readFileSync(file)).digest('hex'),hash);assert.deepEqual(await counts(),before);
  fs.writeFileSync(path.join(output,'viewer-native-checks.json'),JSON.stringify({before,after:await counts(),sheets:10,themesAndWidths:8,searchAcrossWholeSheet:true,formulaReadOnly:true,unchanged:true},null,2));
  console.log(JSON.stringify({sheets:10,views:8,before,after:await counts(),unchanged:true}));
 }finally{
  await page.evaluate(async original=>{document.getElementById('excelViewer')?.close();if(original){document.documentElement.dataset.theme=original.theme;const db=await DoliOpDBService.getDb();const old=original.configuration[0];if(old)await db.execute('UPDATE Configuracion SET valor_json=$1 WHERE clave=$2',[old.valor_json,old.clave]);else await db.execute("DELETE FROM Configuracion WHERE clave='corte.ultimo_archivo'");}},original).catch(console.error);
  if(original)await page.goto(original.url).catch(()=>{});await browser.close();
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
