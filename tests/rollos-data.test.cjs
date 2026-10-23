const test=require('node:test'),assert=require('node:assert/strict');
function inventory(){const setup=require('./helpers/sqlite.cjs')();setup.scope.window.__DOLIOP_CATALOG_READY__=Promise.resolve();setup.load('rollos-data.js');return {...setup,db:setup.scope.window.DoliOpRollosDB};}
const material={nombre:'Lino natural',densidad_kg_m2:.22,precio_por_m2:0,tipo:'Lino',color:'#c4b9a5'};
const roll={anchoRollo:150,longRollo:80,longDisponible:80,costoTotal:0,estado:'disponible',lote:'PRUEBA',ubicacion:'A1'};
test('empty SQLite inventory remains empty without seed data',async()=>{const {db}=inventory();assert.equal((await db.getMaterials()).length,0);assert.equal((await db.getRolls()).length,0);});
test('roll CRUD persists SQL IDs, material reassignment, location, zero stock and cost',async()=>{
 const {db,sqlite}=inventory(),mat=await db.createMaterial(material),other=await db.createMaterial({...material,nombre:'Otra tela'});
 const saved=await db.createRoll({...roll,material_id:mat.id,longDisponible:0});assert.equal(saved.estado,'agotado');assert.equal(saved.costoTotal,0);assert.equal(saved.longDisponible,0);
 await db.updateRoll(saved.id,{longDisponible:20,estado:'en_uso',ubicacion:'Mesa 2',material_id:other.id});const edited=await db.getRollById(saved.id);assert.equal(edited.longDisponible,20);assert.equal(edited.ubicacion,'Mesa 2');assert.equal(edited.material_id,other.id);assert.equal(edited.fechaIngreso,saved.fechaIngreso);
 assert.equal(sqlite.prepare('SELECT restante FROM Rollo').get().restante,20);await db.deleteRoll(saved.id);assert.equal(await db.getRollById(saved.id),null);
});
test('invalid input or inconsistent partial updates never change saved inventory',async()=>{
 const {db,sqlite}=inventory(),mat=await db.createMaterial(material),saved=await db.createRoll({...roll,material_id:mat.id,longDisponible:50});
 for(const change of [{longDisponible:81},{longDisponible:-1},{anchoRollo:0},{costoTotal:Infinity},{material_id:'missing'},{estado:'agotado'},{longDisponible:null},{longRollo:10}])await assert.rejects(db.updateRoll(saved.id,change));
 assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM Rollo').get().n,1);assert.equal((await db.getRollById(saved.id)).longDisponible,50);
});
test('materials with active rolls are protected, unused materials may be edited or deleted',async()=>{
 const {db}=inventory(),mat=await db.createMaterial(material);await db.createRoll({...roll,material_id:mat.id});await assert.rejects(db.deleteMaterial(mat.id),/vinculados/);
 const other=await db.createMaterial({...material,nombre:'Material libre'});await db.updateMaterial(other.id,{precio_por_m2:12});assert.equal((await db.getMaterialById(other.id)).precio_por_m2,12);await db.deleteMaterial(other.id);assert.equal(await db.getMaterialById(other.id),null);
});
test('SQLite failures are propagated and do not become local catalog records',async()=>{
 const {db,services}=inventory();services.MaterialService.create=async()=>{throw new Error('SQLite disconnected');};await assert.rejects(db.createMaterial(material),/SQLite disconnected/);assert.equal((await db.getMaterials()).length,0);
});

test('textile appearance inherits from material and per-roll overrides survive unrelated edits',async()=>{
 const {db}=inventory(),mat=await db.createMaterial({...material,color_textil:'Azul',acabado:'estampado',estampado:'Flores'});
 const saved=await db.createRoll({...roll,material_id:mat.id});assert.equal(saved.color_textil,null);assert.equal(saved.estampado_efectivo,'Flores');
 await db.updateRoll(saved.id,{color_textil:'Rojo',acabado:'liso',estampado:'Ignorado'});const own=await db.getRollById(saved.id);assert.equal(own.color_textil_efectivo,'Rojo');assert.equal(own.estampado_efectivo,'');
 await db.updateRoll(saved.id,{ubicacion:'Mesa 8'});assert.equal((await db.getRollById(saved.id)).color_textil_efectivo,'Rojo');
 await db.updateRoll(saved.id,{color_textil:null,acabado:null,estampado:null});assert.equal((await db.getRollById(saved.id)).estampado_efectivo,'Flores');
 assert.equal((await db.getRollById(saved.id)).longDisponible,80);
});
