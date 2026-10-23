const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const {number,dimensions}=require('../src/scripts/nesting-presentation.js');

test('readable centimetres keep the original full precision for geometry and editing',()=>{
  const mold={ancho_cm:30.000729,alto_cm:45.42146,svgPath:'M0 0 L300.00729 454.2146 Z'};
  const original=structuredClone(mold);
  assert.equal(dimensions(mold),'30 × 45.42 cm');
  assert.equal(number(NaN),'—');assert.equal(number(Infinity),'—');
  assert.equal(dimensions({ancho_cm:.0078,alto_cm:999.99999}),'0.01 × 1,000 cm');
  assert.deepEqual(mold,original);
});

test('order bar distinguishes stock, calculation and actual consumption with repetitions',()=>{
  const ids=['bottomStripMetraje','bottomStripProdSub','bottomStripFabricLabel','orderEditProduct','orderEditSize','orderEditQuantity','orderEditMolds','nestingOrderDialog'];
  const els=Object.fromEntries(ids.map(id=>[id,{}]));els.inputCantidad={value:'100'};
  const canvas={telaId:'1',rollId:'a'},roll={id:'a',longDisponible:80};let summary=null;
  const root={document:{getElementById:id=>els[id]},addEventListener(){},_lienzosFase3:{principal:canvas,secundaria:{...canvas},secondaryEnabled:true},
    _telasDisponibles:[{id:'1',rolls:[roll]}],_productoActivoKey:'p1',_productoRellenoKey:null,
    DoliopNestingPresentation:{number},DoliopCanvases:require('../src/scripts/nesting-canvases.js'),_moldesSecundariosIds:['sleeve'],DoliopNestingInventory:{rollFor:()=>roll},DoliopNestingView:{orderSummary:()=>summary},
    NestingTextil:{gestorProductos:{obtenerTodosLosProductos:()=>({p1:{nombre:'Prenda'}}),obtenerTallaActiva:()=> 'M',obtenerMoldesPorTalla:()=>[{id:'front'},{id:'sleeve'}]}}};
  vm.runInNewContext(fs.readFileSync(require.resolve('../src/scripts/nesting-order-bar.js'),'utf8'),{window:root,document:root.document});
  root.DoliopOrderBar.update();assert.equal(els.bottomStripMetraje.textContent,'80 m disp.');
  assert.match(els.bottomStripFabricLabel.textContent,/1 rollo/); // Two canvases using one roll never double its stock.
  root.DoliopJobs={state:{state:'running',stage:'Acomodando piezas'}};
  root.DoliopOrderBar.update();assert.equal(els.bottomStripMetraje.textContent,'Calculando');
  root.DoliopJobs.state={state:'completed'};summary={meters:34.125,layers:15,templates:2};
  root.DoliopOrderBar.update();assert.equal(els.bottomStripMetraje.textContent,'34.13 m');
  assert.match(els.bottomStripMetraje.title,/2 plantillas · 15 capas/);
  summary=null;root.DoliopOrderBar.update();assert.equal(els.bottomStripMetraje.textContent,'80 m disp.');
  root._faseActual=5;summary={meters:1.25,layers:1,templates:1,requests:[{priority:1,name:'Prenda guardada',size:'S',quantity:1,molds:[]},
    {priority:2,name:'Rescate guardado',size:'M',quantity:0,molds:[]}]};
  root.DoliopOrderBar.update();assert.equal(els.bottomStripProdSub.textContent,'P2 · Rescate guardado');
});
