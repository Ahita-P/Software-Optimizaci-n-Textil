import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createEventScope} from '../src/scripts/native-event-scope.mjs';
test('navigation awaits pending native subscriptions and removes them before unloading',async()=>{
  let complete,removed=0,received=0,handler;
  const scope=createEventScope(async(_event,callback)=>{handler=callback;await new Promise(r=>complete=r);return async()=>{removed++;};});
  const registration=scope.on('progress',()=>received++);handler({});assert.equal(received,1);
  const navigation=scope.close();handler({});assert.equal(received,1);complete();
  await Promise.all([registration,navigation]);assert.equal(removed,1);
  await scope.close();await scope.on('progress',()=>received++);assert.equal(removed,1);
});
test('each module uses an independent scope without keeping handlers from the previous page',async()=>{
  const callbacks=[],removals=[];
  const listen=async(event,callback)=>{callbacks.push(callback);return ()=>removals.push(event);};
  const previous=createEventScope(listen);let received=0;
  await previous.on('progress',()=>received++);await previous.on('stock',()=>received++);await previous.close();
  callbacks.forEach(cb=>cb({}));assert.equal(received,0);assert.deepEqual(removals,['progress','stock']);
  const current=createEventScope(listen);await current.on('progress',()=>received++);callbacks.at(-1)({});assert.equal(received,1);await current.close();
});
