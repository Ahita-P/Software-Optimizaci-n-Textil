const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const setup=require('./helpers/sqlite.cjs');
test('mold dimension edits preserve exact rotations, vector content and quantity',async()=>{
 const {services:s}=setup(),id=await s.ProductoService.create({nomProd:'Prenda',tallas:['Única']});
 const mid=await s.ProductoService.addMolde(id,'Única',{name:'Torso',width_cm:20,height_cm:30,qty:2,rotaciones:[0,90,270],svgPath:'M30 50H230V350H30Z',svgViewBox:'30 50 200 300',svgShape:'<svg viewBox="30 50 200 300"><path d="M30 50H230V350H30Z"/></svg>'});
 await s.ProductoService.updateMolde(mid,{width_cm:22});const m=(await s.ProductoService.getMoldesPorProducto(id))[0];assert.equal(m.width_cm,22);assert.equal(m.height_cm,30);assert.deepEqual(Array.from(m.rotaciones),[0,90,270]);assert.equal(m.qty,2);assert.equal(m.svgViewBox,'30 50 200 300');assert.match(m.svgContenidoOriginal,/M30/);
});
test('invalid mold measures do not create fake product sizes',async()=>{const {services:s,sqlite}=setup(),id=await s.ProductoService.create({nomProd:'Sin moldes',tallas:[]});await assert.rejects(s.ProductoService.addMolde(id,'Nueva',{width_cm:0,height_cm:30}),/ancho/);assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM ProductoTalla').get().n,0);assert.equal((await s.ProductoService.getAll())[0].sizes.length,0);});
test('preferences are durable SQLite values',async()=>{const {services:s,sqlite}=setup();await s.SettingsService.set('appearance.theme','dark');assert.equal(await s.SettingsService.get('appearance.theme'),'dark');assert.equal(JSON.parse(sqlite.prepare("SELECT valor_json FROM Configuracion WHERE clave='appearance.theme'").get().valor_json),'dark');});

test('legacy history reconciliation preserves complete results and distinct executions',()=>{
 const {sqlite}=setup();
 const insert=sqlite.prepare("INSERT INTO Ejecucion(plan_uid,fecha_hora,motor,estado,estado_registro,registro_json) VALUES(?,?,'deepnest','COMPLETADO','COMPLETADO',?)");
 const complete={product:'Short',size:'M',efficiency:36.637,requested:7,produced:7,snapshot:{createdAt:'2026-01-01T15:40:18.235Z'},templates:[{svg:'<svg/>'}]};
 insert.run('native','2026-01-01T15:40:17.048Z',JSON.stringify(complete));
 const summary={product:'Short',size:'M',efficiency:36.637,requested:null,produced:null,templates:[]};
 insert.run('legacy-same','2026-01-01T15:40:18.248Z',JSON.stringify(summary));
 insert.run('legacy-other-time','2026-01-01T15:40:20.248Z',JSON.stringify(summary));
 insert.run('legacy-other-result','2026-01-01T15:40:18.248Z',JSON.stringify({...summary,efficiency:38}));
 sqlite.exec(fs.readFileSync('src-tauri/migrations/05_legacy_history_identity.sql','utf8'));
 assert.deepEqual(sqlite.prepare('SELECT plan_uid FROM Ejecucion WHERE activo=1 ORDER BY idEjecucion').all().map(r=>r.plan_uid),['native','legacy-other-time','legacy-other-result']);
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM Ejecucion').get().n,4);
});
test('browser mode cannot silently create an alternative database',async()=>{let code=fs.readFileSync('src/services/db.js','utf8').replaceAll('export ','');const scope={window:{},console};vm.createContext(scope);vm.runInContext(code,scope);await assert.rejects(scope.window.DoliOpDBService.getDb(),/Tauri/);});
test('legacy summaries retain unknown order counts and associate the full last snapshot by identity',async()=>{
 const {prepareLegacyRuns}=await import('../src/scripts/unification-data.mjs');const legacy={doliop_dashboard_results_v1:{recent:[{id:'corte-1',createdAt:'2026-01-01T10:00:00Z',product:'Polo',size:'M',utilization:80}]}};let runs=prepareLegacyRuns(legacy);assert.equal(runs[0].requested,null);assert.equal(runs[0].produced,null);assert.equal(runs[0].templates.length,0);
 legacy.doliop_last_cut_plan={createdAt:'2026-01-01T10:00:00.003Z',product:'Polo',size:'M',requested:100,produced:100,templates:[]};runs=prepareLegacyRuns(legacy);assert.equal(runs[0].requested,100);legacy.doliop_last_cut_plan.product='Otra';assert.equal(prepareLegacyRuns(legacy)[0].requested,null);
});
