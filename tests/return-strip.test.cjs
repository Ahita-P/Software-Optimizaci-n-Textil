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
test('an explicit historical single-layer policy preserves whole repeated canvases',()=>{
  const evaluation=strip.calcularDevolucionFranja(1000,1000,800,0,{capas:3,solo_una_capa:true});
  const result=materials.generarReporteMateriales({
    materialCatalog:{f:{nombre:'Fixture',densidad_kg_m2:.2,precio_por_m2:4,ancho_rollo:1000,longitud_maxima_rollo:10000}},
    fabricsConfig:{principal:{ancho:1000,alto:1000,material_id:'f'}},
    sheets:[{fabric_id:'principal',template_id:'t',canvas:{ancho:1000,alto:1000},repeticiones:3,
      resultado:{porcentaje_uso:.2},evaluacion_franja:evaluation,
      resultado_relleno:{producto_id:'rescue',unidades_colocadas_por_lienzo:1,total_unidades_producidas:3,resultado_combinado:{area_piezas_mm2:250000}}}]
  })[0];
  assert.equal(result.total_cortado.longitud_m,3);
  assert.equal(result.devuelto_al_rollo.area_m2,0);
  assert.equal(result.desglose_plantillas[0].evaluacion_franja.umbral_devolucion_pct,0);
  assert.ok(Math.abs(result.desglose_plantillas[0].resultado_final.porcentaje_uso_total-25)<.051);
});

test('una política histórica explícita restringe la devolución a una capa',()=>{
  const single=strip.calcularDevolucionFranja(1460,1460,800,0,{capas:1,tipo:'rollo'});
  const layered=strip.calcularDevolucionFranja(1460,1460,800,0,{capas:2,tipo:'rollo',solo_una_capa:true});
  const fixed=strip.calcularDevolucionFranja(1460,1460,800,0,{capas:1,tipo:'fijo'});
  assert.equal(single.corte_devolucion,true);assert.equal(single.punto_corte_mm,800);
  for(const result of [layered,fixed]){assert.equal(result.corte_devolucion,false);assert.equal(result.punto_corte_mm,null);assert.equal(result.area_devuelta_m2,0);assert.equal(result.espacio_relleno_incluye_franja,true);}
  assert.equal(layered.capas,2);assert.equal(layered.devolucion_permitida,false);
  for(const capas of [0,-1,1.5,Infinity])assert.throws(()=>strip.calcularDevolucionFranja(1000,1000,800,0,{capas}));
});

test('el aviso de stock incluye los márgenes interiores de todas las capas y la residual',()=>{
  const result=materials.generarReporteMateriales({
    materialCatalog:{f:{nombre:'Tela de prueba',densidad_kg_m2:.2,precio_por_m2:4}},
    fabricsConfig:{principal:{ancho:1460,alto:1460,material_id:'f',ancho_rollo_mm:1500,margen_largo_mm:40,longitud_disponible_rollo_mm:5250}},
    sheets:[{repeticiones:3,used:1000},{repeticiones:1,used:800}].map(t=>({fabric_id:'principal',canvas:{ancho:1460,alto:1460},repeticiones:t.repeticiones,
      resultado:{area_piezas_mm2:200000},evaluacion_franja:strip.calcularDevolucionFranja(1460,1460,t.used,0,{capas:t.repeticiones,solo_una_capa:true})}))
  })[0];
  assert.equal(result.longitud_total_consumida_mm,5180);assert.equal(result.longitud_fisica_mm,5340);
  assert.equal(result.estado_rollo.longitud_consumida_m,5.34);assert.ok(result.porcentaje_consumo_rollo>100);assert.match(result.advertencia_rollo,/metraje requerido/);
});
test('progress messages translate real processing stages instead of displaying technical values',()=>{
  assert.equal(feedback.messageForLog('📊 Fase 7: Consolidando reporte final...'),'Comprobando medidas y cantidades');
  assert.equal(feedback.messageForLog('• Probando 2 sets de "fill"'),'Buscando espacio para prendas de rescate');
  assert.equal(feedback.messageForLog('Franja sobrante = 12% → Corte recto'),'Separando la franja que vuelve al rollo');
  assert.equal(feedback.messageForLog('3 capas: largo completo, sin devolución al rollo.'),'Comprobando medidas y cantidades');
  assert.equal(feedback.messageForLog('El MCM de capacidades es 12'),null);
});
test('the optimized length applies to every repeated layer with one shared cut line',()=>{
  const single=strip.calcularDevolucionFranja(1460,1460,800,0,{capas:1,tipo:'rollo'});
  for(const capas of [2,20]){
    const repeated=strip.calcularDevolucionFranja(1460,1460,800,0,{capas,tipo:'rollo'});
    assert.equal(repeated.corte_devolucion,true);assert.equal(repeated.punto_corte_mm,single.punto_corte_mm);
    assert.equal(repeated.area_devuelta_m2,single.area_devuelta_m2);assert.equal(repeated.devolucion_permitida,true);
  }
  assert.equal(strip.calcularDevolucionFranja(1460,1460,800,50,{capas:20,tipo:'rollo'}).corte_devolucion,false);
  assert.equal(strip.calcularDevolucionFranja(1460,1460,800,0,{capas:20,tipo:'fijo'}).corte_devolucion,false);
});
test('repeated optimized cuts multiply material, mass and margin-inclusive inventory requirements once',()=>{
  const r=materials.generarReporteMateriales({
    materialCatalog:{f:{nombre:'Tela de prueba',densidad_kg_m2:.2,precio_por_m2:4}},
    fabricsConfig:{principal:{ancho:1460,alto:1460,material_id:'f',ancho_rollo_mm:1500,margen_largo_mm:40,longitud_disponible_rollo_mm:5250}},
    sheets:[{repeticiones:3,used:1000},{repeticiones:1,used:800}].map(t=>({fabric_id:'principal',canvas:{ancho:1460,alto:1460},repeticiones:t.repeticiones,
      resultado:{area_piezas_mm2:200000},evaluacion_franja:strip.calcularDevolucionFranja(1460,1460,t.used,0,{capas:t.repeticiones})}))
  })[0];
  assert.equal(r.longitud_total_consumida_mm,3800);assert.equal(r.longitud_fisica_mm,3960);
  assert.equal(r.estado_rollo.longitud_consumida_m,3.96);
  assert.ok(Math.abs(r.total_cortado.area_m2-5.548)<.00051);
  assert.ok(Math.abs(r.devuelto_al_rollo.area_m2-2.9784)<.00051);
  assert.ok(Math.abs(r.total_cortado.peso_kg-1.1096)<.00051);
  assert.ok(Math.abs(r.total_cortado.costo_usd-22.192)<.0051);
});
