import test from 'node:test';
import assert from 'node:assert/strict';
import {clampPage,pageScale,renderDensity,pdfBytes} from '../src/scripts/pdf-viewer-math.mjs';

test('page navigation clamps empty, decimal and out of range input',()=>{
  assert.equal(clampPage('',4),1); assert.equal(clampPage(-8,4),1);
  assert.equal(clampPage(3.5,4),3); assert.equal(clampPage(999,4),4);
});
test('fit modes use the actual page proportions and viewport without changing the PDF',()=>{
  const page={width:595.28,height:841.89},space={width:850,height:500};
  const fit=pageScale('page',page,space);
  assert.ok(page.width*fit<=space.width-48); assert.ok(page.height*fit<=space.height-48);
  assert.equal(pageScale('width',page,space),(850-48)/595.28);
  assert.equal(pageScale('3',page,space),3); assert.equal(pageScale('99',page,space),3);
  assert.deepEqual(page,{width:595.28,height:841.89});
});
test('screen rendering bounds pixel memory and original binary bytes stay intact for saving',()=>{
  const density=renderDensity({width:5000,height:7000},3);
  assert.ok(5000*7000*density*density<=8_000_001);
  const original=new TextEncoder().encode('%PDF-1.7\noriginal');
  const bytes=pdfBytes(original);assert.equal(bytes,original);
  const copy=bytes.slice(),workerCopy=structuredClone(copy,{transfer:[copy.buffer]});
  assert.equal(copy.byteLength,0);
  assert.deepEqual(bytes,original);assert.deepEqual(workerCopy,original);
  assert.throws(()=>pdfBytes(new TextEncoder().encode('<html/>')),/válido/);
});
