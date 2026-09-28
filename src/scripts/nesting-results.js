/* One entry per distinct template; repetitions are physical layers, not new layouts. */
(function(root) {
  'use strict';
  function build(result, context) {
    context = context || {};
    var entries = [], area = 0, useful = 0, rescueUnits = 0, produced = [], layers = 0;
    (result.gruposPorTela || []).forEach(function(group, gi) {
      var groupUnits = 0;
      var report = (result.material_report || []).find(function(r) { return r.fabric_id === group.fabric_id; });
      (group.plantillas || []).forEach(function(template, ti) {
        if (!template.resultado || !template.resultado.fitsCompletely) throw new Error('El motor devolvió una plantilla incompleta.');
        var repeats = template.repeticiones, units = template.unidades_por_plantilla;
        if (!Number.isSafeInteger(repeats) || repeats < 1 || !Number.isSafeInteger(units) || units < 1) throw new Error('Cantidades de plantilla inválidas.');
        var width = group.canvas.ancho, height = group.canvas.alto;
        if (![width,height].every(function(n) { return Number.isFinite(n) && n > 0; })) throw new Error('Faltan dimensiones físicas del resultado.');
        var rescue = template.resultado_relleno || {};
        var final = rescue.resultado_combinado || template.resultado;
        var strip = template.evaluacion_franja || {};
        var cutHeight = strip.corte_30 ? strip.punto_corte_mm : height;
        var finalArea = final.area_piezas_mm2 ?? (final.porcentaje_uso * width * (rescue.resultado_combinado ? cutHeight : height));
        if (!Number.isFinite(finalArea) || finalArea < 0) throw new Error('El resultado no contiene un área geométrica válida.');
        var netArea = width * cutHeight;
        var efficiency = Math.min(100, finalArea / netArea * 100);
        var detail = report && (report.desglose_plantillas || []).find(function(d) { return d.template_id === template.template_id; });
        entries.push({ key:gi+'-'+ti, fabric:group.fabric_id, fabricName:(context.fabrics || {})[group.fabric_id] || (report && report.material_nombre) || group.fabric_id,
          template:template, title:template.tipo === 'residual' ? 'Corte residual' : 'Corte estándar', width:width, height:height,
          repeats:repeats, units:units, total:units*repeats, rescue:rescue.unidades_colocadas_por_lienzo || 0,
          cutHeight:cutHeight, efficiency:efficiency, area:finalArea/1e6, report:detail, groupIndex:gi, templateIndex:ti });
        groupUnits += units*repeats; layers += repeats;
        area += netArea*repeats; useful += finalArea*repeats; rescueUnits += (rescue.unidades_colocadas_por_lienzo || 0)*repeats;
      });
      produced.push(groupUnits);
    });
    if (!entries.length) throw new Error('El motor no generó ningún plano de corte.');
    var requested = (result.completitud_productos || []).reduce(function(n,p) { return n+p.solicitado; },0);
    if (result.completitud_rescate) rescueUnits=result.completitud_rescate.reduce(function(n,p){return n+p.completable;},0);
    return { entries:entries, layers:layers, produced:Math.min.apply(null,produced), requested:requested, rescueUnits:rescueUnits,
      efficiency:area ? useful/area*100 : 0, context:context, result:result };
  }
  function physicalSvg(entry, scenario) {
    var source = entry.template['escenario_'+scenario+'_svg'] || entry.template.resultado.svg_element;
    if (!source) throw new Error('No hay geometría para este plano.');
    var svg = source.cloneNode(true);
    svg.removeAttribute('style'); svg.removeAttribute('class');
    svg.setAttribute('xmlns','http://www.w3.org/2000/svg');
    svg.setAttribute('width',entry.width+'mm'); svg.setAttribute('height',entry.height+'mm');
    svg.setAttribute('viewBox','0 0 '+entry.width+' '+entry.height);
    svg.setAttribute('preserveAspectRatio','xMidYMid meet');
    return svg;
  }
  function snapshot(model) {
    return { version:1, createdAt:new Date().toISOString(), product:model.context.product, size:model.context.size,
      requested:model.requested, produced:model.produced, layers:model.layers, rescueUnits:model.rescueUnits,
      materialReports:model.result.material_report || [], warnings:model.context.warnings || [],
      templates:model.entries.map(function(e) { return { fabric:e.fabric, name:e.fabricName, template:e.template.template_id,
        width_mm:e.width, height_mm:e.height, repetitions:e.repeats, units:e.units, rescue:e.rescue, efficiency:e.efficiency,
        svg:new XMLSerializer().serializeToString(physicalSvg(e,3)),
        views:[1,2].map(function(s) { return new XMLSerializer().serializeToString(physicalSvg(e,s)); }) }; }) };
  }
  var api = { build:build, physicalSvg:physicalSvg, snapshot:snapshot };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.DoliopNestingResults = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
