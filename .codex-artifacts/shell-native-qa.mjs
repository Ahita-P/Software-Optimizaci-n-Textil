import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const tabs = await (await fetch('http://127.0.0.1:9222/json')).json();
const ws = new WebSocket(tabs.find(t => t.type === 'page').webSocketDebuggerUrl);
await new Promise(resolve => ws.onopen = resolve);
let serial = 0;
const pending = new Map(), errors = [];
ws.onmessage = event => { const message = JSON.parse(event.data); if (message.id) { pending.get(message.id)?.(message); pending.delete(message.id); } else if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text); };
const call = (method, params = {}) => new Promise(resolve => { const id = ++serial; pending.set(id, resolve); ws.send(JSON.stringify({ id, method, params })); });
const evaluate = async expression => { const response = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (response.result.exceptionDetails) throw new Error(JSON.stringify(response.result.exceptionDetails)); return response.result.result.value; };
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const pages = ['bento-dashboard', 'productos', 'rollos', 'nesting', 'reportes'];
const results = [];
await call('Runtime.enable');
try {
  for (const page of pages) {
    await call('Page.navigate', { url: 'http://tauri.localhost/doliop-' + page + '.html' });
    await delay(1100);
    if (process.env.SHELL_CSS_HOT === '1') await evaluate(`(() => {const style=document.createElement('style');style.textContent=${JSON.stringify(readFileSync('src/styles/desktop-shell.css','utf8'))};document.head.append(style);})()`);
    for (const theme of ['light', 'dark', 'warm', 'cold']) {
      await evaluate('document.documentElement.dataset.theme=' + JSON.stringify(theme));
      await delay(300);
      const result = await evaluate(`(() => {
        const dims = node => {const r=node.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};};
        const header=document.querySelector('.desktop-topbar'),rail=document.querySelector('.nesting-sidebar');
        const buttons=[...rail.querySelectorAll('[aria-label="Módulos"] :is(.sidebar-nav-item,.sidebar-nesting-launcher)')];
        const search=document.getElementById('globalSearchInput');search.value='ATHLETIC';search.dispatchEvent(new Event('input',{bubbles:true}));
        const flyout=document.getElementById('searchFlyoutResults');
        return {page:location.pathname,theme:document.documentElement.dataset.theme,header:dims(header),brand:dims(header.querySelector('.desktop-brand')),search:dims(document.getElementById('topbarSearchContainer')),windowControls:dims(header.querySelector('.desktop-window-controls')),headerColor:getComputedStyle(header).backgroundColor,rail:dims(rail),controls:buttons.map(button=>({ ...dims(button),icon:dims(button.querySelector('svg'))})),searchResult:{count:document.querySelectorAll('.desktop-search-result').length,visible:!flyout.hidden&&getComputedStyle(flyout).visibility!=='hidden',href:document.querySelector('.desktop-search-result')?.getAttribute('href')},viewportOpacity:getComputedStyle(document.querySelector('.desktop-workspace')).opacity,overflow:document.documentElement.scrollWidth>innerWidth,preview:document.querySelector('#homeLayoutImage>svg')?{viewBox:document.querySelector('#homeLayoutImage>svg').getAttribute('viewBox'),paper: getComputedStyle(document.querySelector('#homeLayoutImage>svg [data-layer="fabric"]')||document.querySelector('#homeLayoutImage>svg rect')).fill,geometry:document.querySelector('#homeLayoutImage>svg').outerHTML.replaceAll(/(?:fill|stroke)="[^\"]*"/g,''),rotation:getComputedStyle(document.getElementById('homeLayoutImage')).transform}:null};
      })()`);
      assert.equal(result.header.height, 64);
      assert.equal(result.rail.width, 72);
      assert.equal(result.controls.length, 5);
      assert.equal(result.controls[0].width, result.controls[2].width);
      assert.equal(result.controls[0].icon.width, result.controls[2].icon.width);
      assert.equal(result.searchResult.count, 1);
      assert.equal(result.searchResult.visible, true, 'Search hidden in ' + page);
      assert.equal(result.viewportOpacity, '1');
      assert.equal(result.overflow, false);
      const equivalent = results.find(r => r.theme === theme);
      if (equivalent) for (const key of ['header', 'brand', 'search', 'windowControls', 'rail']) assert.deepEqual(result[key], equivalent[key], 'Shell drift: ' + page + '/' + key);
      if (equivalent) assert.equal(result.headerColor, equivalent.headerColor);
      if (result.preview) {
        const previous = results.find(r => r.preview);
        if (previous) assert.equal(result.preview.geometry, previous.preview.geometry, 'Theme changes SVG geometry');
      }
      if (page === 'bento-dashboard') {
        const shot = await call('Page.captureScreenshot', { format: 'png' }); writeFileSync('.codex-artifacts/shell-home-' + theme + '.png', Buffer.from(shot.result.data, 'base64'));
      }
      results.push(result);
      await evaluate('document.getElementById("globalSearchInput").value="";document.getElementById("globalSearchInput").dispatchEvent(new Event("input"));');
    }
    const shot = await call('Page.captureScreenshot', { format: 'png' }); writeFileSync('.codex-artifacts/shell-' + page + '.png', Buffer.from(shot.result.data, 'base64'));
  }
  // Exercise real sidebar navigation and ensure it uses the same outgoing motion.
  for (const page of pages) {
    const target = 'doliop-' + page + '.html';
    const motion = await evaluate(`(() => {const a=document.querySelector('.nesting-sidebar a[href="${target}"]');if(a)a.click();else document.getElementById('btnSidebarNestingLauncher').click();return document.getAnimations().filter(a=>a.effect.target===document.querySelector('.desktop-workspace')).map(a=>a.effect.getTiming().duration);})()`);
    assert.ok(motion.includes(160), 'Missing common outgoing transition');
    await delay(1100);
    assert.equal(await evaluate('location.pathname'), '/' + target);
  }
  await call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  assert.equal(await evaluate('matchMedia("(prefers-reduced-motion: reduce)").matches'), true);
  await evaluate('[...document.querySelectorAll(".nesting-sidebar a")].find(a=>a.getAttribute("href")==="doliop-productos.html").click();true');
  await delay(900);
  assert.equal(await evaluate('document.getAnimations().filter(a=>a.playState==="running").length'), 0);
  await call('Emulation.setEmulatedMedia', { features: [] });
  await call('Page.navigate', { url: 'http://tauri.localhost/doliop-bento-dashboard.html' });
  await delay(1100);
  const db = await evaluate(`(async()=>{await window.__DOLIOP_CATALOG_READY__;const db=await DoliOpDBService.getDb();return {path:await db.select('PRAGMA database_list'),counts:await db.select('SELECT (SELECT COUNT(*) FROM Producto WHERE activo=1) AS prendas,(SELECT COUNT(*) FROM Molde WHERE activo=1) AS moldes,(SELECT COUNT(*) FROM v_reportes) AS reportes'),localKeys:Object.keys(localStorage)};})()`);
  // Exercise the genuine empty-history branch without changing a single SQLite row.
  await evaluate('window.__qaDashboard=window.DoliOpHistory.dashboard;window.DoliOpHistory.dashboard=async()=>({total:0,rows:[],bestDetail:null});window.dispatchEvent(new Event("doliop:data-changed"));true');
  await delay(500);
  const fallback = await evaluate('({shown:!document.getElementById("homeLayoutFallback").hidden,resultHidden:document.getElementById("homeLayoutImage").hidden,title:document.getElementById("homeLayoutTitle").textContent})');
  assert.equal(fallback.shown, true); assert.equal(fallback.resultHidden, true);
  for (const theme of ['light','dark','warm','cold']) {
    await evaluate('document.documentElement.dataset.theme=' + JSON.stringify(theme));
    await delay(300);
    const shot = await call('Page.captureScreenshot', {format:'png'});writeFileSync('.codex-artifacts/shell-fallback-' + theme + '.png',Buffer.from(shot.result.data,'base64'));
  }
  await evaluate('window.DoliOpHistory.dashboard=window.__qaDashboard;delete window.__qaDashboard;window.dispatchEvent(new Event("doliop:data-changed"));true');
  await delay(500);
  // Compact desktop size must retain all window controls and unclipped previews.
  await call('Emulation.setDeviceMetricsOverride', {width:1100,height:720,deviceScaleFactor:1,mobile:false});
  for (const page of pages) {
    await call('Page.navigate',{url:'http://tauri.localhost/doliop-'+page+'.html'});await delay(1000);
    const compact = await evaluate('({rail:document.querySelector(".nesting-sidebar").getBoundingClientRect().width,button:document.querySelector(".sidebar-nav-item").getBoundingClientRect().width,edge:document.getElementById("winBtnClose").getBoundingClientRect().right,width:innerWidth,overflow:document.documentElement.scrollWidth>innerWidth})');
    assert.equal(compact.rail,72);assert.equal(compact.button,44);assert.ok(compact.edge<=compact.width);assert.equal(compact.overflow,false);
  }
  await call('Emulation.clearDeviceMetricsOverride');
  await call('Page.navigate',{url:'http://tauri.localhost/doliop-bento-dashboard.html'});await delay(1000);
  await evaluate('window.dispatchEvent(new KeyboardEvent("keydown",{key:"k",ctrlKey:true,bubbles:true}));true');
  assert.equal(await evaluate('document.activeElement.id'),'globalSearchInput');
  const keyboard = await evaluate('(() => {const i=document.getElementById("globalSearchInput");i.value="ATHLETIC";i.dispatchEvent(new Event("input"));i.dispatchEvent(new KeyboardEvent("keydown",{key:"ArrowUp",bubbles:true}));return {active:i.getAttribute("aria-activedescendant"),href:document.querySelector(".desktop-search-result")?.getAttribute("href")};})()');
  assert.equal(keyboard.active,'shell-product-0');
  await evaluate('document.getElementById("globalSearchInput").dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true}));true');await delay(1000);
  assert.equal(await evaluate('location.pathname'),'/doliop-productos.html');
  assert.equal(await evaluate('location.search'),'?' + keyboard.href.split('?')[1]);
  await call('Page.navigate',{url:'http://tauri.localhost/doliop-bento-dashboard.html'});await delay(1000);
  assert.deepEqual(db.localKeys, []);
  assert.deepEqual(errors, []);
  writeFileSync('.codex-artifacts/shell-native-qa.json', JSON.stringify({results,db,errors},null,2));
  console.log(JSON.stringify({combinations:results.length,consistent:true,search:true,keyboard:true,navigation:true,reducedMotion:true,compact:true,fallback,db,errors},null,2));
} finally { ws.close(); }
