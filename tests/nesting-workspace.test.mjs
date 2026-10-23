import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createDraftWriter,validSelections,selectedSizes,forSession} from '../src/scripts/nesting-workspace-core.mjs';
test('a new native session restores preparation without reopening an earlier execution',()=>{
  for(const token of [undefined,'previous-process']){
    const draft={sessionId:token,phase:5,resultId:71,jobUid:'finished',view:{sheet:1},sizes:{p1:'M'},globals:{_productoActivoKey:'p1'},canvases:{principal:{ancho:150}},fields:{inputCantidad:{value:'100'}}};
    const next=forSession(draft,'current-process');
    assert.equal(next.phase,1);assert.equal(next.resultId,null);assert.equal(next.jobUid,null);assert.equal(next.view,null);
    for(const key of ['sizes','globals','canvases','fields'])assert.deepEqual(next[key],draft[key]);
    assert.equal(draft.resultId,71);assert.equal(next.sessionId,'current-process');
  }
});
test('navigation within the same native session preserves progress and access to the current result',()=>{
  const draft={sessionId:'same-process',phase:5,resultId:71,jobUid:'running',view:{sheet:1}};
  assert.deepEqual(forSession(draft,'same-process'),draft);assert.equal(forSession(null,'same-process'),null);
});
test('navigation flush waits for the newest draft even when a previous SQLite write is slow',async()=>{
  let current=1,release;const writes=[];
  const writer=createDraftWriter(()=>({quantity:current}),async draft=>{writes.push(draft);if(writes.length===1)await new Promise(r=>release=r);});
  writer.dirty();const first=writer.flush();await new Promise(r=>setImmediate(r));
  current=100;writer.dirty();const navigation=writer.flush();release();await Promise.all([first,navigation]);
  assert.deepEqual(writes,[{quantity:1},{quantity:100}]);
});
test('restores the selected size of each priority before validating its fabric assignments',()=>{
  const available={p1:['S','M','L'],p2:['Única']};
  const explicit={sizes:{p1:'L',p2:'Única',removed:'S'},fields:{containerTallaPillsFase1Select:{value:'S'}}};
  assert.deepEqual(selectedSizes(explicit,available),{p1:'L',p2:'Única'});
  assert.deepEqual(selectedSizes({sizes:{p1:'deleted',p2:'Única'}},available),{p2:'Única'});
  const legacy={globals:{_productoActivoKey:'p1',_productoRellenoKey:'p2',_prioridadSeleccionActiva:1,_fase2TabActiva:'p2'},
    fields:{containerTallaPillsFase1Select:{value:'M'},containerTallaPillsSelect:{value:'Única'}}};
  assert.deepEqual(selectedSizes(legacy,available),{p1:'M',p2:'Única'});
});
test('a failed write is retained for retry and does not poison the saving queue',async()=>{
  let fail=true,persisted=null;const writer=createDraftWriter(()=>({quantity:50}),async draft=>{if(fail)throw Error('SQLite ocupada');persisted=draft;});
  writer.dirty();await assert.rejects(writer.flush(),/ocupada/);fail=false;await writer.flush();assert.equal(persisted.quantity,50);
});
test('leaving an unchanged preparation does not write it again to SQLite',async()=>{
  let current={quantity:100,phase:2},writes=0;
  const writer=createDraftWriter(()=>structuredClone(current),async()=>{writes++;});
  writer.initialize(current);
  for(let n=0;n<5;n++){writer.dirty();await writer.flush();}
  assert.equal(writes,0);
  current.phase=3;writer.dirty();await writer.flush();assert.equal(writes,1);
  writer.dirty();await writer.flush();assert.equal(writes,1);
});
test('repeat events during a slow save do not duplicate the same draft',async()=>{
  let release;const writes=[];
  const writer=createDraftWriter(()=>({quantity:80}),async draft=>{writes.push(draft);await new Promise(r=>release=r);});
  writer.dirty();const first=writer.flush();await new Promise(r=>setImmediate(r));
  writer.dirty();const navigation=writer.flush();release();await Promise.all([first,navigation]);
  assert.deepEqual(writes,[{quantity:80}]);
});
test('restores both canvases and preserves configuration while discarding deleted catalog references',()=>{
  const draft={phase:3,resultId:7,globals:{_productoActivoKey:'p1',_productoRellenoKey:'deleted',_moldesSecundariosIds:[1,2,99]},
    canvases:{active:'secundaria',principal:{telaId:'m1',ancho:150,largo:250},secundaria:{telaId:'deleted',ancho:140,largo:300}},fields:{inputCantidad:{value:'100'}}};
  const restored=validSelections(draft,['p1'],['m1'],[1,2]);
  assert.equal(restored.phase,3);assert.equal(restored.resultId,7);assert.equal(restored.canvases.secundaria.largo,300);
  assert.equal(restored.globals._productoRellenoKey,'');assert.deepEqual(restored.globals._moldesSecundariosIds,[1,2]);
  assert.equal(restored.canvases.secundaria.telaId,'');assert.equal(draft.canvases.secundaria.telaId,'deleted');
});
