// Replays supplied physical inputs; the app never imports this QA fixture or stores these runs.
const {chromium}=require(process.env.DOLIOP_PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const inputFile=process.env.DOLIOP_BENCHMARK_INPUT;
if(!inputFile)throw Error('Indica DOLIOP_BENCHMARK_INPUT con una referencia física guardada.');
const reference=JSON.parse(fs.readFileSync(inputFile,'utf8')),results=[];
const output=path.resolve(process.env.DOLIOP_QA_OUTPUT||'output/verification/orientation');fs.mkdirSync(output,{recursive:true});
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try {
  const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/@vite/client',route=>route.abort());
  await page.goto((process.env.DOLIOP_TEST_ORIGIN||'http://127.0.0.1:1420')+'/tests/nesting-browser.html?manual');
  for(const edge of ['auto','top']) {
   const outcome=await page.evaluate(async({input,edge})=>{
    input.config={...input.config,orientacion_acomodo:edge};
    const random=Math.random;let seed=7102026;
    Math.random=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/4294967296;};
    try {
     const nt=NestingTextil,motor=nt.crearMotorNesting({engine:input.config.engine,iteracionesMax:input.config.iteracionesMax,
      configSvgNest:{spacing:input.config.spacing}}),started=performance.now();
     const result=await nt.ejecutarPipeline(input,motor,{onLog:()=>{}});
     const templates=result.gruposPorTela.flatMap(g=>g.plantillas.map(t=>{
      const final=t.resultado_relleno?.resultado_combinado||t.resultado;
      const cut=t.evaluacion_franja.punto_corte_mm||g.canvas.alto,margins=input.telas[g.fabric_id].margen_largo_mm||0;
      return {fabric:g.fabric_id,kind:t.tipo,units:t.unidades_por_plantilla,repeats:t.repeticiones,cut,
       p1Cut:t.evaluacion_franja_preliminar.largo_usado_mm,rescue:t.resultado_relleno?.unidades_colocadas_por_lienzo||0,
       verified:!!final.verificacion_geometrica,grossMeters:(cut+margins)*t.repeticiones/1000,
       svg:new XMLSerializer().serializeToString(t.escenario_3_svg)};
     }));
     return {edge,milliseconds:performance.now()-started,produced:result.completitud_productos,rescue:result.completitud_rescate,
      templates,grossMeters:templates.reduce((n,t)=>n+t.grossMeters,0),performance:motor.estadisticas()};
    }finally{Math.random=random;}
   },{input:structuredClone(reference.input),edge});
   assert.ok(outcome.produced.every(p=>p.completable>=p.solicitado));assert.ok(outcome.templates.every(t=>t.verified));
   if(edge!=='auto')assert.ok(outcome.templates.every(t=>t.cut<=t.p1Cut+.001));
   for(const [i,t] of outcome.templates.entries())fs.writeFileSync(path.join(output,`benchmark-${edge}-${i}.svg`),t.svg);
   outcome.templates.forEach(t=>delete t.svg);results.push(outcome);
   fs.writeFileSync(path.join(output,'benchmark.json'),JSON.stringify({source:reference.provenance,seed:7102026,results,errors},null,2));
   console.log(JSON.stringify(outcome));
  }
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
