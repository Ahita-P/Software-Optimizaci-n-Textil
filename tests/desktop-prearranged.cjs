// Isolated QA imports: remove only this run's own rows; never confirm a physical cut.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.DOLIOP_PLAYWRIGHT_MODULE||'playwright');
const out=path.resolve('output/verification/prearranged');fs.mkdirSync(out,{recursive:true});
const prefix='QA-SVG-'+Date.now();
(async()=>{
 const browser=await chromium.connectOverCDP('http://127.0.0.1:9225'),page=browser.contexts()[0].pages().find(p=>!p.url().includes('engine-host'));
 const errors=[];page.on('pageerror',e=>errors.push(e.message));let backup,baseline,ids=[];
 const ready=async()=>{await page.waitForFunction(()=>window.DoliOpDBService&&window.DoliopJobs);await page.evaluate(async()=>{await __DOLIOP_CATALOG_READY__;await DoliopJobs.ready;await window.DoliopWorkspace?.ready;});};
 const counts=()=>page.evaluate(async()=>(await (await DoliOpDBService.getDb()).select('SELECT (SELECT COUNT(*) FROM Producto WHERE activo=1) products,(SELECT COUNT(*) FROM Ejecucion) executions,(SELECT SUM(restante) FROM Rollo WHERE activo=1) stock,(SELECT COUNT(*) FROM MovimientoRollo) movements'))[0]);
 const job=()=>page.evaluate(()=>__TAURI__.core.invoke('nesting_job_state'));
 const finish=async()=>{const deadline=Date.now()+180000;while(Date.now()<deadline){const j=await job();if(j&&['done','error','save_error'].includes(j.state))return j;await new Promise(r=>setTimeout(r,350));}throw Error('El trabajo de prueba no terminó dentro del tiempo de QA.');};
 const file=path.join(out,'native-input.svg');fs.writeFileSync(file,'<svg xmlns="http://www.w3.org/2000/svg" width="1500mm" height="2500mm" viewBox="0 0 1500 2500">'+Array.from({length:10},(_,i)=>'<rect x="'+(i%5)*200+'" y="'+Math.floor(i/5)*200+'" width="100" height="100"/>').join('')+'</svg>');
 try{
  await ready();assert.ok(!['running','saving','save_error'].includes((await job())?.state));
  backup=await page.evaluate(async()=>({workspace:await DoliOpDBService.SettingsService.get('nesting.workspace'),theme:document.documentElement.dataset.theme}));baseline=await counts();
  await page.goto(new URL('/doliop-nesting.html',page.url()).href);await ready();
  const physical=await page.evaluate(async()=>(await (await DoliOpDBService.getDb()).select('PRAGMA database_list')).find(r=>r.name==='main').file);assert.match(physical,/AppData[\\/]Roaming[\\/]com\.doliop\.studio[\\/]doliop\.db$/i);
  await page.waitForFunction(()=>window.DoliopSvgPlans);
  const open=async()=>{await page.evaluate(()=>DoliopSvgPlans.open({import:true}));await page.waitForSelector('#svgPlanForm:visible');await page.locator('#svgFile').setInputFiles(file);await page.waitForFunction(()=>!document.getElementById('svgPlanSubmit').disabled);};
  await open();await page.locator('#svgName').fill(prefix+'-free');await page.locator('#svgMaterial').selectOption('');await page.locator('#svgLayers').fill('2');
  // Screenshot actual native themes and minimum window size; no setting is saved by this loop.
  const layouts=[];
  for(const [width,height] of [[1100,720],[1440,900]]){
   const cdp=await page.context().newCDPSession(page);await cdp.send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
   for(const theme of ['light','dark','warm','cold']){
    await page.evaluate(t=>document.documentElement.dataset.theme=t,theme);
    await page.waitForTimeout(230);
    const layout=await page.evaluate(()=>{const d=document.getElementById('svgPlanDialog'),r=d.getBoundingClientRect(),b=document.getElementById('svgPlanSubmit'),s=getComputedStyle(b);return {width:innerWidth,height:innerHeight,right:r.right,left:r.left,top:r.top,bottom:r.bottom,scroll:d.querySelector('.svg-dialog-scroll').scrollWidth<=d.querySelector('.svg-dialog-scroll').clientWidth+1,button:b.getBoundingClientRect().height,color:s.color,background:s.backgroundColor};});
    assert.ok(layout.left>=0&&layout.right<=width+1&&layout.top>=0&&layout.bottom<=height+1&&layout.scroll);assert.ok(layout.button>=40&&layout.color!==layout.background);layouts.push({theme,...layout});
    if(width===1440)await page.screenshot({path:path.join(out,'dialog-'+theme+'.png')});
   }await cdp.detach();
  }
  await page.locator('#svgPlanSubmit').click();await page.waitForFunction(()=>!document.getElementById('svgPlanDialog').open);
  const free=await finish();assert.equal(free.state,'done',free.error);ids.push(free.history_id);
  const freeDetail=await page.evaluate(id=>DoliOpHistory.detail(id),free.history_id);assert.equal(freeDetail.data.requested,0);assert.equal(freeDetail.data.produced,0);assert.equal(freeDetail.data.templates[0].repetitions,2);
  await page.waitForFunction(()=>document.getElementById('cutHistoryStatus').textContent.includes('#'));
  assert.ok(await page.locator('#cutConfirmCut').isHidden());assert.ok(await page.locator('#cutSavePlan').isHidden());
  // Select a real catalog product with the fewest distinct molds for a genuine residual.
  const selection=await page.evaluate(async()=>{const p=(await DoliOpDB.getProducts()).flatMap(p=>p.sizes.map(size=>({p,size,m:p.moldesPorTalla[size]||[]}))).filter(x=>x.m.length&&x.m.every(m=>m.fabric_id!=='secundaria')).sort((a,b)=>a.m.length-b.m.length)[0];return {id:String(p.p.id),size:p.size,name:p.p.name};});
  await open();await page.locator('#svgName').fill(prefix+'-linked');await page.locator('#svgProduct').selectOption(selection.id);await page.locator('#svgSize').selectOption(selection.size);await page.locator('#svgMaterial').selectOption('');await page.locator('#svgCapacity').fill('10');await page.locator('#svgQuantity').fill('95');await page.locator('#svgRounded').uncheck();
  await page.evaluate(()=>{document.getElementById('inputIteraciones').value='1';document.getElementById('chkR15').checked=false;});
  await page.locator('#svgPlanSubmit').click();await page.waitForFunction(()=>!document.getElementById('svgPlanDialog').open,{},{timeout:15000});
  // Navigate while the hidden native engine works, then restore the saved result.
  await page.evaluate(()=>DoliopDesktop.navigate('doliop-productos.html'));await page.waitForURL('**/doliop-productos.html');await ready();
  const linked=await finish();assert.equal(linked.state,'done',linked.error);ids.push(linked.history_id);
  const linkedDetail=await page.evaluate(id=>DoliOpHistory.detail(id),linked.history_id);assert.equal(linkedDetail.data.produced,95);assert.equal(linkedDetail.data.templates.length,2);
  assert.deepEqual(linkedDetail.data.templates.map(t=>[t.units,t.repetitions]),[[10,9],[5,1]]);
  await page.goto(new URL('/doliop-productos.html?producto='+selection.id,page.url()).href);await ready();
  await page.locator('#modalTallasSelectorRow button').filter({hasText:selection.size}).first().click();
  await page.waitForFunction(()=>document.getElementById('productSvgPlans').textContent.includes('1 plano'));
  await page.locator('#productSvgPlans button').click();await page.waitForSelector('.svg-library-card');
  assert.match(await page.locator('#svgLibrary').textContent(),new RegExp(prefix));
  await page.screenshot({path:path.join(out,'product-library.png')});await page.locator('#svgPlanClose').click();
  await page.goto(new URL('/doliop-nesting.html',page.url()).href);await ready();await page.evaluate(()=>irAFase(1));
  await page.waitForSelector('#nestingSvgOffer:visible');await page.locator('#nestingSvgOffer button').click();await page.waitForSelector('.svg-library-card');await page.locator('#svgPlanClose').click();
  await page.goto(new URL('/doliop-reportes.html?id='+free.history_id,page.url()).href);await ready();await page.waitForSelector('#reportBenefits');assert.ok(await page.locator('#reportConfirmCut').isHidden());assert.ok(await page.locator('#reportCorte').isHidden());
  await page.screenshot({path:path.join(out,'free-history.png')});
  const {normalize}=await import('../src/scripts/report-data.mjs');const asset=fs.readdirSync('dist/assets').find(n=>/^report-pdf-.*\.js$/.test(n));
  for(const [name,detail]of [['free',freeDetail],['linked',linkedDetail]]){const bytes=await page.evaluate(async({asset,r})=>Array.from(await (await import('/assets/'+asset)).createReportPdf(r)),{asset,r:normalize(detail)});fs.writeFileSync(path.join(out,name+'.pdf'),Buffer.from(bytes));}
  assert.deepEqual(errors,[]);fs.writeFileSync(path.join(out,'desktop.json'),JSON.stringify({physical,baseline,free:freeDetail,linked:linkedDetail,layouts,errors},null,2));console.log(JSON.stringify({free:free.history_id,linked:linked.history_id,layouts:layouts.length,errors}));
 }finally{
  // Exact run prefix, not user data, is the ownership boundary for cleanup.
  try{await finish();await page.goto(new URL('/doliop-productos.html',page.url()).href);await ready();await page.evaluate(async({prefix,backup})=>{const db=await DoliOpDBService.getDb(),rows=await db.select("SELECT idEjecucion FROM Ejecucion WHERE json_extract(registro_json,'$.source.name') LIKE $1",[prefix+'%']);for(const r of rows){const n=await db.select('SELECT COUNT(*) n FROM MovimientoRollo WHERE idEjecucion=$1',[r.idEjecucion]);if(n[0].n)throw Error('No borrar registros con consumo.');await db.execute("DELETE FROM Ejecucion WHERE idEjecucion=$1 AND json_extract(registro_json,'$.source.name') LIKE $2",[r.idEjecucion,prefix+'%']);}await db.execute('DELETE FROM PlanoPreacomodado WHERE nombre LIKE $1',[prefix+'%']);if(backup)await DoliOpDBService.SettingsService.set('nesting.workspace',backup.workspace);}, {prefix,backup});
   if(baseline)assert.deepEqual(await counts(),baseline);
  }catch(e){console.error('QA cleanup:',e.message);process.exitCode=1;}
  await browser.close();
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
