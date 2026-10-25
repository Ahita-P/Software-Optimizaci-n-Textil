// Inspect saved SQLite results without running the engine or confirming a cut.
const {chromium}=require(process.env.DOLIOP_PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const output=path.resolve('output/verification/result-benefits');fs.mkdirSync(output,{recursive:true});
(async()=>{
  const browser=await chromium.connectOverCDP(process.env.DOLIOP_CDP_ENDPOINT||'http://127.0.0.1:9225');
  const page=browser.contexts()[0].pages().find(p=>!p.url().includes('engine-host'));
  const errors=[],checks=[];let original;
  page.on('pageerror',error=>errors.push(error.message));
  const ready=()=>page.evaluate(async()=>{await __DOLIOP_CATALOG_READY__;await DoliopJobs.ready;await window.DoliopWorkspace?.ready;});
  const counts=()=>page.evaluate(async()=>{const db=await DoliOpDBService.getDb();return (await db.select('SELECT (SELECT COUNT(*) FROM Producto WHERE activo=1) products,(SELECT COUNT(*) FROM Molde WHERE activo=1) molds,(SELECT COUNT(*) FROM Ejecucion) reports,(SELECT SUM(restante) FROM Rollo WHERE activo=1) stock,(SELECT COUNT(*) FROM MovimientoRollo) movements,(SELECT COUNT(*) FROM ArchivoEjecucion) files'))[0];});
  async function go(route){await page.evaluate(route=>DoliopDesktop.navigate(route),route);await page.waitForURL(url=>url.pathname.endsWith(route.split('?')[0]));await ready();}
  async function inspect(host,record,module,width,theme){
    await page.setViewportSize({width,height:1000});await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);
    await page.locator(host).scrollIntoViewIfNeeded();
    const layout=await page.locator(host).evaluate(host=>{
      const elements=[host,...host.querySelectorAll('.benefit-stat,.benefit-label,.benefit-number,.benefit-pair')];
      const overflow=elements.filter(n=>n.scrollWidth>n.clientWidth+2).map(n=>({cls:n.className,text:n.textContent.slice(0,80)}));
      return {overflow,bars:[...host.querySelectorAll('.benefit-bar')].map(bar=>({width:bar.clientWidth,filled:[...bar.children].reduce((n,c)=>n+c.getBoundingClientRect().width,0)})),
        recovered:host.querySelector('[data-metric="rescue-area"]')?.textContent,gain:host.querySelector('[data-metric="gain"]')?.textContent,
        units:host.querySelector('[data-metric="rescue-units"]')?.textContent,mode:host.dataset.resultMode,
        consumption:host.querySelector('[data-metric="gross-meters"]')?.textContent,efficiency:host.querySelector('[data-metric="efficiency"]')?.textContent};
    });
    assert.deepEqual(layout.overflow,[],JSON.stringify({id:record.row.id,module,width,theme,...layout}));
    if(layout.gain){assert.doesNotMatch(layout.gain,/\bpp\b/i);if(/\+/.test(layout.gain))assert.match(layout.gain,/\+\s*[\d.,]+\s*%/);}
    if(['empty','disabled'].includes(layout.mode)){
      assert.equal(layout.units,undefined);assert.equal(layout.recovered,undefined);assert.equal(layout.gain,undefined);
      assert.ok(layout.consumption);assert.ok(layout.efficiency);
    }
    assert.doesNotMatch((await page.locator(host).innerText()),/no verificable/i);
    assert.ok(layout.bars.every(b=>Math.abs(b.width-b.filled)<=2),JSON.stringify(layout.bars));
    checks.push({id:record.row.id,module,width,theme,...layout});
    return layout;
  }
  try{
    await page.waitForFunction(()=>window.DoliopJobs&&window.DoliOpDBService);await ready();assert.ok(!await page.evaluate(()=>DoliopJobs.active),'Hay un motor activo: no se altera su sesión.');
    original=await page.evaluate(async()=>({url:location.href,theme:document.documentElement.dataset.theme,name:window.name,rows:await (await DoliOpDBService.getDb()).select("SELECT clave,valor_json FROM Configuracion WHERE clave='nesting.workspace'")}));
    const before=await counts();
    const records=await page.evaluate(async()=>{const db=await DoliOpDBService.getDb(),rows=await db.select("SELECT id FROM v_reportes WHERE estado='COMPLETADO' ORDER BY id DESC LIMIT 30"),all=[];
      for(const row of rows){const r=await DoliOpHistory.detail(row.id);if(r.data?.snapshot?.templates?.length)all.push(r);}
      const fixed=r=>r.data.snapshot.templates.every(t=>t.principal_fixed===true),hasRescue=r=>r.data.requests?.some(q=>q.priority===2);
      return [...new Map([all.find(r=>fixed(r)&&r.data.snapshot.rescueUnits>0),all.find(r=>!hasRescue(r)),all.find(r=>hasRescue(r)&&r.data.snapshot.rescueUnits===0),all.find(r=>hasRescue(r)&&!fixed(r))].filter(Boolean).map(r=>[r.row.id,r])).values()];});
    assert.ok(records.length,'Hace falta un resultado guardado para la verificación.');
    fs.writeFileSync(path.join(output,'records.json'),JSON.stringify({records},null,2));
    for(const record of records){
      await go('doliop-nesting.html');await page.evaluate(id=>DoliopJobs.loadResult(id),record.row.id);await page.waitForSelector('#cutResults:not([hidden])');
      await page.locator('#cutTemplateList button').first().click();await page.locator('#cutScenarioTabs [data-scenario="3"]').click();
      const source=await page.locator('#cutSheet > svg').evaluate(svg=>new XMLSerializer().serializeToString(svg));
      const expected=record.data.snapshot.templates[0].svg;
      assert.equal(await page.evaluate(({source,expected})=>{
        const parse=s=>new DOMParser().parseFromString(s,'image/svg+xml').documentElement;
        const fingerprint=s=>{const svg=parse(s);return {width:svg.getAttribute('width'),height:svg.getAttribute('height'),viewBox:svg.getAttribute('viewBox'),paths:[...svg.querySelectorAll('path')].map(p=>[p.getAttribute('d'),p.getAttribute('transform')])};};
        return JSON.stringify(fingerprint(source))===JSON.stringify(fingerprint(expected));
      },{source,expected}),true,'El plano conserva sus dimensiones y todos sus contornos.');
      for(const width of [1100,1440])for(const theme of ['dark','light','warm','cold']){
        const layout=await inspect('#cutBenefits',record,'nesting',width,theme);
        await inspect('#cutBalances',record,'materials',width,theme);
        assert.equal(await page.locator('#cutSheet > svg').evaluate(svg=>new XMLSerializer().serializeToString(svg)),source);
        if(width===1440&&['dark','light'].includes(theme)){
          await page.locator('#cutBenefits').screenshot({path:path.join(output,'summary-'+layout.mode+'-'+record.row.id+'-'+theme+'.png')});
          await page.locator('#cutBalances').screenshot({path:path.join(output,'materials-'+record.row.id+'-'+theme+'.png')});
          if(layout.mode==='included'){assert.match(layout.recovered,/kg/);assert.match(layout.recovered,/S\//);}
        }
      }
      const weight=page.locator('#cutBalances').getByRole('button',{name:'Explicar: Peso (kg)',exact:true}).first();
      await weight.scrollIntoViewIfNeeded();await weight.hover();const tooltip=page.getByRole('tooltip');await tooltip.waitFor({state:'visible'});assert.match(await tooltip.textContent(),/kg\/m²/);
      const tipBox=await tooltip.boundingBox();assert.ok(tipBox.x>=0&&tipBox.y>=0&&tipBox.x+tipBox.width<=1440&&tipBox.y+tipBox.height<=1000);
      await weight.evaluate(async button=>{for(let p=button.parentElement;p;p=p.parentElement){if(p.scrollHeight>p.clientHeight&&['auto','scroll'].includes(getComputedStyle(p).overflowY)){p.scrollTop+=4;break;}}await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});
      await tooltip.waitFor({state:'visible'});
      await weight.click();await page.keyboard.press('Escape');await tooltip.waitFor({state:'hidden'});
      await weight.focus();await page.keyboard.press('Enter');await tooltip.waitFor({state:'visible'});await page.keyboard.press('Escape');await tooltip.waitFor({state:'hidden'});
      await go('doliop-reportes.html?id='+record.row.id);await page.waitForSelector('#reportBenefits');
      for(const width of [1100,1440])for(const theme of ['dark','light','warm','cold']){await inspect('#reportBenefits',record,'reports',width,theme);await inspect('#reportMaterials',record,'report-materials',width,theme);}
      if(record===records[0])await page.locator('#reportBenefits').screenshot({path:path.join(output,'report-summary.png')});
      const saved=await page.evaluate(id=>DoliOpHistory.detail(id),record.row.id);assert.deepEqual(saved.data,record.data,'El resultado guardado no se modifica al visualizarlo.');
    }
    assert.deepEqual(await counts(),before);assert.deepEqual(errors,[]);
    fs.writeFileSync(path.join(output,'checks.json'),JSON.stringify({before,after:await counts(),records:records.map(r=>r.row.id),checks,errors},null,2));
    console.log(JSON.stringify({records:records.map(r=>r.row.id),views:checks.length,before,after:await counts(),errors}));
  }finally{
    if(original){await page.evaluate(async original=>{await window.DoliopWorkspace?.flush();const db=await DoliOpDBService.getDb(),row=original.rows[0];if(row)await db.execute('UPDATE Configuracion SET valor_json=$1 WHERE clave=$2',[row.valor_json,row.clave]);else await db.execute("DELETE FROM Configuracion WHERE clave='nesting.workspace'");document.documentElement.dataset.theme=original.theme;window.name=original.name;},original).catch(console.error);await page.goto(original.url);await ready().catch(()=>{});}
    await browser.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
