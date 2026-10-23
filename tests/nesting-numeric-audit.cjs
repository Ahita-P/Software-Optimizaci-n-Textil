const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.DOLIOP_PLAYWRIGHT_MODULE||'playwright');
const input=process.env.DOLIOP_AUDIT_INPUT||'output/verification/numbers-audit/executions.json';
const output=path.dirname(path.resolve(input));
const exactArea=require('./helpers/svg-exact-area').area;
(async()=>{
 const source=JSON.parse(fs.readFileSync(input,'utf8'));assert.ok(source.rows?.length);
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try{
  const page=await browser.newPage();await page.setContent('<!doctype html><html><body></body></html>');
  await page.addScriptTag({path:path.resolve('src/core/prearranged/areaSvg.js')});
  await page.addScriptTag({path:path.resolve('tests/helpers/measure-layout.js')});
  const results=[],checks={curveTolerancePercent:.05,quantities:0,productAreas:0,materialValues:0,verified:0,incomplete:[],legacyGrossMeters:[]};
  for(const row of source.rows){
   const d=row.registro_json||row.plan_json;if(!d?.templates?.length)continue;
   const record={id:row.id,product:row.producto,size:row.talla,requested:row.solicitadas,produced:row.producidas,storedEfficiency:row.aprovechamiento,config:d.config,entries:[],reports:d.snapshot?.materialReports};
   for(let i=0;i<d.templates.length;i++){
    const t=d.templates[i],snap=d.snapshot?.templates?.[i]||{},svg=t.svg||snap.svg;if(!svg)continue;
    const measured=await page.evaluate(({svg})=>DoliopNumericalAudit.measure(svg,.5),{svg});
    const net=t.width_mm*t.cut_mm/1e6,full=t.width_mm*t.height_mm/1e6,gross=t.gross_width_cm*t.gross_cut_cm/1e4;
    const storedP1=t.primary_area_m2??snap.primary_area_m2,storedP2=t.rescue_area_m2??snap.rescue_area_m2;
    const entry={index:i,kind:t.kind,fabric:t.fabric,repeats:t.repetitions,units:t.units,rescue:t.rescue,net,full,gross,returned:full-net,
      width:t.width_mm,height:t.height_mm,cut:t.cut_mm,grossCut:t.gross_cut_cm,storedP1,storedP2,storedArea:t.area_m2,storedEfficiency:t.efficiency,measured};
    if(results.length<8){
     entry.raster=await page.evaluate(({svg,t})=>DoliopNumericalAudit.raster(svg,t.width_mm,t.height_mm,t.cut_mm),{svg,t});
    }
    record.entries.push(entry);
   }
   const sum=fn=>record.entries.reduce((s,t)=>s+fn(t)*t.repeats,0);
   record.total={net:sum(t=>t.net),gross:sum(t=>t.gross),returned:sum(t=>t.returned),p1:sum(t=>t.measured.primary),p2:sum(t=>t.measured.rescue),unknown:sum(t=>t.measured.unknown),stored:sum(t=>t.storedArea)};
   const total=record.total;total.pieces=total.p1+total.p2+total.unknown;total.efficiency=total.pieces/total.net*100;total.waste=total.net-total.pieces;total.wastePercent=total.waste/total.net*100;total.grossWastePercent=(total.gross-total.pieces)/total.gross*100;
   total.difference=total.efficiency-record.storedEfficiency;
   const complete=record.entries.length===d.templates.length&&Number.isFinite(total.difference)&&record.entries.every(t=>t.net>0&&Number.isSafeInteger(t.repeats)&&!t.measured.compound);
   record.verified=complete;
   if(complete){
    assert.ok(Math.abs(total.difference)<checks.curveTolerancePercent,`#${row.id}: porcentaje distinto del área de sus SVG`);
    assert.ok(total.waste>=-.0001,`#${row.id}: área de piezas mayor que el corte`);
    for(const t of record.entries)if(t.raster!=null)assert.ok(Math.abs(t.raster-t.storedArea)/t.net*100<checks.curveTolerancePercent,`#${row.id}: la imagen y el área no coinciden`);
    checks.verified++;
   }else checks.incomplete.push(row.id);
   for(const report of record.reports||[]){
    const templates=record.entries.filter(t=>t.fabric===report.fabric_id);
    if(!templates.length||!templates.every(t=>[t.net,t.storedP1,t.storedP2,t.repeats].every(Number.isFinite)))continue;
    const sum=fn=>templates.reduce((n,t)=>n+fn(t)*t.repeats,0),net=sum(t=>t.net),p1=sum(t=>t.storedP1),p2=sum(t=>t.storedP2);
    for(const [value,expected] of [[report.total_cortado,net],[report.material_util?.prendas_efectivas,p1],[report.material_util?.remanente_recuperado,p2],[report.residuos_merma,net-p1-p2],[report.devuelto_al_rollo,sum(t=>t.returned)]]){
     if(!value)continue;
     assert.ok(Math.abs(value.area_m2-expected)<=.000501,`#${row.id}: balance de área del material`);checks.materialValues++;
     if(report.densidad_kg_m2>0&&Number.isFinite(value.peso_kg)){assert.ok(Math.abs(value.peso_kg-expected*report.densidad_kg_m2)<=.000501,`#${row.id}: peso kg`);checks.materialValues++;}
     if(Number.isFinite(report.precio_por_m2)&&Number.isFinite(value.costo_usd)){assert.ok(Math.abs(value.costo_usd-expected*report.precio_por_m2)<=.005001,`#${row.id}: valoración de material`);checks.materialValues++;}
    }
    if(templates.every(t=>Number.isFinite(t.grossCut))&&Number.isFinite(report.estado_rollo?.longitud_consumida_m)){
     const stored=report.estado_rollo.longitud_consumida_m,gross=sum(t=>t.grossCut/100);
     if(report.longitud_fisica_mm==null){
      assert.ok(Math.abs(stored-sum(t=>t.cut/1000))<=.005001,`#${row.id}: metraje útil histórico`);
      checks.legacyGrossMeters.push({id:row.id,fabric:report.fabric_id,stored,useful:sum(t=>t.cut/1000),gross});
     }else assert.ok(Math.abs(stored-gross)<=.000501,`#${row.id}: metraje y capas`);
     checks.materialValues++;
    }
   }
   for(const q of d.requests||[]){
    const units=q.priority===1?d.produced:d.snapshot?.rescueUnits;
    if(!Number.isFinite(units)||!q.molds?.length)continue;
    for(const mold of q.molds){
     if(!mold.key)continue;
     const actual=record.entries.reduce((n,t)=>n+(t.measured.counts[String(mold.key)]||0)*t.repeats,0);
     assert.equal(actual,units*mold.quantity,`#${row.id}: piezas del molde ${mold.key}`);checks.quantities++;
    }
    if(q.molds.every(m=>m.path)&&total.unknown===0){
     const expected=q.molds.reduce((n,m)=>n+exactArea(m.path)*m.quantity,0)*units/1e6;
     assert.ok(Math.abs((q.priority===1?total.p1:total.p2)-expected)<.000001,`#${row.id}: área física de prendas`);checks.productAreas++;
    }
   }
   results.push(record);
   fs.writeFileSync(path.join(output,'measurement-progress.json'),JSON.stringify({completed:results.length,id:record.id}));
  }
  checks.withoutTemplates=source.rows.filter(r=>!(r.registro_json||r.plan_json)?.templates?.length).map(r=>r.id);
  fs.writeFileSync(path.join(output,'measured-results.json'),JSON.stringify({database:source.database,checks,records:results},null,2));
  console.log(JSON.stringify(checks));
  console.log(JSON.stringify(results.map(r=>({id:r.id,product:r.product,requested:r.requested,stored:r.storedEfficiency,measured:r.total.efficiency,difference:r.total.difference,compound:r.entries.reduce((s,t)=>s+t.measured.compound,0),unknown:r.total.unknown,rasterMaxDifference:Math.max(...r.entries.filter(t=>t.raster!=null).map(t=>(t.raster-t.storedArea)/t.net*100))})),null,2));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
