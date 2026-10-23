const {test}=require('node:test'),assert=require('node:assert/strict');
const inventory=require('../src/scripts/nesting-inventory.js'),canvases=require('../src/scripts/nesting-canvases.js');
const {generarReporteMateriales}=require('../src/core/calculadorMateriales.js');
function setup(){const db=require('./helpers/sqlite.cjs')();db.scope.window.__DOLIOP_CATALOG_READY__=Promise.resolve();db.load('rollos-data.js');return {...db,api:db.scope.window.DoliOpRollosDB};}
const material={nombre:'Lycra',tipo:'Lycra',color:'#38bdf8',densidad_kg_m2:.18,precio_por_m2:14};
const roll={lote:'Lote de prueba',anchoRollo:150,longRollo:80,longDisponible:80,costoTotal:0,estado:'disponible'};
const read=async api=>inventory.fabrics(await api.getMaterials(),await api.getRolls());
test('one inventory selector resolves rolls across materials and allows a material without stock for planning',async()=>{
  const {api}=setup(),a=await api.createMaterial(material),b=await api.createMaterial({...material,nombre:'Tejido estampado'}),c=await api.createMaterial({...material,nombre:'Sin existencias'});
  const first=await api.createRoll({...roll,material_id:a.id}),second=await api.createRoll({...roll,lote:'Segundo',material_id:b.id});
  const fabrics=await read(api),options=inventory.choices(fabrics);
  assert.equal(options.length,3);assert.match(options.find(o=>o.value===String(second.id)).label,/Tejido estampado.*Segundo.*150.*80/);
  assert.equal(inventory.selection(fabrics,String(first.id)).fabric.id,a.id);
  assert.equal(inventory.selection(fabrics,String(second.id)).fabric.id,b.id);
  assert.equal(inventory.selection(fabrics,'material:'+c.id).roll,null);
  assert.equal(inventory.selection(fabrics,'removed'),null);
});

test('Nesting projects the same SQLite IDs, names and stock as Rollos after edits and reassignment',async()=>{
  const {api}=setup(),m=await api.createMaterial(material),r=await api.createRoll({...roll,material_id:m.id});
  const state=canvases.createState();let fabrics=await read(api);inventory.reconcile(state,fabrics);
  assert.equal(fabrics.length,1);assert.equal(fabrics[0].rolls[0].id,r.id);assert.equal(state.principal.rollId,r.id);
  assert.equal(state.principal.ancho,150);
  await api.updateMaterial(m.id,{nombre:'Lycra editada',precio_por_m2:15});
  await api.updateRoll(r.id,{anchoRollo:149,longDisponible:12.5,estado:'en_uso'});
  fabrics=await read(api);inventory.reconcile(state,fabrics);
  const current=inventory.resolve(fabrics[0],state.principal);
  assert.equal(current.nombre,'Lycra editada');assert.equal(current.costo_m2,15);
  assert.equal(current.ancho_cm,149);assert.equal(current.largo_cm,1250);
  assert.equal(state.principal.ancho,150,'User dimensions are kept, with an explicit width warning.');
  assert.match(inventory.warnings(fabrics[0],state.principal)[0],/150.*149/);
  const other=await api.createMaterial({...material,nombre:'Otra tela'});
  await api.updateRoll(r.id,{material_id:other.id});fabrics=await read(api);inventory.reconcile(state,fabrics);
  assert.equal(fabrics.find(f=>f.id===m.id).rolls.length,0);
  assert.equal(fabrics.find(f=>f.id===other.id).rolls[0].id,r.id);
  assert.equal(state.principal.rollId,'','The old material cannot borrow stock from its former roll.');
});

test('exhausted, deleted and inactive-material rolls do not remain selectable',async()=>{
  const {api,sqlite}=setup(),m=await api.createMaterial(material),r=await api.createRoll({...roll,material_id:m.id});
  const state=canvases.createState();inventory.reconcile(state,await read(api));
  await api.updateRoll(r.id,{longDisponible:0});let fabrics=await read(api);inventory.reconcile(state,fabrics);
  assert.equal(fabrics[0].rolls.length,0);assert.equal(state.principal.rollId,'');
  const input=canvases.buildInput(state,fabrics,{},false);
  assert.equal(input.telas.principal.longitud_disponible_rollo_mm,0);
  assert.equal(input.materialCatalog[m.id].longitud_maxima_rollo,0);
  assert.match(inventory.warnings(fabrics[0],state.principal)[0],/No hay un rollo/);
  await api.updateRoll(r.id,{longDisponible:5,estado:'en_uso'});await api.deleteRoll(r.id);
  assert.equal((await read(api))[0].rolls.length,0);
  await api.deleteMaterial(m.id);assert.equal((await read(api)).length,0);
  const next=await api.createMaterial(material);await api.createRoll({...roll,lote:'Lote inactivo',material_id:next.id});
  sqlite.prepare('UPDATE Material SET activo=0 WHERE idMaterial=?').run(Number(next.id));
  assert.equal((await api.getRolls()).length,0);assert.equal((await read(api)).length,0);
});

test('two canvases of the same material use their selected rolls without inflating width or stock',async()=>{
  const {api}=setup(),m=await api.createMaterial(material);
  const a=await api.createRoll({...roll,material_id:m.id,longDisponible:1.2});
  const b=await api.createRoll({...roll,lote:'Segundo lote',material_id:m.id,anchoRollo:120,longDisponible:30});
  const fabrics=await read(api),state=canvases.createState();inventory.reconcile(state,fabrics);
  Object.assign(state.principal,{rollId:a.id,ancho:160});Object.assign(state.secundaria,{rollId:b.id,ancho:100});
  const input=canvases.buildInput(state,fabrics,{},true);
  assert.equal(input.telas.principal.ancho_rollo_mm,1500);
  assert.equal(input.telas.secundaria.ancho_rollo_mm,1200);
  assert.equal(input.telas.principal.longitud_disponible_rollo_mm,1200);
  assert.equal(input.telas.secundaria.longitud_disponible_rollo_mm,30000);
  assert.equal(input.telas.principal.ancho,1560,'The engine uses the requested total width minus both lateral margins.');
  assert.equal(inventory.warnings(fabrics[0],state.principal).length,2);
  const reports=generarReporteMateriales({...input,fabricsConfig:input.telas,sheets:['principal','secundaria'].map(fabric=>({fabric_id:fabric,canvas:{ancho:1000,alto:1000},repeticiones:1,
    resultado:{area_piezas_mm2:200000},evaluacion_franja:{corte_30:false,area_devuelta_m2:0,punto_corte_mm:1000},unidades_por_plantilla:1}))});
  assert.equal(reports[0].ancho_rollo_mm,1500);assert.equal(reports[1].ancho_rollo_mm,1200);
  assert.equal(reports[0].estado_rollo.longitud_total_rollo_m,1.2);
  assert.equal(reports[1].estado_rollo.longitud_total_rollo_m,30);
});

test('an empty inventory does not manufacture materials, dimensions, costs or stock',()=>{
  const state=canvases.createState();inventory.reconcile(state,inventory.fabrics([],[]));
  assert.equal(state.principal.telaId,'');assert.equal(state.principal.rollId,'');
  assert.throws(()=>canvases.buildInput(state,[],{},false),/Selecciona una tela/);
});
