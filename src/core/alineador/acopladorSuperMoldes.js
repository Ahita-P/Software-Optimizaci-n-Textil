/* R15 pairs compatible contours; cascades stay small and can be relaxed without losing molds. */
(function(root) {
  'use strict';
  var nt=root.NestingTextil=root.NestingTextil||{};
  var policy=typeof require==='function'?require('./politicaSuperMoldes'):nt.politicaSuperMoldes;
  var generate=typeof require==='function'?require('./paresBordes'):nt.generateBorderPairs;
  var geom=typeof require==='function'?require('./geometriaSvg'):nt.geometriaSvg;
  var det=typeof require==='function'?require('./detectorBordes'):nt.detectorBordes;
  var des=typeof require==='function'?require('./desempaquetadorSuperMoldes'):nt.desempaquetadorSuperMoldes;
  var DEFAULTS={min_edge_length_mm:50,min_edge_ratio:.70,tolerance_angle_deg:1,activar_cascada:true,max_componentes:4};
  function settings(config){return Object.assign({},DEFAULTS,config);}
  function generarParesCandidatos(pieces,config) {
    return generate(pieces,settings(config),{extract:det.extraerBordesRectos,parallel:geom.sonParalelos,rotate:geom.rotarPunto});
  }
  function instances(pieces) {
    var result=[];
    pieces.forEach((p,index)=>{
      var quantity=p.cantidad_total??1;
      if(!Number.isSafeInteger(quantity)||quantity<1)throw new Error('Cantidad de molde inválida para R15.');
      for(var i=0;i<quantity;i++)result.push(Object.assign({},p,{
        molde_id:p.molde_id??p.id,cantidad_total:1,id_unico:String(p.molde_id??p.id)+'_'+index+'_inst_'+i,
        rotaciones_permitidas:p.rotaciones_permitidas||[0,180],rotacion_deg:0,offset_x:0,offset_y:0}));
    });
    return result;
  }
  function eligible(piece) {
    // Compound contours and unsupported SVG commands remain independent physical pieces.
    var path=piece.svgPath||'';
    return path&&(path.match(/[Mm]/g)||[]).length===1&&!/[AaSsTt]/.test(path);
  }
  function normalize(group,geometry) {
    var origin=geometry.box(group.componentes,0);
    return Object.assign({},group,{
      componentes:group.componentes.map(c=>Object.assign({},c,{offset_x:(c.offset_x||0)-origin.minX,offset_y:(c.offset_y||0)-origin.minY})),
      lineas_compartidas:group.lineas_compartidas.map(l=>Object.assign({},l,{
        inicio:{x:l.inicio.x-origin.minX,y:l.inicio.y-origin.minY},fin:{x:l.fin.x-origin.minX,y:l.fin.y-origin.minY},
        ...(l.lado_b_inicio?{lado_b_inicio:{x:l.lado_b_inicio.x-origin.minX,y:l.lado_b_inicio.y-origin.minY},
          lado_b_fin:{x:l.lado_b_fin.x-origin.minX,y:l.lado_b_fin.y-origin.minY}}:{})}))});
  }
  function output(groups,all,geometry,prefix) {
    var map={},pieces=[],used=new Set(),lines=[];
    groups.forEach((group,index)=>{
      var sm=normalize(group,geometry),path=des.construirSvgSuperMolde(sm,geometry.points);
      if(!path)return; // A disconnected or invalid envelope must never hide a component from the solver.
      sm.id=(prefix||'SM_')+index;sm.tipo='super_molde';
      sm.componentes.forEach(c=>used.add(c.id_unico));map[sm.id]=sm;lines.push(...sm.lineas_compartidas);
      pieces.push({molde_id:sm.id,nombre:'Super-Molde ('+sm.componentes.length+' piezas)',cantidad_total:1,qty_per_unit:1,
        svgPath:path,color:sm.componentes[0].color,rotaciones_permitidas:sm.rotaciones_permitidas,
        permitir_espejo:false,es_super_molde:true,super_molde_id:sm.id});
    });
    var loose=new Map();
    all.filter(p=>!used.has(p.id_unico)).forEach(p=>{
      // Preserve metadata and geometry if a mold did not enter any accepted group.
      var key=JSON.stringify([p.molde_id,p.svgPath,p.poligono,p.rotaciones_permitidas,p.permitir_espejo]);
      if(!loose.has(key))loose.set(key,Object.assign({},p,{cantidad_total:0}));
      loose.get(key).cantidad_total++;
    });
    loose.forEach(p=>{delete p.id_unico;delete p.rotacion_deg;delete p.offset_x;delete p.offset_y;pieces.push(p);});
    var shared=lines.reduce((n,l)=>n+(l.spacing_mm>0?0:l.longitud),0);
    return {piezasParaMotor:pieces,superMoldesMap:map,metricas:{moldes_juntados:used.size,total_piezas:all.length,
      longitud_compartida_mm:shared,longitud_compartida_m:shared/1000,super_moldes_creados:Object.keys(map).length,lineas_compartidas:lines}};
  }
  function crearSuperMoldes(pieces,canvas,config) {
    config=settings(config);
    var all=instances(pieces),geometry=policy.create(canvas,config),pairs=generarParesCandidatos(all,config);
    var cache=new Map(),candidates=[],types=new Map(),typeByPiece=all.map(p=>{
      var key=JSON.stringify([p.svgPath,p.rotaciones_permitidas]);
      if(!types.has(key))types.set(key,types.size);return types.get(key);
    }),canGroup=all.map(eligible);
    // Evaluate geometry once per compatible border/type/rotation; copies only consume instances.
    pairs.forEach(pair=>{
      var a=all[pair.indice_pieza_a],b=all[pair.indice_pieza_b];
      if(!canGroup[pair.indice_pieza_a]||!canGroup[pair.indice_pieza_b])return;
      var key=JSON.stringify([typeByPiece[pair.indice_pieza_a],typeByPiece[pair.indice_pieza_b],pair.borde_a.indice_segmento,pair.borde_b.indice_segmento,pair.rotacion_b_deg]);
      if(!cache.has(key))cache.set(key,geometry.attach({componentes:[a],lineas_compartidas:[]},b,pair.borde_a,pair.borde_b,pair.rotacion_b_deg));
      var match=cache.get(key);if(match)candidates.push({pair,match});
    });
    candidates.sort((a,b)=>policy.compare(a.match,b.match,config.priorizar_borde_largo));
    var used=new Set(),groups=[];
    candidates.forEach(({pair,match})=>{
      var a=all[pair.indice_pieza_a],b=all[pair.indice_pieza_b];if(used.has(a.id_unico)||used.has(b.id_unico))return;
      var group=Object.assign({},match,{componentes:match.componentes.map((c,i)=>Object.assign({},i?b:a,{
        rotacion_deg:c.rotacion_deg,offset_x:c.offset_x,offset_y:c.offset_y})),
        lineas_compartidas:match.lineas_compartidas.map(l=>Object.assign({},l,{componentes:[a.id_unico,b.id_unico]}))});
      group.pareja_inicial={componentes:group.componentes.slice(),lineas_compartidas:group.lineas_compartidas.slice(),
        rotaciones_permitidas:group.rotaciones_permitidas,calidad:group.calidad};
      groups.push(group);used.add(a.id_unico);used.add(b.id_unico);
    });
    if(config.activar_cascada)groups.forEach((group,index)=>{
      var max=Math.max(2,Math.floor(config.max_componentes));
      while(group.componentes.length<max) {
        var best=null,chosen=null;
        for(var p of all) {
          if(used.has(p.id_unico)||!eligible(p))continue;
          var rotations=[...new Set(group.rotaciones_permitidas.flatMap(g=>p.rotaciones_permitidas.map(r=>policy.angle(r-g))))];
          for(var a of geometry.exterior(group))for(var b of geometry.borderList(p.svgPath)) {
            if(Math.min(a.longitud,b.longitud)/Math.max(a.longitud,b.longitud)<config.min_edge_ratio)continue;
            for(var r of rotations) {
              var normal=geom.rotarPunto(b.normal.x,b.normal.y,r);
              if(a.normal.x*normal.x+a.normal.y*normal.y>-.85)continue;
              var candidate=geometry.attach(group,p,a,b,r);
              if(candidate&&(!best||policy.compare(candidate,best,config.priorizar_borde_largo)<0)){best=candidate;chosen=p;}
            }
          }
        }
        if(!best)break;
        best.pareja_inicial=group.pareja_inicial;group=best;groups[index]=group;used.add(chosen.id_unico);
      }
    });
    var result=output(groups,all,geometry,config.prefijo_id||(config.producto_id?'SM_'+config.producto_id+'_':'SM_'));
    result.config_r15=config;return result;
  }
  function flexibilizar(prepared,pieces,canvas,options) {
    var config=settings(prepared.config_r15),geometry=policy.create(canvas,config),groups=[];
    Object.values(prepared.superMoldesMap||{}).forEach(sm=>{
      var pair=sm.pareja_inicial||sm;
      // A cascade survives only when it improves the initial pair's compactness.
      var selected=options?.conservar_parejas?pair:(sm.componentes.length>2&&sm.calidad?.ratio<pair.calidad?.ratio-1e-6?sm:pair);
      if(options?.conservar_parejas&&config.priorizar_borde_largo&&!selected.calidad?.union?.principal)return;
      if(options?.conservar_parejas||selected.calidad?.ratio<1-1e-6)groups.push(selected);
    });
    var result=output(groups,instances(pieces),geometry,'SM_F_');result.config_r15=config;return result;
  }
  function obtenerBordesExteriorSuperMolde(group,minEdge) {
    return policy.create({ancho:Infinity,alto:Infinity},{min_edge_length_mm:minEdge}).exterior(group);
  }
  var api={CONFIG_DEFAULT:DEFAULTS,generarParesCandidatos,crearSuperMoldes,obtenerBordesExteriorSuperMolde,flexibilizar};
  nt.acopladorSuperMoldes=api;nt.crearSuperMoldes=crearSuperMoldes;nt.generarParesCandidatos=generarParesCandidatos;
  nt.flexibilizarSuperMoldes=flexibilizar;
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
