/* Maps stored execution results into the dashboard without altering SVG geometry. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DoliopResults = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const empty = () => ({ version: 1, totalRuns: 0, best: null, recent: [] });
  const finite = (value) => typeof value === 'number' && Number.isFinite(value);

  function storedEngineInfo(row) {
    try { return JSON.parse(row.registro_json || 'null')?.engine_info || null; }
    catch { return null; }
  }

  function usage(result) {
    if (!result) return null;
    if (finite(result.porcentaje_uso) && result.porcentaje_uso >= 0 && result.porcentaje_uso <= 1) return result.porcentaje_uso * 100;
    const waste = finite(result.waste_percent) ? result.waste_percent : result.desperdicio_pct;
    return finite(waste) && waste >= 0 && waste <= 100 ? 100 - waste : null;
  }

  function selectBest(result, context = {}, serialize = node => new XMLSerializer().serializeToString(node)) {
    const candidates = [];
    for (const group of result?.gruposPorTela || []) {
      for (const template of group.plantillas || []) {
        const combined = template.resultado_relleno?.resultado_combinado;
        const layout = combined?.svg_element ? combined : template.resultado;
        const svg = combined?.svg_element ? (template.escenario_3_svg || combined.svg_element) : (template.escenario_1_svg || layout?.svg_element);
        const utilization = usage(layout);
        if (!svg || utilization === null || !(layout.piezas_colocadas > 0)) continue;
        const canvas = template.canvas || group.canvas || {};
        const width = Number(canvas.ancho || canvas.width);
        const height = Number(canvas.alto || canvas.height);
        if (!(width > 0 && height > 0)) continue;
        const markup = serialize(svg);
        if (typeof markup !== 'string' || !markup.includes('<svg')) continue;
        candidates.push({
          product: context.product || 'Plan de corte',
          size: context.size || '',
          fabric: context.fabrics?.[group.fabric_id] || group.fabric_id,
          fabricId: group.fabric_id,
          templateId: template.template_id || '',
          engine: context.engine || '',
          utilization,
          pieces: layout.piezas_colocadas,
          widthMm: width,
          heightMm: height,
          svg: markup
        });
      }
    }
    return candidates.sort((a, b) => b.utilization - a.utilization || b.pieces - a.pieces)[0] || null;
  }

  function fromHistory(summary = {}) {
    const rows = Array.isArray(summary.rows) ? summary.rows : [];
    const detail = summary.bestDetail;
    const data = detail?.data || {};
    const snapshot = data.snapshot || {};
    const templates = Array.isArray(data.templates) && data.templates.length ? data.templates : (snapshot.templates || []);
    const candidates = templates.map(template => ({
      ...template,
      svg: template.svg || template.views?.[template.views.length - 1] || '',
      widthMm: Number(template.width_mm ?? template.width),
      heightMm: Number(template.height_mm ?? template.height),
      utilization: Number(template.efficiency ?? detail?.row?.aprovechamiento)
    })).filter(template => template.svg && template.widthMm > 0 && template.heightMm > 0);
    candidates.sort((a, b) => (Number.isFinite(b.utilization) ? b.utilization : -1) - (Number.isFinite(a.utilization) ? a.utilization : -1));
    const template = candidates[0];
    const row = detail?.row;
    const best = row && template ? {
      id: 'ejecucion-' + row.id,
      reportId: row.id,
      product: row.producto || 'Plan de corte',
      size: row.talla || '',
      fabric: template.name || data.materials?.[template.fabric]?.name || (template.fabric === 'secundaria' ? 'Tela secundaria' : 'Tela principal'),
      engine: row.motor || data.engine || '',
      engineInfo: data.engine_info || null,
      utilization: Number.isFinite(template.utilization) ? template.utilization : Number(row.aprovechamiento),
      produced: row.producidas==null?null:Number(row.producidas),
      widthMm: template.widthMm,
      heightMm: template.heightMm,
      svg: template.svg,
      createdAt: row.fecha
    } : null;
    return {
      version: 1,
      totalRuns: Number(summary.total || rows.length),
      best,
      recent: rows.map(row => ({
        id: 'ejecucion-' + row.id,
        reportId: row.id,
        product: row.producto || 'Plan de corte',
        size: row.talla || '',
        engine: row.motor || '',
        engineInfo: storedEngineInfo(row),
        status: row.estado || '',
        utilization: row.aprovechamiento == null ? null : Number(row.aprovechamiento),
        produced: row.analisis_svg || row.producidas == null ? null : Number(row.producidas),
        createdAt: row.fecha
      }))
    };
  }
  return { empty, usage, selectBest, fromHistory };
});
