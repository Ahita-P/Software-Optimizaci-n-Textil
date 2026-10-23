(function(root) {
  'use strict';
  var nt = root.NestingTextil = root.NestingTextil || {};
  var registry = typeof module !== 'undefined' && module.exports ? require('../registry') : nt.EngineRegistry;
  var orientation = root.NestingOrientation || (typeof require==='function'?require('../../motor/orientacion'):null);
  var search = root.NestingSearch || (typeof require==='function'?require('../../motor/busquedaGenetica'):null);
  var escape = function(s) { return String(s).replace(/[&<>"']/g, function(c) { return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]; }); };
  var activeRun = false;
  function build(pieces, canvas) {
    var width = canvas.width ?? canvas.ancho, height = canvas.height ?? canvas.alto;
    if (![width,height].every(function(n) {return Number.isFinite(n) && n > 0;})) throw new Error('Dimensiones del lienzo inválidas (mm).');
    if (!pieces.length) throw new Error('No hay moldes que colocar.');
    var total = 0, geometries = {};
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+height+'" viewBox="0 0 '+width+' '+height+'"><rect id="bin" width="'+width+'" height="'+height+'"/>';
    pieces.forEach(function(p, i) {
      var qty = p.quantity ?? p.cantidad_total ?? 1;
      if (!Number.isSafeInteger(qty) || qty < 1) throw new Error('Cantidad de molde inválida.');
      var d = p.svg_path || p.svgPath;
      if (!d && p.poligono && p.poligono.length >= 3) d = p.poligono.map(function(pt,j) { return (j?'L':'M')+pt.x+' '+pt.y; }).join(' ')+' Z';
      if (!d || /NaN|Infinity/.test(d)) throw new Error('Falta una geometría válida para '+(p.nombre || p.id || i)+'.');
      var id = String(p.id || p.molde_id || 'piece_'+i);
      var rotations = p.rotaciones_permitidas || p.allowed_rotations_deg || p.allowed_rotations || [0,180];
      if (!rotations.length || !rotations.every(Number.isFinite)) throw new Error('Giros inválidos: '+id);
      geometries[id] = d;
      var fixed=p.fixedPosition,fixedAttr='';
      if(fixed){
        if(qty!==1||![fixed.x,fixed.y,fixed.rotation].every(Number.isFinite))throw new Error('Posición fija inválida.');
        fixedAttr=' data-fixed-position="'+escape(JSON.stringify(fixed))+'"';
      }
      for(var j=0;j<qty;j++) {
        total++;
        svg += '<path id="p_'+total+'" data-instance-id="instance_'+total+'" data-piece-id="'+escape(id)+'" data-rotations="'+rotations.join(',')+'"'+fixedAttr+' d="'+escape(d)+'" fill="none" stroke="#1d2525" stroke-width="0.3"/>';
      }
    });
    return { svg:svg+'</svg>', total:total, width:width, height:height, geometries:geometries };
  }
  function nestOnce(pieces, canvas, options) {
    options = options || {};
    if(options.disposicionArmonica){
      if(activeRun)return Promise.reject(new Error('Ya existe un cálculo activo. Cancélalo o espera a que termine.'));
      activeRun=true;
      return Promise.resolve().then(function(){build(pieces,canvas);return nt.nestHarmonic(pieces,canvas,options);})
        .finally(function(){activeRun=false;});
    }
    return new Promise(function(resolve,reject) {
      var engine = root.SvgNest;
      if (!engine) { reject(new Error('SVGnest no está disponible.')); return; }
      if (activeRun) { reject(new Error('Ya existe un cálculo activo. Cancélalo o espera a que termine.')); return; }
      activeRun = true;
      var signal = options.signal, finished=false, best=options.incumbent||null, control;
      var memo=options.geometryMemo;
      function finish(error, result) {
        if(finished) return; finished=true; activeRun=false; engine.stop();
        if(memo) memo.end();
        if(signal) signal.removeEventListener('abort',abort);
        if(result&&control)result.search_stats=control.stats;
        if(error) reject(error instanceof Error ? error : new Error(error.message || 'No se pudo ejecutar el motor. Comprueba que sus archivos y workers estén disponibles.')); else resolve(result);
      }
      function abort() { var error=new Error('Optimización cancelada.');error.name='AbortError';finish(error); }
      if(signal && signal.aborted) { abort();return; }
      if(signal) signal.addEventListener('abort',abort,{once:true});
      var info;
      try {
        info=build(pieces,canvas);
        control=search.tracker(options);
        engine.stop();
        if (engine.setGeometryMemo) engine.setGeometryMemo(memo || null);
        if (memo) memo.begin();
        var policy=orientation.policy(options.orientacion_acomodo ?? options.placementOrientation,canvas);
        engine.config({spacing:options.spacing ?? 2, rotations:options.rotations || 2, populationSize:options.populationSize ?? 6, mutationRate:options.mutationRate ?? 10, curveTolerance:options.curveTolerance ?? 0.1, useHoles:!!options.useHoles, exploreConcave:!!options.exploreConcave,
          placementOrientation:policy.edge,placementObjective:policy.objective,compactFixed:!!options.compactFixed,initialSearch:options.initialSearch||[]});
        var parsed=engine.parsesvg(info.svg);
        engine.setbin(parsed.querySelector('#bin'));
      } catch(error) {finish(error);return;}
      var started=engine.start(function(p){ if(!finished && options.onProgreso) options.onProgreso(p); },function(list,usage,placed,total,error,seed){
        if(finished) return;
        if(error) {finish(error);return;}
        var improved=false;
        try {
          if(list && list.length) {
            var fits=list.length===1 && placed===info.total && total===info.total;
            var copies=list.map(function(svg){return svg.cloneNode(true);});
            copies.forEach(function(svg){
              svg.setAttribute('width',info.width+'mm');svg.setAttribute('height',info.height+'mm');svg.setAttribute('viewBox','0 0 '+info.width+' '+info.height);
              Array.from(svg.children).filter(function(g){return g.tagName.toLowerCase()==='g';}).forEach(function(g){
                var inset=(options.spacing??2)/2;g.setAttribute('transform','translate('+inset+' '+inset+') '+g.getAttribute('transform'));
              });
            });
            var extent=nt.calcularLargoMaximoUsado ? copies.reduce(function(n,svg){return n+nt.calcularLargoMaximoUsado({canvas:{ancho:info.width,alto:info.height},resultado:{svg_element:svg,spacing_mm:options.spacing??2}});},0) : Infinity;
            var rank=policy.objective==='legacy'?[extent]:copies.reduce(function(sum,svg){
              var b=nt.calcularBoundingBoxGlobalPiezas({resultado:{svg_element:svg}});
              if(!b)return [Infinity];
              var values=orientation.score({x:b.minX,y:b.minY,width:b.width,height:b.height},{x:0,y:0,width:info.width,height:info.height},policy);
              return values.map(function(n,i){return n+(sum[i]||0);});
            },[]);
            // Prioritize a complete single sheet; never trade pieces for utilization.
            if(!best || (fits && !best.fitsCompletely) || (fits===best.fitsCompletely && (placed>best.piezas_colocadas || (placed===best.piezas_colocadas && (list.length<best.lienzos_usados || (list.length===best.lienzos_usados && orientation.better(rank,best.orientation_rank))))))) {
              var placements=[];
              copies.forEach(function(svg,sheetIndex){
                svg.setAttribute('width',info.width+'mm'); svg.setAttribute('height',info.height+'mm');
                svg.setAttribute('viewBox','0 0 '+info.width+' '+info.height);
                Array.from(svg.children).filter(function(g){return g.tagName.toLowerCase()==='g';}).forEach(function(g){
                  // SVGnest normalizes the inset bin to its own origin; restore the physical inset.
                  var shape=g.querySelector('[data-piece-id]'); if(!shape)return;
                  var matrix=g.transform.baseVal.consolidate().matrix;
                  placements.push({piece_id:shape.getAttribute('data-piece-id'),x:matrix.e,y:matrix.f,rotation_deg:Math.atan2(matrix.b,matrix.a)*180/Math.PI,mirrored:false,sheet_index:sheetIndex});
                });
              });
              // Use original contours, excluding the expanded spacing polygons.
              var area=0, areas={};
              placements.forEach(function(p){
                if(areas[p.piece_id]===undefined) {
                  var path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d',info.geometries[p.piece_id]);
                  areas[p.piece_id]=Math.abs(root.GeometryUtil.polygonArea(root.SvgParser.polygonify(path)));
                }
                area+=areas[p.piece_id];
              });
              var use=Math.min(1,area/(info.width*info.height*list.length));
              best={placements:placements,fitsCompletely:fits,waste_percent:(1-use)*100,desperdicio_pct:(1-use)*100,unplaced:[],porcentaje_uso:use,piezas_colocadas:placed,total_piezas:info.total,lienzos_usados:list.length,no_colocadas:Math.max(0,info.total-placed),colocaciones:copies,svg_resultados:copies,svg_element:copies[0],area_piezas_mm2:area,spacing_mm:options.spacing ?? 2,largo_ocupado_mm:extent};
              best.orientation_rank=rank;best.orientacion_acomodo=policy.edge;
              best.search_state=seed?[seed]:[];
              for(var u=placed;u<info.total;u++)best.unplaced.push('unplaced_'+u);
              improved=true;
            }
          }
          control.accept(improved,!!seed?.reused);
          if(control.done) finish(null,best || {placements:[],fitsCompletely:false,waste_percent:100,desperdicio_pct:100,unplaced:pieces.map(function(p){return p.id || p.molde_id;}),porcentaje_uso:0,piezas_colocadas:0,total_piezas:info.total,lienzos_usados:0,no_colocadas:info.total});
        } catch(error){finish(error);}
      });
      if(started===false)finish(new Error('El motor no pudo iniciar con los moldes seleccionados.'));
    });
  }
  var adapter={engineId:'svgnest',name:'SVGnest · estándar',metadata:{backend:'svgnest-js',native:false,default_use_holes:false,supports_holes:true,supports_concave:true,
    ideal_for:'Busca el acomodo de contornos rectos o curvos sin colocar otras piezas dentro de sus aberturas.'},nestOnce:nestOnce,buildInput:build};
  if(registry)registry.registerEngine('svgnest',adapter);
  nt.SvgNestAdapter=adapter;
  if(typeof module!=='undefined' && module.exports)module.exports=adapter;
})(typeof globalThis!=='undefined'?globalThis:this);
