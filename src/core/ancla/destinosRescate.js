/* A canvas is a destination; SQL material identity determines compatible rescue. */
(function(root){
  'use strict';
  var nt=root.NestingTextil=root.NestingTextil||{};
  function prepararDestinosRescate(definition,telas,sourceMaterials,settings,rotationFilter){
    definition.moldes.forEach(m=>{
      var source=m.fabric_id||'principal',material=sourceMaterials[source]??telas[source]?.material_id;
      var activeMaterials=[...new Set(Object.values(telas).map(t=>t.material_id).filter(id=>id!=null).map(String))];
      if(material==null&&activeMaterials.length===1)material=activeMaterials[0];
      var candidates=Object.keys(telas).filter(id=>id===source || (material!=null&&telas[id].material_id!=null&&String(telas[id].material_id)===String(material)));
      m.fabric_ids=candidates.length?candidates:[source];
      m.rotaciones_por_lienzo={};
      candidates.forEach(id=>{
        try{m.rotaciones_por_lienzo[id]=rotationFilter(m.rotaciones_base||m.rotaciones_permitidas,settings[id],m.rotaciones_base||m.rotaciones_permitidas);}
        catch(error){m.rotaciones_por_lienzo[id]=[];}
      });
    });
  }
  function destinosMolde(m){return m.fabric_ids?.length?m.fabric_ids:[m.fabric_id||'principal'];}
  function gruposRescate(definition){
    var pools=new Map();
    definition.moldes.forEach(m=>{var ids=destinosMolde(m).slice().sort(),key=JSON.stringify(ids);
      if(!pools.has(key))pools.set(key,{fabrics:ids,molds:[]});pools.get(key).molds.push(m);});
    return [...pools.values()];
  }
  nt.prepararDestinosRescate=prepararDestinosRescate;nt.destinosMolde=destinosMolde;nt.gruposRescate=gruposRescate;
  if(typeof module!=='undefined'&&module.exports)module.exports={prepararDestinosRescate,destinosMolde,gruposRescate};
})(typeof globalThis!=='undefined'?globalThis:this);
