const {test}=require('node:test');
const assert=require('node:assert/strict');
const {requirements,payload}=require('../src/scripts/nesting-plan-storage.js');
function fixture(){
  const entries=[{fabric:'principal',width:1540,height:2440,cutHeight:2440,repeats:3,units:33,rescue:0,area:2,efficiency:53,template:{tipo:'estandar',template_id:'standard'}},
    {fabric:'principal',width:1540,height:2440,cutHeight:1000,repeats:1,units:1,rescue:0,area:1,efficiency:65,template:{tipo:'residual',template_id:'residual'}}];
  return {entries,context:{engine:'svgnest',persistence:{uid:'test',iterations:3,spacing_mm:2,rounded:false,r15:false,
    canvases:{principal:{ancho:160,largo:250}},materials:{principal:{key:'lycra',name:'Lycra'}},requests:[]}},requested:100,produced:100,result:{tiempo_total_ms:15}};
}
const snapshot={templates:[{fabric:'principal',template:'standard',svg:'standard mm'},{fabric:'principal',template:'residual',svg:'residual mm'}]};
const bindings=[{fabric:'principal',roll:{key:'roll',width_cm:160,remaining_m:10}}];
test('orientation and all rules survive linking inventory without rewriting old snapshots',()=>{
  const model=fixture();model.context.persistence.config={orientacion_acomodo:'right',franja_devolucion_min_pct:0};
  assert.deepEqual(payload(model,bindings,snapshot).config,model.context.persistence.config);
  assert.ok(!Object.hasOwn(payload(fixture(),bindings,snapshot),'config'));
});
test('100 prendas guardan dos plantillas; el consumo incluye márgenes por cada capa',()=>{
  const model=fixture();assert.equal(requirements(model)[0].meters,8.56);
  const plan=payload(model,bindings,snapshot);
  assert.equal(plan.templates.length,2);assert.equal(plan.templates[0].repetitions,3);
  assert.equal(plan.templates[1].gross_cut_cm,106);assert.equal(plan.templates[0].width_mm,1540);
  assert.equal(plan.templates[0].gross_width_cm,160);assert.equal(plan.requested,100);
});

test('el consumo nuevo suma capas completas y una capa residual sin añadir márgenes al lienzo total',()=>{
  const model=fixture();model.context.persistence.canvases.principal={measurement:'gross',ancho:150,largo:150,lateral:2,superior:2,inferior:2,usarOrillos:true};
  Object.assign(model.entries[0],{width:1460,height:1460,cutHeight:1460,repeats:3});
  Object.assign(model.entries[1],{width:1460,height:1460,cutHeight:800,repeats:1});
  const needs=requirements(model)[0];
  assert.equal(needs.width_cm,150);assert.equal(needs.margin_cm,4);assert.equal(needs.meters,5.34);
  const plan=payload(model,bindings,snapshot);assert.equal(plan.templates[0].gross_cut_cm,150);assert.equal(plan.templates[1].gross_cut_cm,84);
});
test('un rollo debe cubrir el ancho bruto, no solo el SVG útil',()=>{
  assert.throws(()=>payload(fixture(),[{fabric:'principal',roll:{key:'r',width_cm:155,remaining_m:20}}],snapshot),/ancho/);
});
test('comprueba el consumo conjunto al usar el mismo rollo en las dos telas',()=>{
  const model=fixture();model.context.persistence.canvases.secundaria={ancho:160,largo:250};
  model.context.persistence.materials.secundaria={key:'lycra',name:'Lycra'};
  model.entries.push(...model.entries.map(e=>({...e,fabric:'secundaria'})));
  assert.throws(()=>payload(model,[...bindings,{...bindings[0],fabric:'secundaria'}],snapshot),/metraje/);
});
test('no inventa un rollo si falta la vinculación',()=>assert.throws(()=>payload(fixture(),[],snapshot),/Selecciona/));
test('área útil y márgenes extra suman solo el largo realmente cortado por repetición',()=>{
  const model=fixture();model.context.persistence.canvases.principal={measurement:'useful',ancho:150,largo:250,lateral:2,superior:1,inferior:1,usarOrillos:true};
  Object.assign(model.entries[0],{width:1500,height:2500,cutHeight:2500,repeats:14});
  Object.assign(model.entries[1],{width:1500,height:2500,cutHeight:1000});
  const plan=payload(model,[{fabric:'principal',roll:{key:'r',width_cm:152,remaining_m:80}}],snapshot);
  assert.ok(Math.abs(requirements(model)[0].meters-36.3)<1e-9);
  assert.equal(plan.templates[0].gross_width_cm,152);assert.equal(plan.templates[0].gross_cut_cm,252);
  assert.equal(plan.templates[1].gross_cut_cm,102);
});
test('el metraje disponible se respeta, sin redondearlo al alza',()=>{
  assert.throws(()=>payload(fixture(),[{fabric:'principal',roll:{key:'r',width_cm:160,remaining_m:8.559}}],snapshot),/metraje/);
});
test('saved plans preserve effective backend metadata and do not invent it for old plans',()=>{
  const model=fixture();assert.equal(Object.hasOwn(payload(model,bindings,snapshot),'engine_info'),false);
  const info={adapter:'deepnest',backend:'svgnest-js',native:false,use_holes:true,display_name:'SVGnest · con huecos'};
  model.context.engine='deepnest';model.context.engine_info=info;
  const saved=payload(model,bindings,snapshot);
  assert.equal(saved.engine,'deepnest');assert.equal(saved.engine_info,info);
});
test('reopening a SQL result preserves the exact geometry, decimals and SVG for subsequent inventory binding',()=>{
  const model=fixture(),original=payload(model,bindings,snapshot);
  original.templates[0].area_m2=1.2345678901234567;
  original.templates[0].efficiency=32.855631999453765;
  original.templates[0].svg='<svg xmlns="http://www.w3.org/2000/svg" width="1540mm"><g transform="translate(0.123456789 0)"></g></svg>';
  model.context.persistence.templates=original.templates;
  model.entries[0].area=original.templates[0].area_m2*1000000/1000000+.0000000000000002;
  const rebound=payload(model,bindings,{templates:[]});
  assert.deepEqual(rebound.templates,original.templates);
  rebound.templates[0].area_m2=0;
  assert.equal(original.templates[0].area_m2,1.2345678901234567);
});
