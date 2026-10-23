const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.env.DOLIOP_PLAYWRIGHT_MODULE||'playwright');
(async()=>{
 const browser=await chromium.connectOverCDP(process.env.DOLIOP_CDP_ENDPOINT||'http://127.0.0.1:9225');const page=browser.contexts()[0].pages().find(p=>!p.url().includes('engine-host'));
 const name='Comprobación textil '+Date.now(),lot='QA-'+Date.now();let material,roll,original;
 try{
  await page.waitForFunction(()=>window.DoliopJobs);await page.evaluate(()=>DoliopJobs.ready);assert.ok(!['running','saving','save_error'].includes((await page.evaluate(()=>DoliopJobs.state))?.state));original=page.url();
  await page.evaluate(()=>DoliopDesktop.navigate('doliop-rollos.html'));await page.waitForFunction(()=>window.DoliOpRollosDB&&document.getElementById('inventoryMaterial')?.options.length>0);
  const baseline=await page.evaluate(async()=>(await(await DoliOpDBService.getDb()).select('SELECT (SELECT COUNT(*) FROM Material) materials,(SELECT COUNT(*) FROM Rollo) rolls,(SELECT SUM(restante) FROM Rollo WHERE activo=1) stock'))[0]);
  await page.locator('#btnNuevoMaterial').click();await page.locator('#inpMatNombre').fill(name);await page.locator('#matColorTextil').fill('Azul');await page.locator('#matAcabado').selectOption('estampado');await page.locator('#matEstampado').fill('Flores');await page.locator('#btnSaveMaterialForm').click();await page.waitForFunction(()=>!document.getElementById('modalMaterialForm').open);
  material=await page.evaluate(async name=>(await(await DoliOpDBService.getDb()).select('SELECT idMaterial FROM Material WHERE nombre=$1',[name]))[0].idMaterial,name);
  await page.locator('#btnRegistrarRolloTop').click();await page.locator('#selectRollMaterial').selectOption(String(material));assert.equal(await page.locator('#rollInherit').isChecked(),true);assert.equal(await page.locator('#rollColorTextil').inputValue(),'Azul');
  for(const [id,value]of [['inpRollLote',lot],['inpRollLong','10'],['inpRollDisponible','10']])await page.locator('#'+id).fill(value);
  await page.locator('#btnSaveRollForm').click();await page.waitForFunction(()=>!document.getElementById('modalRollForm').open);
  roll=await page.evaluate(async lot=>(await(await DoliOpDBService.getDb()).select('SELECT idRollo FROM Rollo WHERE lote=$1',[lot]))[0].idRollo,lot);
  const inherited=await page.evaluate(async id=>DoliOpRollosDB.getRollById(String(id)),roll);assert.equal(inherited.estampado_efectivo,'Flores');assert.equal(inherited.restante,10);
  await page.getByRole('button',{name:'Editar rollo '+lot,exact:true}).click();await page.locator('#rollInherit').uncheck();await page.locator('#rollColorTextil').fill('Rojo');await page.locator('#rollAcabado').selectOption('liso');assert.ok(await page.locator('#rollEstampado').isDisabled());assert.ok(await page.locator('#rollEstampado').isHidden());
  await page.locator('#rollInherit').check();assert.equal(await page.locator('#rollColorTextil').inputValue(),'Azul');assert.equal(await page.locator('#rollEstampado').inputValue(),'Flores');
  await page.locator('#rollInherit').uncheck();await page.locator('#rollColorTextil').fill('Rojo');await page.locator('#rollAcabado').selectOption('liso');
  await page.setViewportSize({width:1100,height:720});await page.screenshot({path:path.resolve('output/verification/corte/textile-form.png')});
  const rect=await page.locator('#modalRollForm').boundingBox();assert.ok(rect.y>=0&&rect.y+rect.height<=721);
  await page.locator('#btnSaveRollForm').click();await page.waitForFunction(()=>!document.getElementById('modalRollForm').open);
  const own=await page.evaluate(async id=>DoliOpRollosDB.getRollById(String(id)),roll);assert.equal(own.color_textil_efectivo,'Rojo');assert.equal(own.estampado_efectivo,'');assert.equal(own.restante,10);
  await page.evaluate(async({roll,material,name,lot})=>{const db=await DoliOpDBService.getDb();await db.execute('DELETE FROM Rollo WHERE idRollo=$1 AND idMaterial=$2 AND lote=$3',[roll,material,lot]);await db.execute('DELETE FROM Material WHERE idMaterial=$1 AND nombre=$2',[material,name]);},{roll,material,name,lot});roll=null;material=null;
  const after=await page.evaluate(async()=>(await(await DoliOpDBService.getDb()).select('SELECT (SELECT COUNT(*) FROM Material) materials,(SELECT COUNT(*) FROM Rollo) rolls,(SELECT SUM(restante) FROM Rollo WHERE activo=1) stock'))[0]);assert.deepEqual(after,baseline);console.log(JSON.stringify({baseline,after,inherited:true,override:true,fitAtMinimumWindow:true}));
 }finally{
  await page.evaluate(async({roll,material,name,lot})=>{document.querySelector('dialog[open]')?.close();const db=await DoliOpDBService.getDb();if(roll)await db.execute('DELETE FROM Rollo WHERE idRollo=$1 AND idMaterial=$2 AND lote=$3',[roll,material,lot]);if(material)await db.execute('DELETE FROM Material WHERE idMaterial=$1 AND nombre=$2',[material,name]);},{roll,material,name,lot}).catch(console.error);
  if(original)await page.goto(original).catch(()=>{});await browser.close();
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
