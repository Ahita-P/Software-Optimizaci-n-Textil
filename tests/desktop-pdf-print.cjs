const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.DOLIOP_PLAYWRIGHT_MODULE||'playwright');
(async()=>{
  const browser=await chromium.connectOverCDP(process.env.DOLIOP_CDP_ENDPOINT||'http://127.0.0.1:9225');
  try{
    const page=browser.contexts()[0].pages().find(p=>!p.url().includes('engine-host'));
    const id=await page.evaluate(async()=>(await (await DoliOpDBService.getDb()).select("SELECT id FROM v_reportes WHERE estado='COMPLETADO' ORDER BY fecha DESC,id DESC LIMIT 1"))[0].id);
    await page.evaluate(id=>DoliopDesktop.navigate('doliop-reportes.html?id='+id),id);
    await page.waitForFunction(()=>document.getElementById('detailTitle').textContent);await page.locator('#reportPdf').click();
    await page.waitForFunction(()=>document.querySelector('#reportPdfViewer[data-rendered="true"]'));
    await page.locator('#pdfPrint').click();
    await page.waitForFunction(()=>document.querySelector('.pdf-print-frame')?.contentDocument?.images.length===Number(document.getElementById('pdfPageNumber').max),null,{timeout:45000});
    const result=await page.evaluate(()=>{const frame=document.querySelector('.pdf-print-frame');return {pages:frame.contentDocument.images.length,images:[...frame.contentDocument.images].map(i=>({width:i.naturalWidth,height:i.naturalHeight,loaded:i.complete})),style:frame.contentDocument.head.textContent};});
    assert.ok(result.images.every(i=>i.loaded&&i.width>1600&&i.height>2300));assert.match(result.style,/size:A4/);
    fs.writeFileSync(path.resolve('output/verification/pdf-viewer/native-print.json'),JSON.stringify(result,null,2));
    console.log('Impresión preparada: '+result.pages+' páginas A4. Cancelar el diálogo de impresión del sistema.');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
