// Regression for reimporting a real DoliOp export. Never confirm a cut or modify user records.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.DOLIOP_PLAYWRIGHT_MODULE||'playwright');
const out=path.resolve('output/verification/svg-import-fix'),name='QA-SVG-IMPORT-'+Date.now();fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.connectOverCDP('http://127.0.0.1:9225'),page=browser.contexts()[0].pages().find(p=>!p.url().includes('engine-host'));
 let original,baseline;const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const ready=async()=>{await page.waitForFunction(()=>window.DoliopJobs&&window.DoliOpDBService);await page.evaluate(async()=>{await __DOLIOP_CATALOG_READY__;await DoliopJobs.ready;await window.DoliopWorkspace?.ready;});};
 const job=()=>page.evaluate(()=>__TAURI__.core.invoke('nesting_job_state'));
 const counts=()=>page.evaluate(async()=>(await (await DoliOpDBService.getDb()).select('SELECT (SELECT COUNT(*) FROM Producto WHERE activo=1) products,(SELECT COUNT(*) FROM Ejecucion) executions,(SELECT SUM(restante) FROM Rollo WHERE activo=1) stock,(SELECT COUNT(*) FROM MovimientoRollo) movements'))[0]);
 const finish=async()=>{for(let n=0;n<150;n++){const j=await job();if(j?.product===name&&!['running','saving'].includes(j.state))return j;await new Promise(r=>setTimeout(r,250));}throw Error('El análisis de prueba no terminó.');};
 try{
  await ready();assert.ok(!['running','saving','save_error'].includes((await job())?.state));baseline=await counts();
  original=await page.evaluate(()=>DoliOpDBService.SettingsService.get('nesting.workspace'));
  await page.goto(new URL('/doliop-nesting.html',page.url()).href);await ready();await page.waitForFunction(()=>window.DoliopSvgPlans);await page.evaluate(()=>DoliopSvgPlans.open({import:true}));
  assert.equal(await page.evaluate(()=>fetch('/src/core/prearranged/frameSvg.js').then(r=>r.text())),fs.readFileSync('src/core/prearranged/frameSvg.js','utf8'));
  await page.locator('#svgFile').setInputFiles(process.argv[2]||'tests/fixtures/doliop-export-margin-frame.svg');await page.waitForFunction(()=>!document.getElementById('svgPlanSubmit').disabled);
  assert.match(await page.locator('#svgGeometryStatus').textContent(),/32 piezas detectadas.*P1: 16.*P2: 16/);
  assert.match(await page.locator('#svgMiniStats').textContent(),/72.78%/);assert.match(await page.locator('#svgMiniStats').textContent(),/68.68%/);
  await page.locator('#svgName').fill(name);await page.locator('#svgMaterial').selectOption('');
  for(const [width,height,theme]of [[1100,720,'light'],[1440,900,'dark']]){
   const cdp=await page.context().newCDPSession(page);await cdp.send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});await page.evaluate(t=>document.documentElement.dataset.theme=t,theme);await page.waitForTimeout(240);
   const valid=await page.evaluate(()=>{const d=document.getElementById('svgPlanDialog'),r=d.getBoundingClientRect(),s=d.querySelector('.svg-dialog-scroll');return r.left>=0&&r.right<=innerWidth+1&&r.top>=0&&r.bottom<=innerHeight+1&&s.scrollWidth<=s.clientWidth+1;});assert.ok(valid);
   await page.screenshot({path:path.join(out,'preview-'+theme+'.png')});await cdp.detach();
  }
  await page.locator('#svgPlanSubmit').click();await page.waitForFunction(()=>!document.getElementById('svgPlanDialog').open);
  const state=await finish();assert.equal(state.state,'done',state.error);
  const detail=await page.evaluate(id=>DoliOpHistory.detail(id),state.history_id),t=detail.data.templates[0];
  assert.equal(detail.data.source.contours,32);assert.equal(t.width_mm,1460);assert.equal(t.height_mm,2500);assert.ok(Math.abs(t.cut_mm-2359.353)<.001);assert.equal(t.gross_width_cm,150);assert.ok(Math.abs(t.gross_cut_cm-239.9353)<.0001);assert.ok(Math.abs(t.efficiency-72.77635270144471)<.0001);
  await page.waitForFunction(()=>document.getElementById('cutKpiUse').textContent.includes('72.78'));assert.ok(await page.locator('#cutConfirmCut').isHidden());await page.screenshot({path:path.join(out,'result.png')});
  const preservation=await page.evaluate(({raw,saved})=>{
   function points(text){const s=new DOMParser().parseFromString(text,'image/svg+xml').documentElement;s.style.cssText='position:fixed;left:-50000px;visibility:hidden';document.body.append(s);try{const inverse=s.getCTM().inverse();return [...s.querySelectorAll('path')].filter(p=>p.hasAttribute('data-molde')||p.hasAttribute('data-piece-id')).map(p=>{const matrix=inverse.multiply(p.getCTM()),length=p.getTotalLength();return {id:p.getAttribute('data-molde')||p.getAttribute('data-piece-id'),priority:p.getAttribute('data-priority'),points:[0,.25,.5,.75,1].map(n=>{const q=p.getPointAtLength(length*n);const r=new DOMPoint(q.x,q.y).matrixTransform(matrix);return [r.x,r.y];})};});}finally{s.remove();}}
   const a=points(raw),b=points(saved);return {before:a.length,after:b.length,priorities:b.map(p=>p.priority),difference:Math.max(...a.flatMap((p,i)=>p.points.map((v,j)=>Math.hypot(v[0]-b[i].points[j][0],v[1]-b[i].points[j][1])))),ids:a.every((p,i)=>p.id===b[i].id)};
  },{raw:fs.readFileSync(process.argv[2]||'tests/fixtures/doliop-export-margin-frame.svg','utf8'),saved:t.svg});
  assert.equal(preservation.before,32);assert.equal(preservation.after,32);assert.equal(preservation.priorities.filter(p=>p==='2').length,16);assert.ok(preservation.ids&&preservation.difference<.03);
  await page.goto(new URL('/doliop-reportes.html?id='+state.history_id,page.url()).href);await ready();await page.waitForSelector('#reportBenefits');
  const asset=fs.readdirSync('dist/assets').find(n=>/^report-pdf-.*\.js$/.test(n)),{normalize}=await import('../src/scripts/report-data.mjs');
  const bytes=await page.evaluate(async({asset,r})=>Array.from(await (await import('/assets/'+asset)).createReportPdf(r)),{asset,r:normalize(detail)});fs.writeFileSync(path.join(out,'reimport-report.pdf'),Buffer.from(bytes));
  await page.goto(new URL('/doliop-nesting.html?resultado='+state.history_id,page.url()).href);await ready();await page.waitForFunction(()=>document.getElementById('cutKpiUse').textContent.includes('72.78'));
  assert.deepEqual(errors,[]);fs.writeFileSync(path.join(out,'native.json'),JSON.stringify({baseline,id:state.history_id,template:t,source:detail.data.source,preservation,errors},null,2));console.log(JSON.stringify({pieces:32,p1:16,p2:16,area:t.area_m2,efficiency:t.efficiency,preservation,errors}));
 }finally{
  try{const state=await job();if(['running','saving','save_error'].includes(state?.state))throw Error('No retirar datos de una ejecución activa.');await page.goto(new URL('/doliop-productos.html',page.url()).href);await ready();await page.evaluate(async({name,original})=>{const db=await DoliOpDBService.getDb(),rows=await db.select("SELECT idEjecucion FROM Ejecucion WHERE json_extract(registro_json,'$.source.name')=$1",[name]);for(const r of rows){if((await db.select('SELECT COUNT(*) n FROM MovimientoRollo WHERE idEjecucion=$1',[r.idEjecucion]))[0].n)throw Error('No retirar consumos.');await db.execute("DELETE FROM Ejecucion WHERE idEjecucion=$1 AND json_extract(registro_json,'$.source.name')=$2",[r.idEjecucion,name]);}await db.execute('DELETE FROM PlanoPreacomodado WHERE nombre=$1',[name]);if(original)await DoliOpDBService.SettingsService.set('nesting.workspace',original);},{name,original});if(baseline)assert.deepEqual(await counts(),baseline);}catch(e){console.error('QA cleanup:',e.message);process.exitCode=1;}await browser.close();
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
