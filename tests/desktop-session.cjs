// Exercises the actual native engine repeatedly; never confirms a physical cut.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.DOLIOP_PLAYWRIGHT_MODULE||'playwright');
const version=require('../package.json').version,output=path.resolve('output/verification/v'+version);
fs.mkdirSync(output,{recursive:true});
(async()=>{
  let browser;
  for(let attempt=0;attempt<10;attempt++){
    try{browser=await chromium.connectOverCDP(process.env.DOLIOP_CDP_ENDPOINT||'http://127.0.0.1:9224');break;}
    catch(error){if(attempt===9)throw error;await new Promise(r=>setTimeout(r,500));}
  }
  const context=browser.contexts()[0],page=context.pages().find(p=>!p.url().includes('engine-host'));
  const errors=[],runs=[],navigation=[];let backup;
  page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.dismiss());
  await context.addInitScript(()=>{
    const NativeWorker=window.Worker,live=new Set();window.__qaLiveWorkers=live;window.__qaWorkersStarted=0;
    window.Worker=new Proxy(NativeWorker,{construct(target,args){
      const worker=new target(...args),terminate=worker.terminate.bind(worker);live.add(worker);window.__qaWorkersStarted++;
      worker.terminate=()=>{live.delete(worker);terminate();};return worker;
    }});
    window.__qaPaintThemes=[];
    new MutationObserver(()=>{const theme=document.documentElement?.dataset.theme;if(theme&&window.__qaPaintThemes.at(-1)!==theme)window.__qaPaintThemes.push(theme);})
      .observe(document,{childList:true,subtree:true,attributes:true,attributeFilter:['data-theme']});
  });
  const ready=async()=>{
    await page.waitForFunction(()=>window.DoliopJobs);
    await page.evaluate(async()=>{await __DOLIOP_CATALOG_READY__;await window.DoliopWorkspace?.ready;await DoliopJobs.ready;});
  };
  const go=async(route,full=true)=>{
    await page.waitForFunction(()=>window.DoliopDesktop);
    await page.evaluate(route=>DoliopDesktop.navigate(route),route);await page.waitForURL('**/'+route);
    if(full)await ready();
  };
  const configure=async(key,quantity,engine='svgnest')=>{
    await page.evaluate(async({key,quantity,engine})=>{
      await DoliopWorkspace.newDraft();seleccionarProductoPrincipal(key);seleccionarProductoRelleno('');
      sincronizarCantidadP1(quantity);onCambioCantidad(quantity);_moldesSecundariosIds=[];
      const molds=NestingTextil.gestorProductos.obtenerTodosLosProductos()[key].moldes;
      const width=Math.max(50,Math.min(150,Math.ceil(Math.max(...molds.map(m=>m.ancho_mm))/10*2)));
      const height=Math.max(80,Math.ceil(molds.reduce((n,m)=>n+m.alto_mm*(m.qty_per_unit||1),0)/10*1.8));
      Object.assign(_lienzosFase3.principal,{ancho:width,largo:height});cargarEditorLienzo();irAFase(4);
      document.getElementById('inputIteraciones').value='1';document.getElementById('inputSpacing').value='0.2';
      document.getElementById('chkR15').checked=false;document.getElementById('chkRedondeoLienzo').checked=false;
      document.getElementById('selMotor').value=engine;document.getElementById('inputReturnStripThreshold').value='0';
      await DoliopWorkspace.flush();
    },{key,quantity,engine});
  };
  const launch=async()=>{const before=await page.evaluate(()=>DoliopJobs.state?.uid);await page.evaluate(()=>lanzarNestingDesdeUI());
    const job=await page.evaluate(()=>DoliopJobs.state);assert.ok(job?.uid&&job.uid!==before,'El lanzamiento debe crear una ejecución nueva.');return job;};
  const finish=async(started,state='done')=>{
    await page.waitForFunction(()=>DoliopJobs.state&&!['running','saving'].includes(DoliopJobs.state.state),null,{timeout:180000});
    const job=await page.evaluate(()=>DoliopJobs.state);assert.equal(job.uid,started.uid);assert.equal(job.state,state,job.error);
    const engine=context.pages().find(p=>p.url().includes('engine-host'));assert.ok(engine);
    await engine.waitForFunction(()=>window.__qaLiveWorkers.size===0);
    runs.push({...job,workers:await engine.evaluate(()=>({live:__qaLiveWorkers.size,started:__qaWorkersStarted}))});return job;
  };
  try{
    await ready();assert.equal(await page.evaluate(()=>__TAURI__.app.getVersion()),version);
    assert.ok(!await page.evaluate(()=>DoliopJobs.active),'No se interrumpe un cálculo del usuario.');
    backup=await page.evaluate(async()=>{
      const s=DoliOpDBService.SettingsService,db=await DoliOpDBService.getDb();
      return {settings:Object.fromEntries(await Promise.all(['nesting.workspace','appearance.theme'].map(async k=>[k,await s.get(k)]))),
        stock:(await db.select('SELECT SUM(restante) AS stock FROM Rollo WHERE activo=1'))[0].stock};
    });
    // A cold first paint must not overwrite the SQLite preference on startup.
    await page.evaluate(async()=>{await DoliopPreferences.setTheme('dark');window.name='';});
    await page.goto(new URL('/doliop-bento-dashboard.html',page.url()).href);await ready();
    assert.equal(await page.evaluate(()=>DoliOpDBService.SettingsService.get('appearance.theme')),'dark');
    assert.equal(await page.evaluate(()=>document.documentElement.dataset.theme),'dark');
    for(const theme of ['dark','light']){
      await page.evaluate(theme=>DoliopPreferences.setTheme(theme),theme);
      for(const route of ['doliop-productos.html','doliop-rollos.html','doliop-reportes.html','doliop-nesting.html','doliop-bento-dashboard.html']){
        await go(route,false);await page.waitForFunction(()=>window.DoliopDesktop);
        const paint=await page.evaluate(()=>({theme:document.documentElement.dataset.theme,paints:__qaPaintThemes,
          opacity:getComputedStyle(document.querySelector('.desktop-workspace')).opacity,background:getComputedStyle(document.body).backgroundColor}));
        assert.equal(paint.theme,theme);assert.ok(paint.paints.every(t=>t===theme));assert.equal(paint.opacity,'1');
        assert.notEqual(paint.background,'rgba(0, 0, 0, 0)');navigation.push({route,...paint});
      }
    }
    await ready();await go('doliop-nesting.html');
    const products=await page.evaluate(()=>Object.entries(NestingTextil.gestorProductos.obtenerTodosLosProductos())
      .filter(([,p])=>p.moldes?.length).sort((a,b)=>a[1].moldes.length-b[1].moldes.length).map(([key,p])=>({key,name:p.nombre})));
    assert.ok(products.length>=2);
    for(const [index,product] of products.slice(0,2).entries()){
      const quantity=index+1;await configure(product.key,quantity,index?'deepnest':'svgnest');
      assert.equal(await page.locator('#cutResults').isVisible(),false);
      const started=await launch();await go('doliop-bento-dashboard.html');const job=await finish(started);
      await go('doliop-nesting.html');await page.waitForFunction(()=>!document.getElementById('cutResults').hidden);
      const detail=await page.evaluate(id=>DoliOpHistory.detail(id),job.history_id);
      assert.equal(detail.data.product,product.name);assert.equal(detail.data.requested,quantity);assert.equal(detail.data.produced,quantity);
      assert.ok(await page.locator('#cutJobName').textContent().then(t=>t.includes(product.name)));
      await page.locator('#btnNuevoProcesoTop').click();
      await page.waitForFunction(()=>DoliopWorkspace.resultId===null&&document.getElementById('cutResults').hidden);
      assert.equal(await page.locator('#inputCantidad').inputValue(),'1');assert.equal(await page.locator('#cutSheet svg').count(),0);
      await go('doliop-productos.html');await go('doliop-nesting.html');assert.equal(await page.locator('#cutResults').isVisible(),false);
    }
    await configure(products[0].key,40);await page.locator('#inputIteraciones').fill('30');
    const cancelled=await launch(),engine=context.pages().find(p=>p.url().includes('engine-host'));
    await engine.waitForFunction(()=>__qaLiveWorkers.size>0);await page.evaluate(()=>DoliopJobs.cancel());await finish(cancelled,'cancelled');
    await configure(products[1].key,1);
    // Test a worker-side fit failure after normal UI preparation, without changing the real catalog.
    await page.evaluate(()=>{const start=DoliopJobs.start;DoliopJobs.start=request=>{
      DoliopJobs.start=start;for(const [fabric,canvas] of Object.entries(request.input.telas)){
        canvas.ancho=1;canvas.alto=1;
        Object.assign(request.record.canvases[fabric],{ancho:0.1,largo:0.1});
        Object.assign(request.context.persistence.canvases[fabric],{ancho:0.1,largo:0.1});
      }return start(request);
    };});
    const failed=await launch();await finish(failed,'error');
    await configure(products[0].key,1);const recovered=await launch();await finish(recovered);
    await page.waitForFunction(()=>!document.getElementById('cutResults').hidden);
    const windows=await page.evaluate(async()=> (await __TAURI__.webviewWindow.getAllWebviewWindows()).map(w=>w.label));
    assert.equal(windows.filter(w=>w==='nesting-engine').length,1);
    const stock=await page.evaluate(async()=> (await (await DoliOpDBService.getDb()).select('SELECT SUM(restante) AS stock FROM Rollo WHERE activo=1'))[0].stock);
    assert.equal(stock,backup.stock);assert.deepEqual(errors,[]);
    await page.screenshot({path:path.join(output,'session-final.png')});
    fs.writeFileSync(path.join(output,'desktop-session.json'),JSON.stringify({version,navigation,products:products.slice(0,2),runs,windows,stock,errors},null,2));
    console.log('Tauri '+version+': navegación rápida en dos temas; dos productos y perfiles, cancelación, error y nueva ejecución; workers liberados y stock intacto.');
  }finally{
    if(backup&&!await page.evaluate(()=>DoliopJobs.active).catch(()=>true)){
      await page.evaluate(async saved=>{const db=await DoliOpDBService.getDb();for(const [key,value] of Object.entries(saved)){
        if(value===null)await db.execute('DELETE FROM Configuracion WHERE clave=$1',[key]);else await DoliOpDBService.SettingsService.set(key,value);
      }if(saved['appearance.theme'])DoliopPreferences.applyTheme(saved['appearance.theme']);},backup.settings);
      await page.goto(new URL('/doliop-bento-dashboard.html',page.url()).href);
    }
    await browser.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
