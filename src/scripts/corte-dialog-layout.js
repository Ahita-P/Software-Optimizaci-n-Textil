export function createCorteDialog(){
  const dialog=document.createElement('dialog');dialog.id='corteDialog';dialog.className='corte-dialog';
  dialog.setAttribute('aria-labelledby','corteTitle');
  dialog.innerHTML=`
    <header class="corte-head"><div><span class="corte-kicker">PRODUCCIÓN POR LOTE</span><h2 id="corteTitle">Registrar en Corte</h2><p id="corteExecution"></p></div><button id="corteClose" type="button" aria-label="Cerrar registro de Corte">×</button></header>
    <div class="corte-body">
      <section class="corte-destination" aria-label="Archivo de destino"><div><span class="corte-label">Catálogo Excel</span><strong id="corteFile">Selecciona el libro que contiene los productos y las variantes.</strong><small id="corteFileMode">Se guardará una copia con la hoja Corte. El catálogo original se conserva.</small></div><div class="corte-file-actions"><button id="corteLastFile" type="button" hidden>Usar último Excel</button><button id="corteChooseFile" type="button">Seleccionar Excel…</button><button id="corteViewFile" type="button" disabled>Ver libro completo ↗</button></div></section>
      <div class="corte-lot-row"><label class="corte-lot-label">Lote de producción<input id="corteLot" type="text" readonly aria-describedby="corteLotHelp"><small id="corteLotHelp">Automático y vinculado al número de ejecución. Los lotes ya registrados se conservan.</small></label><p id="corteState" class="corte-state"></p></div>
      <div class="corte-section-heading"><h3>Vincula las prendas con el catálogo</h3><span>Cantidades completas de todo el pedido</span></div>
      <div id="corteRequests" class="corte-requests"></div>
      <p class="corte-note">Las cortadas del lote y el stock de tienda se muestran por separado. Registrar el corte no añade prendas terminadas al stock ni vuelve a descontar tela del rollo.</p>
      <details id="cortePrevious" hidden><summary>Registros existentes en este libro</summary><div id="cortePreviousBody"></div></details>
    </div>
    <footer class="corte-footer"><p id="corteStatus" role="status" aria-live="polite"></p><div><button id="corteCancel" type="button">Cerrar</button><button id="corteSave" class="corte-primary" type="button" disabled>Guardar copia con Corte</button></div></footer>`;
  document.body.append(dialog);return dialog;
}
