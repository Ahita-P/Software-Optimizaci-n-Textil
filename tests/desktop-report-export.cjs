const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.DOLIOP_PLAYWRIGHT_MODULE||'playwright');
const version=require('../package.json').version;
(async()=>{
  const browser=await chromium.connectOverCDP(process.env.DOLIOP_CDP_ENDPOINT||'http://127.0.0.1:9224');
  try{
    const page=browser.contexts()[0].pages().find(p=>!p.url().includes('engine-host'));
    await page.evaluate(()=>__DOLIOP_CATALOG_READY__);
    assert.equal(await page.evaluate(()=>__TAURI__.app.getVersion()),version);
    const source=await page.evaluate(async()=>{
      const db=await DoliOpDBService.getDb();
      const rows=await db.select("SELECT id FROM v_reportes WHERE estado='COMPLETADO' ORDER BY fecha DESC,id DESC LIMIT 1");
      if(!rows.length)throw Error('No hay una ejecución completada para exportar.');
      const detail=await DoliOpHistory.detail(rows[0].id);
      return {id:rows[0].id,templates:detail.data.templates.length,stock:(await db.select('SELECT SUM(restante) stock FROM Rollo WHERE activo=1'))[0].stock};
    });
    await page.evaluate(id=>DoliopDesktop.navigate('doliop-reportes.html?id='+id),source.id);
    await page.waitForURL('**/doliop-reportes.html?id='+source.id);
    await page.waitForFunction(()=>!document.getElementById('reportPdf').disabled);
    await page.locator('#reportPdf').click();
    await page.waitForFunction(()=>/^PDF guardado/.test(document.getElementById('reportNotice').textContent),null,{timeout:30000});
    const saved=await page.evaluate(async id=>{
      const detail=await DoliOpHistory.detail(id),db=await DoliOpDBService.getDb();
      return {file:detail.files.find(f=>f.tipo==='pdf'),stock:(await db.select('SELECT SUM(restante) stock FROM Rollo WHERE activo=1'))[0].stock};
    },source.id);
    assert.equal(saved.stock,source.stock);assert.ok(saved.file);
    const output=path.resolve('output/pdf/DoliOp-reporte-inventario-v'+version+'.pdf');fs.mkdirSync(path.dirname(output),{recursive:true});fs.copyFileSync(saved.file.ruta,output);
    fs.writeFileSync(path.resolve('output/verification/v'+version+'/pdf-export.json'),JSON.stringify({version,...source,...saved,output},null,2));
    console.log('PDF exportado desde la interfaz y registrado en SQLite: '+output);
    await page.evaluate(()=>DoliopDesktop.navigate('doliop-bento-dashboard.html'));
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
