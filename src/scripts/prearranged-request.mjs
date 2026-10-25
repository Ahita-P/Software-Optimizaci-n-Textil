// Freeze one imported-layout request so navigation or catalog edits cannot change it.
export function buildSvgRequest(plan,options){
 const nt=window.NestingTextil,free=!options.product,capacity=free?0:Number(plan.capacity),quantity=free?0:Number(options.quantity);
 const allocation=free?{layers:options.layers,residual:0}:nt.PrearrangedLayers.plan(quantity,capacity,options.rounded);
 const key=free?'svg:'+plan.id:String(options.product.id),geometry=plan.geometry,material=options.material;
 const frame=geometry.frame,dimensions=nt.PrearrangedFrame.dimensions(geometry,allocation.layers);
 const canvas={measurement:'gross',ancho:geometry.width/10,largo:geometry.height/10,lateral:(frame?.x||0)/10,superior:(frame?.y||0)/10,inferior:(frame?.bottom||0)/10,usarOrillos:!!frame?.x,
  tipo:free?'fijo':options.canvas?.tipo||'rollo',respetarHilo:options.canvas?.respetarHilo??true,hilo:options.canvas?.hilo||'largo',telaId:material?String(material.idMaterial):'',rollId:options.canvas?.rollId||''};
 const config={...options.config,redondeo_lienzo:!free&&!!options.rounded,franja_solo_una_capa:false,buscarMaximoRelleno:false,r15_relleno_activo:false};
 config.r16_encaje_armonico=!free&&!!allocation.residual&&!!config.r15_activo&&config.r16_encaje_armonico===true;
 if(!config.r16_encaje_armonico)delete config.r16_version;
 if(free){config.r15_activo=false;config.franja_devolucion_min_pct=100;}
 const definition={nombre:options.product?.name||plan.name,prioridad:1,moldes:structuredClone(options.molds||[])};
 const warnings=[...geometry.warnings];
 if(!free)warnings.push('Capacidad del SVG: '+capacity+' prendas por capa declaradas por el usuario. La geometría importada no se identifica automáticamente con cada molde del catálogo.');
 if(allocation.residual){
  if(!definition.moldes.length)throw Error('Registra moldes para esta talla antes de generar el residual, o activa el redondeo para completar capas del SVG.');
  for(const m of definition.moldes)m.rotaciones_permitidas=window.DoliopPreflight.rotations(nt.calcularArrayRotaciones(config.rotations),canvas,m.rotaciones_permitidas);
  warnings.push(...window.DoliopPreflight.product(definition));
 }
 const materialKey=material?String(material.idMaterial):null,catalog={};
 if(material)catalog[materialKey]={nombre:material.nombre,densidad_kg_m2:material.gramaje/1000,precio_por_m2:material.costo_m2};
 const source={kind:'svg_importado',analysis_only:free,plan_id:plan.id,name:plan.name,filename:plan.filename,contours:geometry.pieces,priorities:geometry.priorities,measurement_basis:frame?'usable':'full',capacity:free?null:capacity,capacity_basis:free?null:'declarada',preserved:true};
 const persistence={uid:crypto.randomUUID(),iterations:allocation.residual?config.iteracionesMax:0,spacing_mm:allocation.residual?config.spacing:0,
  rounded:config.redondeo_lienzo,r15:!!allocation.residual&&!!config.r15_activo,config,canvases:{principal:canvas},materials:{},requests:[],source};
 if(material)persistence.materials.principal={sql_id:material.idMaterial,key:materialKey,name:material.nombre,density:material.gramaje/1000,cost:material.costo_m2,color:material.color};
 if(!free)persistence.requests=[{key,name:definition.nombre,size:options.size,priority:1,quantity,molds:definition.moldes.map(m=>({key:String(m.id),name:m.nombre||m.name,fabric:m.fabric_id||'principal',quantity:m.qty_per_unit,width_cm:m.ancho_mm/10,height_cm:m.alto_mm/10,path:m.svgPath}))}];
 const info={backend:'svg-import',display_name:allocation.residual?'SVG importado + residual del motor':'Análisis de SVG importado'};
 return {input:{prearranged:{id:plan.id,name:plan.name,filename:plan.filename,svg:geometry.svg,width:geometry.width,height:geometry.height,capacity,analysisOnly:free,layers:allocation.layers,canvasType:canvas.tipo},
  orden:[{producto:key,cantidad:quantity}],definicionesProductos:{[key]:definition},config,productoRelleno:null,materialCatalog:catalog,
  telas:{principal:{ancho:dimensions.width,alto:dimensions.height,tipo:canvas.tipo,material_id:materialKey,ancho_rollo_mm:geometry.width,margen_largo_mm:(canvas.superior+canvas.inferior)*10}}},
  record:{...persistence,version:1,product:definition.nombre,size:free?'':options.size,engine:'svg',engine_info:info,requested:quantity,warnings,logs:[]},
  context:{product:definition.nombre,size:free?'':options.size,engine:'svg',engine_info:info,warnings,persistence,fabrics:{principal:material?.nombre||'Material sin especificar'}}};
}
