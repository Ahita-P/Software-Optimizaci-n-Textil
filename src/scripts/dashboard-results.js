/* Persist only completed UI results. Packing engines and their geometry stay untouched. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DoliopResults = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const STORAGE_KEY = 'doliop_dashboard_results_v1';
  const empty = () => ({ version: 1, totalRuns: 0, best: null, recent: [] });
  const finite = (value) => typeof value === 'number' && Number.isFinite(value);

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

  function read(storage) {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return empty();
    const data = JSON.parse(raw);
    if (data.version !== 1 || !Array.isArray(data.recent) || !Number.isInteger(data.totalRuns)) throw new Error('El historial guardado no tiene un formato válido.');
    if (data.best && (typeof data.best.svg !== 'string' || !finite(data.best.utilization) || !(data.best.widthMm > 0 && data.best.heightMm > 0))) throw new Error('No se pudo leer el lienzo guardado.');
    return data;
  }

  function merge(previous, candidate, date = new Date().toISOString()) {
    if (!candidate) return previous;
    const run = { ...candidate, createdAt: date, id: 'corte-' + (previous.totalRuns + 1) };
    const { svg, ...summary } = run;
    const replaceBest = !previous.best || run.utilization > previous.best.utilization || (run.utilization === previous.best.utilization && run.pieces >= previous.best.pieces);
    return {
      version: 1,
      totalRuns: previous.totalRuns + 1,
      best: replaceBest ? run : previous.best,
      recent: [summary, ...previous.recent].slice(0, 8)
    };
  }

  function capture(result, context, storage, serialize) {
    const candidate = selectBest(result, context, serialize);
    if (!candidate) return { saved: false, reason: 'empty' };
    const data = merge(read(storage), candidate);
    storage.setItem(STORAGE_KEY, JSON.stringify(data));
    return { saved: true, data };
  }
  return { STORAGE_KEY, empty, usage, selectBest, read, merge, capture };
});
