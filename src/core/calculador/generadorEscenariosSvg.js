(function(root){
  'use strict';
  var nt=root.NestingTextil=root.NestingTextil||{}, NS='http://www.w3.org/2000/svg', maskSequence=0;
  function element(tag,attrs){var e=document.createElementNS(NS,tag);Object.keys(attrs).forEach(function(k){e.setAttribute(k,attrs[k]);});return e;}
  function construirSvgEscenario(sheet,scenario,rescue){
    if(typeof document==='undefined')return null;
    var canvas=sheet.canvas, width=canvas.ancho, height=canvas.alto;
    var combined=rescue && rescue.resultado_combinado;
    var source=(scenario===3 && combined && combined.svg_element) || (sheet.resultado && sheet.resultado.svg_element);
    if(!source)return null;
    var svg=source.cloneNode(true);
    svg.querySelectorAll('.linea-corte-compartido').forEach(function(line){line.remove();});
    svg.removeAttribute('style');
    svg.setAttribute('xmlns',NS);svg.setAttribute('width',width+'mm');svg.setAttribute('height',height+'mm');
    svg.setAttribute('viewBox','0 0 '+width+' '+height);svg.setAttribute('preserveAspectRatio','xMidYMid meet');
    // View styling is separate from millimetre geometry and downloadable CAD dimensions.
    var bin=svg.querySelector('.bin');if(bin)bin.remove();
    svg.insertBefore(element('rect',{'data-layer':'fabric',x:0,y:0,width:width,height:height,fill:'#ffffff'}),svg.firstChild);
    var primaryIds=new Set(Array.from(sheet.resultado.svg_element.querySelectorAll('[data-piece-id], [data-molde]')).map(function(p){return p.getAttribute('data-piece-id') || p.getAttribute('data-molde');}));
    svg.querySelectorAll('g path, g polygon, g rect').forEach(function(p){
      if(p.style.display==='none'){p.remove();return;}
      var id=p.getAttribute('data-piece-id') || p.getAttribute('data-molde');
      var imported=sheet.resultado.importado;
      var fill=imported?p.getAttribute('data-priority')==='2':!!combined && scenario===3 && id && !primaryIds.has(id);
      if(imported&&scenario===1&&fill){p.remove();return;}
      p.setAttribute('data-layer',fill?'rescue':'primary');
      p.setAttribute('data-priority',fill?'2':'1');
      p.setAttribute('fill',p.classList.contains('hole')?'#ffffff':fill?'#b6dfc9':'#d9dde0');
      p.setAttribute('stroke',fill?'#21654a':'#37434c');p.setAttribute('stroke-width','0.5');
      if(fill)p.setAttribute('stroke-dasharray','10 6');else p.removeAttribute('stroke-dasharray');
      var title=element('title',{});title.textContent=(fill?'P2 · Rescate':'P1 · Principal')+(id?' · Molde '+id:'');p.appendChild(title);
    });
    var strip=(scenario===2 && sheet.evaluacion_franja_principal) || sheet.evaluacion_franja || {};
    if(scenario===2){
      var maskId='free-fabric-'+(++maskSequence),defs=element('defs',{}),mask=element('mask',{id:maskId,maskUnits:'userSpaceOnUse',x:0,y:0,width:width,height:height});
      mask.appendChild(element('rect',{x:0,y:0,width:width,height:height,fill:'#fff'}));
      Array.from(svg.children).filter(g=>g.localName==='g').forEach(g=>{
        var occupied=g.cloneNode(true);
        occupied.querySelectorAll('path, polygon, rect').forEach(p=>{var hole=p.classList.contains('hole');Array.from(p.attributes).filter(a=>a.name.startsWith('data-')||a.name==='id'||a.name==='class').forEach(a=>p.removeAttribute(a.name));p.setAttribute('fill',hole?'#fff':'#000');p.setAttribute('stroke','none');});
        mask.appendChild(occupied);
      });
      defs.appendChild(mask);svg.insertBefore(defs,svg.firstChild);
      svg.appendChild(element('rect',{'data-layer':'space',x:0,y:0,width:width,height:strip.corte_30?strip.punto_corte_mm:height,fill:'#f2e7c9',mask:'url(#'+maskId+')'}));
    }
    if(strip.corte_30){
      svg.appendChild(element('rect',{'data-layer':'returned',x:0,y:strip.punto_corte_mm,width:width,height:Math.max(0,height-strip.punto_corte_mm),fill:'#e8ecea','fill-opacity':'.5'}));
      svg.appendChild(element('line',{'data-layer':'cut',x1:0,y1:strip.punto_corte_mm,x2:width,y2:strip.punto_corte_mm,stroke:'#a55b36','stroke-width':'0.5','stroke-dasharray':'4 3'}));
    }
    if(scenario===3){
      var metrics=(combined && combined.metricas_r15) || sheet.resultado.metricas_r15;
      ((metrics && metrics.lineas_compartidas_absolutas)||[]).forEach(function(l){svg.appendChild(element('line',{'data-layer':'shared','data-cut-role':l.referencia?'reference':'shared-cut',x1:l.x1,y1:l.y1,x2:l.x2,y2:l.y2,stroke:'#29715b','stroke-width':'0.5',...(l.referencia?{'stroke-dasharray':'6 4'}:{})}));});
    }
    return svg;
  }
  function generarMetadatosEscenarios(sheet,strip,rescue){return {escenario_1_bruto:{descripcion:'Prenda principal'},escenario_2_analisis:{descripcion:'Espacio disponible',linea_corte_roja:!!strip.corte_30},escenario_3_final:{descripcion:'Plan final',piezas_relleno:!!(rescue && rescue.unidades_colocadas_por_lienzo)}};}
  var api={construirSvgEscenario:construirSvgEscenario,generarMetadatosEscenarios:generarMetadatosEscenarios};Object.assign(nt,api);nt.generadorEscenariosSvg=api;
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
