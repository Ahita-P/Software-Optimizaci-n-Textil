// Saved database records are read from a local QA fixture; export has no persistence side effects.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.DOLIOP_PLAYWRIGHT_MODULE||'playwright');
const fixture=process.env.DOLIOP_PDF_FIXTURE;
if(!fixture)throw Error('Define DOLIOP_PDF_FIXTURE con una copia de solo lectura de registros guardados.');
const root=path.resolve('dist'),output=path.resolve('tmp/pdfs/result-report');fs.mkdirSync(output,{recursive:true});
const mime={'.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.ttf':'font/ttf'};
const server=http.createServer((req,res)=>{
  if(req.url==='/'){res.setHeader('Content-Type','text/html');res.end('<!doctype html><meta charset="utf-8"><title>PDF verification</title>');return;}
  const file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)){res.writeHead(404);res.end();return;}
  res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res);
});
(async()=>{
  const {normalize}=await import(pathToFileURL(path.resolve('src/scripts/report-data.mjs')));
  const data=JSON.parse(fs.readFileSync(fixture,'utf8'));assert.ok(data.records?.length,'No hay resultados guardados.');
  const saved=data.records.filter(r=>r.row.estado==='COMPLETADO'&&r.data.templates?.length);
  const fixed=r=>r.data.templates.every(t=>t.principal_fixed===true),rescue=r=>r.data.requests?.some(q=>q.priority===2);
  const primary=saved.find(r=>fixed(r)&&r.data.snapshot.rescueUnits>0)||saved[0];
  const cases=[['rescate',primary],['sin-rescate',saved.find(r=>!rescue(r))],['rescate-sin-conjuntos',saved.find(r=>rescue(r)&&r.data.snapshot.rescueUnits===0)],['historico',saved.find(r=>rescue(r)&&!fixed(r))],
    ['dos-telas',saved.find(r=>new Set(r.data.templates.map(t=>t.fabric)).size>1)]].filter(([,r])=>r);
  const base=saved.find(r=>!rescue(r));
  if(base){const zero=structuredClone(base);zero.data.requests.push(structuredClone(primary.data.requests.find(q=>q.priority===2)));zero.data.snapshot.rescueUnits=0;cases.push(['rescate-sin-prendas',zero]);}
  const repeated=structuredClone(primary);repeated.consumption=[];repeated.data.templates[0].repetitions=1000;
  repeated.row.producidas=repeated.row.solicitadas=repeated.data.templates.reduce((n,t)=>n+t.units*t.repetitions,0);
  repeated.data.snapshot.rescueUnits=repeated.data.templates.reduce((n,t)=>n+t.rescue*t.repetitions,0);cases.push(['muchas-repeticiones',repeated]);
  const unknown=structuredClone(primary);unknown.consumption=[];
  for(const m of unknown.data.snapshot.materialReports){delete m.densidad_kg_m2;delete m.precio_por_m2;
    for(const v of [m.material_util?.prendas_efectivas,m.material_util?.remanente_recuperado,m.residuos_merma,m.total_cortado,m.devuelto_al_rollo])if(v){delete v.peso_kg;delete v.costo_usd;}}
  cases.push(['datos-ausentes',unknown]);
  const long=structuredClone(primary);long.row.producto=('Nombre extenso de prenda con medidas personalizadas / ').repeat(8);
  long.data.requests.find(q=>q.priority===2).name=('Accesorio para pruebas de legibilidad y nombres largos / ').repeat(8);
  long.data.templates.forEach(t=>t.name=('Material registrado con denominación extensa / ').repeat(10));
  cases.push(['nombres-largos',long]);
  const wide=structuredClone(primary);wide.data.templates=[{...wide.data.templates[0],width_mm:3000,height_mm:1000,cut_mm:1000,gross_width_cm:302,gross_cut_cm:102,
    primary_area_m2:1,rescue_area_m2:.2,efficiency:40,svg:'<svg xmlns="http://www.w3.org/2000/svg" width="3020mm" height="1020mm" viewBox="0 0 3020 1020" data-margin-frame="1"><rect width="3020" height="1020" fill="#ffffff"/><path data-molde="1" data-priority="1" d="M10 10H1010V1010H10Z"/><path data-molde="2" data-priority="2" d="M1020 10H1220V1010H1020Z"/></svg>'}];
  wide.data.snapshot.templates=wide.data.templates;cases.push(['horizontal',wide]);
  const incomplete=structuredClone(primary);incomplete.row.estado='CANCELADO';incomplete.row.error_mensaje='NO_DEBE_EXPORTARSE: internal stack trace';cases.push(['incompleto',incomplete]);
  const noSvg=structuredClone(primary);noSvg.data.templates[0].svg=null;cases.push(['sin-svg',noSvg]);
  const empty=normalize({row:{id:0,estado:'COMPLETADO',producto:'Registro anterior',solicitadas:null,producidas:null},data:{records:[{fabric_id:'principal',area_util_m2:1,area_desperdicio_m2:.4,porcentaje_util:60}]},files:[]});cases.push(['anterior-sin-plan',empty]);
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const browser=await chromium.launch({headless:true,channel:process.env.DOLIOP_TEST_BROWSER||'msedge'});
  try{
    const page=await browser.newPage();await page.goto('http://127.0.0.1:'+server.address().port+'/');
    const asset=fs.readdirSync(path.join(root,'assets')).find(n=>/^report-pdf-.*\.js$/.test(n));assert.ok(asset);
    const results=[];
    for(const [label,record] of cases){
      const report=record.templates?record:normalize(record),before=JSON.stringify(report);
      const result=await page.evaluate(async({report,asset})=>{
        const before=JSON.stringify(report);const bytes=await (await import('/assets/'+asset)).createReportPdf(report);
        return {bytes:Array.from(bytes),unchanged:before===JSON.stringify(report)};
      },{report,asset});
      assert.ok(result.unchanged);assert.equal(JSON.stringify(report),before);assert.ok(result.bytes.length>1000);
      const file=path.join(output,label+'.pdf');fs.writeFileSync(file,Buffer.from(result.bytes));
      results.push({label,id:report.row.id,file,templates:report.row.estado==='COMPLETADO'?report.templates.length:0,bytes:result.bytes.length});
    }
    fs.writeFileSync(path.join(output,'checks.json'),JSON.stringify({recordsUnchanged:true,cases:results},null,2));console.log(JSON.stringify(results.map(({label,templates,bytes})=>({label,templates,bytes}))));
  }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
