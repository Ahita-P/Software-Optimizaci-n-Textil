import { jsPDF } from 'jspdf';
import 'svg2pdf.js';
import { parseSvg } from './report-svg.js';
import reportLogo from '../../assets/brand/doliop-studio-logo-negro.svg?raw';
import { date, number, money, canvasRows, templateName, fabricName, outcome, orderComparison, productionTable, materialStory, rulesTable, consumptionTable } from './report-data.mjs';

// A report is scaled to A4. The separately exported SVG keeps its physical mm dimensions.
export async function createReportPdf(report) {
  const pdf=new jsPDF({unit:'mm',format:'a4',compress:true});
  pdf.setProperties({title:`DoliOp - Ejecución ${report.row.id} - ${report.title}`,author:'DoliOp Studio',subject:'Reporte de optimización textil'});
  const margin=18, width=174, bottom=275, contentTop=33; let y=contentTop;
  const clean=s=>String(s??'No registrado')
    .replace(/[→↔]/g,' - ').replace(/×/g,'x').replace(/[–—]/g,'-').replace(/•/g,'-')
    // The built-in Helvetica font is WinAnsi. Remove decorative Unicode symbols
    // instead of allowing them to become unreadable sequences in the PDF.
    .replace(/[\u2000-\u206F\u2100-\u2BFF\u{1F000}-\u{1FFFF}]/gu,'')
    .replace(/[^\x09\x0A\x0D\x20-\x7E\u00A0-\u00FF]/g,'');
  function newPage(){pdf.addPage('a4','portrait');y=contentTop;}
  function space(h){if(y+h>bottom)newPage();}
  function text(value,{size=10,bold=false,color=40,gap=4}={}){
    pdf.setFont('helvetica',bold?'bold':'normal');pdf.setFontSize(size);pdf.setTextColor(color);
    const lines=pdf.splitTextToSize(clean(value),width);
    for(const line of lines){space(size*.45+1);pdf.text(line,margin,y);y+=size*.45+1;} y+=gap;
  }
  function section(title){space(19);y+=5;text(title,{size:13,bold:true,gap:4});}
  function rows(items){
    pdf.setLineWidth(.2);
    for(const [key,value] of items){
      pdf.setFontSize(9);pdf.setFont('helvetica','normal');
      const a=pdf.splitTextToSize(clean(key),91),b=pdf.splitTextToSize(clean(value),73);
      const n=Math.max(a.length,b.length);
      for(let i=0;i<n;i++){
        space(5);pdf.setTextColor(100);pdf.text(a[i]||'',margin,y);pdf.setTextColor(30);pdf.text(b[i]||'',margin+100,y);y+=4.8;
      }
      pdf.setDrawColor(225);pdf.line(margin,y-2,margin+width,y-2);y+=2.5;
    }
    y+=3;
  }
  function table(model, proportions){
    const columns=model.headers.length, widths=(proportions||[.4,...Array(columns-1).fill(.6/(columns-1))]).map(n=>n*width);
    const draw=(values,header=false,index=0)=>{
      pdf.setFontSize(9);pdf.setFont('helvetica',header?'bold':'normal');
      const lines=values.map((v,i)=>pdf.splitTextToSize(clean(v),widths[i]-7));let offset=0,total=Math.max(...lines.map(l=>l.length));
      if(y+Math.min(total*4.2+7,80)>bottom){newPage();if(!header)draw(model.headers,true);}
      while(offset<total){
        let count=Math.floor((bottom-y-7)/4.2);
        if(count<1){newPage();if(!header)draw(model.headers,true);count=Math.floor((bottom-y-7)/4.2);}
        count=Math.min(count,total-offset);const height=count*4.2+7;
        pdf.setFont('helvetica',header?'bold':'normal');pdf.setFontSize(9);
        pdf.setFillColor(header?36:index%2===0?245:255);pdf.rect(margin,y,width,height,'F');pdf.setTextColor(header?255:40);
        let x=margin;for(let i=0;i<columns;i++){const part=lines[i].slice(offset,offset+count);if(part.length)pdf.text(part,i===0?x+3:x+widths[i]-3,y+5,{align:i===0?'left':'right',lineHeightFactor:1.3});x+=widths[i];}y+=height;offset+=count;
      }
    };
    space(22);draw(model.headers,true);model.rows.forEach((r,i)=>draw(r,false,i));y+=7;
  }
  text(report.title,{size:24,bold:true,gap:5});
  text(`Ejecución #${report.row.id} · ${report.status} · ${date(report.row.fecha)}`,{size:10,color:90});
  rows([['Talla',report.size||'No registrada'],['Motor',report.row.motor],['Vinculación al inventario',report.row.vinculado?'Plan asociado a rollos':'Sin asociación a un rollo']]);
  text('Este documento registra el cálculo del motor. Las cantidades son producción prevista; guardar o exportar el plan no descuenta existencias.',{size:9,color:90});
  if(report.consumption?.length){
    section('Corte confirmado / consumo del rollo');table(consumptionTable(report));
    text('Confirmado el '+date(report.consumption[0].confirmado_en)+'. El consumo incluye todas las capas y sus márgenes. No se vuelve a descontar al abrir o exportar este reporte.',{size:9,color:90});
  }else if(report.row.estado==='COMPLETADO')text('Corte pendiente: todavía no se ha registrado un descuento de tela para esta ejecución.',{size:10,bold:true});
  section('01 / Lo que obtuviste');
  const result=outcome(report);text(result.title,{size:16,bold:true});text(result.text,{size:11,color:90});
  table(orderComparison(report));
  if(report.templates.length){section('Cómo se completa el corte');table(productionTable(report));text('Una plantilla puede repetirse varias veces. Si la prenda usa dos telas, cada tela aporta partes de las mismas prendas: sus totales no se suman.',{size:9,color:90});}
  rows([['Tiempo de cálculo',report.row.duracion_ms==null?'No registrado':number(report.row.duracion_ms/1000)+' s']]);
  text('Aprovechamiento neto = área de piezas principales y de rescate / área útil cortada. Las repeticiones se ponderan por su área. Se excluyen los márgenes y la franja que permanece en el rollo.',{size:9,color:90});
  if(report.row.error_mensaje)text(report.row.error_mensaje,{size:10});
  if(report.row.estado==='EN_CURSO')text('No hay un cierre registrado. La ejecución pudo quedar interrumpida antes de guardar su resultado.');
  if(report.legacy)text('Registro anterior: se incluyen únicamente los datos conservados en la base de datos. Los campos ausentes se identifican como no registrados.',{size:9,color:90});
  if(report.warnings.length){section('Advertencias de medidas');for(const warning of report.warnings)text(warning,{size:9});}
  newPage();section('02 / Pedido y moldes');
  if(!report.requests.length)text('El registro no conserva el detalle del pedido.');
  for(const r of report.requests){
    text(`${r.priority===2?'P2 · Rescate':'P1 · Principal'} / ${r.name} / ${r.size||'Sin talla'}`,{size:11,bold:true});
    text(`Cantidad solicitada: ${r.priority===2&&r.quantity===0?'máxima capacidad':number(r.quantity,0)}`,{size:9});
    if(r.molds?.length)table({headers:['Molde','Tela','Medidas (cm)','Piezas por prenda'],rows:r.molds.map(m=>[m.name,fabricName(m.fabric),number(m.width_cm)+' x '+number(m.height_cm),number(m.quantity,0)])});
  }
  section('03 / Decisiones para este corte');table(rulesTable(report.data),[.29,.25,.46]);
  for(const [key,c] of Object.entries(report.data.canvases||{})){
    if(!c||typeof c!=='object'||!report.data.materials?.[key])continue;
    section(fabricName(key)+' / '+report.data.materials[key].name);rows(canvasRows(c));
    const m=report.data.materials[key];rows([['Gramaje',number(m.density*1000)+' g/m²']]);
  }
  if(report.bindings.length){section('Rollos vinculados');for(const b of report.bindings)rows([['Tela',b.material.name],['Lote',b.roll.lot||'Sin lote'],['Ancho del rollo',number(b.roll.width_cm)+' cm'],['Metraje disponible al vincular',number(b.roll.remaining_m)+' m']]);}
  section('04 / Cómo se aprovecha la tela');
  if(!report.reports.length && !report.data.records?.length)text('Este registro no conserva un balance detallado.');
  for(const r of report.reports){
    const story=materialStory(r,report.templates,report.requests.some(q=>q.priority===2));section(story.name);text(story.intro,{size:10});
    if(story.useful!=null){space(18);pdf.setFillColor(225);pdf.roundedRect(margin,y,width,3,1,1,'F');pdf.setFillColor(65);pdf.roundedRect(margin,y,Math.max(.1,width*Math.max(0,Math.min(100,story.useful))/100),3,1,1,'F');y+=10;text(number(story.useful,1)+' % en piezas   /   '+number(story.waste,1)+' % de merma',{size:9,color:90});}
    table(story.composition);rows(story.consumption);text(story.costNote,{size:9,color:90});
    if(story.comparison){section('Qué aporta el rescate');table(story.comparison);text('La comparación usa el mismo acomodo antes y después de añadir piezas de rescate. Los puntos indican puntos porcentuales de aprovechamiento.',{size:9,color:90});}
    else text('No se activó el rescate de tela para este pedido.',{size:9,color:90});
    text(story.returnNote,{size:10});if(story.shared)text(story.shared,{size:10});
  }
  for(const r of report.data.records||[])rows([['Tela',fabricName(r.fabric_id)],['Prendas previstas',number(r.prendas_producidas,0)],['Área útil',number(r.area_util_m2,3)+' m²'],['Merma',number(r.area_desperdicio_m2,3)+' m²'],['Aprovechamiento',number(r.porcentaje_util)+' %'],['Costo útil',money(r.costo_util_usd)],['Costo de merma',money(r.costo_desperdicio_usd)]]);
  if(report.templates.length){
    for(const t of report.templates){
      // Every distinct template gets a dedicated A4 sheet. Repetitions remain
      // a quantity, never extra copies of an identical drawing in the report.
      pdf.addPage('a4',t.width_mm>t.height_mm?'landscape':'portrait');
      const pageWidth=pdf.internal.pageSize.getWidth(),pageHeight=pdf.internal.pageSize.getHeight();
      const drawingWidth=pageWidth-margin*2;
      pdf.setFont('helvetica','bold');pdf.setFontSize(9);pdf.setTextColor(100);
      pdf.text(`05 / LIENZO ${t.index+1} DE ${report.templates.length}`,margin,contentTop);
      pdf.setFontSize(14);pdf.setTextColor(30);
      const title=pdf.splitTextToSize(clean(`${fabricName(t.fabric)} · ${t.name} · ${templateName(t)}`),drawingWidth);
      pdf.text(title,margin,contentTop+8,{lineHeightFactor:1.15});
      const metadataY=contentTop+8+title.length*5.7;
      pdf.setFont('helvetica','normal');pdf.setFontSize(9);pdf.setTextColor(75);
      const cutNote=t.gross_width_cm>0&&t.gross_cut_cm>0
        ?`Corte con márgenes: ${number(t.gross_width_cm)} x ${number(t.gross_cut_cm)} cm`:'';
      const efficiencyNote=t.efficiency==null?'':`Aprovechamiento: ${number(t.efficiency)} %`;
      const metadata=pdf.splitTextToSize(clean(
        `${number(t.width_mm/10)} x ${number(t.height_mm/10)} cm útiles  ·  Repetir ${number(t.repetitions,0)} ${t.repetitions===1?'vez':'veces'}  ·  ${number(t.units,0)} ${t.units===1?'prenda':'prendas'} por corte`+
        (t.rescue>0?`  ·  ${number(t.rescue,0)} ${t.rescue===1?'prenda':'prendas'} de rescate por corte`:'')+
        ([cutNote,efficiencyNote].some(Boolean)?'\n'+[cutNote,efficiencyNote].filter(Boolean).join('  ·  '):'')
      ),drawingWidth);
      pdf.text(metadata,margin,metadataY,{lineHeightFactor:1.25});
      const top=metadataY+metadata.length*4.5+5, drawingBottom=pageHeight-29;
      const availableH=drawingBottom-top;
      if(availableH<20)throw new Error('El nombre del lienzo es demasiado largo para mostrar el plano en una hoja A4.');
      if(t.svg){
        const svg=parseSvg(t.svg);
        if(!(t.width_mm>0&&t.height_mm>0))throw new Error('No se puede representar el plano sin dimensiones válidas.');
        const frame=svg.hasAttribute('data-margin-frame')?svg.getAttribute('viewBox').split(/[ ,]+/).map(Number).slice(2):[t.width_mm,t.height_mm];
        if(!frame.every(n=>Number.isFinite(n)&&n>0))throw Error('El marco físico del SVG no tiene dimensiones válidas.');
        const scale=Math.min(drawingWidth/frame[0],availableH/frame[1]),w=frame[0]*scale,h=frame[1]*scale;
        const x=margin+(drawingWidth-w)/2, drawingY=top+(availableH-h)/2;
        // Explicit px viewport prevents CSS mm conversion from changing the viewBox ratio.
        svg.setAttribute('width',String(w));svg.setAttribute('height',String(h));
        pdf.saveGraphicsState();
        await pdf.svg(svg,{x,y:drawingY,width:w,height:h});
        pdf.restoreGraphicsState();pdf.setLineWidth(.2);pdf.setDrawColor(195);
        // Some saved SVGs include a white background: outline the sheet after
        // rendering it so that its four physical edges remain visible.
        pdf.rect(x,drawingY,w,h);
      }else{
        pdf.setDrawColor(215);pdf.rect(margin,top,drawingWidth,availableH);
        pdf.setFontSize(11);pdf.setTextColor(100);
        pdf.text('Este registro no conserva el SVG del lienzo.',pageWidth/2,top+availableH/2,{align:'center'});
      }
      pdf.setFont('helvetica','normal');pdf.setFontSize(8);pdf.setTextColor(95);
      pdf.text('Vista proporcional en A4. Para cortar a tamaño real, utiliza el SVG en milímetros.',margin,pageHeight-22);
      pdf.setFillColor(217,221,224);pdf.setDrawColor(55,67,76);pdf.setLineWidth(.3);pdf.rect(margin,pageHeight-20,5,3,'FD');
      pdf.setTextColor(75);pdf.text('P1 Principal: continuo',margin+7,pageHeight-17);
      pdf.setFillColor(182,223,201);pdf.setDrawColor(33,101,74);pdf.setLineDashPattern([1,.6],0);pdf.rect(margin+57,pageHeight-20,5,3,'FD');pdf.setLineDashPattern([],0);
      pdf.text('P2 Rescate: discontinuo',margin+64,pageHeight-17);
      pdf.text('Verde: corte compartido',margin+123,pageHeight-17);
    }
  }
  const pages=pdf.getNumberOfPages();
  for(let i=1;i<=pages;i++){
    pdf.setPage(i);pdf.setFont('helvetica','normal');pdf.setFontSize(8);pdf.setTextColor(110);
    const pageWidth=pdf.internal.pageSize.getWidth(),pageHeight=pdf.internal.pageSize.getHeight();
    const logo=parseSvg(reportLogo),logoWidth=48,logoHeight=logoWidth*112/466;
    logo.setAttribute('width',String(logoWidth));logo.setAttribute('height',String(logoHeight));
    pdf.saveGraphicsState();
    await pdf.svg(logo,{x:margin,y:7,width:logoWidth,height:logoHeight});
    pdf.restoreGraphicsState();
    pdf.setFont('helvetica','normal');pdf.setFontSize(8);pdf.setTextColor(95);
    pdf.text('REPORTE DE PRODUCCIÓN',pageWidth-margin,12,{align:'right'});
    pdf.text(`Ejecución #${report.row.id}`,pageWidth-margin,17,{align:'right'});
    pdf.setLineWidth(.2);pdf.setDrawColor(225);pdf.line(margin,23,pageWidth-margin,23);
    pdf.text(`${i} / ${pages}`,pageWidth-margin,pageHeight-10,{align:'right'});
    pdf.text('Reporte de cálculo · Archivo de producción',margin,pageHeight-10);
  }
  return new Uint8Array(pdf.output('arraybuffer'));
}
