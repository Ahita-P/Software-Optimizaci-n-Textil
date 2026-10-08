import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cutRequirements,cutChoices,linkedCutPlan,selectedCutPlan} from '../src/scripts/cut-plan.mjs';

const result=()=>({uid:'execution-test',materials:{principal:{sql_id:3,key:'3',name:'Tela registrada'},secundaria:{sql_id:3,key:'3',name:'Tela registrada'}},
  canvases:{principal:{rollId:'8'},secundaria:{rollId:'8'}},
  templates:[{fabric:'principal',gross_width_cm:152,gross_cut_cm:252,repetitions:14,svg:'<svg width="1500mm"/>',area_m2:1.2345678901234567},
    {fabric:'principal',gross_width_cm:152,gross_cut_cm:102,repetitions:1,svg:'<svg width="1500mm"/>',area_m2:1.1}],requests:[],config:{orientacion_acomodo:'top'}});
const rolls=()=>[{idRollo:8,idMaterial:3,lote:'Registrado',anchoRollo:152,longRollo:80,restante:80,activo:1,estado:'disponible'},
  {idRollo:9,idMaterial:4,lote:'Otra tela',anchoRollo:200,longRollo:200,restante:200,activo:1,estado:'disponible'}];

test('inventory linking uses gross cut length with margins for every repeated layer',()=>{
  const [need]=cutRequirements(result());assert.ok(Math.abs(need.meters-36.3)<1e-9);assert.equal(need.width_cm,152);
  assert.equal(cutChoices(result(),rolls())[0].preferred,0);
});
test('selected roll is linked without changing immutable SVG, decimals or rules',()=>{
  const data=result(),before=JSON.stringify(data),plan=selectedCutPlan(data,rolls());
  assert.equal(plan.bindings[0].roll.sql_id,8);assert.equal(JSON.stringify(data),before);
  assert.deepEqual(plan.templates,data.templates);assert.deepEqual(plan.config,data.config);
});
test('missing selected roll never silently chooses another available roll',()=>{
  const data=result();data.canvases.principal.rollId='99';assert.throws(()=>selectedCutPlan(data,rolls()),/Revisa/);
  delete data.canvases.principal.rollId;assert.throws(()=>selectedCutPlan(data,rolls()),/Revisa/);
});
test('two fabrics sharing one roll sum consumption before validating remaining meters',()=>{
  const data=result();data.templates.push({fabric:'secundaria',gross_width_cm:152,gross_cut_cm:202,repetitions:3});
  const stock=rolls();stock[0].restante=40;
  assert.throws(()=>selectedCutPlan(data,stock),/todas las telas/);
  stock[0].restante=43;assert.equal(selectedCutPlan(data,stock).bindings.length,2);
});
test('live material identity, activity, width and stock are required for automatic linking',()=>{
  for(const change of [{idMaterial:4},{activo:0},{estado:'agotado'},{anchoRollo:151},{restante:36.29}]){
    const stock=rolls();Object.assign(stock[0],change);assert.throws(()=>selectedCutPlan(result(),stock),/Revisa/);
  }
});
test('manual linking also rejects repeated, missing or different-material bindings',()=>{
  const data=result(),plan=selectedCutPlan(data,rolls());
  assert.throws(()=>linkedCutPlan(data,[]),/Selecciona/);
  assert.throws(()=>linkedCutPlan(data,[plan.bindings[0],plan.bindings[0]]),/Selecciona/);
  assert.throws(()=>linkedCutPlan(data,[{...plan.bindings[0],material:{sql_id:4}}]),/material/);
});
test('legacy results without saved physical measurements are not guessed from today catalog',()=>{
  const data=result();delete data.templates[0].gross_cut_cm;assert.throws(()=>cutRequirements(data),/medidas/);
  assert.throws(()=>cutRequirements({uid:'legacy',templates:result().templates}),/material/);
});
