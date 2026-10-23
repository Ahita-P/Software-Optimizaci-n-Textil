// Read-only checks of the packaged Home shortcuts and SVG import empty state.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.DOLIOP_PLAYWRIGHT_MODULE||'playwright');
const output=path.resolve('output/verification/home-tools');fs.mkdirSync(output,{recursive:true});
(async()=>{
 const browser=await chromium.connectOverCDP(process.env.DOLIOP_CDP_ENDPOINT||'http://127.0.0.1:9225');
 const page=browser.contexts()[0].pages().find(p=>!p.url().includes('engine-host')),errors=[];let saved;
 page.on('pageerror',e=>errors.push(e.message));
 const counts=()=>page.evaluate(async()=>(await(await DoliOpDBService.getDb()).select('SELECT (SELECT COUNT(*) FROM Producto WHERE activo=1) products,(SELECT COUNT(*) FROM Ejecucion) reports,(SELECT SUM(restante) FROM Rollo WHERE activo=1) stock,(SELECT COUNT(*) FROM MovimientoRollo) movements,(SELECT COUNT(*) FROM ArchivoEjecucion) files,(SELECT COUNT(*) FROM CorteExportacion) exports'))[0]);
 const home=async()=>{await page.goto(new URL('doliop-bento-dashboard.html',page.url()).href);await page.waitForFunction(()=>document.getElementById('homeExcelName')?.textContent!=='Consultando libro…'&&document.getElementById('homeOpenExcel')&&!document.getElementById('homeOpenExcel').disabled);};
 try{
  await page.waitForFunction(()=>window.DoliOpDBService&&window.DoliopJobs);await page.evaluate(()=>DoliopJobs.ready);
  assert.ok(!['running','saving','save_error'].includes((await page.evaluate(()=>DoliopJobs.state))?.state));
  saved=await page.evaluate(async()=>({theme:document.documentElement.dataset.theme,workspace:await DoliOpDBService.SettingsService.get('nesting.workspace',null)}));
  const before=await counts();await home();
  const source=await page.evaluate(async()=>{const db=await DoliOpDBService.getDb();return {report:(await db.select("SELECT id,producto FROM v_reportes WHERE estado='COMPLETADO' ORDER BY fecha DESC,id DESC LIMIT 1"))[0],book:(await db.select("SELECT json_extract(valor_json,'$') path FROM Configuracion WHERE clave='corte.ultimo_archivo'"))[0],physical:(await db.select('PRAGMA database_list')).find(d=>d.name==='main').file,expected:await __TAURI__.core.invoke('verificar_almacenamiento_central')};});
  const canonical=p=>p.replace(/^\\\\\?\\/,'').replaceAll('\\','/').toLowerCase();assert.equal(canonical(source.physical),canonical(source.expected));
  assert.equal(await page.locator('#homeOpenPdf').isEnabled(),!!source.report);
  if(source.report)assert.ok((await page.locator('#homePdfMeta').innerText()).includes('#'+source.report.id));
  if(source.book)assert.equal(await page.locator('#homeExcelName').innerText(),source.book.path.split(/[\\/]/).pop());
  const layouts=[];
  for(const width of [1100,1440])for(const theme of ['dark','light','warm','cold']){
   await page.setViewportSize({width,height:900});await page.evaluate(t=>document.documentElement.dataset.theme=t,theme);
   await page.locator('.home-prepare').scrollIntoViewIfNeeded();
   const layout=await page.evaluate(()=>{const p=document.querySelector('.home-prepare'),r=document.querySelector('.home-readiness');return {width:innerWidth,overflow:document.documentElement.scrollWidth>innerWidth+1,prepareHeight:p.getBoundingClientRect().height,excelHeight:r.getBoundingClientRect().height,overflowing:[...document.querySelectorAll('.home-tool,.home-excel-file,.home-excel-actions,.home-report-shortcut')].filter(n=>n.scrollWidth>n.clientWidth+2).map(n=>n.className)};});
   assert.equal(layout.overflow,false);assert.deepEqual(layout.overflowing,[]);assert.ok(layout.prepareHeight<690);assert.ok(layout.excelHeight<650);layouts.push({theme,...layout});
   if(width===1440){await page.locator('.home-prepare').screenshot({path:path.join(output,'actions-'+theme+'.png')});await page.locator('#homeReadiness').screenshot({path:path.join(output,'excel-'+theme+'.png')});}
  }
  await page.setViewportSize({width:1440,height:900});await page.evaluate(()=>document.documentElement.dataset.theme='dark');
  let pdfPages=0,excelSheets=0;
  if(source.report){await page.locator('#homeOpenPdf').click();await page.waitForFunction(()=>document.querySelector('#reportPdfViewer[open][data-rendered="true"]'),null,{timeout:60000});pdfPages=Number(await page.locator('#pdfPageNumber').getAttribute('max'));assert.ok(pdfPages>0);await page.screenshot({path:path.join(output,'home-pdf.png')});await page.locator('#pdfClose').click();}
  if(source.book){await page.locator('#homeOpenExcel').click();await page.waitForFunction(()=>document.querySelector('#excelViewer[open][data-rendered="true"]'),null,{timeout:45000});excelSheets=await page.locator('#excelTabs>button').count();assert.ok(excelSheets>0);await page.screenshot({path:path.join(output,'home-excel.png')});await page.locator('#excelClose').click();}
  await page.locator('a[href="doliop-nesting.html?planos=importar"]').click();await page.waitForFunction(()=>document.querySelector('#svgPlanDialog[open]'));
  const empty=async()=>{await page.waitForFunction(()=>document.querySelector('.svg-preview-empty .svg-btn'));return page.evaluate(()=>{const empty=document.querySelector('.svg-preview-empty'),icon=empty.querySelector(':scope>svg,:scope>#svgPlaceholderIcon>svg'),button=empty.querySelector('.svg-btn'),small=button.querySelector('svg');const e=empty.getBoundingClientRect(),i=icon.getBoundingClientRect(),b=button.getBoundingClientRect(),s=small.getBoundingClientRect();return {centerError:Math.abs(e.x+e.width/2-i.x-i.width/2),mainWidth:i.width,buttonHeight:b.height,buttonIconWidth:s.width};});};
  const first=await empty();assert.ok(first.centerError<1);assert.equal(first.mainWidth,48);assert.equal(first.buttonIconWidth,18);assert.ok(first.buttonHeight<=46);
  await page.locator('#svgPlanDialog').screenshot({path:path.join(output,'svg-empty.png')});
  await page.evaluate(()=>document.getElementById('svgPlanDialog').close());await page.evaluate(()=>DoliopSvgPlans.open({import:true}));
  const reopened=await empty();assert.ok(reopened.centerError<1);assert.equal(reopened.buttonIconWidth,18);assert.ok(reopened.buttonHeight<=46);
  await page.evaluate(()=>document.getElementById('svgPlanDialog').close());await home();
  await page.locator('a[href="doliop-nesting.html?planos=biblioteca"]').click();await page.waitForFunction(()=>document.querySelector('#svgPlanDialog[open]'));
  assert.equal(await page.locator('#svgTabLibrary').getAttribute('aria-pressed'),'true');await page.evaluate(()=>document.getElementById('svgPlanDialog').close());await home();
  const after=await counts();assert.deepEqual(after,before);assert.deepEqual(errors,[]);
  const result={physical:source.physical,report:source.report?.id,book:source.book?.path,pdfPages,excelSheets,layouts,first,reopened,before,after,errors};fs.writeFileSync(path.join(output,'checks.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
 }finally{
  await home().catch(()=>{});if(saved)await page.evaluate(async saved=>{document.documentElement.dataset.theme=saved.theme;if(saved.workspace)await DoliOpDBService.SettingsService.set('nesting.workspace',saved.workspace);},saved).catch(()=>{});await browser.close();
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
