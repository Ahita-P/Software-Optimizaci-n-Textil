// Generate a deliverable from the central SQLite database without recording test exports or cuts.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.DOLIOP_PLAYWRIGHT_MODULE||'playwright');
const version=require('../package.json').version,output=path.resolve('output/verification/pdf-results');fs.mkdirSync(output,{recursive:true});
(async()=>{
  const browser=await chromium.connectOverCDP(process.env.DOLIOP_CDP_ENDPOINT||'http://127.0.0.1:9225');
  const page=browser.contexts()[0].pages().find(p=>!p.url().includes('engine-host'));
  const errors=[];let original;
  page.on('pageerror',e=>errors.push(e.message));
  const ready=()=>page.evaluate(async()=>{await window.__DOLIOP_CATALOG_READY__;await DoliopJobs.ready;});
  const counts=()=>page.evaluate(async()=>(await (await DoliOpDBService.getDb()).select('SELECT (SELECT COUNT(*) FROM Producto WHERE activo=1) products,(SELECT COUNT(*) FROM Molde WHERE activo=1) molds,(SELECT COUNT(*) FROM Ejecucion) reports,(SELECT SUM(restante) FROM Rollo WHERE activo=1) stock,(SELECT COUNT(*) FROM MovimientoRollo) movements,(SELECT COUNT(*) FROM ArchivoEjecucion) files'))[0]);
  try{
    await page.waitForFunction(()=>window.DoliopJobs&&window.DoliOpDBService);await ready();
    assert.ok(!await page.evaluate(()=>DoliopJobs.active),'No se interrumpe un proceso activo.');original=page.url();
    const before=await counts(),source=await page.evaluate(async()=>{
      const db=await DoliOpDBService.getDb(),physical=(await db.select('PRAGMA database_list')).find(r=>r.name==='main').file;
      const expected=await __TAURI__.core.invoke('verificar_almacenamiento_central');
      const rows=await db.select("SELECT id FROM v_reportes WHERE estado='COMPLETADO' ORDER BY fecha DESC,id DESC LIMIT 30");
      for(const r of rows){const detail=await DoliOpHistory.detail(r.id);if(detail.data.templates?.length&&detail.data.snapshot?.templates?.every(t=>t.principal_fixed===true))return {physical,expected,detail};}
      throw Error('No existe un resultado completo con planos conservados.');
    });
    const normalizePath=p=>p.replace(/^\\\\\?\\/,'').replaceAll('\\','/').toLowerCase();assert.equal(normalizePath(source.physical),normalizePath(source.expected));
    await page.evaluate(id=>DoliopDesktop.navigate('doliop-reportes.html?id='+id),source.detail.row.id);await page.waitForSelector('#reportBenefits');await ready();
    const {normalize}=await import(pathToFileURL(path.resolve('src/scripts/report-data.mjs'))),report=normalize(source.detail);
    const asset=fs.readdirSync('dist/assets').find(n=>/^report-pdf-.*\.js$/.test(n));
    const data=await page.evaluate(async({report,asset})=>{
      const before=JSON.stringify(report),benefits=DoliopResultBenefits.fromReport(report),bytes=await (await import('/assets/'+asset)).createReportPdf(report);
      return {bytes:Array.from(bytes),unchanged:before===JSON.stringify(report),metrics:{units:benefits.rescueUnits,area:benefits.rescue.area,kg:benefits.rescue.kg,value:benefits.rescue.cost,gain:benefits.gain},
        interface:{units:document.querySelector('[data-metric="rescue-units"]').textContent,recovery:document.querySelector('[data-metric="rescue-area"]').textContent,gain:document.querySelector('[data-metric="gain"]').textContent}};
    },{report,asset});
    assert.ok(data.unchanged);assert.match(data.interface.recovery,/kg/);assert.match(data.interface.recovery,/S\//);
    assert.match(data.interface.gain,/\+\s*[\d.,]+\s*%/);assert.doesNotMatch(data.interface.gain,/\bpp\b/i);
    const file=path.resolve('output/pdf/DoliOp-reporte-resultados-v'+version+'.pdf');fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,Buffer.from(data.bytes));
    const after=await counts();assert.deepEqual(after,before);assert.deepEqual((await page.evaluate(id=>DoliOpHistory.detail(id),report.row.id)).data,source.detail.data);assert.deepEqual(errors,[]);
    const check={version,id:report.row.id,physical:source.physical,expected:source.expected,before,after,metrics:data.metrics,interface:data.interface,file,templates:report.templates.length,bytes:data.bytes.length,errors};
    fs.writeFileSync(path.join(output,'desktop-checks.json'),JSON.stringify(check,null,2));console.log(JSON.stringify(check));
  }finally{if(original){await page.goto(original);await ready().catch(()=>{});}await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
