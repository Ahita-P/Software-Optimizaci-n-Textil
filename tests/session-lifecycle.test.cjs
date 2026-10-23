const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('SVGnest-master/util/parallel.js','utf8');
function parallel(){
  const created=[],revoked=[];
  class Worker{constructor(){created.push(this);this.stopped=0;}postMessage(){}terminate(){this.stopped++;}}
  const scope={Worker,navigator:{hardwareConcurrency:2},Set,Blob,setTimeout,URL:{createObjectURL:()=> 'blob:test',revokeObjectURL:url=>revoked.push(url)}};
  scope.window=scope;vm.runInNewContext(source,scope);return {Parallel:scope.Parallel,created,revoked};
}
test('cancel releases live workers and prevents spawning more for the cancelled operation',()=>{
  const {Parallel,created,revoked}=parallel(),run=new Parallel([1,2],{maxWorkers:2});
  run.map(x=>x);assert.equal(created.length,2);assert.equal(run._workers.size,2);
  run.cancel();assert.equal(run._workers.size,0);assert.deepEqual(created.map(w=>w.stopped),[1,1]);
  assert.equal(revoked.length,2);assert.throws(()=>run._spawnWorker(x=>x,{}),{name:'AbortError'});
  run.cancel();assert.deepEqual(created.map(w=>w.stopped),[1,1]);
  const next=new Parallel([3]);next.map(x=>x);assert.equal(created.length,3);
});
test('successful worker completion also removes worker references and blob URLs',()=>{
  const {Parallel,created,revoked}=parallel(),run=new Parallel([1],{maxWorkers:1});
  run.map(x=>x);created[0].onmessage({data:2});
  assert.equal(run.data[0],2);assert.equal(run._workers.size,0);assert.equal(created[0].stopped,1);assert.equal(revoked.length,1);
});
test('a worker error releases the rest of its batch before reporting the failure',()=>{
  const {Parallel,created}=parallel(),run=new Parallel([1,2],{maxWorkers:2});let message='';
  run.map(x=>x).then(()=>{},error=>{message=error.message;});
  created[0].onerror({message:'Geometría inválida'});
  assert.equal(message,'Geometría inválida');assert.equal(run._workers.size,0);assert.ok(created.every(w=>w.stopped>=1));
});
test('first paint preserves the current window theme without duplicating stored preferences',()=>{
  const paint=fs.readFileSync('src/scripts/desktop-paint.js','utf8');
  for(const theme of ['warm','cold','light','dark']){
    const scope={window:{name:'doliop-paint:'+theme,addEventListener(){}},document:{documentElement:{dataset:{}}}};
    vm.runInNewContext(paint,scope);assert.equal(scope.document.documentElement.dataset.theme,theme);
  }
  const scope={window:{name:'unrelated',addEventListener(){}},document:{documentElement:{dataset:{}}}};
  vm.runInNewContext(paint,scope);assert.equal(scope.document.documentElement.dataset.theme,'warm');
});
test('rapid navigation skips the active paint transition without blocking the next module',async()=>{
 const listeners={},events=[],scope={window:{name:'doliop-paint:dark',addEventListener:(name,fn)=>listeners[name]=fn},
  document:{documentElement:{dataset:{}},activeViewTransition:{ready:Promise.resolve(),finished:Promise.resolve(),skipTransition:()=>events.push('skipped')}}};
 vm.runInNewContext(fs.readFileSync('src/scripts/desktop-paint.js','utf8'),scope);
 let caught=0;const transition={ready:{catch(fn){caught++;fn();}}};
 listeners.pageswap({viewTransition:transition});listeners.pagereveal({viewTransition:transition});
 listeners['doliop:navigating']();assert.deepEqual(events,['skipped']);assert.equal(caught,2);
 scope.document.activeViewTransition=null;listeners['doliop:navigating']();assert.deepEqual(events,['skipped']);
});
