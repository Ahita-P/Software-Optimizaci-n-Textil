// Native Tauri integration: actual catalog and job, no stock deductions during QA.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.DOLIOP_PLAYWRIGHT_MODULE||'playwright');
const version=require('../package.json').version;
const output=path.resolve('output/verification/v'+version);fs.mkdirSync(output,{recursive:true});
(async()=>{
  const browser=await chromium.connectOverCDP(process.env.DOLIOP_CDP_ENDPOINT||'http://127.0.0.1:9224');
  const page=browser.contexts()[0].pages().find(p=>!p.url().includes('engine-host'));
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  const ready=async()=>{await page.waitForFunction(()=>window.DoliopJobs);await page.evaluate(async()=>{await __DOLIOP_CATALOG_READY__;await window.DoliopWorkspace?.ready;await DoliopJobs.ready;await Promise.all(document.getAnimations().filter(a=>a.effect?.getComputedTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{})));await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});};
  const go=async route=>{await page.evaluate(route=>DoliopDesktop.navigate(route),route);await page.waitForURL('**/'+route);await ready();};
  let backup=null;
  try{
    await page.evaluate(()=>__DOLIOP_CATALOG_READY__);
    const job=await page.evaluate(()=>DoliopJobs.state);assert.ok(!job||!['running','saving','save_error'].includes(job.state));
    backup=await page.evaluate(async()=>{
      const s=DoliOpDBService.SettingsService,db=await DoliOpDBService.getDb();
      return {settings:Object.fromEntries(await Promise.all(['nesting.workspace','inventory.low_stock_m','inventory.seen'].map(async key=>[key,await s.get(key)]))),
        counts:(await db.select('SELECT (SELECT COUNT(*) FROM Producto WHERE activo=1) products,(SELECT COUNT(*) FROM Molde WHERE activo=1) molds,(SELECT COUNT(*) FROM v_reportes) reports,(SELECT SUM(restante) FROM Rollo WHERE activo=1) stock'))[0],
        physical:(await db.select('PRAGMA database_list')).find(r=>r.name==='main').file};
    });
    assert.equal(await page.evaluate(()=>__TAURI__.app.getVersion()),version);
    await go('doliop-rollos.html');
    const rolls=await page.evaluate(()=>DoliOpDBService.RolloService.getAll());assert.ok(rolls.length);
    const threshold=Math.max(...rolls.map(r=>Number(r.restante)));
    await page.locator('#lowStockThreshold').fill(String(threshold));await page.locator('#stockThresholdForm button').click();
    await page.waitForFunction(()=>document.querySelector('.job-bell').dataset.stockUnread==='true');
    await page.locator('.job-bell').click();await page.waitForFunction(()=>document.querySelectorAll('.job-stock-alert').length>0);
    const alerts=await page.locator('.job-stock-alert').allTextContents();
    assert.ok(alerts.some(text=>text.includes('El rollo está por acabarse')));
    await page.screenshot({path:path.join(output,'inventory-notifications.png')});await page.locator('.job-close').click();
    await page.locator('#lowStockThreshold').fill(String(backup.settings['inventory.low_stock_m']));await page.locator('#stockThresholdForm button').click();
    await go('doliop-nesting.html');
    const product=await page.evaluate(()=>DoliOpDB.getProductsSync().find(p=>/gorro/i.test(p.name))?.id);assert.ok(product,'Se necesita la prenda de gorros registrada.');
    await page.evaluate(async id=>{
      await DoliopWorkspace.newDraft();seleccionarProductoPrincipal(id);seleccionarProductoRelleno('');
      document.getElementById('inputCantidad').value='2';document.getElementById('inputCantidadFase1').value='2';
      const size=NestingTextil.gestorProductos.obtenerTallaActiva(id),molds=NestingTextil.gestorProductos.obtenerMoldesPorTalla(id,size);
      _moldesSecundariosIds=[molds[0].id];_lienzosFase3.secondaryEnabled=true;irAFase(3);
    },product);
    await page.locator('#editorAncho').fill('150');await page.locator('#editorAlto').fill('250');
    assert.equal(await page.locator('#previewUsableDimensions').textContent(),'150 × 250 cm');
    assert.equal(await page.locator('#previewCanvasType').textContent(),'Con márgenes: 152 × 252 cm');
    await page.screenshot({path:path.join(output,'canvas-extra-margins.png')});
    await page.evaluate(()=>seleccionarLienzoFase3('secundaria',false));
    await page.locator('#editorAncho').fill('100');await page.locator('#editorAlto').fill('120');
    await go('doliop-productos.html');await go('doliop-nesting.html');
    const restored=await page.evaluate(()=>({phase:_faseActual,product:_productoActivoKey,quantity:document.getElementById('inputCantidad').value,canvases:_lienzosFase3,molds:_moldesSecundariosIds}));
    assert.equal(restored.phase,3);assert.equal(restored.product,product);assert.equal(restored.quantity,'2');
    assert.equal(restored.canvases.active,'secundaria');assert.equal(restored.canvases.principal.ancho,150);
    assert.equal(restored.canvases.secundaria.largo,120);assert.equal(restored.molds.length,1);
    await page.evaluate(()=>{
      for(const key of ['principal','secundaria'])Object.assign(_lienzosFase3[key],{ancho:50,largo:80});
      cargarEditorLienzo();irAFase(4);
      document.getElementById('inputIteraciones').value='1';document.getElementById('inputSpacing').value='0.2';
      document.getElementById('chkR15').checked=false;document.getElementById('chkRedondeoLienzo').checked=false;
      document.getElementById('selMotor').value='svgnest';document.getElementById('inputReturnStripThreshold').value='0';
    });
    await page.evaluate(()=>lanzarNestingDesdeUI());
    const started=await page.evaluate(()=>DoliopJobs.state);assert.ok(started?.uid);
    await go('doliop-bento-dashboard.html');
    const inOtherModule=await page.evaluate(()=>({job:DoliopJobs.state,ring:document.querySelector('.job-bell').dataset.jobState}));
    assert.equal(inOtherModule.job.uid,started.uid);
    await page.waitForFunction(()=>DoliopJobs.state&&!['running','saving'].includes(DoliopJobs.state.state),null,{timeout:180000});
    const completed=await page.evaluate(()=>DoliopJobs.state);assert.equal(completed.state,'done',completed.error);
    await go('doliop-nesting.html');
    await page.waitForFunction(()=>!document.getElementById('cutResults').hidden);
    assert.equal(await page.evaluate(()=>_faseActual),5);
    const history=await page.evaluate(id=>DoliOpHistory.detail(id),completed.history_id);
    assert.equal(history.data.produced,2);assert.equal(history.data.requested,2);
    assert.equal(history.data.canvases.principal.measurement,'useful');
    const frames=history.data.templates.map(t=>{
      assert.match(t.svg,/data-margin-frame="1"/);assert.match(t.svg,/translate\(10 10\)/);assert.match(t.svg,/width="520mm"/);assert.match(t.svg,/height="820mm"/);return t.svg.match(/viewBox="([^"]+)"/)[1];
    });
    if(await page.locator('#cutSavePlan').isEnabled()){
      await page.locator('#cutSavePlan').click();await page.waitForFunction(()=>!document.getElementById('cutConfirmSave').disabled);
      for(const select of await page.locator('#cutSaveOptions select').all()){
        const option=await select.locator('option:not([disabled])').evaluateAll(options=>options.find(o=>o.value!=='')?.value);assert.ok(option!=null);await select.selectOption(option);
      }
      await page.locator('#cutConfirmSave').click();
    }
    await page.waitForFunction(()=>!document.getElementById('cutConfirmCut').disabled);
    await page.locator('#cutConfirmCut').click();await page.waitForFunction(()=>!document.getElementById('cutCommitCut').disabled);
    const proposal=await page.evaluate(id=>__TAURI__.core.invoke('consultar_consumo_corte',{id}),completed.history_id);
    assert.ok(proposal.can_confirm);assert.equal(proposal.confirmed,false);assert.equal(proposal.rolls.length,1);
    const expected=history.data.templates.reduce((sum,t)=>sum+t.gross_cut_cm/100*t.repetitions,0);
    assert.ok(Math.abs(proposal.rolls[0].meters-expected)<1e-9);
    await page.screenshot({path:path.join(output,'cut-consumption-preview.png')});
    await page.locator('#cutConsumptionClose').click();
    await page.locator('#cutScenarioTabs button[data-scenario="2"]').click();
    await go('doliop-reportes.html?id='+completed.history_id);await go('doliop-nesting.html');
    assert.equal(await page.locator('#cutScenarioTabs button[aria-pressed="true"]').getAttribute('data-scenario'),'2');
    assert.equal(await page.locator('#cutConfirmCut').isEnabled(),true);
    const after=await page.evaluate(async()=>{const db=await DoliOpDBService.getDb();return (await db.select('SELECT (SELECT COUNT(*) FROM Producto WHERE activo=1) products,(SELECT COUNT(*) FROM Molde WHERE activo=1) molds,(SELECT COUNT(*) FROM v_reportes) reports,(SELECT SUM(restante) FROM Rollo WHERE activo=1) stock'))[0];});
    assert.equal(after.products,backup.counts.products);assert.equal(after.molds,backup.counts.molds);assert.equal(after.stock,backup.counts.stock);
    assert.equal(after.reports,backup.counts.reports+1);assert.deepEqual(errors,[]);
    const result={version,physical:backup.physical,before:backup.counts,after,alerts,restored,inOtherModule,completed,proposal,frames,expectedMeters:expected,errors};
    fs.writeFileSync(path.join(output,'desktop-inventory.json'),JSON.stringify(result,null,2));
    console.log('Tauri '+version+': configuración, dos lienzos con un rollo, cálculo entre módulos, resultado y vista recuperados; avisos de SQLite y consumo propuesto correctos.');
  }finally{
    if(backup){
      const state=await page.evaluate(()=>__TAURI__.core.invoke('nesting_job_state')).catch(()=>null);
      if(!state||!['running','saving','save_error'].includes(state.state)){
        await page.evaluate(async settings=>{
          const db=await DoliOpDBService.getDb();
          for(const [key,value] of Object.entries(settings)){if(value==null)await db.execute('DELETE FROM Configuracion WHERE clave=$1',[key]);else await DoliOpDBService.SettingsService.set(key,value);}
        },backup.settings);
        // Direct navigation avoids saving the verification draft over the restored user draft.
        await page.goto(new URL('/doliop-bento-dashboard.html',page.url()).href);
      }
    }
    await browser.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
