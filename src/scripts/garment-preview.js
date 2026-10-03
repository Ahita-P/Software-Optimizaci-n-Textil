/* Display geometry only: never changes saved mold paths or motor dimensions. */
(function (root) {
  'use strict';
  const ns = 'http://www.w3.org/2000/svg';
  function frame(bounds, padding = 0.16, flipY = false) {
    const { x, y, width, height } = bounds;
    if (![x, y, width, height].every(Number.isFinite) || width <= 0 || height <= 0) return null;
    const px = width * padding;
    const py = height * padding;
    return {
      viewBox: [x - px, y - py, width + px * 2, height + py * 2].join(' '),
      // Mirror around the piece's own centre, including paths with negative offsets.
      transform: flipY ? `translate(0 ${2 * y + height}) scale(1 -1)` : ''
    };
  }
  function fit(svg) {
    if (!svg?.isConnected || !svg.hasAttribute('data-garment-preview')) return false;
    // A hidden step/modal has no measurable viewport. Preserve any existing fit
    // and retry when that panel becomes visible.
    const viewport = svg.getBoundingClientRect();
    if (!viewport.width || !viewport.height) return false;
    let geometry = svg.querySelector(':scope > g[data-preview-geometry]');
    if (!geometry) {
      geometry = svg.ownerDocument.createElementNS(ns, 'g');
      geometry.setAttribute('data-preview-geometry', '');
      for (const child of Array.from(svg.children)) {
        if (['path', 'g', 'rect', 'circle', 'ellipse', 'polygon', 'polyline', 'line'].includes(child.localName)) geometry.append(child);
      }
      svg.append(geometry);
    }
    geometry.removeAttribute('transform');
    let bounds;
    try { bounds = geometry.getBBox(); } catch { return false; }
    const fitted = frame(bounds, 0.16, svg.dataset.garmentPreview === 'raw');
    if (!fitted) return false;
    if (fitted.transform) geometry.setAttribute('transform', fitted.transform);
    svg.setAttribute('viewBox', fitted.viewBox);
    svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    svg.setAttribute('data-preview-fitted', '');
    return true;
  }
  function fitAll(container = root.document) {
    container?.querySelectorAll('svg[data-garment-preview]').forEach(fit);
  }
  root.DoliopGarmentPreview = { frame, fit, fitAll };
  if (typeof module !== 'undefined') module.exports = root.DoliopGarmentPreview;
  if (!root.document) return;
  let scheduled = false;
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    root.requestAnimationFrame(() => {
      scheduled = false;
      root.document.querySelectorAll('svg[data-garment-preview]:not([data-preview-fitted])').forEach(fit);
    });
  }
  // Covers catalog filters, size changes, modal previews and asynchronous SQLite loading.
  new MutationObserver(records => {
    for (const record of records) {
      if (record.attributeName === 'd') record.target.closest('svg[data-garment-preview]')?.removeAttribute('data-preview-fitted');
    }
    schedule();
  }).observe(root.document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['d', 'class', 'style', 'hidden'] });
  root.document.addEventListener('DOMContentLoaded', schedule);
  schedule();
})(typeof window !== 'undefined' ? window : globalThis);
