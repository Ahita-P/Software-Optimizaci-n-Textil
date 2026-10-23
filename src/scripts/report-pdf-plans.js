import { parseSvg } from './report-svg.js';
import { clean, colors } from './report-pdf-layout.js';
import { measure, pdfNumber } from './report-pdf-model.mjs';
import { fabricName } from './report-data.mjs';
import reportLogo from '../../assets/brand/doliop-studio-logo-negro.svg?raw';

function shortLines(layout,value,width,size,max=2) {
  const lines=layout.lines(value,width,size,true);
  if(lines.length<=max)return lines;
  const result=lines.slice(0,max);let last=result[max-1];
  while(layout.pdf.getTextWidth(last+'...')>width)last=last.slice(0,-1);
  result[max-1]=last+'...';return result;
}
function legend(layout,pageHeight,shared,{analysis=false,rescue=true,returned=true,reference=false}={}) {
  const p=layout.pdf,y=pageHeight-32;let x=layout.margin;
  [[analysis?'Piezas del plano':'Principal',colors.p1,colors.ink],['Rescate',colors.p2,colors.green],['Franja sin cortar',[235,237,235],colors.muted]].forEach(([label,fill,stroke],i)=>{
    if(i===1&&!rescue||i===2&&!returned)return;
    p.setFillColor(...fill);p.setDrawColor(...stroke);p.setLineWidth(.2);if(i===1)p.setLineDashPattern([.9,.6],0);
    p.rect(x,y,4.5,3,'FD');p.setLineDashPattern([],0);layout.font(7.5,false,colors.muted);p.text(label,x+6.5,y+2.5);x+=i===2?51:35;
  });
  if(returned){p.setDrawColor(165,91,54);p.setLineDashPattern([1,.7],0);p.line(x,y+1.5,x+5,y+1.5);p.setLineDashPattern([],0);
  layout.font(7.5,false,colors.muted);p.text('Línea de corte',x+7,y+2.5);}
  if(shared){p.setDrawColor(16,185,129);p.setLineDashPattern([1,.5],0);p.line(layout.margin,y+7,layout.margin+5,y+7);p.setLineDashPattern([],0);p.text(reference?'Unión de moldes · referencia interna':'Trazo de borde compartido',layout.margin+7,y+8);}
  layout.font(7.5,false,colors.muted);
  p.text('Vista proporcional en A4. No cortar a escala real. El SVG conserva la geometría en milímetros.',layout.margin,pageHeight-18);
}
export async function drawPlanPages(layout,model) {
  const p=layout.pdf;
  for(const plan of model.plans){
    const t=plan.template,svg=t.svg?parseSvg(t.svg):null;
    const view=svg?.getAttribute('viewBox')?.trim().split(/[ ,]+/).map(Number);
    const frame=svg?.hasAttribute('data-margin-frame')?view?.slice(2):[Number(t.width_mm),Number(t.height_mm)];
    const validFrame=frame?.length===2&&frame.every(n=>Number.isFinite(n)&&n>0);
    if(svg&&!validFrame)throw Error('El plano '+plan.id+' no conserva dimensiones físicas válidas.');
    p.addPage('a4',validFrame&&frame[0]>frame[1]?'landscape':'portrait');plan.page=p.getNumberOfPages();
    const pageWidth=p.internal.pageSize.getWidth(),pageHeight=p.internal.pageSize.getHeight(),width=pageWidth-layout.margin*2;
    layout.font(7.5,true,colors.muted);p.text(clean('PLANO '+plan.id+' / '+fabricName(t.fabric)+' / '+plan.kind).slice(0,90),layout.margin,33);
    layout.font(10,true,colors.green);p.text(clean('PREPARAR '+pdfNumber(plan.repeats,0)+(plan.repeats===1?' CAPA':' CAPAS')+' EN TOTAL'),pageWidth-layout.margin,33,{align:'right'});
    const title=shortLines(layout,plan.name,width,14);
    layout.font(14,true);p.text(title,layout.margin,41,{lineHeightFactor:1.15});
    let top=42+title.length*5.7;
    const half=(width-6)/2;
    const stats=model.analysisOnly?[['Lienzo completo',plan.useful],['Área evaluada por capa',measure(Number(t.width_mm)*Number(t.height_mm)/1e6,'m²')],['Distribución','Posiciones originales conservadas'],['Contenido','Contornos del SVG importado']]:[['Lienzo útil completo',plan.useful],['Corte físico con márgenes',plan.gross],
      [t.origin==='svg_importado'?'Capacidad declarada por capa':model.multiFabric?'Aporte principal por capa':'Prendas principales por capa',measure(plan.primary,'u.',0)],
      [model.multiFabric?'Aporte de rescate por capa':'Prendas de rescate por capa',measure(plan.rescue,'u.',0)]];
    stats.forEach(([label,value],i)=>{const x=layout.margin+(i%2)*(half+6),y=top+Math.floor(i/2)*11;
      layout.font(7.5,false,colors.muted);p.text(label,x,y);layout.font(9,true);p.text(clean(value),x,y+4.5);
    });
    top+=23;
    if(model.multiFabric){layout.font(7.5,false,colors.muted);p.text('Los aportes de distintas telas pertenecen a las mismas prendas. Ver el total del pedido.',layout.margin,top);top+=5;}
    layout.font(7.5,false,colors.muted);p.text(clean('Una capa / Largo útil de corte: '+plan.cut+' / Aprovechamiento: '+measure(t.efficiency,'%',2)),layout.margin,top);top+=5;
    const drawingBottom=pageHeight-37,availableH=drawingBottom-top;
    if(svg){
      const scale=Math.min(width/frame[0],availableH/frame[1]),w=frame[0]*scale,h=frame[1]*scale;
      const x=layout.margin+(width-w)/2,y=top+(availableH-h)/2;
      svg.setAttribute('width',String(w));svg.setAttribute('height',String(h));
      p.saveGraphicsState();await p.svg(svg,{x,y,width:w,height:h});p.restoreGraphicsState();
      p.setLineWidth(.2);p.setDrawColor(...colors.line);p.rect(x,y,w,h);
    }else{
      p.setDrawColor(...colors.line);p.rect(layout.margin,top,width,availableH);layout.font(11,false,colors.muted);
      p.text('Este registro no conserva el SVG del plano.',pageWidth/2,top+availableH/2,{align:'center'});
    }
    legend(layout,pageHeight,!!svg?.querySelector('.linea-corte-compartido,[data-layer="shared"]'),{reference:!!svg?.querySelector('[data-cut-role="reference"]'),analysis:model.analysisOnly,rescue:plan.rescue>0||t.origin==='svg_importado'&&model.report.data.source?.priorities?.some(p=>p.priority===2&&p.count>0),returned:t.cut_mm<t.height_mm});
  }
}
export async function stampReport(layout,model) {
  const p=layout.pdf,count=p.getNumberOfPages();
  for(let i=1;i<=count;i++){
    p.setPage(i);const w=p.internal.pageSize.getWidth(),h=p.internal.pageSize.getHeight();
    const logo=parseSvg(reportLogo),width=42,height=width*112/466;logo.setAttribute('width',String(width));logo.setAttribute('height',String(height));
    p.saveGraphicsState();await p.svg(logo,{x:layout.margin,y:7,width,height});p.restoreGraphicsState();
    layout.font(8,true,colors.muted);p.text('REPORTE DE CORTE',w-layout.margin,11,{align:'right'});
    layout.font(8,false,colors.muted);p.text(clean('Reporte #'+model.report.row.id),w-layout.margin,16,{align:'right'});
    p.setDrawColor(...colors.line);p.setLineWidth(.2);p.line(layout.margin,23,w-layout.margin,23);
    layout.font(7.5,false,colors.muted);p.text(model.analysisOnly?'DoliOp Studio / Análisis de áreas':'DoliOp Studio / Producción prevista',layout.margin,h-9);p.text(i+' / '+count,w-layout.margin,h-9,{align:'right'});
  }
}
