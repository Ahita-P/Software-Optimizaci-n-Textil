/* R15 orders the whole P1 plan and retains useful legal shared-cut motifs. */
(function(root){
  'use strict';
  var nt=root.NestingTextil=root.NestingTextil||{};
  function verify(layout,pieces,prepared,canvas){
    if(!layout?.fitsCompletely)return layout;
    layout=nt.aplicarDesempaquetadoR15(layout,prepared.superMoldesMap,true);
    if(nt.validarPlano)nt.validarPlano(layout,canvas);
    var svg=layout.svg_element;
    if(!svg?.querySelectorAll)throw Error('El candidato no contiene los contornos de corte.');
    var counts=new Map();
    svg.querySelectorAll('[data-molde], [data-piece-id]').forEach(p=>{
      if(p.style?.display==='none'||p.classList.contains('hole'))return;
      var id=p.getAttribute('data-molde')||p.getAttribute('data-piece-id');counts.set(id,(counts.get(id)||0)+1);
    });
    var expected=new Map();pieces.forEach(p=>{var id=String(p.molde_id||p.id);expected.set(id,(expected.get(id)||0)+(p.cantidad_total??1));});
    if(counts.size!==expected.size||[...expected].some(([id,n])=>counts.get(id)!==n))throw Error('El candidato no conserva todos los moldes solicitados.');
    layout.superMoldesMap=prepared.superMoldesMap;
    if(prepared.metricas)layout.metricas_r15_pre=prepared.metricas;
    return layout;
  }
  function score(layout,canvas,config){
    var box=nt.calcularBoundingBoxGlobalPiezas?.({canvas,resultado:layout});
    if(!box)return [Infinity];
    var orientation=root.NestingOrientation,rank=[];
    if(canvas.tipo!=='fijo')rank.push(box.maxY+(layout.spacing_mm||0));
    var edge=orientation?orientation.score({x:box.minX,y:box.minY,width:box.width,height:box.height},
      {x:0,y:0,width:canvas.ancho,height:canvas.alto},orientation.policy(config.orientacion_acomodo,canvas)):[];
    rank=rank.concat(edge.slice(0,2),[-(layout.metricas_r15?.longitud_compartida_mm||0)],edge.slice(2),[box.width*box.height]);
    return rank;
  }
  function better(a,b){
    if(!b)return true;for(var i=0;i<a.length;i++)if(Math.abs(a[i]-b[i])>1e-7)return a[i]<b[i];return false;
  }
  async function evaluar(options){
    var {piezas,preparado,canvas,motor}=options,config=options.config||{},log=options.onLog||function(){};
    var loose={piezasParaMotor:piezas,superMoldesMap:{},metricas:null};
    var coupled=Object.keys(preparado.superMoldesMap||{}).length>0;
    var harmonic=!!config.r15_activo;
    var flexible=coupled&&nt.flexibilizarSuperMoldes?nt.flexibilizarSuperMoldes(preparado,piezas,canvas,harmonic?{conservar_parejas:true}:null):null;
    if(flexible&&!harmonic&&!Object.keys(flexible.superMoldesMap||{}).length)flexible=null;
    // Start with useful compact pairs. Neutral rigid chains remain an alternative, not an obligation.
    var variants=coupled?(flexible?[flexible,loose,preparado]:[preparado,loose]):[preparado];
    if(harmonic&&coupled){
      variants=flexible?[flexible,preparado]:[preparado];
      // Only a single complete garment may release its pairs as a last resort.
      // Larger failed quantities reduce capacity rather than silently switching to free packing.
      if(piezas.every(p=>(p.cantidad_total??1)===(p.qty_per_unit||1)))variants.push(loose);
    }
    var seen=new Set();variants=variants.filter(v=>{
      var key=JSON.stringify(v.piezasParaMotor.map(p=>[p.svgPath,p.poligono,p.cantidad_total,p.rotaciones_permitidas]));
      if(seen.has(key))return false;seen.add(key);return true;
    });
    var failed=options.estado&&(options.estado.fallosR15=options.estado.fallosR15||new Set());
    var best=null,last=null,failures=0;
    for(var candidate of variants){
      // Once compact pairs or free pieces fit, do not spend another solve forcing neutral chains.
      // The fuller grouping is still available if both flexible strategies failed to fit.
      if(!harmonic&&flexible&&candidate===preparado&&best)continue;
      if(harmonic&&candidate===loose&&best)continue;
      var signature=nt.layoutCacheInput?nt.layoutCacheInput(candidate.piezasParaMotor,canvas,'r15',Object.assign({},config,options.opcionesMotor)):
        JSON.stringify([canvas,config,candidate.piezasParaMotor.map(p=>[p.molde_id||p.id,p.svgPath,p.cantidad_total,p.rotaciones_permitidas])]);
      // Do not repeat an identical failed solve when comparing the already confirmed final capacity.
      // Other quantities still test R15 independently; no global free-piece switch is remembered.
      if(options.compararCompletos&&failed?.has(signature))continue;
      var run=harmonic?Object.assign({},options.opcionesMotor,{disposicionArmonica:'armonica-2',orientacion_acomodo:config.orientacion_acomodo,
        r16_encaje_armonico:config.r16_encaje_armonico===true,...(config.r16_encaje_armonico?{r16_version:'encaje-4'}:{})}):options.opcionesMotor;
      if(harmonic&&config.r16_encaje_armonico)log('R16 · Eligiendo giros permitidos y ajustando el encaje de P1.');
      var layout=await motor.nestear(candidate.piezasParaMotor,canvas,run);
      if(layout?.fitsCompletely){
        try{layout=verify(layout,piezas,candidate,canvas);}
        catch(error){
          if(error.name==='AbortError')throw error;
          log('Candidato descartado por geometría: '+error.message);layout={fitsCompletely:false};
          // The expanded group envelope is checked before unpacking; original
          // component contours must also pass. Retain the verified R15 alternative.
          if(run?.r16_encaje_armonico){
            const reference=await motor.nestear(candidate.piezasParaMotor,canvas,{...run,r16_encaje_armonico:false,r16_version:null});
            if(reference?.fitsCompletely)try{layout=verify(reference,piezas,candidate,canvas);}catch(e){if(e.name==='AbortError')throw e;}
          }
        }
      }
      last={layout,prepared:candidate};
      if(!layout?.fitsCompletely){failed?.add(signature);failures++;continue;}
      var rank=score(layout,canvas,config);
      // All variants preserve the useful long-edge pairs. Prefer P1's requested
      // edge and retained length before adding weaker, more rigid groupings.
      if(better(rank,best?.rank))best={layout,prepared:candidate,rank};
      if(coupled&&candidate!==preparado&&failures)log('Acomodo recuperado flexibilizando R15; se conservan las parejas compatibles cuando aportan al plano.');
      if(!options.compararCompletos)break;
    }
    if(best){
      best.layout.estrategia_acomodo=harmonic?'r15-armonica':Object.keys(best.prepared.superMoldesMap||{}).length?(best.prepared===preparado?'r15':'r15-selectivo'):'piezas-libres';
      if(harmonic)log('R15 · Disposición armónica: filas repetibles y conjuntos compatibles; '+(best.layout.metricas_r15?.moldes_juntados||0)+' moldes agrupados respetando la separación elegida.');
      else if(coupled&&options.compararCompletos)log('R15: elegido '+best.layout.estrategia_acomodo+' tras comparar capacidad, largo y bordes compartidos.');
      return best;
    }
    return last||{layout:{fitsCompletely:false},prepared:preparado};
  }
  nt.evaluarAcomodos=evaluar;
  if(typeof module!=='undefined'&&module.exports)module.exports={evaluar,better};
})(typeof globalThis!=='undefined'?globalThis:this);
