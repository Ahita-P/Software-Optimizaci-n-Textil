const test=require('node:test'),assert=require('node:assert/strict'),{area}=require('./helpers/svg-exact-area');
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} ≠ ${b}`);
test('independent integral measures straight, implicit, relative and translated contours',()=>{
 for(const path of ['M0 0H100V50H0Z','M0 0 100 0 100 50 0 50Z','M20 30h100v50h-100z','M20 30h100v50h-100','M0 50H100V0H0Z'])close(area(path),5000);
});
test('independent integral preserves true curved area rather than its bounding rectangle',()=>{
 close(area('M0 0 C0 100 100 100 100 0 Z'),6000);
 close(area('M0 0 Q50 100 100 0 Z'),10000/3);
 close(area('M1000 1000 c0 100 100 100 100 0 z'),6000);
 close(area('M0 0 Q25 100 50 100 T100 200 L100 0 Z'),10000);
 close(area('M0 0 C0 100 50 100 50 100 S100 100 100 200 L100 0 Z'),area('M0 0 C0 100 50 100 50 100 C50 100 100 100 100 200 L100 0 Z'));
});
test('independent integral measures circular arcs and exponent coordinates',()=>{
 close(area('M10 0 A10 10 0 0 1 -10 0 A10 10 0 0 1 10 0 Z'),Math.PI*100);
 close(area('M10 0 A10 10 0 0 0 -10 0 A10 10 0 0 0 10 0 Z'),Math.PI*100);
 close(area('M0 0H1e2V5e1H0Z'),5000);
});
