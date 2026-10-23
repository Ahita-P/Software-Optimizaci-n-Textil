/* Read-only motor projection of the current SQLite catalog. Session selections are not another catalog. */
(function(root){
  const ns=root.NestingTextil=root.NestingTextil||{},active=new Map();
  const converter=()=>ns;
  const api={
    extraerDimensionesSVG:svg=>converter().extraerDimensionesSVG(svg),
    _calcularBBoxPath:path=>converter().calcularBBoxPath(path),
    _calcularBBoxPoints:points=>converter().calcularBBoxPoints(points),
    escalarPathAMedida:(path,w,h)=>converter().escalarPathAMedida(path,w,h),
    _aplicarEscalaPath:(path,x,y)=>converter().aplicarEscalaPath(path,x,y),
    obtenerTodosLosProductos(){return Object.fromEntries(root.DoliOpDB.getProductsSync().map(p=>[String(p.id),{...p,nombre:p.name,descripcion:p.description,prioridad:p.priority,tallas:p.moldesPorTalla,_esDoliop:true,esUsuario:true,moldes:this.obtenerMoldesPorTalla(p.id,this.obtenerTallaActiva(p.id))}]));},
    obtenerTallasDeProducto(id){return root.DoliOpDB.getProductsSync().find(p=>String(p.id)===String(id))?.sizes||[];},
    obtenerTallaActiva(id){const sizes=this.obtenerTallasDeProducto(id);return sizes.includes(active.get(String(id)))?active.get(String(id)):sizes[0]||null;},
    establecerTallaActiva(id,size){if(!this.obtenerTallasDeProducto(id).includes(size))throw new Error('La talla no está registrada en esta prenda.');active.set(String(id),size);if(root.CustomEvent)root.dispatchEvent(new CustomEvent('doliop:product-size-changed'));},
    obtenerMoldesPorTalla(id,size){return root.DoliOpDB.getProductsSync().find(p=>String(p.id)===String(id))?.moldesPorTalla?.[size]||[];},
    async actualizarDimensionesMolde(id,size,moldId,width,height,options={}){
      if(!Number.isFinite(Number(width))||!Number.isFinite(Number(height))||width<=0||height<=0)throw new Error('Introduce medidas mayores que cero.');
      return root.DoliOpDB.updatePattern(id,size,moldId,{width_cm:Number(width),height_cm:Number(height),qty:options.qty_per_unit,rotaciones:options.rotaciones,color:options.color,fabric_id:options.fabric_id});
    },
    generarEtiquetaSelect(id,p){return p.nombre||p.name;}
  };
  ns.gestorProductos=api;
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
