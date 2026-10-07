// Visual checks run in the packaged Tauri WebView against its real SQLite catalog.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.DOLIOP_PLAYWRIGHT_MODULE||'playwright');
const version=require('../package.json').version,output=path.resolve('output/verification/v'+version);
fs.mkdirSync(output,{recursive:true});
(async()=>{
  const browser=await chromium.connectOverCDP(process.env.DOLIOP_CDP_ENDPOINT||'http://127.0.0.1:9225');
  const page=browser.contexts()[0].pages().find(p=>!p.url().includes('engine-host')),errors=[],checks=[];
  page.on('pageerror',e=>errors.push(e.message));
  const ready=async()=>{await page.waitForFunction(()=>window.DoliopJobs&&window.__DOLIOP_CATALOG_READY__);await page.evaluate(async()=>{await __DOLIOP_CATALOG_READY__;await window.DoliopWorkspace?.ready;await DoliopJobs.ready;});};
  const settle=()=>page.evaluate(async()=>{
    // Inherited colors can start a child transition after the parent finishes.
    for(let pass=0;pass<12;pass++){
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      const active=document.getAnimations().filter(a=>a.playState==='running'&&a.effect?.getComputedTiming().iterations!==Infinity);
      if(!active.length)return;await Promise.all(active.map(a=>a.finished.catch(()=>{})));
    }
    throw Error('La interfaz no terminó sus animaciones.');
  });
  const go=async route=>{await page.evaluate(route=>DoliopDesktop.navigate(route),route);await page.waitForURL('**/'+route);await ready();await settle();};
  const snapshot=()=>page.evaluate(async()=>{const db=await DoliOpDBService.getDb();return {physical:(await db.select('PRAGMA database_list')).find(r=>r.name==='main').file,
    counts:(await db.select('SELECT (SELECT COUNT(*) FROM Producto WHERE activo=1) products,(SELECT COUNT(*) FROM Molde WHERE activo=1) molds,(SELECT COUNT(*) FROM Ejecucion) reports,(SELECT SUM(restante) FROM Rollo WHERE activo=1) stock,(SELECT COUNT(*) FROM MovimientoRollo) movements'))[0]};});
  const contrast=()=>page.evaluate(()=>{
    const ctx=document.createElement('canvas').getContext('2d');ctx.canvas.width=ctx.canvas.height=1;
    const rgba=color=>{ctx.clearRect(0,0,1,1);ctx.fillStyle=color;ctx.fillRect(0,0,1,1);return Array.from(ctx.getImageData(0,0,1,1).data);};
    const composite=(a,b)=>a.slice(0,3).map((v,i)=>v*a[3]/255+b[i]*(1-a[3]/255));
    const luminance=c=>c.map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;}).reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i],0);
    const background=el=>{const chain=[];for(let p=el;p;p=p.parentElement)chain.unshift(p);return chain.reduce((color,p)=>composite(rgba(getComputedStyle(p).backgroundColor),color),[255,255,255]);};
    const bad=[],overflow=[];let tested=0;
    for(const el of document.querySelectorAll('button,a,select,label,dt,dd,small,p,h1,h2,h3,span,strong')){
      const rect=el.getBoundingClientRect(),css=getComputedStyle(el),text=el.textContent.trim();
      if(!rect.width||!rect.height||rect.bottom<0||rect.top>innerHeight||!text||css.visibility==='hidden'||Number(css.opacity)<1||el.disabled||el.closest('[disabled],[aria-hidden=true]'))continue;
      if(el.children.length&&el.tagName!=='SELECT')continue;
      if(el.closest('svg')||el.classList.contains('sidebar-theme-swatch')||el.classList.contains('sr-only')||el.classList.contains('fabric-spec-sep'))continue;
      const fg=composite(rgba(css.color),background(el)),bg=background(el),l=[luminance(fg),luminance(bg)].sort((a,b)=>b-a),ratio=(l[0]+.05)/(l[1]+.05);
      tested++;if(ratio<4.5&&!(parseFloat(css.fontSize)>=24||parseFloat(css.fontSize)>=18.66&&Number(css.fontWeight)>=700)&&!el.closest('.nesting-sidebar'))bad.push({id:el.id,cls:el.className,text:text.slice(0,70),ratio:Math.round(ratio*100)/100,color:css.color,bg:css.backgroundColor});
      if(el.scrollWidth>el.clientWidth+2&&css.overflowX!=='auto'&&css.textOverflow!=='ellipsis'&&el.tagName!=='SELECT'&&!(css.width==='0px'||css.clipPath==='inset(50%)'))overflow.push({id:el.id,cls:el.className,text:text.slice(0,90)});
    }
    return {theme:document.documentElement.dataset.theme,tested,bad,overflow,bodyOverflow:document.documentElement.scrollWidth>innerWidth+2};
  });
  let settings;
  try{
    await ready();assert.equal(await page.evaluate(()=>__TAURI__.app.getVersion()),version);
    assert.ok(!['running','saving','save_error'].includes((await page.evaluate(()=>DoliopJobs.state))?.state));
    settings=await page.evaluate(async()=>Object.fromEntries(await Promise.all(['nesting.workspace','appearance.theme'].map(async k=>[k,await DoliOpDBService.SettingsService.get(k)]))));
    const before=await snapshot();await go('doliop-nesting.html');await page.evaluate(()=>irAFase(1));
    await page.setViewportSize({width:1440,height:960});
    assert.equal(await page.locator('#containerTallaPillsFase1 select').count(),1);
    assert.equal(await page.locator('#panelDetalleProducto .spec-chip').count(),2);
    await page.locator('#inputCantidadFase1').fill('123');await page.locator('#orderReview').click();
    await page.waitForFunction(()=>document.getElementById('nestingOrderDialog').open);
    assert.match(await page.locator('#nestingOrderBody').innerText(),/123 prendas/);
    assert.doesNotMatch(await page.locator('#bottomFloatingOrderStrip').innerText(),/Por calcular/);
    await page.screenshot({path:path.join(output,'order-review.png')});await page.locator('#orderReviewClose').click();
    for(const route of ['doliop-bento-dashboard.html','doliop-productos.html','doliop-rollos.html','doliop-reportes.html','doliop-nesting.html']){
      if(!page.url().endsWith(route))await go(route);
      if(route.includes('reportes')){await page.waitForFunction(()=>document.querySelectorAll('.report-record').length>0);await page.locator('.report-record').first().click();await page.waitForFunction(()=>!document.getElementById('reportContent').hidden);assert.equal(await page.locator('#reportJson').count(),0);}
      const phases=route.includes('nesting')?[1,2,3,4,5]:[0];
      for(const phase of phases){
        if(phase)await page.evaluate(phase=>irAFase(phase),phase);
        for(const theme of ['dark','light','warm','cold']){
          await page.evaluate(theme=>DoliopPreferences.applyTheme(theme),theme);await settle();
          checks.push({route,phase,...await contrast()});
          if(route.includes('nesting')&&[1,2,3].includes(phase)&&['dark','light'].includes(theme))await page.screenshot({path:path.join(output,'nesting-'+phase+'-'+theme+'.png')});
        }
      }
    }
    await page.evaluate(()=>irAFase(2));
    for(const width of [1100,1920]){
      await page.setViewportSize({width,height:960});await settle();
      for(const phase of [1,2,3]){await page.evaluate(phase=>irAFase(phase),phase);await settle();checks.push({route:'responsive-'+width,phase,...await contrast()});}
    }
    await page.setViewportSize({width:1440,height:960});await page.evaluate(()=>irAFase(2));await settle();
    const original=await page.evaluate(()=>{const g=NestingTextil.gestorProductos,m=g.obtenerMoldesPorTalla(_productoActivoKey,g.obtenerTallaActiva(_productoActivoKey))[0];return {id:m.id,name:m.nombre,width:m.ancho_cm,path:m.svgPath};});
    await page.evaluate(()=>{const g=NestingTextil.gestorProductos,m=g.obtenerMoldesPorTalla(_productoActivoKey,g.obtenerTallaActiva(_productoActivoKey))[0];m.nombre='Molde delantero de prenda con refuerzo y costura compartida · nombre largo para revisión de disposición';renderizarGaleriaMoldes();});
    await settle();const longNames=await contrast();checks.push({route:'long-mold-name',phase:2,...longNames});
    await page.screenshot({path:path.join(output,'molds-long-name.png')});
    await page.evaluate(original=>{const g=NestingTextil.gestorProductos,m=g.obtenerMoldesPorTalla(_productoActivoKey,g.obtenerTallaActiva(_productoActivoKey)).find(m=>m.id===original.id);m.nombre=original.name;if(m.ancho_cm!==original.width||m.svgPath!==original.path)throw Error('Se alteró la geometría');renderizarGaleriaMoldes();},original);
    await page.locator('#gridMoldesPrenda .fabric-switch-btn').nth(1).click();
    assert.equal(await page.locator('#gridMoldesPrenda .fabric-switch-btn').nth(1).getAttribute('aria-pressed'),'true');
    await page.locator('#gridMoldesPrenda .fabric-switch-btn').first().click();
    await page.locator('#orderEditSize').click();await page.locator('#containerTallaPillsFase1Select').selectOption({index:1});
    const chosen=await page.locator('#containerTallaPillsFase1Select').inputValue();assert.equal(await page.locator('#bottomStripTalla').innerText(),chosen);
    const rescueSize=await page.evaluate(()=>_productoRellenoKey?NestingTextil.gestorProductos.obtenerTallaActiva(_productoRellenoKey):null);
    await page.evaluate(()=>irAFase(2));await page.locator('#gridMoldesPrenda .fabric-switch-btn').nth(1).click();
    const assignments=await page.evaluate(()=>_moldesSecundariosIds.slice());
    await go('doliop-bento-dashboard.html');await go('doliop-nesting.html');
    assert.equal(await page.locator('#containerTallaPillsFase1Select').inputValue(),chosen);
    assert.equal(await page.evaluate(()=>NestingTextil.gestorProductos.obtenerTallaActiva(_productoActivoKey)),chosen);
    assert.equal(await page.evaluate(()=>_productoRellenoKey?NestingTextil.gestorProductos.obtenerTallaActiva(_productoRellenoKey):null),rescueSize);
    assert.deepEqual(await page.evaluate(()=>_moldesSecundariosIds),assignments);
    const record=await page.evaluate(async()=>{const db=await DoliOpDBService.getDb();return (await db.select("SELECT id FROM v_reportes WHERE estado='COMPLETADO' ORDER BY id DESC LIMIT 1"))[0].id;});
    await page.evaluate(async id=>{await DoliopJobs.loadResult(id);irAFase(5);},record);await settle();
    const summary=await page.evaluate(()=>DoliopNestingView.orderSummary());assert.ok(summary.meters>0);
    assert.match(await page.locator('#bottomStripMetraje').innerText(),/m$/);
    await page.locator('#orderReview').click();
    if(summary.requests.length)assert.match(await page.locator('#nestingOrderBody').innerText(),new RegExp(summary.requests[0].name));
    await page.locator('#orderReviewClose').click();
    await page.locator('#cutDownloadPlan').click();await page.waitForURL('**/doliop-reportes.html?id='+record);await ready();
    assert.equal(await page.locator('#reportJson').count(),0);
    const after=await snapshot();assert.deepEqual(after,before);assert.deepEqual(errors,[]);
    fs.writeFileSync(path.join(output,'desktop-ui-quality.json'),JSON.stringify({version,before,after,summary,checks,errors},null,2));
    const failures=checks.filter(c=>c.bad.length||c.overflow.length||c.bodyOverflow);
    if(failures.length){console.log(JSON.stringify(failures,null,2));throw Error('Hay contrastes o desbordamientos pendientes.');}
    console.log('Tauri '+version+': pedido editable, tallas compactas, medidas precisas, telas legibles y reporte SQL sin JSON; cuatro temas verificados.');
  }finally{
    if(settings){await page.evaluate(async settings=>{await window.DoliopWorkspace?.flush();for(const [k,v] of Object.entries(settings))await DoliOpDBService.SettingsService.set(k,v);},settings);await page.goto(new URL('/doliop-nesting.html',page.url()).href);await ready();}
    await browser.close();
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
