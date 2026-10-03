import fs from 'node:fs/promises';
import path from 'node:path';
const assets=await fs.readdir('dist/assets');
const dataModule=assets.find(f=>/^report-data-.*\.js$/.test(f));
const pdfModule=assets.find(f=>/^report-pdf-.*\.js$/.test(f));
const tabs=await(await fetch('http://127.0.0.1:9222/json')).json();
const ws=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);
await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject;});
let id=0;const waiting=new Map();
ws.onmessage=event=>{const message=JSON.parse(event.data);if(message.id){waiting.get(message.id)?.(message);waiting.delete(message.id);}};
const call=(method,params={})=>new Promise(resolve=>{const next=++id;waiting.set(next,resolve);ws.send(JSON.stringify({id:next,method,params}));});
try{
  const expression=`(async()=>{
    await window.__DOLIOP_CATALOG_READY__;
    const {a:normalize}=await import('/assets/${dataModule}');
    const {createReportPdf}=await import('/assets/${pdfModule}');
    const report=normalize(await window.DoliOpHistory.detail(11));
    const svgBefore=report.templates.map(t=>t.svg);
    const bytes=await createReportPdf(report);
    const exported=await window.DoliOpHistory.export(11,'pdf',null,Array.from(bytes));
    if(report.templates.some((t,i)=>t.svg!==svgBefore[i]))throw new Error('Se modificó el SVG original.');
    const shape=(w,h,color)=>'<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'mm" height="'+h+'mm" viewBox="0 0 '+w+' '+h+'"><rect x="0" y="0" width="'+w+'" height="'+h+'" fill="#fafaf7"/><path d="M 60 60 L '+(w-60)+' 60 L '+(w-60)+' '+(h-60)+' L 60 '+(h-60)+' Z" fill="'+color+'" stroke="#30312e" stroke-width="3"/></svg>';
    const templates=[
      {fabric:'principal',name:'QA - plantilla estándar',kind:'estandar',width_mm:1440,height_mm:2440,repetitions:8,units:12,rescue:2,svg:shape(1440,2440,'#d8d8d6')},
      {fabric:'principal',name:'QA - plantilla residual',kind:'residual',width_mm:1440,height_mm:800,repetitions:1,units:4,rescue:1,svg:shape(1440,800,'#e3ecdc')},
      {fabric:'secundaria',name:'QA - segunda tela',kind:'estandar',width_mm:2400,height_mm:1200,repetitions:3,units:8,rescue:0,svg:shape(2400,1200,'#d7dfdf')},
      {fabric:'principal',name:'QA - registro sin SVG',kind:'residual',width_mm:1440,height_mm:1200,repetitions:1,units:1,rescue:0,svg:null}
    ].map((t,index)=>({...t,index}));
    const fixture={...report,row:{...report.row,id:'QA',solicitadas:100,producidas:100},title:'Verificación de hojas A4',templates};
    const fixtureBytes=await createReportPdf(fixture);
    const encode=buffer=>{let s='';for(let i=0;i<buffer.length;i+=8192)s+=String.fromCharCode(...buffer.subarray(i,i+8192));return btoa(s);};
    const gorros=window.DoliOpDB.getProductsSync().find(p=>p.name==='GORROS');
    return {exported,templates:report.templates.map(t=>({width_mm:t.width_mm,height_mm:t.height_mm,repetitions:t.repetitions})),
      actual:encode(bytes),fixture:encode(fixtureBytes),catalog:{products:window.DoliOpDB.getProductsSync().length,gorros:{id:gorros.id,sizes:gorros.sizes,molds:Object.values(gorros.moldesPorTalla).reduce((n,m)=>n+m.length,0)}}};
  })()`;
  const response=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});
  if(response.result.exceptionDetails)throw new Error(JSON.stringify(response.result.exceptionDetails));
  const result=response.result.result.value;
  await fs.mkdir('output/pdf',{recursive:true});await fs.mkdir('tmp/pdfs',{recursive:true});
  const output='output/pdf/DoliOp-Reporte-Ejecucion-11-v0.3.2.pdf';
  await fs.writeFile(output,Buffer.from(result.actual,'base64'));
  await fs.writeFile('tmp/pdfs/a4-multiple-qa.pdf',Buffer.from(result.fixture,'base64'));
  delete result.actual;delete result.fixture;
  await fs.writeFile('.codex-artifacts/pdf-a4-native-results.json',JSON.stringify(result,null,2));
  console.log(JSON.stringify({...result,output:path.resolve(output)},null,2));
}finally{ws.close();}
