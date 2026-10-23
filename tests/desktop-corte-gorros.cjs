// Uses a disposable Excel copy; restores configuration and removes only its own export receipts.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.DOLIOP_PLAYWRIGHT_MODULE||'playwright');
const output=path.resolve('output/verification/corte'),file=path.join(output,'native-gorros.xlsx');
fs.copyFileSync(path.resolve('output/spreadsheets/Catalogo-Berendson-con-Corte.xlsx'),file);
(async()=>{
 const browser=await chromium.connectOverCDP(process.env.DOLIOP_CDP_ENDPOINT||'http://127.0.0.1:9225');
 const page=browser.contexts()[0].pages().find(p=>!p.url().includes('engine-host'));let original;
 const counts=()=>page.evaluate(async()=>(await(await DoliOpDBService.getDb()).select('SELECT (SELECT COUNT(*) FROM Ejecucion) reports,(SELECT COUNT(*) FROM Producto) products,(SELECT SUM(restante) FROM Rollo WHERE activo=1) stock,(SELECT COUNT(*) FROM MovimientoRollo) movements'))[0]);
 try{
  await page.waitForFunction(()=>window.DoliopJobs&&window.DoliOpHistory);await page.evaluate(()=>DoliopJobs.ready);
  assert.ok(!['running','saving','save_error'].includes((await page.evaluate(()=>DoliopJobs.state))?.state));
  original=await page.evaluate(async()=>({url:location.href,configuration:await(await DoliOpDBService.getDb()).select("SELECT clave,valor_json FROM Configuracion WHERE clave IN ('corte.ultimo_archivo','corte.instancia')")}));
  const before=await counts();
  const context=await page.evaluate(async file=>{
   const db=await DoliOpDBService.getDb();await db.execute("INSERT INTO Configuracion(clave,valor_json) VALUES('corte.ultimo_archivo',$1) ON CONFLICT(clave) DO UPDATE SET valor_json=excluded.valor_json",[JSON.stringify(file)]);
   return __TAURI__.core.invoke('corte_contexto',{id:60});
  },file);
  assert.ok(context.requests.some(q=>q.product==='GORROS'));assert.equal(context.lot,'LOTE-000060');
  await page.evaluate(id=>DoliopDesktop.navigate('doliop-reportes.html?id='+id),context.execution);
  await page.waitForFunction(()=>document.getElementById('detailTitle')?.textContent);
  await page.locator('#reportCorte').click();await page.waitForFunction(()=>document.getElementById('corteLastFile')?.disabled===false);
  assert.equal(await page.locator('#corteLot').inputValue(),context.lot);
  assert.equal(await page.locator('#corteLot').getAttribute('readonly'),'');
  await page.locator('#corteLastFile').click();await page.waitForFunction(()=>document.getElementById('corteFile').textContent.endsWith('native-gorros.xlsx'));
  const cards=page.locator('.corte-request');assert.equal(await cards.count(),context.requests.length);
  for(let i=0;i<context.requests.length;i++){
   const card=cards.nth(i),request=context.requests[i],select=card.locator('select').nth(1);
   if(request.product==='GORROS'){
    assert.equal(await card.locator('select').first().inputValue(),'NAP');
    const option=await select.locator('option').evaluateAll(options=>options.find(o=>o.textContent.includes('Ref. P038-L'))&&[...options].filter(o=>o.textContent.includes('Ref. P038-L')).map(o=>({value:o.value,disabled:o.disabled,text:o.textContent}))[0]);
    assert.ok(option);assert.equal(option.disabled,false);await select.selectOption(option.value);
    const details=await card.locator('.corte-selected-variant').innerText();assert.ok(details.includes('P038-L'));assert.ok(details.includes('No registrado'));assert.ok(details.includes('Talla / modelo de origen'));
   }else{
    const option=await select.locator('option').evaluateAll(options=>options.find(o=>o.value&&!o.disabled)?.value);assert.ok(option);await select.selectOption(option);
   }
  }
  await page.waitForFunction(()=>!document.getElementById('corteSave').disabled);
  await cards.filter({has:page.getByRole('heading',{name:'GORROS',exact:true})}).scrollIntoViewIfNeeded();
  await page.locator('#corteDialog').screenshot({path:path.join(output,'gorro-registration.png')});
  await page.locator('#corteSave').click();await page.waitForFunction(()=>document.getElementById('corteStatus').textContent.includes('detalles registrados'));
  await page.locator('#corteLastFile').click();await page.waitForFunction(()=>!document.getElementById('corteSave').disabled);
  assert.equal(await page.locator('#corteLot').inputValue(),context.lot);
  const selected=cards.filter({has:page.getByRole('heading',{name:'GORROS',exact:true})});assert.ok((await selected.locator('select').nth(1).locator('option:checked').innerText()).includes('P038-L'));
  await page.locator('#corteSave').click();await page.waitForFunction(()=>document.getElementById('corteStatus').textContent.includes('detalles registrados'));
  const receipts=await page.evaluate(async file=>(await(await DoliOpDBService.getDb()).select('SELECT e.* FROM CorteExportacion e JOIN CorteArchivo a ON a.idExcel=e.idExcel WHERE a.ruta=$1',[file])),file);
  assert.equal(receipts.length,1);assert.equal(receipts[0].lote,context.lot);
  const payload=JSON.parse(receipts[0].payload_json),rescue=payload.find(r=>r.priority===2),request=context.requests.find(q=>q.priority===2);
  assert.equal(payload.length,context.requests.length);assert.equal(rescue.choice.reference,'P038-L');assert.equal(rescue.planned,request.planned);
  assert.equal(rescue.choice.fields[2],'');assert.equal(rescue.choice.fields[6],'');assert.deepEqual(await counts(),before);
  const contents=await page.evaluate(async()=>{
   const v=await __TAURI__.core.invoke('excel_abrir_visor',{reuse:true,sourceToken:null});
   const c=await __TAURI__.core.invoke('excel_hoja_visor',{token:v.token,index:v.sheets.findIndex(s=>s.name==='Corte'),offset:0,query:''});
   await __TAURI__.core.invoke('excel_cerrar_visor',{token:v.token});return c;
  });
  const rows=contents.rows.filter(r=>r.index>=6),get=(r,col)=>r.cells.find(c=>c.column===col);
  assert.equal(rows.length,context.requests.length);const row=rows.find(r=>get(r,22)?.text==='P038-L');assert.ok(row);
  assert.equal(get(row,2).text,context.lot);assert.equal(get(row,20).number,1);assert.ok(get(row,20).formula.includes('$V'));
  assert.equal(get(row,13).number,request.planned);assert.equal(get(row,14)?.number??null,null);
  fs.writeFileSync(path.join(output,'gorro-registration.json'),JSON.stringify({context,receipts,before,after:await counts(),row},null,2));
  console.log(JSON.stringify({execution:context.execution,lot:context.lot,reference:rescue.choice.reference,units:rescue.planned,rows:rows.length,receipts:receipts.length,before,after:await counts()}));
 }finally{
  await page.evaluate(async({file,original})=>{
   document.getElementById('corteDialog')?.close();const db=await DoliOpDBService.getDb();
   await db.execute('DELETE FROM CorteVinculo WHERE idExcel IN (SELECT idExcel FROM CorteArchivo WHERE ruta=$1)',[file]);
   await db.execute('DELETE FROM CorteExportacion WHERE idExcel IN (SELECT idExcel FROM CorteArchivo WHERE ruta=$1)',[file]);
   await db.execute('DELETE FROM CorteArchivo WHERE ruta=$1',[file]);
   if(original)for(const key of ['corte.ultimo_archivo','corte.instancia']){const old=original.configuration.find(r=>r.clave===key);if(old)await db.execute('UPDATE Configuracion SET valor_json=$1 WHERE clave=$2',[old.valor_json,key]);else await db.execute('DELETE FROM Configuracion WHERE clave=$1',[key]);}
  },{file,original}).catch(console.error);
  if(original)await page.goto(original.url).catch(()=>{});await browser.close();
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
