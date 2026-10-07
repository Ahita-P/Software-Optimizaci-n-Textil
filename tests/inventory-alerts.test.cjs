const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const setup=require('./helpers/sqlite.cjs');
function inventory(){
  const db=setup();
  const source=fs.readFileSync('src/services/inventory.js','utf8').replace(/^import .*;\r?\n/,'').replace('export const','const');
  vm.runInContext(source+'\nwindow.inventory=InventoryService;',db.scope);
  db.sqlite.exec("INSERT INTO Material(nombre) VALUES('Lycra'),('Algodón');INSERT INTO Rollo(idMaterial,lote,longRollo,anchoRollo,restante) VALUES(1,'A',80,160,15),(1,'B',80,160,40),(2,'C',50,150,0);");
  return {...db,service:db.scope.window.inventory};
}
test('the shared bell queries real SQLite stock and remembers read alerts across modules',async()=>{
  const {service,sqlite}=inventory();const alerts=await service.alerts();
  assert.deepEqual(Array.from(alerts,a=>a.lote),['C','A']);assert.ok(alerts.every(a=>a.unread));
  await service.seen(alerts);assert.ok((await service.alerts()).every(a=>!a.unread));
  sqlite.exec('UPDATE Rollo SET restante=14 WHERE lote=\'A\'');
  assert.equal((await service.alerts()).find(a=>a.lote==='A').unread,true);
});
test('a configurable SQLite threshold is shared by stock alerts and never hides exhausted rolls',async()=>{
  const {service,sqlite}=inventory();await service.setThreshold(0);
  assert.deepEqual(Array.from(await service.alerts(),a=>a.lote),['C']);
  await service.setThreshold(45);assert.equal((await service.alerts()).length,3);
  sqlite.exec('UPDATE Material SET activo=0 WHERE idMaterial=2');assert.equal((await service.alerts()).length,2);
  await assert.rejects(service.setThreshold(-1));await assert.rejects(service.setThreshold(NaN));
});
