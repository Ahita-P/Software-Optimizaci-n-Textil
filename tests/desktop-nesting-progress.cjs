// Real SQL products, native background worker and report persistence; no physical cut is confirmed.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.DOLIOP_PLAYWRIGHT_MODULE||'playwright');
const version=require('../package.json').version,output=path.resolve('output/verification/v'+version);
fs.mkdirSync(output,{recursive:true});
(async()=>{
  const browser=await chromium.connectOverCDP(process.env.DOLIOP_CDP_ENDPOINT||'http://127.0.0.1:9225');
  const page=browser.contexts()[0].pages().find(p=>!p.url().includes('engine-host'));
  const errors=[],runs=[];let backup;
  page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.dismiss());
  const ready=async()=>{await page.waitForFunction(()=>window.DoliopWorkspace);await page.evaluate(async()=>{await __DOLIOP_CATALOG_READY__;await DoliopWorkspace.ready;await DoliopJobs.ready;});};
  const go=async route=>{await page.evaluate(route=>DoliopDesktop.navigate(route),route);await page.waitForURL('**/'+route);await page.waitForFunction(()=>window.DoliopJobs);await page.evaluate(()=>DoliopJobs.ready);if(route.includes('nesting'))await ready();};
  const counts=()=>page.evaluate(async()=> (await (await DoliOpDBService.getDb()).select('SELECT (SELECT COUNT(*) FROM Producto WHERE activo=1) products,(SELECT COUNT(*) FROM Molde WHERE activo=1) molds,(SELECT SUM(restante) FROM Rollo WHERE activo=1) stock,(SELECT COUNT(*) FROM MovimientoRollo) movements'))[0]);
  try{
    await page.waitForFunction(()=>window.DoliopJobs);await page.evaluate(()=>DoliopJobs.ready);
    assert.equal(await page.evaluate(()=>__TAURI__.app.getVersion()),version);
    assert.ok(!await page.evaluate(()=>DoliopJobs.active),'No se interrumpe una ejecución activa del usuario.');
    await go('doliop-nesting.html');
    backup=await page.evaluate(async()=>({draft:await DoliOpDBService.SettingsService.get('nesting.workspace')}));
    const before=await counts();
    const products=await page.evaluate(()=>Object.entries(NestingTextil.gestorProductos.obtenerTodosLosProductos()).map(([key,p])=>({key,name:p.nombre,
      sizes:NestingTextil.gestorProductos.obtenerTallasDeProducto(key).map(size=>({size,molds:NestingTextil.gestorProductos.obtenerMoldesPorTalla(key,size)}))})));
    const rescue=products.find(p=>/gorro/i.test(p.name));assert.ok(rescue,'Se requiere el producto de gorros real registrado en SQLite.');
    const primary=products.filter(p=>p.key!==rescue.key).flatMap(p=>p.sizes.filter(s=>s.molds.length>=2).map(s=>({...p,...s})))
      .sort((a,b)=>a.molds.length-b.molds.length||a.molds.reduce((n,m)=>n+m.ancho_mm*m.alto_mm,0)-b.molds.reduce((n,m)=>n+m.ancho_mm*m.alto_mm,0))[0];
    const rescueSize=rescue.sizes.slice().sort((a,b)=>a.molds.reduce((n,m)=>n+m.ancho_mm*m.alto_mm*(m.qty_per_unit||1),0)-b.molds.reduce((n,m)=>n+m.ancho_mm*m.alto_mm*(m.qty_per_unit||1),0))[0];
    for(const fixed of [false,true]){
      await page.evaluate(async({primary,rescue,rescueSize,fixed})=>{
        await DoliopWorkspace.newDraft();
        NestingTextil.gestorProductos.establecerTallaActiva(primary.key,primary.size);
        NestingTextil.gestorProductos.establecerTallaActiva(rescue.key,rescueSize.size);
        seleccionarProductoPrincipal(primary.key);seleccionarProductoRelleno(rescue.key);
        sincronizarCantidadP1(1);onCambioCantidad(1);_moldesSecundariosIds=[primary.molds.at(-1).id];
        await cargarTelasDesdeInventario();const material=_telasDisponibles.find(t=>t.rolls?.some(r=>r.longDisponible>0));
        if(!material)throw Error('Se requiere un rollo disponible para esta prueba.');
        const roll=material.rolls.find(r=>r.longDisponible>0),width=Math.min(148,Number(roll.anchoRollo)-2);
        const height=Math.max(100,Math.ceil(Math.max(...primary.molds.concat(rescueSize.molds).map(m=>m.alto_mm))/10*2));
        for(const id of ['principal','secundaria'])Object.assign(_lienzosFase3[id],{measurement:'useful',telaId:material.id,rollId:String(roll.id),ancho:width,largo:height,lateral:2,superior:1,inferior:1,hilo:'libre',respetarHilo:false});
        _lienzosFase3.secondaryEnabled=true;_lienzosFase3.active='principal';cargarEditorLienzo();
        _modoMaxRelleno=!fixed;_cantFijaRelleno=1;_rotacionesRelleno=2;
        document.getElementById('inputIteraciones').value='1';document.getElementById('inputSpacing').value='0.2';
        document.getElementById('chkR15').checked=false;document.getElementById('chkRedondeoLienzo').checked=false;
        document.getElementById('selMotor').value=fixed?'svgnest':'deepnest';document.getElementById('inputReturnStripThreshold').value='100';
        irAFase(4);await DoliopWorkspace.flush();
      },{primary,rescue,rescueSize,fixed});
      await page.evaluate(()=>lanzarNestingDesdeUI());
      const started=await page.evaluate(()=>DoliopJobs.state);assert.ok(started?.uid);
      // Completing while looking at rules must not require a notification to reopen the result.
      await page.evaluate(async()=>{irAFase(4);await DoliopWorkspace.flush();});
      await page.waitForFunction(()=>document.getElementById('dockTerminalLogs').textContent.includes('Fase 1'),null,{timeout:60000});
      const live=await page.evaluate(()=>({lines:document.getElementById('dockTerminalLogs').children.length,text:document.getElementById('dockTerminalLogs').textContent}));
      assert.ok(live.lines>3);
      await go('doliop-productos.html');
      await page.waitForFunction(()=>DoliopJobs.state&&!['running','saving'].includes(DoliopJobs.state.state),null,{timeout:300000});
      const done=await page.evaluate(()=>DoliopJobs.state);assert.equal(done.uid,started.uid);assert.equal(done.state,'done',done.error);
      await go('doliop-nesting.html');await page.evaluate(()=>irAFase(4));
      await page.locator('#stepTab5').click();
      await page.waitForFunction(()=>DoliopWorkspace.resultId===DoliopJobs.state.history_id&&!document.getElementById('cutResults').hidden);
      const detail=await page.evaluate(id=>DoliOpHistory.detail(id),done.history_id);
      assert.equal(detail.data.requested,1);assert.equal(detail.data.produced,1);
      assert.ok(detail.data.logs.length>live.lines);
      await page.waitForFunction(n=>document.getElementById('dockTerminalLogs').children.length===n,detail.data.logs.length);
      assert.equal(detail.data.snapshot.templates.length,2);
      const templates=detail.data.snapshot.templates;
      if(!fixed)templates.forEach(t=>assert.ok(t.rescue>0,'Debe existir rescate confirmado en ambos lienzos compatibles.'));
      else assert.equal(detail.data.snapshot.rescueUnits,1);
      const request=detail.data.requests.find(r=>r.priority===2);
      request.molds.forEach(m=>assert.deepEqual(m.fabrics,['principal','secundaria']));
      // Independently count every P2 panel in the serialized final SVGs, with physical repetitions.
      const panelCounts=await page.evaluate(({templates,molds})=>Object.fromEntries(molds.map(m=>[m.key,templates.reduce((n,t)=>{
        const svg=new DOMParser().parseFromString(t.svg,'image/svg+xml').documentElement;
        return n+[...svg.querySelectorAll('[data-molde], [data-piece-id]')].filter(p=>(p.getAttribute('data-molde')||p.getAttribute('data-piece-id'))===m.key&&p.style.display!=='none'&&!p.classList.contains('hole')).length*t.repetitions;
      },0)])),{templates,molds:request.molds});
      request.molds.forEach(m=>assert.equal(panelCounts[m.key],detail.data.snapshot.rescueUnits*m.quantity));
      await page.locator('#cutSavePlan').click();
      await page.waitForFunction(()=>!document.getElementById('cutConfirmSave').disabled);
      await page.locator('#cutConfirmSave').click();
      await page.waitForFunction(()=>document.getElementById('cutSaveStatus').textContent.includes('en SQLite')||document.getElementById('cutSaveError').textContent&&!document.getElementById('cutConfirmSave').disabled);
      assert.ok(await page.locator('#cutSaveStatus').textContent().then(t=>t.includes('en SQLite')),await page.locator('#cutSaveError').textContent());
      const sqlPanels=await page.evaluate(async id=>(await DoliOpDBService.getDb()).select('SELECT dc.idMolde AS mold,SUM(dc.cantidad) AS quantity FROM DetalleCorte dc JOIN Lienzo l ON l.idLienzo=dc.idLienzo WHERE l.idEjecucion=$1 AND dc.etapa=2 GROUP BY dc.idMolde',[id]),done.history_id);
      request.molds.forEach(m=>assert.equal(sqlPanels.find(row=>String(row.mold)===m.key)?.quantity,detail.data.snapshot.rescueUnits*m.quantity));
      await page.locator('#cutProcessLog').click();assert.ok(await page.locator('#dockTerminalLogs').textContent().then(t=>t.includes('RESULTADO DEL PROCESO')));await page.locator('#closeProcessLog').click();
      runs.push({uid:done.uid,id:done.history_id,engine:detail.data.engine,liveLines:live.lines,finalLines:detail.data.logs.length,
        templates:templates.map(t=>({fabric:t.fabric,repetitions:t.repetitions,primary:t.units,rescue:t.rescue})),rescue:detail.data.snapshot.rescueUnits,panelCounts,sqlPanels});
      await page.screenshot({path:path.join(output,'nesting-result-'+(fixed?'fixed':'all-canvases')+'.png')});
    }
    // A previous completed request can still be recovered when the in-memory job is a different one.
    await page.evaluate(async uid=>{const draft=await DoliOpDBService.SettingsService.get('nesting.workspace');
      await DoliOpDBService.SettingsService.set('nesting.workspace',{...draft,phase:4,resultId:null,jobUid:uid});},runs[0].uid);
    await page.goto(new URL('/doliop-nesting.html',page.url()).href);await ready();
    await page.locator('#stepTab5').click();await page.waitForFunction(id=>DoliopWorkspace.resultId===id,runs[0].id);
    assert.equal(await page.locator('#dockTerminalLogs .log-line').count(),runs[0].finalLines);
    await page.locator('.job-bell').click();await page.waitForFunction(()=>DoliopJobs.state.seen);
    assert.equal(await page.locator('#dockTerminalLogs .log-line').count(),runs[0].finalLines);
    await page.locator('.job-close').click();
    assert.deepEqual(await counts(),before);assert.deepEqual(errors,[]);
    fs.writeFileSync(path.join(output,'desktop-nesting-progress.json'),JSON.stringify({version,primary:{name:primary.name,size:primary.size},rescue:{name:rescue.name,size:rescueSize.size},before,after:await counts(),runs,errors},null,2));
    console.log('Tauri '+version+': mensajes en vivo y después de navegar; paso 5 recupera ambos pedidos; P2 completo en dos lienzos y meta global; SQLite y stock verificados.');
  }finally{
    if(backup&&!await page.evaluate(()=>DoliopJobs.active).catch(()=>true)){
      await page.evaluate(async({draft})=>{await DoliopWorkspace.flush();if(draft===null)await (await DoliOpDBService.getDb()).execute('DELETE FROM Configuracion WHERE clave=$1',['nesting.workspace']);else await DoliOpDBService.SettingsService.set('nesting.workspace',draft);},backup);
      await page.goto(new URL('/doliop-nesting.html',page.url()).href);
    }
    await browser.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
