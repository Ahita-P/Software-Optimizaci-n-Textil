const {test}=require('node:test');
const assert=require('node:assert/strict');
const {build,fromNesting,fromReport}=require('../src/scripts/result-benefits.js');
const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-9,`${actual} != ${expected}`);
function input(){return {rescueEnabled:true,rescueUnits:5,requested:100,produced:102,
  reports:[{fabric_id:'principal',densidad_kg_m2:.2,precio_por_m2:14},{fabric_id:'secundaria',densidad_kg_m2:.3,precio_por_m2:20}],
  templates:[{fabric:'principal',netArea:10,primaryArea:6,rescueArea:1,returnedArea:2,repetitions:3,grossMeters:6,primaryFixed:true},
    {fabric:'secundaria',netArea:2,primaryArea:1.5,rescueArea:.5,returnedArea:.5,repetitions:2,grossMeters:1.8,primaryFixed:true}]};}

test('all templates and repetitions contribute area, kg and soles; garments are not counted twice across fabrics',()=>{
  const original=input(),copy=structuredClone(original),result=build(original);
  close(result.total.area,34);close(result.primary.area,21);close(result.rescue.area,4);close(result.waste.area,9);
  close(result.rescue.kg,.9);close(result.rescue.cost,62);close(result.returned.area,7);close(result.returned.kg,1.5);
  close(result.avoided.area,4);close(result.avoided.kg,.9);close(result.avoided.cost,62);
  close(result.gain,4/34*100);assert.notEqual(result.gain,(10+25)/2);
  close(result.efficiency,25/34*100);close(result.total.kg,7.2);
  assert.equal(result.rescueUnits,5);assert.equal(result.produced,102);assert.equal(result.requested,100);
  assert.equal(result.materials[0].grossMeters,6);assert.equal(result.materials[1].grossMeters,1.8);
  assert.deepEqual(original,copy);
});

test('unknown density and price never become fabricated zeroes; explicit free material remains zero-cost',()=>{
  const original=input();original.reports[1]={fabric_id:'secundaria'};
  const result=build(original);assert.equal(result.rescue.kg,null);assert.equal(result.rescue.cost,null);
  close(result.materials[0].rescue.kg,.6);assert.equal(result.materials[1].rescue.kg,null);
  original.reports[1].precio_por_m2=0;assert.equal(build(original).materials[1].rescue.cost,0);
});

test('stored weight is preserved when an old report did not retain its density',()=>{
  const r=build({reports:[{fabric_id:'principal',total_cortado:{area_m2:10,peso_kg:2},material_util:{prendas_efectivas:{area_m2:6,peso_kg:1.2},remanente_recuperado:{area_m2:1,peso_kg:.2}},residuos_merma:{area_m2:3,peso_kg:.6}}]});
  close(r.rescue.kg,.2);assert.equal(r.comparable,false);assert.equal(r.gain,null);
});

test('legacy or invalid area reports do not promise an unchanged main layout or a demonstrated gain',()=>{
  const old=input();old.templates[0].primaryFixed=false;assert.equal(build(old).gain,null);assert.equal(build(old).comparable,false);
  const invalid=input();invalid.templates[0].rescueArea=20;
  const result=build(invalid);assert.equal(result.valid,false);assert.equal(result.comparable,false);assert.equal(result.gain,null);assert.equal(result.efficiency,null);
});

test('live and SQLite report adapters use the same areas and actual repetitions, without adding margins twice',()=>{
  const reports=[{fabric_id:'principal',densidad_kg_m2:.18,precio_por_m2:14}],c={measurement:'useful',ancho:150,largo:250,superior:1,inferior:1};
  const model={requested:10,produced:10,rescueUnits:2,result:{material_report:reports},context:{persistence:{requests:[{priority:2,name:'Gorro'}]}},
    entries:[{fabric:'principal',width:1500,height:2500,cutHeight:2000,repeats:2,primaryArea:1.5,rescueArea:.3,netArea:3,principalFixed:true,margins:c}]};
  const live=fromNesting(model),saved=fromReport({row:{solicitadas:10,producidas:10},reports,rescue:2,requests:[{priority:2,name:'Gorro'}],data:{snapshot:{}},
    templates:[{fabric:'principal',width_mm:1500,height_mm:2500,cut_mm:2000,repetitions:2,primary_area_m2:1.5,rescue_area_m2:.3,principal_fixed:true,gross_cut_cm:202}]});
  close(live.materials[0].grossMeters,4.04);close(saved.materials[0].grossMeters,4.04);
  for(const key of ['rescue','primary','total','waste','returned'])assert.deepEqual(live[key],saved[key]);
  assert.equal(live.rescueUnits,saved.rescueUnits);assert.equal(live.rescueName,saved.rescueName);
});

test('empty or invalid historical measurements do not create an invented physical consumption',()=>{
  const r=fromReport({row:{},reports:[],requests:[],data:{snapshot:{}},templates:[{fabric:'principal',gross_cut_cm:'',repetitions:2}]});
  assert.equal(r.materials[0].grossMeters,null);assert.equal(r.efficiency,null);assert.equal(r.rescueUnits,null);
});

test('shared cutting length remains the recorded physical total, without multiplying repetitions again',()=>{
  const original=input();original.reports[0].corte_compartido_r15={longitud_compartida_m:3.5};
  assert.equal(build(original).materials[0].sharedLength,3.5);
});
test('no-rescue and unsuccessful rescue expose the useful cut and gross consumption without inventing recovery',()=>{
  const source=input();source.rescueUnits=0;source.templates.forEach(t=>t.rescueArea=0);
  for(const enabled of [false,true]){
    const result=build({...source,rescueEnabled:enabled});
    assert.equal(result.rescueOutcome,enabled?'empty':'disabled');assert.equal(result.hasRescue,false);
    close(result.efficiency,21/34*100);close(result.grossMeters,7.8);close(result.rescue.area,0);
    close(result.total.area,34);assert.equal(result.produced,102);
  }
  const positive=build(input());assert.equal(positive.rescueOutcome,'included');assert.equal(positive.hasRescue,true);
});
test('unknown historical rescue quantities remain unknown instead of becoming a failed attempt',()=>{
  const r=build({rescueEnabled:true,reports:[],templates:[]});
  assert.equal(r.rescueOutcome,'unknown');assert.equal(r.rescueUnits,null);assert.equal(r.grossMeters,null);
});
