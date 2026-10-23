export function createViewer() {
  const dialog = document.createElement('dialog');
  dialog.id = 'reportPdfViewer';
  dialog.className = 'pdf-viewer';
  dialog.setAttribute('aria-labelledby', 'pdfViewerTitle');
  dialog.innerHTML = `
    <header class="pdf-viewer-head">
      <div class="pdf-viewer-identity"><span class="pdf-viewer-kicker">REPORTE DE PRODUCCIÓN · PDF</span><h2 id="pdfViewerTitle"></h2><p id="pdfViewerSubtitle"></p></div>
      <div class="pdf-viewer-actions"><button type="button" id="pdfPrint">Imprimir</button><button type="button" id="pdfSave" class="pdf-primary">Guardar como…</button><button type="button" id="pdfClose" class="pdf-icon" aria-label="Cerrar visor PDF" title="Cerrar · Esc">×</button></div>
    </header>
    <nav class="pdf-viewer-toolbar" aria-label="Controles del documento">
      <div class="pdf-control-group"><button type="button" id="pdfTogglePages" aria-label="Mostrar u ocultar miniaturas" aria-expanded="true" aria-controls="pdfPages">▤ <span>Páginas</span></button><span class="pdf-control-divider"></span><button type="button" id="pdfPrev" class="pdf-icon" aria-label="Página anterior">‹</button><label class="pdf-page-label" for="pdfPageNumber">Página <input id="pdfPageNumber" type="number" min="1" value="1" inputmode="numeric"></label><span id="pdfPageCount">de —</span><button type="button" id="pdfNext" class="pdf-icon" aria-label="Página siguiente">›</button></div>
      <div class="pdf-control-group"><button type="button" id="pdfZoomOut" class="pdf-icon" aria-label="Reducir zoom">−</button><select id="pdfZoom" aria-label="Zoom del documento"><option value="page">Página completa</option><option value="width">Ajustar al ancho</option><option value="0.5">50 %</option><option value="0.75">75 %</option><option value="1">100 %</option><option value="1.25">125 %</option><option value="1.5">150 %</option><option value="2">200 %</option><option value="3">300 %</option></select><button type="button" id="pdfZoomIn" class="pdf-icon" aria-label="Aumentar zoom">+</button></div>
    </nav>
    <div class="pdf-viewer-body"><aside id="pdfPages" class="pdf-page-list" aria-label="Páginas del reporte"></aside><div id="pdfViewport" class="pdf-viewport" tabindex="0" aria-label="Vista previa del PDF"><div id="pdfStage" class="pdf-stage"></div><div id="pdfLoading" class="pdf-loading" role="status"><span class="pdf-spinner" aria-hidden="true"></span><span id="pdfLoadingText">Preparando tu reporte…</span></div></div></div>
    <footer class="pdf-viewer-footer"><span id="pdfViewerStatus" role="status" aria-live="polite">Preparando tu reporte…</span><span>PDF original · A4</span></footer>`;
  document.body.append(dialog);
  return dialog;
}
