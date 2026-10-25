const test=require('node:test'),assert=require('node:assert/strict');
const {choose}=require('../src/scripts/product-art.js'),setup=require('./helpers/sqlite.cjs');
const front={id:'2',name:'Molde_delantero',svgPath:'M0 0H10V20Z'},back={id:'1',name:'Espaldar',svgPath:'M0 0H8V20Z'};
test('product representation prefers the front and honors another mold or an uploaded image',()=>{
 const p={moldesPorTalla:{M:[back,front],S:[{...front,id:'3'}]}};
 assert.equal(choose(p).mold.id,'2');assert.equal(choose(p,'S').mold.id,'3');
 assert.equal(choose({...p,artwork:{mode:'molde',moldId:'1'}}).mold.id,'1');
 assert.equal(choose({...p,artwork:{mode:'molde',moldId:'deleted'}}).mold.id,'2');
 assert.equal(choose({...p,artwork:{mode:'imagen',data:'data:image/webp;base64,YQ=='}}).image,'data:image/webp;base64,YQ==');
 assert.equal(choose({moldesPorTalla:{M:[back]}}).mold.id,'1');assert.equal(choose({}).mold,null);
});
test('SQLite persists the cover independently of mold geometry, validates ownership and resets to the front',async()=>{
 const {services:{ProductoService:s},sqlite}=setup(),id=await s.create({nomProd:'Prenda',tallas:['M']}),other=await s.create({nomProd:'Otra'});
 const mold=await s.addMolde(id,'M',{...front,width_cm:20,height_cm:30,qty:2,geometryVersion:1});
 const before=sqlite.prepare('SELECT * FROM Molde').get();
 await s.setArtwork(id,{mode:'molde',moldId:mold});assert.equal((await s.getAll()).find(p=>p.id===String(id)).artwork.moldId,String(mold));
 await assert.rejects(s.setArtwork(other,{mode:'molde',moldId:mold}),/pertenecer/);
 await assert.rejects(s.setArtwork(id,{mode:'imagen',data:'https://image.invalid/a.png'}),/válida/);
 await s.setArtwork(id,{mode:'imagen',data:'data:image/png;base64,YQ=='});
 assert.equal((await s.getAll()).find(p=>p.id===String(id)).artwork.mode,'imagen');
 await s.setArtwork(id,{mode:'auto'});assert.equal((await s.getAll()).find(p=>p.id===String(id)).artwork.mode,'auto');
 assert.deepEqual(sqlite.prepare('SELECT * FROM Molde').get(),before);
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM Ejecucion').get().n,0);
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM MovimientoRollo').get().n,0);
});
test('replacing the SVG updates the existing piece without changing its product, size or cutting permissions',async()=>{
 const {services:{ProductoService:s},sqlite}=setup(),id=await s.create({nomProd:'Prenda',tallas:['T-14']});
 const mold=await s.addMolde(id,'T-14',{name:'Delantero',width_cm:30,height_cm:50,qty:2,rotaciones:[0,180],fabric_id:'secundaria',svgPath:'M0 0H30V50Z'});
 const before=sqlite.prepare('SELECT * FROM Molde').get();
 await s.updateMolde(mold,{svgPath:'M0 0H40V60H0Z',svgViewBox:'0 0 40 60',svgShape:'<svg><path d="M0 0H40V60H0Z"/></svg>',geometryVersion:1});
 const after=sqlite.prepare('SELECT * FROM Molde').get();
 assert.equal(after.idMolde,before.idMolde);assert.equal(after.idProductoTalla,before.idProductoTalla);assert.equal(after.Cantidad,2);
 assert.equal(after.rotaciones_json,before.rotaciones_json);assert.equal(after.fabric_id,'secundaria');assert.equal(after.Ancho,30);assert.equal(after.Alto,50);
 assert.equal((await s.getAll())[0].moldesPorTalla['T-14'][0].svgPath,'M0 0H40V60H0Z');
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM Molde').get().n,1);
});

