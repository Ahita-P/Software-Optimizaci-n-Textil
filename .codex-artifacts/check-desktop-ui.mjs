import { writeFileSync } from 'node:fs';
const tabs = await (await fetch('http://127.0.0.1:9222/json')).json();
const ws = new WebSocket(tabs[0].webSocketDebuggerUrl);
await new Promise(resolve => ws.onopen = resolve);
let id = 0;
const pending = new Map();
ws.onmessage = event => { const message = JSON.parse(event.data); if (message.id) { pending.get(message.id)?.(message); pending.delete(message.id); } };
const call = (method, params = {}) => new Promise(resolve => { pending.set(++id, resolve); ws.send(JSON.stringify({ id, method, params })); });
const evaluate = async expression => (await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result?.result?.value;
const results = [];
for (const module of ['bento-dashboard', 'productos', 'nesting', 'reportes', 'rollos']) {
  await call('Page.navigate', { url: `http://tauri.localhost/doliop-${module}.html` });
  await new Promise(resolve => setTimeout(resolve, 1400));
  if (module === 'nesting') {
    await evaluate(`document.querySelector('[data-step="1"]').click(); document.querySelectorAll('.step-content,.step-body,.step-main-content,.catalog-main-scroll,.steps-viewport').forEach(el => el.scrollTop=0);`);
  }
  const data = await evaluate(`(() => {
    const dims = el => {const r=el.getBoundingClientRect();return {width:r.width,height:r.height,y:r.y,x:r.x};};
    const rail=document.querySelector('.nesting-sidebar');
    const visiblePreviews=[...document.querySelectorAll('svg[data-garment-preview]')].filter(s=>s.getBoundingClientRect().width>0);
    return {module:${JSON.stringify(module)},url:location.href,theme:document.documentElement.dataset.theme,rail:{...dims(rail),border:getComputedStyle(rail).borderRightWidth,content:dims(rail.querySelector('.fused-sidebar-content')),nesting:dims(rail.querySelector('.sidebar-nesting-launcher')),nestingIcon:dims(rail.querySelector('.sidebar-nesting-launcher svg'))},previews:visiblePreviews.map(s=>{const b=s.getBBox(),v=s.viewBox.baseVal;return {fitted:s.hasAttribute('data-preview-fitted'),upright:s.querySelector('[data-preview-geometry]')?.getAttribute('transform'),inside:b.x>=v.x-.01&&b.y>=v.y-.01&&b.x+b.width<=v.x+v.width+.01&&b.y+b.height<=v.y+v.height+.01,viewport:dims(s)};})};
  })()`);
  results.push(data);
  const shot = await call('Page.captureScreenshot', { format: 'png' });
  writeFileSync(`.codex-artifacts/v022-${module}.png`, Buffer.from(shot.result.data, 'base64'));
}
writeFileSync('.codex-artifacts/v022-desktop-ui-check.json', JSON.stringify(results, null, 2));
console.log(JSON.stringify(results.map(r=>({module:r.module,rail:r.rail,previews:r.previews?.map(p=>({fitted:p.fitted,inside:p.inside}))})),null,2));
ws.close();
