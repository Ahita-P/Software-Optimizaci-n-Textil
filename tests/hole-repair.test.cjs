const test=require('node:test'),assert=require('node:assert/strict');
require('../src/motor/filasArmonicas');
const repair=require('../src/motor/repararHuecos'),contacts=require('../src/engines/svgnest/harmonicContacts');
const box=(key,w,h,rotation=0)=>({key,width:w,height:h,rotation,points:[{x:0,y:0},{x:w,y:0},{x:w,y:h},{x:0,y:h}]});
function options(extra={}){const c=contacts.create();return {pitch:c.pitch,offsets:c.offsets,offsetCount:4,width:4,repairPasses:2,...extra};}
const state=items=>({rows:[{y:0,width:Math.max(...items.map(p=>p.x+p.option.width)),height:Math.max(...items.map(p=>p.y+p.option.height)),items}]});

test('inserts a missing instance in an interior vacancy rather than appending beyond the last item',async()=>{
 const a=box('wide',40,30),b=box('narrow',20,30),groups=[{type:0,instances:[1,2],options:[a]},{type:1,instances:[3],options:[b]}];
 const source=state([{id:1,type:0,option:a,x:0,y:0},{id:2,type:0,option:a,x:100,y:0}]),snapshot=structuredClone(source);
 const r=await repair.repair(source,groups,{width:140,height:30},options());
 assert.ok(r);assert.equal(r.filled,1);
 const items=r.state.rows.flatMap(row=>row.items.map(p=>({...p,y:row.y+p.y}))),p=items.find(p=>p.id===3);
 assert.ok(p.x>=40&&p.x+20<=100);assert.equal(p.y,0);
 assert.deepEqual(items.map(p=>p.id).sort(),[1,2,3]);assert.deepEqual(source,snapshot);
});

test('closes a top vacancy even when another column determines the unchanged cutting length',async()=>{
 const a=box('small',40,20),b=box('tall',50,100),groups=[{type:0,instances:[1,2],options:[a]},{type:1,instances:[3],options:[b]}];
 const source=state([{id:1,type:0,option:a,x:0,y:0},{id:2,type:0,option:a,x:0,y:80},{id:3,type:1,option:b,x:50,y:0}]);
 const r=await repair.repair(source,groups,{width:100,height:100},options({consumption:b=>b.height}));
 const items=r.state.rows.flatMap(row=>row.items.map(p=>({...p,y:row.y+p.y})));
 assert.equal(repair.bounds(items).height,100);assert.ok(items.find(p=>p.id===2).y<21);
 assert.ok(r.moves>0);assert.ok(items.every(p=>p.option.rotation===0));
});

test('an impossible remaining instance never becomes a successful partial layout',async()=>{
 const a=box('locked',60,60),groups=[{type:0,instances:[1,2],options:[a]}];
 assert.equal(await repair.repair(state([{id:1,type:0,option:a,x:0,y:0}]),groups,{width:100,height:100},options()),null);
});

test('a rotation is not accepted merely to change appearance while consumption stays the same',async()=>{
 const a=box('a',30,30),turned=box('a-180',30,30,180),groups=[{type:0,instances:[1,2],options:[a,turned]}];
 const r=await repair.repair(state([{id:1,type:0,option:a,x:0,y:0},{id:2,type:0,option:a,x:0,y:50}]),groups,
  {width:100,height:100},options({consumption:b=>b.height}));
 assert.ok(r.state.rows.flatMap(row=>row.items).every(p=>p.option.rotation===0));
});

test('contact insertion checks other pieces rather than their list order',()=>{
 const a=box('a',40,30),b=box('b',20,30),items=[{option:a,x:100,y:0},{option:a,x:0,y:0}];
 const candidates=repair.positions(items,b,{width:140,height:30},options());
 assert.ok(candidates.some(p=>p.x>39&&p.x<81));
 assert.ok(candidates.every(p=>p.y===0&&p.x>=40&&p.x+20<=100));
});

test('cancellation propagates and another independent repair can finish',async()=>{
 const a=box('a',20,30),groups=[{type:0,instances:[1,2],options:[a]}],source=state([{id:1,type:0,option:a,x:0,y:0}]);
 await assert.rejects(repair.repair(source,groups,{width:80,height:80},options({check(){throw Object.assign(Error('Cancelado'),{name:'AbortError'});}})),{name:'AbortError'});
 assert.ok((await repair.repair(source,groups,{width:80,height:80},options())).state);
});

test('harmonic repair moves repetitions together and preserves their internal positions',async()=>{
 const a=box('repeat',20,20),b=box('tall',30,100),groups=[{type:0,instances:[1,2],options:[a]},{type:1,instances:[3],options:[b]}];
 const source=state([{id:1,type:0,option:a,x:0,y:80},{id:2,type:0,option:a,x:25,y:80},{id:3,type:1,option:b,x:60,y:0}]);
 const snapshot=structuredClone(source),r=await repair.repair(source,groups,{width:100,height:100},options({preserveHarmony:true,consumption:b=>b.height}));
 assert.ok(r);assert.ok(r.moves>0);
 const items=r.state.rows.flatMap(row=>row.items.map(p=>({...p,y:row.y+p.y}))),a1=items.find(p=>p.id===1),a2=items.find(p=>p.id===2);
 assert.equal(a1.y,a2.y);assert.equal(a2.x-a1.x,25);assert.ok(a1.y<80);
 assert.equal(a1.option.rotation,a2.option.rotation);assert.deepEqual(source,snapshot);
});

test('a small vacancy cannot tear a repeated motif into independently staggered pieces',async()=>{
 const a=box('repeat',20,20),left=box('left',25,60),right=box('right',15,60);
 const groups=[{type:0,instances:[1,2],options:[a]},{type:1,instances:[3],options:[left]},{type:2,instances:[4],options:[right]}];
 const source={rows:[{y:0,width:60,height:60,items:[{id:3,type:1,option:left,x:0,y:0},{id:4,type:2,option:right,x:45,y:0}]},
  {y:80,width:45,height:20,items:[{id:1,type:0,option:a,x:0,y:0},{id:2,type:0,option:a,x:25,y:0}]}]};
 const r=await repair.repair(source,groups,{width:60,height:100},options({preserveHarmony:true}));
 const items=r.state.rows.flatMap(row=>row.items.map(p=>({...p,y:row.y+p.y}))),a1=items.find(p=>p.id===1),a2=items.find(p=>p.id===2);
 assert.equal(a1.y,a2.y);assert.equal(a2.x-a1.x,25);
 assert.ok(a1.y>=60-1e-7,'The single-piece hole cannot split the pair');
});
