// Inspect real saved results; do not run the engine or confirm a physical cut.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.DOLIOP_PLAYWRIGHT_MODULE||'playwright');
const version=require('../package.json').version,output=path.resolve('output/verification/v'+version);
fs.mkdirSync(output,{recursive:true});
(async()=>{
  const browser=await chromium.connectOverCDP(process.env.DOLIOP_CDP_ENDPOINT||'http://127.0.0.1:9225');
  const page=browser.contexts()[0].pages().find(p=>!p.url().includes('engine-host'));
  const errors=[],layouts=[];let draft,originalTheme;
  page.on('pageerror',e=>errors.push(e.message));
  const counts=()=>page.evaluate(async()=> (await (await DoliOpDBService.getDb()).select(
    'SELECT (SELECT COUNT(*) FROM Producto WHERE activo=1) products,(SELECT COUNT(*) FROM Molde WHERE activo=1) molds,(SELECT SUM(restante) FROM Rollo WHERE activo=1) stock,(SELECT COUNT(*) FROM MovimientoRollo) movements,(SELECT COUNT(*) FROM Ejecucion) executions'))[0]);
  try{
    await page.waitForFunction(()=>window.DoliopJobs&&window.DoliOpDBService);
    await page.evaluate(async()=>{await __DOLIOP_CATALOG_READY__;await DoliopJobs.ready;});
    assert.equal(await page.evaluate(()=>__TAURI__.app.getVersion()),version);
    assert.ok(!await page.evaluate(()=>DoliopJobs.active),'No se interrumpe un proceso del usuario.');
    const before=await counts();
    const record=await page.evaluate(async()=>{
      const db=await DoliOpDBService.getDb();
      const rows=await db.select("SELECT id FROM v_reportes WHERE estado='COMPLETADO' ORDER BY fecha DESC,id DESC LIMIT 20");
      for(const row of rows){const detail=await DoliOpHistory.detail(row.id);if(detail.data?.snapshot?.templates?.length)return detail;}
      throw Error('Se requiere un resultado completado con sus planos guardados.');
    });
    draft=await page.evaluate(()=>DoliOpDBService.SettingsService.get('nesting.workspace'));
    await page.evaluate(()=>DoliopDesktop.navigate('doliop-nesting.html'));
    await page.waitForURL('**/doliop-nesting.html');
    await page.waitForFunction(()=>window.DoliopJobs&&window.DoliopWorkspace);
    await page.evaluate(async id=>{await __DOLIOP_CATALOG_READY__;await DoliopJobs.ready;await DoliopWorkspace.ready;await DoliopJobs.loadResult(id);},record.row.id);
    await page.waitForFunction(()=>!document.getElementById('cutResults').hidden);
    originalTheme=await page.evaluate(()=>document.documentElement.dataset.theme);
    const originalSvg=await page.locator('#cutSheet > svg').evaluate(el=>new XMLSerializer().serializeToString(el));
    for(const width of [1180,1920])for(const theme of ['dark','light','warm','cold']){
      await page.setViewportSize({width,height:950});
      await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);
      await page.locator('.cut-job-header').scrollIntoViewIfNeeded();
      const layout=await page.evaluate(()=>{
        const overflow=[...document.querySelectorAll('.cut-job-identity,.cut-meta-chip,.cut-job-actions,.benefit-material,.benefit-pair')]
          .filter(el=>el.scrollWidth>el.clientWidth+2).map(el=>el.className);
        const gaps=[...document.querySelectorAll('.benefit-physical > .benefit-pair')].map(el=>{
          const label=el.querySelector('dt').getBoundingClientRect(),value=el.querySelector('dd').getBoundingClientRect();
          return {dx:Math.abs(value.x-label.x),dy:value.y-label.bottom};
        });
        return {overflow,gaps,costs:[...document.querySelectorAll('.benefit-material-value strong')].map(el=>el.textContent),
          texts:document.getElementById('cutBalances').textContent,materials:document.querySelectorAll('#cutBalances .benefit-material').length,
          header:document.getElementById('cutJobMeta').textContent};
      });
      assert.deepEqual(layout.overflow,[],JSON.stringify({width,theme,...layout}));
      assert.ok(layout.gaps.every(g=>g.dx<2&&g.dy>=0&&g.dy<20));
      assert.ok(layout.costs.every(cost=>cost.startsWith('S/ ')||cost==='No registrado'));
      assert.ok(!/USD|\$\d/.test(layout.texts));
      assert.equal(layout.materials,record.data.snapshot.materialReports.length);
      assert.equal(await page.locator('#cutSheet > svg').evaluate(el=>new XMLSerializer().serializeToString(el)),originalSvg);
      layouts.push({width,theme,...layout});
      if(width===1920&&theme==='dark'){
        await page.locator('.cut-job-header').screenshot({path:path.join(output,'result-header.png')});
        await page.locator('.cut-materials').screenshot({path:path.join(output,'result-balances.png')});
      }
    }
    await page.evaluate(theme=>document.documentElement.dataset.theme=theme,originalTheme);
    const {normalize}=await import(pathToFileURL(path.resolve('src/scripts/report-data.mjs')));
    const pdfAsset=fs.readdirSync('dist/assets').find(name=>/^report-pdf-.*\.js$/.test(name));
    const bytes=await page.evaluate(async({report,asset})=>{
      const {createReportPdf}=await import('/assets/'+asset);
      return Array.from(await createReportPdf(report));
    },{report:normalize(record),asset:pdfAsset});
    const pdfFile=path.resolve('output/pdf/DoliOp-resultados-v'+version+'.pdf');
    fs.mkdirSync(path.dirname(pdfFile),{recursive:true});fs.writeFileSync(pdfFile,Buffer.from(bytes));
    const after=await counts();assert.deepEqual(after,before);assert.deepEqual(errors,[]);
    fs.writeFileSync(path.join(output,'desktop-results-summary.json'),JSON.stringify({version,record:record.row.id,before,after,layouts,errors,pdfFile,svgUnchangedAcrossThemes:true},null,2));
    await page.setViewportSize({width:1440,height:900});
    await page.locator('.cut-job-header').scrollIntoViewIfNeeded();
    console.log(JSON.stringify({version,record:record.row.id,cases:layouts.length,errors,pdfFile,before,after}));
  }finally{
    if(draft!=null)await page.evaluate(async draft=>{await window.DoliopWorkspace?.flush();await DoliOpDBService.SettingsService.set('nesting.workspace',draft);},draft).catch(()=>{});
    if(originalTheme)await page.evaluate(theme=>document.documentElement.dataset.theme=theme,originalTheme).catch(()=>{});
    await browser.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
