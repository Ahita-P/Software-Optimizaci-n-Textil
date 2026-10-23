// Checks the rendered sheet, not only the SVG viewport, in the real Tauri build.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.DOLIOP_PLAYWRIGHT_MODULE||'playwright');
const version=require('../package.json').version,output=path.resolve('output/verification/v'+version);
fs.mkdirSync(output,{recursive:true});
(async()=>{
  const browser=await chromium.connectOverCDP(process.env.DOLIOP_CDP_ENDPOINT||'http://127.0.0.1:9225');
  const page=browser.contexts()[0].pages().find(p=>!p.url().includes('engine-host')),errors=[],checks=[];
  page.on('pageerror',e=>errors.push(e.message));let original;
  const ready=async()=>{await page.waitForFunction(()=>window.DoliopWorkspace);await page.evaluate(async()=>{await __DOLIOP_CATALOG_READY__;await DoliopWorkspace.ready;await DoliopJobs.ready;});};
  const settle=()=>page.evaluate(async()=>{
    for(let pass=0;pass<12;pass++){
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      const active=document.getAnimations().filter(a=>a.playState==='running'&&a.effect?.getComputedTiming().iterations!==Infinity);
      if(!active.length)return;await Promise.all(active.map(a=>a.finished.catch(()=>{})));
    }
  });
  const stock=()=>page.evaluate(async()=>{const db=await DoliOpDBService.getDb();return (await db.select('SELECT (SELECT COUNT(*) FROM Producto WHERE activo=1) products,(SELECT COUNT(*) FROM Molde WHERE activo=1) molds,(SELECT COUNT(*) FROM Ejecucion) reports,(SELECT SUM(restante) FROM Rollo WHERE activo=1) stock,(SELECT COUNT(*) FROM MovimientoRollo) movements'))[0];});
  try{
    await page.waitForFunction(()=>window.DoliopDesktop&&window.DoliopJobs&&window.__DOLIOP_CATALOG_READY__);
    await page.evaluate(async()=>{await __DOLIOP_CATALOG_READY__;await DoliopJobs.ready;});
    if(!page.url().endsWith('/doliop-nesting.html')){
      await page.evaluate(()=>DoliopDesktop.navigate('doliop-nesting.html'));
      await page.waitForURL('**/doliop-nesting.html');
    }
    await ready();assert.equal(await page.evaluate(()=>__TAURI__.app.getVersion()),version);
    assert.ok(!['running','saving','save_error'].includes((await page.evaluate(()=>DoliopJobs.state))?.state));
    original=await page.evaluate(async()=>({draft:await DoliOpDBService.SettingsService.get('nesting.workspace'),theme:document.documentElement.dataset.theme}));
    const before=await stock();await page.evaluate(()=>{
      const molds=NestingTextil.gestorProductos.obtenerMoldesPorTalla(_productoActivoKey,NestingTextil.gestorProductos.obtenerTallaActiva(_productoActivoKey));
      if(molds.length<2)throw Error('La prueba requiere dos moldes principales.');
      _moldesSecundariosIds=[String(molds[0].id)];actualizarResumenSidebarFase3();irAFase(3);
    });
    for(const width of [1100,1440,1920]){
      await settle();
      await page.setViewportSize({width,height:1080});
      for(const theme of ['dark','light','warm','cold']){
        await page.evaluate(theme=>DoliopPreferences.applyTheme(theme),theme);
        for(const key of ['principal','secundaria']){
          await page.evaluate(key=>seleccionarLienzoFase3(key),key);await page.locator('#rollSimulatorStage').scrollIntoViewIfNeeded();
          const result=await page.evaluate(()=>{
            const stage=document.getElementById('rollSimulatorStage'),svg=stage.querySelector('svg'),rect=svg.querySelector('rect'),useful=svg.querySelectorAll('rect')[1];
            const s=stage.getBoundingClientRect(),r=rect.getBoundingClientRect(),u=useful.getBoundingClientRect(),config=_lienzosFase3[_lienzosFase3.active];
            const sx=s.x+s.width/2,sy=s.y+s.height/2;
            return {canvas:_lienzosFase3.active,expected:DoliopCanvases.gross(config),usefulExpected:DoliopCanvases.geometry(config),
              offsetX:r.x+r.width/2-sx,offsetY:r.y+r.height/2-sy,grossRatio:r.width/r.height,usefulRatio:u.width/u.height,
              contained:r.left>=s.left&&r.right<=s.right&&r.top>=s.top&&r.bottom<=s.bottom,
              svgPosition:getComputedStyle(svg).position,labels:[...svg.querySelectorAll('text')].map(t=>t.textContent)};
          });
          assert.ok(Math.abs(result.offsetX)<1&&Math.abs(result.offsetY)<1,'Lienzo descentrado: '+JSON.stringify(result));
          assert.ok(Math.abs(result.grossRatio-result.expected.ancho/result.expected.largo)<.0001);
          assert.ok(Math.abs(result.usefulRatio-result.usefulExpected.ancho/result.usefulExpected.largo)<.0001);
          assert.ok(result.contained);checks.push({width,theme,...result});
          if(width===1920&&theme==='dark')await page.screenshot({path:path.join(output,'canvas-'+key+'-centered.png')});
        }
      }
    }
    assert.deepEqual(await stock(),before);assert.deepEqual(errors,[]);
    fs.writeFileSync(path.join(output,'desktop-canvas-preview.json'),JSON.stringify({version,before,checks,errors},null,2));
    console.log('Tauri '+version+': ambos lienzos centrados y proporcionales en 24 vistas; inventario y ejecuciones conservados.');
  }finally{
    if(original){await page.evaluate(async original=>{await DoliopWorkspace.flush();await DoliOpDBService.SettingsService.set('nesting.workspace',original.draft);DoliopPreferences.applyTheme(original.theme);},original);
      await page.goto(new URL('/doliop-nesting.html',page.url()).href);await ready();}
    await browser.close();
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
