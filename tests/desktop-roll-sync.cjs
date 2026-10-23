// Native SQLite verification. Temporary edits use the inventory forms and are restored in finally.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.DOLIOP_PLAYWRIGHT_MODULE||'playwright');
const version=require('../package.json').version,output=path.resolve('output/verification/v'+version);
fs.mkdirSync(output,{recursive:true});
(async()=>{
  const browser=await chromium.connectOverCDP(process.env.DOLIOP_CDP_ENDPOINT||'http://127.0.0.1:9225');
  const page=browser.contexts()[0].pages().find(p=>!p.url().includes('engine-host')),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const ready=async()=>{await page.waitForFunction(()=>window.DoliopJobs);await page.evaluate(async()=>{await __DOLIOP_CATALOG_READY__;await window.DoliopWorkspace?.ready;await DoliopJobs.ready;});};
  const go=async route=>{await page.evaluate(route=>DoliopDesktop.navigate(route),route);await page.waitForURL('**/'+route);await ready();};
  const canvas=async()=>page.evaluate(()=>({fabrics:_telasDisponibles,canvas:_lienzosFase3.principal,
    roll:document.getElementById('selRolloLienzo').value,stock:document.getElementById('canvasRollStock').textContent,
    warning:document.getElementById('canvasStockWarning').textContent,warningHidden:document.getElementById('canvasStockWarning').hidden,
    choices:[...document.getElementById('selRolloLienzo').options].map(o=>({value:o.value,label:o.textContent})),
    input:DoliopCanvases.buildInput(_lienzosFase3,_telasDisponibles,{},false)}));
  let backup=null;
  try{
    await ready();assert.equal(await page.evaluate(()=>__TAURI__.app.getVersion()),version);
    assert.ok(!['running','saving','save_error'].includes((await page.evaluate(()=>DoliopJobs.state))?.state));
    backup=await page.evaluate(async()=>{
      const db=await DoliOpDBService.getDb();
      return {materials:await db.select('SELECT * FROM Material'),rolls:await db.select('SELECT * FROM Rollo'),
        reports:(await db.select('SELECT COUNT(*) n FROM Ejecucion'))[0].n,movements:(await db.select('SELECT COUNT(*) n FROM MovimientoRollo'))[0].n,
        physical:(await db.select('PRAGMA database_list')).find(r=>r.name==='main').file,
        settings:Object.fromEntries(await Promise.all(['nesting.workspace','inventory.seen'].map(async k=>[k,await DoliOpDBService.SettingsService.get(k)])))};
    });
    const roll=backup.rolls.find(r=>r.activo&&r.restante>0&&r.estado!=='agotado'),material=backup.materials.find(m=>m.idMaterial===roll.idMaterial);
    backup.editedRoll=roll.idRollo;backup.editedMaterial=material.idMaterial;
    await go('doliop-nesting.html');
    await page.evaluate(async id=>{irAFase(3);await cargarTelasDesdeInventario();seleccionarLienzoFase3('principal');seleccionarTela(id);},String(material.idMaterial));
    await page.locator('#selRolloLienzo').selectOption(String(roll.idRollo));
    await page.locator('#btnUseRollWidth').click();const before=await canvas();
    assert.equal(before.fabrics.length,backup.materials.filter(m=>m.activo).length);
    assert.equal(before.input.telas.principal.ancho_rollo_mm,roll.anchoRollo*10);
    assert.equal(before.input.telas.principal.longitud_disponible_rollo_mm,roll.restante*1000);
    assert.ok(before.choices.every(c=>before.fabrics.some(f=>c.value==='material:'+f.id||f.rolls.some(r=>String(r.id)===c.value))));
    const preparedWidth=before.canvas.ancho;
    await go('doliop-rollos.html');await page.waitForFunction(()=>document.querySelectorAll('.roll-edit').length>0);
    await page.getByRole('button',{name:'Editar rollo '+roll.lote,exact:true}).click();
    const changedWidth=roll.anchoRollo-1,changedStock=roll.restante-.25;
    await page.locator('#inpRollAncho').fill(String(changedWidth));await page.locator('#inpRollDisponible').fill(String(changedStock));
    await page.locator('#btnSaveRollForm').click();await page.waitForFunction(()=>!document.getElementById('modalRollForm').open);
    await page.locator('#materialsTab').click();
    await page.getByRole('button',{name:'Editar material '+material.nombre,exact:true}).click();
    const changedName=material.nombre+' · verificación';
    await page.locator('#inpMatNombre').fill(changedName);await page.locator('#inpMatPrecio').fill(String(material.costo_m2+1));
    await page.locator('#btnSaveMaterialForm').click();await page.waitForFunction(()=>!document.getElementById('modalMaterialForm').open);
    await go('doliop-nesting.html');const edited=await canvas();
    assert.equal(edited.canvas.ancho,preparedWidth);assert.equal(edited.roll,String(roll.idRollo));
    assert.equal(edited.fabrics.find(f=>f.id===String(material.idMaterial)).nombre,changedName);
    assert.equal(edited.input.materialCatalog[String(material.idMaterial)].precio_por_m2,material.costo_m2+1);
    assert.equal(edited.input.telas.principal.ancho_rollo_mm,changedWidth*10);
    assert.equal(edited.input.telas.principal.longitud_disponible_rollo_mm,changedStock*1000);
    assert.equal(edited.warningHidden,false);await page.locator('#btnUseRollWidth').click();
    const fitted=await canvas();assert.equal(fitted.warningHidden,true);
    assert.equal(fitted.input.telas.principal.ancho_bruto_mm,changedWidth*10);
    await page.screenshot({path:path.join(output,'roll-sync-edited.png')});
    await go('doliop-rollos.html');await page.waitForFunction(()=>document.querySelectorAll('.roll-edit').length>0);
    await page.getByRole('button',{name:'Editar rollo '+roll.lote,exact:true}).click();
    await page.locator('#inpRollDisponible').fill('0');await page.locator('#btnSaveRollForm').click();
    await page.waitForFunction(()=>!document.getElementById('modalRollForm').open);
    await go('doliop-nesting.html');const empty=await canvas();
    assert.equal(empty.roll,'');assert.equal(empty.input.telas.principal.longitud_disponible_rollo_mm,0);
    assert.ok(empty.fabrics.find(f=>f.id===String(material.idMaterial)).rolls.every(r=>Number(r.id)!==roll.idRollo));
    assert.match(empty.warning,/No hay un rollo/);assert.deepEqual(errors,[]);
    fs.writeFileSync(path.join(output,'desktop-roll-sync.json'),JSON.stringify({version,physical:backup.physical,before,edited,fitted,empty,errors},null,2));
  }finally{
    if(backup){
      await page.evaluate(async data=>{
        const db=await DoliOpDBService.getDb();
        for(const m of data.materials.filter(m=>m.idMaterial===data.editedMaterial))await db.execute('UPDATE Material SET nombre=$1,costo_m2=$2 WHERE idMaterial=$3',[m.nombre,m.costo_m2,m.idMaterial]);
        for(const r of data.rolls.filter(r=>r.idRollo===data.editedRoll))await db.execute('UPDATE Rollo SET anchoRollo=$1,restante=$2,estado=$3 WHERE idRollo=$4',[r.anchoRollo,r.restante,r.estado,r.idRollo]);
        for(const [k,v] of Object.entries(data.settings)){if(v==null)await db.execute('DELETE FROM Configuracion WHERE clave=$1',[k]);else await DoliOpDBService.SettingsService.set(k,v);}
      },backup);
      await page.goto(new URL('/doliop-nesting.html',page.url()).href);await ready();
      const restored=await page.evaluate(async()=>{const db=await DoliOpDBService.getDb();return {materials:await db.select('SELECT * FROM Material'),rolls:await db.select('SELECT * FROM Rollo'),reports:(await db.select('SELECT COUNT(*) n FROM Ejecucion'))[0].n,movements:(await db.select('SELECT COUNT(*) n FROM MovimientoRollo'))[0].n};});
      assert.deepEqual(restored.materials,backup.materials);assert.deepEqual(restored.rolls,backup.rolls);
      assert.equal(restored.reports,backup.reports);assert.equal(restored.movements,backup.movements);
      fs.writeFileSync(path.join(output,'roll-sync-restored.json'),JSON.stringify(restored,null,2));
      await page.screenshot({path:path.join(output,'roll-sync-restored.png')});
    }
    await browser.close();
  }
  console.log('Tauri '+version+': Rollos y Nesting usan el mismo material, lote, medidas y metraje; cambios y agotamiento sincronizados; inventario original restaurado sin cortes ni registros añadidos.');
})().catch(e=>{console.error(e);process.exitCode=1;});
