const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync('doliop-nesting.html','utf8');
function functionSource(name){
 const begin=html.indexOf('function '+name+'('),end=html.indexOf('window.'+name+' =',begin);
 assert.ok(begin>=0&&end>begin);return html.slice(begin,end);
}
test('the footer launches from Rules and prepares another order from the result without rerunning stale inputs',()=>{
 const phases=[],starts=[];let drafts=0;
 const workspace={newDraft(){drafts++;return 'new-draft';}};
 const scope={window:{DoliopWorkspace:workspace},DoliopWorkspace:workspace,_faseActual:1,irAFase:p=>phases.push(p),lanzarNestingDesdeUI:()=>{starts.push(scope._faseActual);return 'started';}};
 vm.runInNewContext(functionSource('avanzarDesdeBottomStrip'),scope);
 for(const phase of [1,2,3]){scope._faseActual=phase;scope.avanzarDesdeBottomStrip();}
 assert.deepEqual(phases,[2,3,4]);
 scope._faseActual=4;assert.equal(scope.avanzarDesdeBottomStrip(),'started');
 scope._faseActual=5;assert.equal(scope.avanzarDesdeBottomStrip(),'new-draft');
 assert.deepEqual(starts,[4]);assert.equal(drafts,1);assert.deepEqual(phases,[2,3,4]);
});
function startup(ready,active=false){
 const elements=new Map(),messages=[];
 const scope={_preparandoNesting:false,_nestingController:null,document:{getElementById:id=>{
  if(!elements.has(id))elements.set(id,{disabled:false,hidden:false,style:{},textContent:''});return elements.get(id);
 }},clearInterval(){},dockLog:message=>messages.push(message),alert:message=>messages.push(message)};
 scope.window={DoliopJobs:{ready,active,open(){messages.push('job-open');}},DoliopNestingFeedback:{end(){}}};
 scope.DoliopJobs=scope.window.DoliopJobs;
 vm.runInNewContext('async '+functionSource('lanzarNestingDesdeUI'),scope);
 return {scope,elements,messages};
}
test('readiness failures are shown and release the buttons instead of failing silently',async()=>{
 const {scope,elements,messages}=startup(Promise.reject(Error('SQLite no disponible')));
 await scope.lanzarNestingDesdeUI();
 assert.equal(elements.get('cutRunStatus').textContent,'SQLite no disponible');
 assert.equal(elements.get('btnStripNext').disabled,false);
 assert.equal(scope._preparandoNesting,false);assert.ok(messages.includes('SQLite no disponible'));
});
test('rapid clicks cannot prepare the same order twice while initialization is pending',async()=>{
 let release;const pending=new Promise(resolve=>release=resolve),{scope,elements,messages}=startup(pending,true);
 const first=scope.lanzarNestingDesdeUI();await scope.lanzarNestingDesdeUI();
 assert.equal(scope._preparandoNesting,true);assert.equal(elements.get('btnStripNext').disabled,true);
 assert.match(elements.get('cutRunStatus').textContent,/Preparando/);
 release();await first;assert.equal(messages.filter(m=>m==='job-open').length,1);assert.equal(scope._preparandoNesting,false);
});
