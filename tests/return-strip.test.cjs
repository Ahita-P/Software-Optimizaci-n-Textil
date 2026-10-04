const test=require('node:test');
const assert=require('node:assert/strict');
const strip=require('../src/core/calculador/evaluadorFranja.js');
const materials=require('../src/core/calculadorMateriales.js');
const feedback=require('../src/scripts/nesting-feedback.js');

test('default zero returns a horizontal strip smaller than a millimetre',()=>{
  const result=strip.calcularDevolucionFranja(200,1000,999.6);
  assert.equal(result.umbral_devolucion_pct,0);assert.equal(result.corte_devolucion,true);
  assert.equal(result.punto_corte_mm,999.6);assert.ok(Math.abs(result.franja_sobrante_mm-.4)<1e-9);
  assert.ok(Math.abs(result.area_devuelta_m2-.00008)<1e-9);
  assert.equal(result.espacio_relleno_incluye_franja,false);
});
test('configured percentage uses the real canvas length and preserves the whole width',()=>{
  const below=strip.calcularDevolucionFranja(1440,2440,2000,30);
  assert.equal(below.corte_devolucion,false);assert.equal(below.espacio_relleno_incluye_franja,true);
  const boundary=strip.calcularDevolucionFranja(2000,1000,700,30);
  assert.equal(boundary.corte_devolucion,true);assert.equal(boundary.area_devuelta_m2,.6);
  assert.equal(strip.calcularDevolucionFranja(2000,1000,1000,0).corte_devolucion,false);
});
test('invalid thresholds and dimensions never produce a fabricated return',()=>{
  for(const value of [-1,101,NaN,Infinity,'',null,'30'])assert.throws(()=>strip.validarUmbralDevolucion(value));
  assert.throws(()=>strip.calcularDevolucionFranja(0,1000,500,0));
  assert.throws(()=>strip.calcularDevolucionFranja(1000,1000,1001,0));
  const unavailable=strip.evaluarFranjaDevolucion({canvas:{ancho:1000,alto:1000},resultado:{porcentaje_uso:.2}});
  assert.equal(unavailable.corte_devolucion,false);
});
test('material balance uses the final rescue strip for consumption and return on every layer',()=>{
  const evaluation=strip.calcularDevolucionFranja(1000,1000,800,0);
  const result=materials.generarReporteMateriales({
    materialCatalog:{f:{nombre:'Fixture',densidad_kg_m2:.2,precio_por_m2:4,ancho_rollo:1000,longitud_maxima_rollo:10000}},
    fabricsConfig:{principal:{ancho:1000,alto:1000,material_id:'f'}},
    sheets:[{fabric_id:'principal',template_id:'t',canvas:{ancho:1000,alto:1000},repeticiones:3,
      resultado:{porcentaje_uso:.2},evaluacion_franja:evaluation,
      resultado_relleno:{producto_id:'rescue',unidades_colocadas_por_lienzo:1,total_unidades_producidas:3,resultado_combinado:{area_piezas_mm2:250000}}}]
  })[0];
  assert.equal(result.total_cortado.longitud_m,2.4);
  assert.equal(result.devuelto_al_rollo.area_m2,.6);
  assert.equal(result.desglose_plantillas[0].evaluacion_franja.umbral_devolucion_pct,0);
  assert.ok(Math.abs(result.desglose_plantillas[0].resultado_final.porcentaje_uso_total-31.25)<.051);
});
test('progress messages translate real processing stages instead of displaying technical values',()=>{
  assert.equal(feedback.messageForLog('📊 Fase 7: Consolidando reporte final...'),'Comprobando medidas y cantidades');
  assert.equal(feedback.messageForLog('• Probando 2 sets de "fill"'),'Buscando espacio para prendas de rescate');
  assert.equal(feedback.messageForLog('Franja sobrante = 12% → Corte recto'),'Separando la franja que vuelve al rollo');
  assert.equal(feedback.messageForLog('El MCM de capacidades es 12'),null);
});
