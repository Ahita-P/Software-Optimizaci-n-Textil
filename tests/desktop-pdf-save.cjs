// Interactive native-dialog check. Save only to output/verification/pdf-viewer/guardado-desde-visor.pdf.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.DOLIOP_PLAYWRIGHT_MODULE||'playwright');
const output=path.resolve('output/verification/pdf-viewer'),dest=path.join(output,'guardado-desde-visor.pdf');fs.mkdirSync(output,{recursive:true});
(async()=>{
  const browser=await chromium.connectOverCDP(process.env.DOLIOP_CDP_ENDPOINT||'http://127.0.0.1:9225');
  const page=browser.contexts()[0].pages().find(p=>!p.url().includes('engine-host'));
  let added,original;
  const counts=()=>page.evaluate(async()=>(await (await DoliOpDBService.getDb()).select('SELECT (SELECT COUNT(*) FROM Ejecucion) reports,(SELECT SUM(restante) FROM Rollo WHERE activo=1) stock,(SELECT COUNT(*) FROM MovimientoRollo) movements,(SELECT COUNT(*) FROM ArchivoEjecucion) files'))[0]);
  try{
    await page.waitForFunction(()=>window.DoliOpHistory&&window.DoliopJobs);await page.evaluate(()=>DoliopJobs.ready);
    assert.ok(!['running','saving','save_error'].includes((await page.evaluate(()=>DoliopJobs.state))?.state));
    original=page.url();const before=await counts();
    const id=await page.evaluate(async()=>(await (await DoliOpDBService.getDb()).select("SELECT id FROM v_reportes WHERE estado='COMPLETADO' ORDER BY fecha DESC,id DESC LIMIT 1"))[0].id);
    await page.setViewportSize({width:1440,height:900});
    await page.evaluate(id=>DoliopDesktop.navigate('doliop-reportes.html?id='+id),id);
    await page.waitForFunction(()=>document.getElementById('detailTitle').textContent);await page.locator('#reportPdf').click();
    await page.waitForFunction(()=>document.querySelector('#reportPdfViewer[data-rendered="true"]'));
    await page.evaluate(()=>{window.__saveOriginal=DoliOpHistory.savePdf;DoliOpHistory.savePdf=async(id,bytes)=>{window.__savedBinary=Array.from(bytes);return __saveOriginal(id,bytes);};});
    await page.locator('#pdfSave').click();console.log('NATIVE CANCEL: cancelar el primer diálogo de Guardar reporte PDF.');
    await page.waitForFunction(()=>document.getElementById('pdfViewerStatus').textContent.includes('cancelado'),null,{timeout:180000});
    assert.deepEqual(await counts(),before);
    await page.locator('#pdfSave').click();console.log('NATIVE SAVE: guardar en '+dest);
    await page.waitForFunction(()=>document.getElementById('pdfViewerStatus').textContent.startsWith('PDF guardado en '),null,{timeout:180000});
    const attachments=await page.evaluate(async id=>(await DoliOpHistory.detail(id)).files,id);
    added=attachments.find(f=>path.resolve(f.ruta).toLowerCase()===dest.toLowerCase());
    assert.ok(added,'El PDF de verificación está vinculado a la ejecución seleccionada.');
    const originalBytes=Buffer.from(await page.evaluate(()=>__savedBinary));assert.deepEqual(fs.readFileSync(dest),originalBytes);
    const saved=await counts();assert.deepEqual(saved,{...before,files:before.files+1});
    await page.locator('#pdfClose').click();await page.locator('#tabLogs').click();
    await page.locator('.report-file').filter({hasText:added.ruta}).getByRole('button',{name:'Ver PDF',exact:true}).click();
    await page.waitForFunction(()=>document.querySelector('#reportPdfViewer[open][data-rendered="true"]'));
    await page.locator('#pdfClose').click();
    // Delete only the attachment created by this check, preserving the PDF as verification evidence.
    await page.evaluate(async f=>(await DoliOpDBService.getDb()).execute('DELETE FROM ArchivoEjecucion WHERE idArchivo=$1 AND ruta=$2',[f.idArchivo,f.ruta]),added);added=null;
    const after=await counts();assert.deepEqual(after,before);
    fs.writeFileSync(path.join(output,'native-save.json'),JSON.stringify({id,before,after,bytes:originalBytes.length,file:dest,identical:true,cancelled:true,reopened:true},null,2));
    console.log('Guardado nativo, cancelación, binario exacto y lectura del PDF registrado: correctos.');
  }finally{
    if(added)await page.evaluate(async f=>(await DoliOpDBService.getDb()).execute('DELETE FROM ArchivoEjecucion WHERE idArchivo=$1 AND ruta=$2',[f.idArchivo,f.ruta]),added).catch(()=>{});
    await page.evaluate(()=>{if(window.__saveOriginal)DoliOpHistory.savePdf=__saveOriginal;document.querySelector('#reportPdfViewer[open]')?.close();}).catch(()=>{});
    if(original&&page.url()!==original)await page.goto(original).catch(()=>{});
    await browser.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
