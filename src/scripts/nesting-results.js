/* One entry per distinct template; repetitions are physical layers, not new layouts. */
(function(root) {
  'use strict';
  function build(result, context) {
    context = context || {};
    var entries = [], area = 0, useful = 0, primaryUseful = 0, fullArea = 0, rescueUnits = 0, produced = [], layers = 0;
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
        var primaryArea=template.resultado.area_piezas_mm2 ?? template.resultado.porcentaje_uso*width*height;
        var finalView=final.svg_element?.getAttribute?.('viewBox')?.split(/[\s,]+/).map(Number);
        var finalArea = final.area_piezas_mm2 ?? (final.porcentaje_uso * (finalView?.[2]||width) * (finalView?.[3]||height));
        if (!Number.isFinite(finalArea) || finalArea < 0) throw new Error('El resultado no contiene un área geométrica válida.');
        var netArea = width * cutHeight;
        if(!(cutHeight>0&&cutHeight<=height)||finalArea>netArea+.1)throw new Error('El área de piezas excede el corte útil verificado.');
        var efficiency = finalArea / netArea * 100;
        var detail = report && (report.desglose_plantillas || []).find(function(d) { return d.template_id === template.template_id; });
        entries.push({ key:gi+'-'+ti, fabric:group.fabric_id, fabricName:(context.fabrics || {})[group.fabric_id] || (report && report.material_nombre) || group.fabric_id,
          template:template, title:template.tipo === 'residual' ? 'Corte residual' : 'Corte estándar', width:width, height:height,
          repeats:repeats, units:units, total:units*repeats, rescue:rescue.unidades_colocadas_por_lienzo || 0,
          cutHeight:cutHeight, efficiency:efficiency, fullEfficiency:finalArea/(width*height)*100,
          primaryArea:primaryArea/1e6, rescueArea:Math.max(0,finalArea-primaryArea)/1e6, netArea:netArea/1e6,
          primaryEfficiency:primaryArea/netArea*100, rescueEfficiency:Math.max(0,finalArea-primaryArea)/netArea*100,
          principalFixed:!!final.principal_fijo, area:finalArea/1e6, report:detail, groupIndex:gi, templateIndex:ti });
        groupUnits += units*repeats; layers += repeats;
        area += netArea*repeats; useful += finalArea*repeats; primaryUseful+=primaryArea*repeats;fullArea+=width*height*repeats;
        rescueUnits += (rescue.unidades_colocadas_por_lienzo || 0)*repeats;
      });
      produced.push(groupUnits);
    });
    if (!entries.length) throw new Error('El motor no generó ningún plano de corte.');
    var requested = (result.completitud_productos || []).reduce(function(n,p) { return n+p.solicitado; },0);
    if (result.completitud_rescate) rescueUnits=result.completitud_rescate.reduce(function(n,p){return n+p.completable;},0);
    return { entries:entries, layers:layers, produced:Math.min.apply(null,produced), requested:requested, rescueUnits:rescueUnits,
      efficiency:area ? useful/area*100 : 0, fullEfficiency:useful/fullArea*100,
      primaryEfficiency:primaryUseful/area*100,rescueEfficiency:Math.max(0,useful-primaryUseful)/area*100,
      piecesArea:useful/1e6,netArea:area/1e6,returnedArea:(fullArea-area)/1e6,context:context, result:result };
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
    svg.setAttribute('data-scenario',String(scenario));
    return svg;
  }
  function snapshot(model) {
    return { version:1, createdAt:new Date().toISOString(), product:model.context.product, size:model.context.size,
      requested:model.requested, produced:model.produced, layers:model.layers, rescueUnits:model.rescueUnits,
      materialReports:model.result.material_report || [], warnings:model.context.warnings || [],
      synchronization:model.result.sincronizacion_mcm||null,rescueQuota:model.result.cuota_rescate||null,
      templates:model.entries.map(function(e) { return { fabric:e.fabric, name:e.fabricName, template:e.template.template_id,
        width_mm:e.width, height_mm:e.height, cut_mm:e.cutHeight, return_threshold_pct:e.template.evaluacion_franja?.umbral_devolucion_pct,
        repetitions:e.repeats, units:e.units, rescue:e.rescue, efficiency:e.efficiency, full_efficiency:e.fullEfficiency,
        primary_area_m2:e.primaryArea,rescue_area_m2:e.rescueArea,net_area_m2:e.netArea,principal_fixed:e.principalFixed,
        svg:new XMLSerializer().serializeToString(physicalSvg(e,3)),
        views:[1,2].map(function(s) { return new XMLSerializer().serializeToString(physicalSvg(e,s)); }) }; }) };
  }
  var api = { build:build, physicalSvg:physicalSvg, snapshot:snapshot };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.DoliopNestingResults = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
