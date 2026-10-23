import test from 'node:test';
import assert from 'node:assert/strict';
import {rankedVariants,suggestedCatalog,sizeKey,variantLabel} from '../src/scripts/corte-matching.mjs';
import {appearance,appearanceLabel} from '../src/services/textile-appearance.mjs';
import {displayValue,cellAddress,columnName} from '../src/scripts/excel-viewer-format.mjs';
const variant=(name,size='M')=>({fields:['X',name,'Marca','Modelo','Diseño','Color',size],complete:true,matches:1});
test('plural garment names find every variant without selecting a commercial identity',()=>{
  const list=[variant('POLO'),variant('GORRO TELA','S'),variant('GORRO SILICONA','M'),variant('GORRO TELA','L')];
  const result=rankedVariants({product:'GORROS',size:'T-M'},list);
  assert.equal(result.filter(r=>r.score>0).length,3);assert.equal(result[0].variant.fields[1],'GORRO SILICONA');
  assert.equal(result[0].size,true);assert.equal(list[0].fields[1],'POLO');
});
test('minor spelling differences are ranked but unrelated products are not suggested',()=>{
  const list=[variant('ATLETIC'),variant('LENTE CROSS'),variant('ENTERIZOS')];
  assert.ok(rankedVariants({product:'ATHLETIC',size:'M'},list)[0].score>0);
  assert.equal(rankedVariants({product:'ENTERIZO',size:'M'},list)[0].variant.fields[1],'ENTERIZOS');
  assert.equal(rankedVariants({product:'SHAMPOO',size:'M'},list).filter(r=>r.score>0).length,0);
  assert.equal(sizeKey('T-4'),sizeKey(4));assert.notEqual(sizeKey('T-4'),sizeKey(14));
});
test('origin suggestion prefers matching names and a stock-bearing catalog on a tie',()=>{
  const catalogs=[{sheet:'Unrelated',columns:[1,2,3,4,5,6,7,8],variants:[variant('LENTE')]},{sheet:'Base',columns:[1,2,3,4,5,6,7,0],variants:[variant('GORRO')]},{sheet:'Store',columns:[1,2,3,4,5,6,7,8],variants:[variant('GORRO')]}];
  assert.equal(suggestedCatalog({product:'GORROS'},catalogs).sheet,'Store');
});
test('legacy reference distinguishes incomplete variants without inventing a size',()=>{
  const v={...variant('GORRO',''),complete:false,reference:'X-Único',source_variant:'M'};
  assert.ok(variantLabel(v).includes('Ref. X-Único'));assert.ok(variantLabel(v).includes('Talla sin registrar'));assert.equal(v.fields[6],'');
  assert.ok(variantLabel(v).includes('Talla/modelo de origen: M'));
  assert.equal(rankedVariants({product:'GORROS',size:'T-M'},[v])[0].size,true);
});
test('textile metadata distinguishes inheritance, an unknown appearance and a plain fabric',()=>{
  assert.deepEqual(appearance({},true),{color_textil:null,acabado:null,estampado:null});
  assert.deepEqual(appearance({color_textil:' Azul ',acabado:'liso',estampado:'Obsoleto'}),{color_textil:'Azul',acabado:'liso',estampado:''});
  assert.equal(appearance({}).acabado,'sin_definir');assert.throws(()=>appearance({acabado:'inventado'}));
  assert.equal(appearanceLabel({color_textil_efectivo:'Rojo',acabado_efectivo:'estampado',estampado_efectivo:'Flores'}),'Rojo · Estampado: Flores');
});
test('viewer formats values without evaluating formulas and handles both Excel date systems',()=>{
  const cell=(number,format)=>({number,text:String(number),style:{format}});
  assert.equal(displayValue(cell(.35,'0.0%')),'35.0%');
  assert.equal(displayValue(cell(0,'0')),'0');
  assert.equal(displayValue({text:'=HYPERLINK("test")',number:null,style:{}}),'=HYPERLINK("test")');
  assert.equal(displayValue(cell(1462,'dd/mm/yyyy')),displayValue(cell(0,'dd/mm/yyyy'),true));
  assert.deepEqual(cellAddress('$AA$103'),{column:27,row:103});assert.equal(columnName(27),'AA');assert.equal(cellAddress('A0'),null);
});
