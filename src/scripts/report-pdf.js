import { jsPDF } from 'jspdf';
import 'svg2pdf.js';
import { buildPdfModel, pdfNumber, measure, soles } from './report-pdf-model.mjs';
import { ReportLayout, colors, clean } from './report-pdf-layout.js';
import { drawPlanPages, stampReport } from './report-pdf-plans.js';
import { date, consumptionTable, fabricName } from './report-data.mjs';

function summary(layout,model) {
  const {report,benefits:b}=model;
  layout.text('RESULTADO DE TODO EL PEDIDO',{size:8,bold:true,color:colors.muted,gap:2});
  layout.text(report.title||'Plan de corte',{size:22,bold:true,gap:2,maxLines:2});
  layout.text('Talla '+(report.size||'no registrada')+' / Fecha del plan: '+model.date,{size:9,color:colors.muted,gap:4});
  layout.badge(model.status);
  layout.table({headers:['Prenda','Pedido (u.)','Previstas (u.)','Balance'],rows:model.orders},[.39,.16,.16,.29],{size:8.5});
  if(!model.complete){
    layout.text('Este registro no contiene un resultado final de corte.',{size:13,bold:true});
    layout.note('No debe utilizarse para preparar un corte. Se conserva únicamente la información disponible del pedido.');return;
  }
  if(!b.materials.length){layout.note('Este registro anterior no conserva un resumen detallado del material. Se muestran únicamente los resultados disponibles.');return;}
  const items=b.rescueEnabled?[
    {label:'Prendas de rescate [1]',value:pdfNumber(b.rescueUnits,0),detail:b.rescueName},
    {label:'Tela aprovechada en rescate [2]',value:measure(b.rescue.area,'m²'),detail:(b.rescue.kg===null?'Peso no registrado':measure(b.rescue.kg,'kg')+' estimados')+'\nValor: '+soles(b.rescue.cost)+' [3]'},
    {label:'Mejora del aprovechamiento [4]',value:b.comparable?'+'+measure(b.gain,'pp',2):'No verificable',detail:'Aprovechamiento final\n'+measure(b.efficiency,'%',2)}
  ]:[
    {label:'Prendas principales previstas',value:pdfNumber(b.produced,0),detail:'Rescate desactivado'},
    {label:'Tela en prendas principales [2]',value:measure(b.primary.area,'m²'),detail:(b.primary.kg===null?'Peso no registrado':measure(b.primary.kg,'kg')+' estimados')+'\nValor: '+soles(b.primary.cost)+' [3]'},
    {label:'Aprovechamiento del corte [4]',value:measure(b.efficiency,'%',2),detail:'Solo prendas principales'}
  ];
  const notes=[
    ...(b.rescueEnabled?['[1] Prendas completas de rescate; incluye todos los planos y sus repeticiones.']:[]),
    '[2] Peso estimado según el gramaje de cada tela; no es un pesaje con balanza.',
    '[3] Valor del material en soles. No representa ingresos ni el costo de confección.'
  ];
  const noteH=notes.reduce((n,s)=>n+layout.height(s,layout.width,8)+1.5,0);
  layout.reserve(59+noteH);layout.rowMetrics(items);notes.forEach(s=>layout.note(s,{gap:1.5}));layout.y+=1;
  comparison(layout,model);
}
function comparison(layout,model) {
  const b=model.benefits;
  if(!b.valid){layout.section('Balance disponible');layout.note('El registro no conserva todas las áreas necesarias para representar el aprovechamiento.');return;}
  const table={headers:['Indicador','Sin rescate','Con rescate','Diferencia'],rows:model.comparisonRows};
  const widths=[.25,.22,.22,.31];
  const note=model.comparison?'[4] Mismo corte y mismas piezas principales, sin y con rescate. La mejora se expresa en puntos porcentuales (pp). Excluye márgenes y franja sin cortar; las diferencias se calculan antes de redondear.':
    b.rescueEnabled?'[4] Comparación no verificable con este registro. Se muestra la distribución final, sin atribuir una mejora frente a otro acomodo.':'[4] Aprovechamiento = área de las piezas / área útil realmente cortada. Excluye márgenes y franja sin cortar.';
  const height=13+(model.comparison?26:13)+7+(model.comparison?layout.tableHeight(table,widths)+4:0)+layout.height(note,layout.width,8)+3;
  layout.reserve(height);layout.section(model.comparison?'Qué aporta el rescate':'Distribución del material');
  if(model.comparison)layout.bar('Sin rescate',[b.primary.area,0,b.before.area],b.total.area,measure(b.primaryEfficiency,'%',2)+' en piezas');
  layout.bar(b.rescueEnabled?'Con rescate':'Solo prendas principales',[b.primary.area,b.rescue.area,b.waste.area],b.total.area,measure(b.efficiency,'%',2)+' en piezas');
  layout.legend(b.rescueEnabled);if(model.comparison)layout.table(table,widths,{keep:true,gap:3});layout.note(note,{gap:2});
  if(b.rescueEnabled&&b.rescueUnits===0)layout.note('No se colocaron prendas de rescate completas en este pedido.');
}
function materials(layout,model) {
  if(!model.complete)return;
  const {report}=model;
  for(const m of model.materials){
    const table={headers:['Destino','Área (m²)','Peso (kg)','Valor (S/)'],rows:m.rows,total:true},proportions=[.4,.2,.2,.2];
    layout.reserve(20+layout.tableHeight(table,proportions)+70);
    layout.section(m.name,fabricName(m.fabric).toUpperCase()+' / todos sus planos y repeticiones');
    layout.table(table,proportions,{keep:true});
    layout.pairs([
      ['Franja útil conservada en el rollo',measure(m.returned.area,'m²')+' / '+(m.returned.kg===null?'Peso no registrado':measure(m.returned.kg,'kg')+' estimados')],
      ['Metraje físico a preparar, con márgenes',measure(m.grossMeters,'m')],
      ['Precio registrado por m²',m.price===null?'No registrado':soles(m.price)+' / m²'],
      ['Gramaje registrado',m.density>0?measure(m.density*1000,'g/m²',1):'No registrado'],
      ...(m.sharedLength>0?[['Borde de corte compartido',measure(m.sharedLength,'m')]]:[])
    ]);
    layout.note('La franja conservada queda fuera del corte. La tabla excluye los márgenes exteriores. Los totales usan áreas sin redondear.');
    if(m.sharedLength>0)layout.note('El borde compartido es longitud de corte; no equivale a metros de tela ni a un tiempo ahorrado medido.');
  }
  if(!model.materials.length){
    layout.section('Balance conservado');
    if(model.legacyRows.length)layout.table({headers:['Tela','Área registrada','Merma','Aprovechamiento'],rows:model.legacyRows},[.34,.22,.22,.22]);
    else layout.note('Este registro no conserva un balance detallado de material.');
  }
  if(report.consumption?.length){
    layout.reserve(48+layout.tableHeight(consumptionTable(report),[.4,.2,.2,.2]));layout.section('Consumo confirmado de los rollos');
    layout.table(consumptionTable(report),[.4,.2,.2,.2],{keep:true});
    layout.note('Confirmado el '+date(report.consumption[0].confirmado_en).replace(/\.$/,'')+'. Incluye repeticiones y márgenes; exportar el reporte no vuelve a descontar tela.');
  }else if(model.rolls.length){
    layout.section('Preparación por rollo / consumo previsto');
    layout.table({headers:['Rollo','Tela','Metraje con márgenes'],rows:model.rolls.map(r=>[r.name,r.materials,measure(r.meters,'m')])},[.36,.36,.28]);
    layout.note('Todavía no se ha confirmado el corte. Estos metros son una previsión; no representan un descuento registrado en inventario. Los planos que usan el mismo rollo se agrupan.');
  }else layout.note('Este resultado no tiene un rollo de inventario vinculado. El metraje mostrado es una previsión.');
}
function preparation(layout,model) {
  const refs=[];
  if(!model.plans.length)return refs;
  const table={headers:['Plano','Tela / material','Tipo','P1 / corte','P2 / corte','Cortes','P1 / total','Hoja'],left:[1,2],rows:model.plans.map(p=>[
    p.id,p.name+(model.multiFabric?'\n'+fabricName(p.template.fabric):''),p.kind.replace('Corte ',''),pdfNumber(p.primary,0),pdfNumber(p.rescue,0),pdfNumber(p.repeats,0),pdfNumber(p.primaryTotal,0),''
  ])},columns=[.08,.23,.13,.10,.10,.10,.17,.09];
  const start=layout.tableHeight({...table,rows:table.rows.slice(0,1)},columns,8);
  layout.reserve(Math.min(20+start,layout.bottom-layout.top));layout.section('Guía para realizar los cortes','Cantidades por una repetición / realizar el número de cortes indicado');
  layout.table(table,columns,{size:8,onRow:r=>refs.push({...r,id:model.plans[r.index].id})});
  layout.note('Cortes indica el total de veces que se realiza ese plano: no se añade un primer corte adicional. P1 identifica la prenda principal y P2 las prendas de rescate.');
  if(model.multiFabric)layout.note('Una prenda puede necesitar piezas de varias telas. Las cantidades de esas telas no se suman como prendas independientes. El total de prendas completas figura en el resumen del pedido.');
  for(const [key,c] of Object.entries(model.report.data.canvases||{})){
    if(!c||typeof c!=='object'||!model.plans.some(p=>p.template.fabric===key))continue;
    const spacing=measure(model.report.data.spacing_mm,'mm',2),grain=c.respetarHilo===true?(c.hilo==='ancho'?'en el ancho':'en el largo'):c.respetarHilo===false?'sin restricción registrada':'no registrado';
    let note=fabricName(key)+': separación '+spacing+' / hilo '+grain+'.';
    if(c.measurement==='useful')note+=' Márgenes extra: lateral total '+measure(c.usarOrillos?c.lateral:0,'cm',2)+', superior '+measure(c.superior,'cm',2)+' e inferior '+measure(c.inferior,'cm',2)+'.';
    layout.reserve(layout.height(note,layout.width,8)+2);layout.note(note);
  }
  if(model.report.warnings.length){const note='Medidas personalizadas: '+model.report.warnings.length+' avisos guardados. Se usaron las medidas configuradas para este pedido; comprobar antes de cortar.';layout.reserve(layout.height(note,layout.width,8)+2);layout.note(note);}
  return refs;
}
// Pure document generation: persistence and inventory changes belong to their existing services.
export async function createReportPdf(report) {
  const pdf=new jsPDF({unit:'mm',format:'a4',compress:true}),layout=new ReportLayout(pdf),model=buildPdfModel(report);
  pdf.setProperties({title:clean('DoliOp / Reporte de corte #'+report.row.id+' / '+report.title),author:'DoliOp Studio',subject:'Resultados y planos de corte textil'});
  summary(layout,model);materials(layout,model);const refs=preparation(layout,model);
  await drawPlanPages(layout,model);
  for(const ref of refs){const plan=model.plans.find(p=>p.id===ref.id);pdf.setPage(ref.page);layout.font(8,false);pdf.text(String(plan.page),layout.margin+layout.width-2.4,ref.y+5,{align:'right'});}
  await stampReport(layout,model);
  return new Uint8Array(pdf.output('arraybuffer'));
}
