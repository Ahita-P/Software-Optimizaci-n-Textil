import './result-benefits.js';
import { date, fabricName, templateName } from './report-data.mjs';

const numeric = v => v !== '' && v != null && Number.isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : null;
const product = (a,b) => numeric(a) === null || numeric(b) === null ? null : Number(a)*Number(b);
export function pdfNumber(value, digits=3) {
  const n=numeric(value);
  if(n===null)return 'No registrado';
  if(n>0&&n<.5*10**-digits)return '< '+(10**-digits).toLocaleString('es-PE',{minimumFractionDigits:digits});
  return n.toLocaleString('es-PE',{minimumFractionDigits:digits,maximumFractionDigits:digits});
}
export const measure = (value,unit,digits=3) => numeric(value)===null?'No registrado':pdfNumber(value,digits)+' '+unit;
export const soles = value => numeric(value)===null?'No registrado':'S/ '+pdfNumber(value,2);
export const dimensions = (w,h) => numeric(w)>0&&numeric(h)>0?pdfNumber(w,2)+' x '+pdfNumber(h,2)+' cm':'No registradas';

function orderRows(report) {
  if(report.analysisOnly)return [[report.title,pdfNumber(report.data.source.contours,0),pdfNumber(report.layers,0),'Posiciones conservadas']];
  const r=report.row,complete=r.estado==='COMPLETADO',wanted=numeric(r.solicitadas),made=complete?numeric(r.producidas):null;
  const balance=made===null||wanted===null?'Sin resultado completo':made===wanted?'Pedido exacto':made>wanted?pdfNumber(made-wanted,0)+' adicionales':pdfNumber(wanted-made,0)+' pendientes';
  const rows=[[report.title+' / principal',pdfNumber(wanted,0),pdfNumber(made,0),balance]];
  const rescue=report.requests.filter(q=>q.priority===2);
  if(rescue.length){const q=rescue[0],wanted=numeric(q.quantity),made=complete?numeric(report.rescue):null;
    const balance=!complete?'Sin completar':made===null?'No registrado':rescue.length>1?'Total de rescate':wanted===0?(made===0?'Solo producción principal':'Prendas adicionales'):wanted===null?'Sin meta registrada':made>=wanted?'Meta alcanzada':pdfNumber(wanted-made,0)+' pendientes';rows.push([
    rescue.map(q=>q.name).join(' / ')+' / rescate',rescue.length>1?'Según el pedido':wanted===0?'Máximo posible':pdfNumber(q.quantity,0),complete?(made===0?'Sin adicionales':pdfNumber(report.rescue,0)):'Sin resultado completo',balance
  ]);}
  return rows;
}
function rollRequirements(report,benefits) {
  const rolls=new Map();
  for(const m of benefits.materials){
    const b=report.bindings.find(b=>b.fabric===m.fabric);if(!b?.roll)continue;
    const id=b.roll.sql_id??b.roll.key;
    // A missing identity must not merge independent rolls with an identical lot label.
    const key=id==null?'fabric:'+m.fabric:'roll:'+id;
    const roll=rolls.get(key)||{name:b.roll.lot||'Rollo '+(id??fabricName(m.fabric)),materials:[],meters:0};
    roll.materials.push(m.name);roll.meters=roll.meters===null||m.grossMeters===null?null:roll.meters+m.grossMeters;rolls.set(key,roll);
  }
  return [...rolls.values()].map(r=>({...r,materials:[...new Set(r.materials)].join(' / ')}));
}
export function buildPdfModel(report) {
  const benefits=globalThis.DoliopResultBenefits.fromReport(report),complete=report.row.estado==='COMPLETADO';
  const plans=(complete?report.templates:[]).map((t,i)=>({
    id:'P'+String(i+1).padStart(2,'0'),template:t,name:t.name||fabricName(t.fabric),kind:templateName(t),page:null,
    repeats:numeric(t.repetitions),primary:numeric(t.units),rescue:numeric(t.rescue),
    primaryTotal:product(t.units,t.repetitions),rescueTotal:product(t.rescue,t.repetitions),
    useful:dimensions(numeric(t.width_mm)===null?null:t.width_mm/10,numeric(t.height_mm)===null?null:t.height_mm/10),
    gross:dimensions(t.gross_width_cm,t.gross_cut_cm),
    cut:measure(numeric(t.cut_mm)===null?null:t.cut_mm/10,'cm',2)
  }));
  const inventory=report.analysisOnly?'analysis':report.consumption?.length?'confirmed':report.bindings.length?'pending':'unlinked';
  const state=inventory==='confirmed'?'Consumo registrado / corte confirmado':inventory==='pending'?'Consumo previsto / corte pendiente de confirmar':'Consumo previsto / sin rollo vinculado';
  const status=complete?report.analysisOnly?'Análisis del SVG / sin movimiento de inventario':state:'Resultado sin completar / '+report.status;
  const comparison=complete&&benefits.hasRescue&&benefits.comparable;
  const change=(before,after,unit,digits=3)=>before===null||after===null?'No registrado':measure(Math.max(0,before-after),unit,digits)+' menos';
  const comparisonRows=comparison?[
    ['Aprovechamiento',measure(benefits.primaryEfficiency,'%',2),measure(benefits.efficiency,'%',2),'+'+measure(benefits.gain,'%',2)],
    ['Merma',measure(benefits.before.area,'m²'),measure(benefits.waste.area,'m²'),change(benefits.before.area,benefits.waste.area,'m²')],
    ['Peso de merma',measure(benefits.before.kg,'kg'),measure(benefits.waste.kg,'kg'),change(benefits.before.kg,benefits.waste.kg,'kg')],
    ['Valor en merma',soles(benefits.before.cost),soles(benefits.waste.cost),benefits.avoided.cost===null?'No registrado':soles(benefits.avoided.cost)+' menos']
  ]:[];
  return {report,analysisOnly:!!report.analysisOnly,imported:!!report.imported,benefits,complete,plans,inventory,status,comparison,comparisonRows,
    date:date(report.row.fecha),orders:orderRows(report),rolls:rollRequirements(report,benefits),
    multiFabric:new Set(plans.map(p=>p.template.fabric)).size>1,
    materials:benefits.materials.map(m=>({...m,rows:[
      [report.analysisOnly?'Piezas del plano':'Prenda principal',m.primary],...(benefits.hasRescue&&m.rescue.area>0?[['Prendas de rescate',m.rescue]]:[]),
      [report.analysisOnly?'Espacio libre':'Merma restante',m.waste],[report.analysisOnly?'Área evaluada':'Total útil cortado',m.total]
    ].map(([label,v])=>[label,pdfNumber(v.area),pdfNumber(v.kg),pdfNumber(v.cost,2)])})),
    legacyRows:(report.data.records||[]).map(r=>[fabricName(r.fabric_id),measure(r.area_util_m2,'m²'),measure(r.area_desperdicio_m2,'m²'),measure(r.porcentaje_util,'%',2)])
  };
}
