const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {plan,clearUnknown}=require('../src/core/prearranged/capas.js');
const setup=require('./helpers/sqlite.cjs');
test('imported layers preserve exact orders and round only with explicit consent',()=>{
 assert.deepEqual(plan(95,10,false),{layers:9,residual:5,produced:95,requested:95,capacity:10,extra:0});
 assert.deepEqual(plan(95,10,true),{layers:10,residual:0,produced:100,requested:95,capacity:10,extra:5});
 assert.equal(plan(5,10,false).layers,0);assert.equal(plan(5,10,false).residual,5);
 assert.equal(plan(90,10,false).residual,0);
 for(const args of [[0,10,false],[95,0,false],[1.5,10,false],[Number.MAX_SAFE_INTEGER,2,true]])assert.throws(()=>plan(...args));
});
test('missing material leaves areas measurable without inventing weight or monetary savings',()=>{
 const r={area_m2:1,densidad_kg_m2:0,total:{peso_kg:0,costo_usd:0}};
 clearUnknown(r,null);assert.equal(r.area_m2,1);assert.equal(r.total.peso_kg,null);assert.equal(r.total.costo_usd,null);
 const known={total:{peso_kg:2,costo_usd:0}};clearUnknown(known,{densidad_kg_m2:.2,precio_por_m2:0});assert.equal(known.total.peso_kg,2);assert.equal(known.total.costo_usd,0);
});
test('SVG library links only to an existing active product size and survives catalog reads',async()=>{
 const {scope,services:s,sqlite}=setup();
 vm.runInContext(fs.readFileSync('src/services/prearranged.js','utf8').replace("import {getDb} from './db.js';",'').replace('export const PrearrangedService=','window.library='),scope);
 const library=scope.window.library,id=await s.ProductoService.create({nomProd:'Prenda',tallas:['S','M']});
 const geometry={svg:'<svg width="100mm" height="100mm"><path d="M0 0H10V10H0Z"/></svg>',width:100,height:100,area:100,excluded:[]};
 const fields={name:'Plano S',filename:'plano.svg',original:geometry.svg,geometry,productId:id,size:'S',capacity:10};
 const saved=await library.save(fields);assert.equal(saved.capacity,10);assert.equal(saved.original,geometry.svg);
 assert.equal((await library.list(id,'S')).length,1);assert.equal((await library.list(id,'M')).length,0);
 await assert.rejects(library.save({...fields,size:'XXL'}),/talla/);await assert.rejects(library.save({...fields,capacity:0}),/prendas/);
 const free=await library.save({...fields,productId:null,capacity:null});assert.equal(free.productId,null);assert.equal(free.capacity,null);
 await library.remove(saved.id);assert.equal((await library.list(id,'S')).length,0);assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM PlanoPreacomodado').get().n,2);
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM Ejecucion').get().n,0);assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM MovimientoRollo').get().n,0);
});
