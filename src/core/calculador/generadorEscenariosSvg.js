(function(root){
  'use strict';
  var nt=root.NestingTextil=root.NestingTextil||{}, NS='http://www.w3.org/2000/svg';
  function element(tag,attrs){var e=document.createElementNS(NS,tag);Object.keys(attrs).forEach(function(k){e.setAttribute(k,attrs[k]);});return e;}
  function construirSvgEscenario(sheet,scenario,rescue){
    if(typeof document==='undefined')return null;
    var canvas=sheet.canvas, width=canvas.ancho, height=canvas.alto;
    var combined=rescue && rescue.resultado_combinado;
    var source=(scenario===3 && combined && combined.svg_element) || (sheet.resultado && sheet.resultado.svg_element);
    if(!source)return null;
    var svg=source.cloneNode(true);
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
      var fill=!!combined && scenario===3 && id && !primaryIds.has(id);
      p.setAttribute('data-layer',fill?'rescue':'primary');
      p.setAttribute('fill',p.classList.contains('hole')?'#ffffff':fill?'#d5ebe4':'#e4e7e7');
      p.setAttribute('stroke',fill?'#286450':'#293b3b');p.setAttribute('stroke-width','0.3');
    });
    var strip=sheet.evaluacion_franja || {};
    if(scenario===2){
      var region=element('rect',{'data-layer':'space',x:0,y:0,width:width,height:strip.corte_30?strip.punto_corte_mm:height,fill:'#f2e7c9'});
      svg.insertBefore(region,svg.querySelector('g'));
    }
    if(scenario!==1 && strip.corte_30){
      svg.appendChild(element('line',{'data-layer':'cut',x1:0,y1:strip.punto_corte_mm,x2:width,y2:strip.punto_corte_mm,stroke:'#a55b36','stroke-width':'0.5','stroke-dasharray':'4 3'}));
    }
    if(scenario===3){
      var metrics=(combined && combined.metricas_r15) || sheet.resultado.metricas_r15;
      ((metrics && metrics.lineas_compartidas_absolutas)||[]).forEach(function(l){svg.appendChild(element('line',{'data-layer':'shared',x1:l.x1,y1:l.y1,x2:l.x2,y2:l.y2,stroke:'#29715b','stroke-width':'0.5'}));});
    }
    return svg;
  }
  function generarMetadatosEscenarios(sheet,strip,rescue){return {escenario_1_bruto:{descripcion:'Prenda principal'},escenario_2_analisis:{descripcion:'Espacio disponible',linea_corte_roja:!!strip.corte_30},escenario_3_final:{descripcion:'Plan final',piezas_relleno:!!(rescue && rescue.unidades_colocadas_por_lienzo)}};}
  var api={construirSvgEscenario:construirSvgEscenario,generarMetadatosEscenarios:generarMetadatosEscenarios};Object.assign(nt,api);nt.generadorEscenariosSvg=api;
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
