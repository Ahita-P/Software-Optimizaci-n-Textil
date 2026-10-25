const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const results=require('../src/scripts/dashboard-results.js');
const source=fs.readFileSync(require.resolve('../src/scripts/dashboard-home.js'),'utf8').replace(/^import .*;\r?\n/gm,'');

// An isolated DOM fixture tests module startup; SVG geometry has separate browser tests.
class Element {
  constructor(tag='div'){this.localName=tag;this.children=[];this.attributes=[];this.hidden=false;this.value='';this.textContent='';this.listeners={};this.attrs={};this.dataset={};this.style={setProperty(){}};this.classList={add(){},toggle(){}};}
  append(...children){this.children.push(...children);}
  add(child){this.append(child);}
  replaceChildren(...children){this.children=children;}
  setAttribute(name,value){this.attrs[name]=String(value);}
  getAttribute(name){return this.attrs[name]??null;}
  addEventListener(name,handler){(this.listeners[name]??=[]).push(handler);}
  querySelector(){return null;}
  focus(){}
}
async function start(label,{empty=false}={}){
  const {engineLabel}=await import('../src/scripts/engine-description.mjs');
  const ids=new Map(),get=id=>{if(!ids.has(id))ids.set(id,new Element());return ids.get(id);};
  const bell=new Element('a');bell.setAttribute('aria-label',label);bell.setAttribute('href','#');
  const windowEvents={},calls={catalog:0,history:0},products=empty?[]:[{id:11,name:'Prenda de prueba',category:'Categoría de prueba',sizes:['T-M'],moldesPorTalla:{'T-M':[{svgPath:'M0 0H10V20H0Z',width_cm:1,height_cm:2}]}}];
  const svg='<svg viewBox="0 0 100 200"><path d="M0 0H10V20H0Z"/></svg>';
  const row={id:22,producto:'Prenda de prueba',talla:'T-M',estado:'COMPLETADO',motor:'SVGnest',producidas:3,aprovechamiento:70,fecha:'2026-10-03T12:00:00Z'};
  const history=empty?{total:0,rows:[],bestDetail:null}:{total:1,rows:[row],bestDetail:{row,data:{templates:[{fabric:'principal',width_mm:100,height_mm:200,efficiency:70,svg}]}}};
  const document={documentElement:{dataset:{theme:'dark'}},hidden:false,getElementById:get,
    createElement:tag=>new Element(tag),createElementNS:(_,tag)=>new Element(tag),importNode:n=>n,
    querySelectorAll:()=>[],addEventListener(){},
    querySelector(selector){return selector.includes('Historial de Reportes')?new Element('a'):selector.includes(label)?bell:null;}};
  const window={addEventListener(name,handler){(windowEvents[name]??=[]).push(handler);},DoliopPreferences:{setTheme:async()=>{}}};
  const scope={document,window,console,Intl,Date,Number,Set,Blob,URL:{createObjectURL:()=>'/test.svg',revokeObjectURL(){}},
    Option:class extends Element{constructor(text,value){super('option');this.textContent=text;this.value=value;}},
    DOMParser:class{parseFromString(){return {documentElement:new Element('svg')};}},
    DoliopResults:results,engineLabel,HistoryService:{async dashboard(){calls.history++;return history;}},catalogReady:Promise.resolve(products),
    DoliOpDB:{async getProducts(){calls.catalog++;return products;}},parseSvg(){const svg=new Element('svg');svg.setAttribute('viewBox','0 0 100 200');return svg;}};
  vm.runInNewContext(fs.readFileSync('src/scripts/product-art.js','utf8'),scope);
  await vm.runInNewContext('(async()=>{'+source+'\n})()',scope);
  await new Promise(resolve=>setImmediate(resolve));
  return {ids,get,bell,calls,windowEvents};
}
test('Inicio renders stored catalog and history after the bell label changes',async()=>{
  for(const label of ['Centro de notificaciones','Nesting en curso · Calculando','Nesting terminado · Ver resultado']){
    const app=await start(label);
    assert.equal(app.calls.catalog,0);assert.equal(app.calls.history,1);
    assert.equal(app.get('homeGarments').children.length,1);assert.equal(app.get('homeRecentList').children.length,1);
    assert.equal(app.get('homeProductCount').textContent,'1');assert.equal(app.get('homeBestUsage').textContent,'70%');
    assert.equal(app.get('homeLayoutImage').hidden,false);assert.equal(app.bell.getAttribute('href'),'#');
    assert.equal(app.get('homeStatus').textContent,'');
  }
});
test('Inicio refreshes persisted history when a background calculation finishes',async()=>{
  const app=await start('Nesting en curso · Calculando');
  for(const handler of app.windowEvents['doliop:job-state']||[])handler({detail:{state:'done',history_id:22}});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(app.calls.history,2);assert.equal(app.get('homeRecentList').children.length,1);assert.equal(app.get('homeStatus').textContent,'');
});
test('Inicio keeps the real empty states when SQLite has no products or executions',async()=>{
  const app=await start('Centro de notificaciones',{empty:true});
  assert.equal(app.calls.catalog,0);assert.equal(app.calls.history,1);
  assert.equal(app.get('homeProductCount').textContent,'0');assert.equal(app.get('homeRunCount').textContent,'0');
  assert.equal(app.get('homeLayoutFallback').hidden,false);assert.equal(app.get('homeLayoutImage').hidden,true);
});
test('the first pageshow does not load the catalog or history a second time',async()=>{
  const app=await start('Centro de notificaciones');
  for(const handler of app.windowEvents.pageshow||[])handler({persisted:false});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(app.calls.catalog,0);assert.equal(app.calls.history,1);
  for(const handler of app.windowEvents.pageshow||[])handler({persisted:true});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(app.calls.catalog,1);assert.equal(app.calls.history,2);
});
