const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('src/services/db.js','utf8').replace("import {appearance} from './textile-appearance.mjs';",'').replaceAll('export ','').replace("import('@tauri-apps/plugin-sql')",'Promise.resolve({default:FakeDatabase})');
function app(expected,physical,error){
 let opens=0,closes=0;
 const connection={select:async()=>[{name:'main',file:physical}],close:async()=>{closes++;}};
 const scope={window:{__TAURI__:{core:{invoke:async command=>{assert.equal(command,'verificar_almacenamiento_central');if(error)throw Error(error);return expected;}}}},console:{log(){}} ,FakeDatabase:{load:async path=>{assert.equal(path,'sqlite:doliop.db');opens++;return connection;}}};
 vm.runInNewContext(source,scope);
 return {getDb:scope.window.DoliOpDBService.getDb,connection,counts:()=>({opens,closes})};
}
test('a redirected parent context is rejected before opening SQLite',async()=>{
 const instance=app(null,null,'Perfil aislado de Windows');
 await assert.rejects(instance.getDb(),/Perfil aislado/);
 assert.deepEqual(instance.counts(),{opens:0,closes:0});
});
test('a different physical database is closed and never used as the central connection',async()=>{
 const instance=app('C:\\Data\\Textile\\doliop.db','C:\\Data\\OtherApp\\doliop.db');
 await assert.rejects(instance.getDb(),/ubicación diferente/);
 assert.deepEqual(instance.counts(),{opens:1,closes:1});
});
test('the same central file accepts Windows path notation and shares one opening',async()=>{
 const instance=app('C:\\Data\\Textile\\doliop.db','\\\\?\\c:\\DATA\\Textile\\doliop.db');
 const [first,second]=await Promise.all([instance.getDb(),instance.getDb()]);
 assert.equal(first,instance.connection);assert.equal(first,second);
 assert.deepEqual(instance.counts(),{opens:1,closes:0});
});
