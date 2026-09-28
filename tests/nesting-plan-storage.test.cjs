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
test('100 prendas guardan dos plantillas; el consumo incluye márgenes por cada capa',()=>{
  const model=fixture();assert.equal(requirements(model)[0].meters,8.56);
  const plan=payload(model,bindings,snapshot);
  assert.equal(plan.templates.length,2);assert.equal(plan.templates[0].repetitions,3);
  assert.equal(plan.templates[1].gross_cut_cm,106);assert.equal(plan.templates[0].width_mm,1540);
  assert.equal(plan.templates[0].gross_width_cm,160);assert.equal(plan.requested,100);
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
test('el metraje disponible se respeta, sin redondearlo al alza',()=>{
  assert.throws(()=>payload(fixture(),[{fabric:'principal',roll:{key:'r',width_cm:160,remaining_m:8.559}}],snapshot),/metraje/);
});
