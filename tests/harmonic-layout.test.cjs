const test=require('node:test'),assert=require('node:assert/strict');
const harmony=require('../src/motor/filasArmonicas.js');
const option=(key,width,height,rotation=0)=>({key,width,height,rotation});
const pack=(groups,bin,extra={})=>harmony.pack(groups,bin,{pitch:a=>a.width,beamWidth:6,...extra});
test('harmonic rows keep all instances, repeat their legal motif and align their row origins',async()=>{
 const groups=[{type:'large',instances:['a','b','c','d'],options:[option('large',30,40)]},
  {type:'small',instances:['x','y'],options:[option('small',20,20)]}];
 const result=await pack(groups,{width:90,height:100});assert.ok(result.state);
 const items=result.state.rows.flatMap(r=>r.items);assert.equal(items.length,6);
 assert.deepEqual(items.map(p=>p.id).sort(),['a','b','c','d','x','y']);
 for(const row of result.state.rows){assert.equal(row.items[0].x,0);assert.ok(row.y+row.height<=100);}
});
test('harmonic search tries an alternative type order instead of accepting the first failing shelf',async()=>{
 const groups=[{type:'short',instances:[1,2,3],options:[option('short',20,20)]},
  {type:'tall',instances:[4,5],options:[option('tall',40,60)]}];
 const result=await pack(groups,{width:100,height:100});assert.ok(result.state);
 assert.equal(result.rank[0],80);assert.equal(result.state.rows.length,2);assert.ok(result.orders>1);
});
test('a complete harmonic plan never turns into a partial success when the sheet is too small',async()=>{
 const result=await pack([{type:0,instances:[1,2],options:[option('wide',80,70)]}],{width:100,height:100});
 assert.equal(result.state,null);
});
test('a transposed layout ranks the physical cutting direction instead of minimizing its working axis',async()=>{
 const groups=[{type:0,instances:[1,2],options:[option('flat',80,20,0),option('upright',20,80,90)]}];
 const rows=await pack(groups,{width:100,height:100});
 const columns=await pack(groups,{width:100,height:100},{score:b=>[b.width,b.width*b.height,b.rows]});
 assert.equal(rows.extents.height,40);assert.equal(rows.extents.width,80);
 assert.equal(columns.extents.width,40);assert.equal(columns.extents.height,80);
});
test('legal alternating motifs fit where a uniform orientation cannot; no extra rotation is added',async()=>{
 const a=option('a',80,40,0),b=option('b',80,40,180);
 const result=await pack([{type:0,instances:[1,2],options:[a,b]}],{width:110,height:40},{pitch:(p,q)=>p.key===q.key?80:30});
 assert.ok(result.state);const items=result.state.rows[0].items;
 assert.deepEqual(new Set(items.map(p=>p.option.rotation)),new Set([0,180]));assert.equal(items[1].x,30);
 const locked=await pack([{type:0,instances:[1,2],options:[a]}],{width:110,height:40});assert.equal(locked.state,null);
});
test('cancellation aborts before accepting a partial row and another run can start',async()=>{
 let checks=0;const groups=[{type:0,instances:[1,2],options:[option('x',10,10)]}];
 await assert.rejects(pack(groups,{width:40,height:40},{check(){if(++checks>1)throw Object.assign(Error('Cancelado'),{name:'AbortError'});}}),{name:'AbortError'});
 assert.ok((await pack(groups,{width:40,height:40})).state);
});

test('ordered layouts reject staircases, broken alternation and fragmented type runs',()=>{
 const a=option('a',20,40,0),b=option('b',20,40,180);
 const layout=(rotations,ys=rotations.map(()=>0),types=rotations.map(()=>0))=>({rows:[{y:0,
  items:rotations.map((o,i)=>({id:i,type:types[i],x:i*20,y:ys[i],option:o}))}]});
 assert.equal(harmony.ordered(layout([a,b,a,b])),true);
 assert.equal(harmony.ordered(layout([a,a,a])),true);
 assert.equal(harmony.ordered(layout([a,b,b,a])),false);
 assert.equal(harmony.ordered(layout([a,a,a],[0,5,0])),false);
 assert.equal(harmony.ordered(layout([a,a,a],[0,0,0],[0,1,0])),false);
 assert.equal(harmony.ordered(layout([a],[NaN])),false);
});
