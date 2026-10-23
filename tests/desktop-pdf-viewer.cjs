// Exercise the actual packaged UI against its existing SQLite history, without saving test records.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.DOLIOP_PLAYWRIGHT_MODULE||'playwright');
const output=path.resolve('output/verification/pdf-viewer');fs.mkdirSync(output,{recursive:true});
(async()=>{
  const browser=await chromium.connectOverCDP(process.env.DOLIOP_CDP_ENDPOINT||'http://127.0.0.1:9225');
  const page=browser.contexts()[0].pages().find(p=>!p.url().includes('engine-host')),errors=[],external=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!['tauri.localhost','ipc.localhost','127.0.0.1','localhost'].includes(new URL(r.url()).hostname))external.push(r.url());});
  const counts=()=>page.evaluate(async()=>(await (await DoliOpDBService.getDb()).select('SELECT (SELECT COUNT(*) FROM Producto WHERE activo=1) products,(SELECT COUNT(*) FROM Ejecucion) reports,(SELECT SUM(restante) FROM Rollo WHERE activo=1) stock,(SELECT COUNT(*) FROM MovimientoRollo) movements,(SELECT COUNT(*) FROM ArchivoEjecucion) files'))[0]);
  let original,theme,service;
  const rendered=()=>page.waitForFunction(()=>document.querySelector('#reportPdfViewer[open][data-rendered="true"]')&&!document.getElementById('pdfStage').textContent&&!document.getElementById('pdfLoading').offsetHeight,null,{timeout:45000});
  const open=async()=>{await page.locator('#reportPdf').click();await rendered();};
  const close=async()=>{await page.locator('#pdfClose').click();await page.waitForFunction(()=>!document.getElementById('reportPdfViewer').open);};
  try{
    await page.waitForFunction(()=>window.DoliopJobs&&window.DoliOpHistory);
    await page.evaluate(async()=>{await __DOLIOP_CATALOG_READY__;await DoliopJobs.ready;});
    assert.ok(!['running','saving','save_error'].includes((await page.evaluate(()=>DoliopJobs.state))?.state));
    original=page.url();theme=await page.evaluate(()=>document.documentElement.dataset.theme);
    const before=await counts(),source=await page.evaluate(async()=>{
      const db=await DoliOpDBService.getDb(),id=(await db.select("SELECT id FROM v_reportes WHERE estado='COMPLETADO' ORDER BY fecha DESC,id DESC LIMIT 1"))[0]?.id;
      if(!id)throw Error('No hay un reporte completado para verificar.');
      return {id,record:JSON.stringify((await DoliOpHistory.detail(id)).data),physical:(await db.select('PRAGMA database_list')).find(d=>d.name==='main').file,expected:await __TAURI__.core.invoke('verificar_almacenamiento_central')};
    });
    const canonical=p=>p.replace(/^\\\\\?\\/,'').replaceAll('\\','/').toLowerCase();assert.equal(canonical(source.physical),canonical(source.expected));
    await page.evaluate(id=>DoliopDesktop.navigate('doliop-reportes.html?id='+id),source.id);
    await page.waitForFunction(()=>window.DoliOpHistory&&document.getElementById('detailTitle').textContent);
    await open();
    const total=await page.locator('#pdfPageNumber').getAttribute('max');assert.ok(Number(total)>1);
    await page.waitForFunction(()=>document.querySelector('#pdfPages canvas'));
    for(const appearance of ['dark','light','warm','cold']){
      await page.evaluate(value=>document.documentElement.dataset.theme=value,appearance);
      await page.screenshot({path:path.join(output,'viewer-'+appearance+'.png')});
    }
    await page.locator('#pdfNext').click();await page.waitForFunction(()=>document.getElementById('reportPdfViewer').dataset.page==='2');
    await page.locator('#pdfPageNumber').fill(String(total));await page.locator('#pdfPageNumber').press('Enter');await page.locator('#pdfZoom').focus();
    await page.waitForFunction(total=>document.getElementById('reportPdfViewer').dataset.page===total,total);
    await page.screenshot({path:path.join(output,'plan-page.png')});
    await page.locator('#pdfPageNumber').fill('999');await page.locator('#pdfZoom').focus();assert.equal(await page.locator('#pdfPageNumber').inputValue(),total);
    await page.locator('#pdfZoom').selectOption('2');await page.waitForFunction(()=>document.getElementById('pdfViewerStatus').textContent.includes('200 %'));
    assert.ok(await page.evaluate(()=>document.querySelector('#pdfStage canvas').width>1000));
    await page.locator('#pdfZoomIn').click();await page.waitForFunction(()=>document.getElementById('pdfViewerStatus').textContent.includes('225 %'));
    await page.locator('#pdfTogglePages').click();assert.ok(await page.locator('#pdfPages').isHidden());
    await page.locator('#pdfZoom').selectOption('width');await rendered();
    await page.setViewportSize({width:1100,height:720});await rendered();
    await page.waitForFunction(()=>{const canvas=document.querySelector('#pdfStage canvas'),viewport=document.getElementById('pdfViewport');return canvas&&Math.abs(parseFloat(canvas.style.width)-(viewport.clientWidth-48))<2;});
    await page.screenshot({path:path.join(output,'compact.png')});
    assert.ok(await page.evaluate(()=>{const d=document.getElementById('reportPdfViewer').getBoundingClientRect();return d.x>=0&&d.right<=innerWidth&&d.bottom<=innerHeight;}));
    // A cancelled chooser must keep both the document and the database unchanged.
    await page.evaluate(()=>{delete window.__pdfSavedId;window.__pdfSaveOriginal=DoliOpHistory.savePdf;DoliOpHistory.savePdf=async(id,bytes)=>{window.__pdfSavedBytes=Array.from(bytes);window.__pdfSavedId=id;return null;};});service=true;
    // A pending resize can refresh the zoom message after cancellation; check completion and unchanged data instead.
    await page.locator('#pdfSave').click();await page.waitForFunction(()=>window.__pdfSavedId!=null&&!document.getElementById('pdfSave').disabled);
    const binary=await page.evaluate(()=>({id:__pdfSavedId,header:new TextDecoder().decode(new Uint8Array(__pdfSavedBytes.slice(0,5))),length:__pdfSavedBytes.length}));assert.equal(binary.id,source.id);assert.equal(binary.header,'%PDF-');
    await page.evaluate(()=>{DoliOpHistory.savePdf=__pdfSaveOriginal;delete window.__pdfSaveOriginal;});service=false;
    await page.keyboard.press('Escape');await page.waitForFunction(()=>!document.getElementById('reportPdfViewer').open);
    assert.equal(await page.locator('#pdfStage canvas').count(),0);
    assert.equal(await page.evaluate(()=>document.activeElement.id),'reportPdf');
    await open();await close();await open();await close();
    const file=await page.evaluate(async id=>(await DoliOpHistory.detail(id)).files.find(f=>f.tipo==='pdf'),source.id);
    if(file&&fs.existsSync(file.ruta)){
      await page.locator('#tabLogs').click();
      await page.locator('.report-file').filter({hasText:file.ruta}).getByRole('button',{name:'Ver PDF',exact:true}).click();await rendered();await close();
    }
    const after=await counts();assert.deepEqual(after,before);
    assert.equal(await page.evaluate(async id=>JSON.stringify((await DoliOpHistory.detail(id)).data),source.id),source.record);
    assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
    const result={id:source.id,physical:source.physical,before,after,totalPages:Number(total),binary,errors,external};
    fs.writeFileSync(path.join(output,'checks.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
  }finally{
    await page.evaluate(()=>{if(window.__pdfSaveOriginal)DoliOpHistory.savePdf=__pdfSaveOriginal;document.querySelector('#reportPdfViewer[open]')?.close();}).catch(()=>{});
    if(theme)await page.evaluate(t=>document.documentElement.dataset.theme=t,theme).catch(()=>{});
    if(original&&page.url()!==original)await page.goto(original).catch(()=>{});
    await browser.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
