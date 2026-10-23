// Writes only a disposable workbook and removes only this check's SQLite export receipts.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.DOLIOP_PLAYWRIGHT_MODULE||'playwright');
const output=path.resolve('output/verification/corte'),file=path.join(output,'native-corte.xlsx');
fs.copyFileSync(path.resolve('output/spreadsheets/Catalogo-Berendson-con-Corte.xlsx'),file);
(async()=>{
  const browser=await chromium.connectOverCDP(process.env.DOLIOP_CDP_ENDPOINT||'http://127.0.0.1:9225');
  const page=browser.contexts()[0].pages().find(p=>!p.url().includes('engine-host'));let original;
  const counts=()=>page.evaluate(async()=>(await (await DoliOpDBService.getDb()).select('SELECT (SELECT COUNT(*) FROM Producto WHERE activo=1) products,(SELECT COUNT(*) FROM Ejecucion) reports,(SELECT SUM(restante) FROM Rollo WHERE activo=1) stock,(SELECT COUNT(*) FROM MovimientoRollo) movements,(SELECT COUNT(*) FROM ArchivoEjecucion) files'))[0]);
  try{
    await page.waitForFunction(()=>window.DoliOpHistory&&window.DoliopJobs);await page.evaluate(()=>DoliopJobs.ready);
    assert.ok(!['running','saving','save_error'].includes((await page.evaluate(()=>DoliopJobs.state))?.state));
    original=await page.evaluate(async()=>({url:location.href,theme:document.documentElement.dataset.theme,configuration:await(await DoliOpDBService.getDb()).select("SELECT clave,valor_json FROM Configuracion WHERE clave IN ('corte.ultimo_archivo','corte.instancia')")}));
    const before=await counts(),id=await page.evaluate(async file=>{
      const db=await DoliOpDBService.getDb();await db.execute("INSERT INTO Configuracion(clave,valor_json) VALUES('corte.ultimo_archivo',$1) ON CONFLICT(clave) DO UPDATE SET valor_json=excluded.valor_json",[JSON.stringify(file)]);
      const ids=await db.select("SELECT id FROM v_reportes WHERE estado='COMPLETADO' ORDER BY fecha DESC,id DESC");
      for(const r of ids){const d=await DoliOpHistory.detail(r.id);if(d.data?.requests?.length===1&&d.data.produced>0)return r.id;}throw Error('Hace falta un resultado completo con una prenda principal.');
    },file);
    const context=await page.evaluate(id=>__TAURI__.core.invoke('corte_contexto',{id}),id);
    await page.evaluate(id=>DoliopDesktop.navigate('doliop-reportes.html?id='+id),id);await page.waitForFunction(()=>document.getElementById('detailTitle')?.textContent);
    await page.locator('#reportCorte').click();await page.waitForFunction(()=>document.getElementById('corteStatus').textContent.includes('Selecciona el catálogo'));
    await page.locator('#corteLastFile').click();await page.waitForFunction(()=>document.getElementById('corteFile').textContent.endsWith('native-corte.xlsx'));
    assert.equal(await page.locator('#corteLot').inputValue(),context.lot);
    assert.equal(await page.locator('#corteLot').getAttribute('readonly'),'');
    const cards=page.locator('.corte-request');assert.equal(await cards.count(),context.requests.length);
    for(let i=0;i<await cards.count();i++){
      const card=cards.nth(i),origin=card.locator('select').first();
      const options=await origin.locator('option').evaluateAll(nodes=>nodes.map(n=>({value:n.value,text:n.textContent})));
      const store=options.find(o=>o.text==='Productos Tienda Virtual')||options.at(-1);await origin.selectOption(store.value);
      const select=card.locator('select').nth(1),variant=await select.locator('option').evaluateAll(nodes=>nodes.find(n=>n.value&&!n.disabled)?.value);assert.ok(variant);await select.selectOption(variant);
    }
    await page.waitForFunction(()=>!document.getElementById('corteSave').disabled);
    for(const width of [1100,1440])for(const theme of ['dark','light','warm','cold']){
      await page.setViewportSize({width,height:900});await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);
      const overflow=await page.locator('#corteDialog').evaluate(dialog=>[dialog,...dialog.querySelectorAll('.corte-request,.corte-fields,.corte-destination,.corte-footer')].filter(n=>n.scrollWidth>n.clientWidth+2).map(n=>n.className));assert.deepEqual(overflow,[]);
      const contrast=await page.locator('#corteSave').evaluate(b=>({background:getComputedStyle(b).backgroundColor,color:getComputedStyle(b).color}));assert.notEqual(contrast.background,contrast.color);
      if(width===1100&&theme==='dark')await page.locator('#corteDialog').screenshot({path:path.join(output,'native-dialog.png')});
    }
    await page.locator('#corteSave').click();await page.waitForFunction(()=>document.getElementById('corteStatus').textContent.includes('detalles registrados'));
    assert.ok(fs.statSync(file).size>1000);assert.deepEqual(await counts(),before);
    await page.locator('#corteLastFile').click();await page.waitForFunction(()=>!document.getElementById('corteSave').disabled);
    assert.equal(await page.locator('#corteLot').getAttribute('readonly'),'');
    await page.locator('#corteSave').click();await page.waitForFunction(()=>document.getElementById('corteStatus').textContent.includes('detalles registrados'));
    const receipts=await page.evaluate(async file=>(await(await DoliOpDBService.getDb()).select('SELECT e.*,a.ruta FROM CorteExportacion e JOIN CorteArchivo a ON a.idExcel=e.idExcel WHERE a.ruta=$1',[file])),file);
    assert.equal(receipts.length,1);assert.equal(receipts[0].estado,'COMPLETADO');assert.equal(JSON.parse(receipts[0].payload_json).length,context.requests.length);
    assert.deepEqual(await counts(),before);
    fs.writeFileSync(path.join(output,'native-checks.json'),JSON.stringify({id,file,context,before,after:await counts(),receipts,views:8},null,2));
    console.log(JSON.stringify({id,file,details:context.requests.length,before,after:await counts(),receipts:receipts.length,views:8}));
  }finally{
    await page.evaluate(async({file,original})=>{
      document.querySelector('#corteDialog[open]')?.close();const db=await DoliOpDBService.getDb();
      await db.execute('DELETE FROM CorteVinculo WHERE idExcel IN (SELECT idExcel FROM CorteArchivo WHERE ruta=$1)',[file]);
      await db.execute('DELETE FROM CorteExportacion WHERE idExcel IN (SELECT idExcel FROM CorteArchivo WHERE ruta=$1)',[file]);
      await db.execute('DELETE FROM CorteArchivo WHERE ruta=$1',[file]);
      if(original){for(const key of ['corte.ultimo_archivo','corte.instancia']){const old=original.configuration.find(r=>r.clave===key);if(old)await db.execute('UPDATE Configuracion SET valor_json=$1 WHERE clave=$2',[old.valor_json,key]);else await db.execute('DELETE FROM Configuracion WHERE clave=$1',[key]);}document.documentElement.dataset.theme=original.theme;}
    },{file,original}).catch(console.error);
    if(original)await page.goto(original.url).catch(()=>{});await browser.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
