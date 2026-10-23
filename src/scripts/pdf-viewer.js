import {getDocument, GlobalWorkerOptions} from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {HistoryService} from '../services/history.js';
import {createViewer} from './pdf-viewer-layout.js';
import {clampPage, pageScale, renderDensity, pdfBytes} from './pdf-viewer-math.mjs';
import '../styles/pdf-viewer.css';

GlobalWorkerOptions.workerSrc = workerUrl;
const $ = id => document.getElementById(id);
let dialog, session;
function status(text, error = false) {
  $('pdfViewerStatus').textContent = text;
  $('pdfViewerStatus').classList.toggle('pdf-error', error);
}
function loading(text) {
  $('pdfLoading').hidden = !text;
  if (text) $('pdfLoadingText').textContent = text;
}
function controls() {
  const ready = Boolean(session?.pdf), busy = session?.saving || session?.printing;
  for (const id of ['pdfSave', 'pdfPrint']) $(id).disabled = !ready || busy;
  $('pdfClose').disabled = Boolean(busy);
  for (const id of ['pdfZoom', 'pdfZoomIn', 'pdfZoomOut', 'pdfPageNumber', 'pdfTogglePages']) $(id).disabled = !ready;
  $('pdfPrev').disabled = !ready || session.page <= 1;
  $('pdfNext').disabled = !ready || session.page >= session.pdf.numPages;
}
function finish() {
  const old = session; session = null;
  if (!old) return;
  old.abort.abort(); old.observer?.disconnect(); old.resize?.disconnect(); clearTimeout(old.resizeTimer);
  old.render?.cancel(); old.thumbTask?.cancel(); old.printDocument?.cleanup();
  old.loading?.destroy().catch(() => {});
  for (const canvas of dialog.querySelectorAll('canvas')) canvas.width = canvas.height = 0;
  $('pdfStage').replaceChildren(); $('pdfPages').replaceChildren();
  old.bytes = null; old.pdf = null;
  if (old.focus?.isConnected) old.focus.focus();
}
function close() { if (!session?.saving && !session?.printing) dialog.close(); }
function ensure() {
  if (dialog) return;
  dialog = createViewer();
  $('pdfClose').onclick = close;
  dialog.addEventListener('close', finish);
  dialog.addEventListener('cancel', event => { if (session?.saving || session?.printing) event.preventDefault(); });
  $('pdfPrev').onclick = () => go(session.page - 1);
  $('pdfNext').onclick = () => go(session.page + 1);
  $('pdfPageNumber').onchange = event => go(event.target.value);
  $('pdfZoom').onchange = () => { session.mode = $('pdfZoom').value; renderPage(session); };
  $('pdfZoomIn').onclick = () => zoom(.25);
  $('pdfZoomOut').onclick = () => zoom(-.25);
  $('pdfSave').onclick = save;
  $('pdfPrint').onclick = print;
  $('pdfTogglePages').onclick = () => {
    $('pdfPages').hidden = !$('pdfPages').hidden;
    $('pdfTogglePages').setAttribute('aria-expanded', String(!$('pdfPages').hidden));
  };
  dialog.addEventListener('keydown', event => {
    if ((event.ctrlKey || event.metaKey) && ['s','p'].includes(event.key.toLowerCase())) {
      event.preventDefault(); if (event.key.toLowerCase() === 's') save(); else print(); return;
    }
    if (!session?.pdf || event.target.matches('input,select') || event.ctrlKey || event.metaKey || event.altKey) return;
    if (['ArrowLeft','ArrowRight','PageUp','PageDown','Home','End'].includes(event.key)) {
      event.preventDefault();
      go(event.key === 'Home' ? 1 : event.key === 'End' ? session.pdf.numPages : session.page + (['ArrowLeft','PageUp'].includes(event.key) ? -1 : 1));
    }
  });
  window.addEventListener('pagehide', finish);
}
function zoom(delta) {
  if (!session?.pdf) return;
  session.mode = String(Math.max(.25, Math.min(3, Math.round((session.scale + delta) * 100) / 100)));
  let option = [...$('pdfZoom').options].find(o => o.value === session.mode);
  if (!option) { option = new Option(Math.round(Number(session.mode)*100)+' %', session.mode); $('pdfZoom').append(option); }
  $('pdfZoom').value = session.mode; renderPage(session);
}
function go(value) {
  if (!session?.pdf) return;
  session.page = clampPage(value, session.pdf.numPages);
  $('pdfPageNumber').value = session.page; controls();
  for (const button of $('pdfPages').children) button.setAttribute('aria-current', String(Number(button.dataset.page) === session.page));
  $('pdfPages').querySelector('[aria-current="true"]')?.scrollIntoView({block:'nearest'});
  $('pdfViewport').scrollTo(0,0); renderPage(session);
}
async function renderPage(s) {
  if (session !== s || !s.pdf) return;
  const version = ++s.paint;
  dialog.dataset.rendered = 'false';
  s.render?.cancel();
  loading('Mostrando página '+s.page+'…');
  try {
    const page = await s.pdf.getPage(s.page);
    if (session !== s || version !== s.paint) return;
    const base = page.getViewport({scale:1}), viewport = $('pdfViewport');
    s.scale = pageScale(s.mode, base, {width:viewport.clientWidth,height:viewport.clientHeight});
    const size = page.getViewport({scale:s.scale}), density = renderDensity(size, window.devicePixelRatio);
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(size.width*density); canvas.height = Math.ceil(size.height*density);
    canvas.style.width = size.width+'px'; canvas.style.height = size.height+'px';
    canvas.setAttribute('role','img'); canvas.setAttribute('aria-label',`Página ${s.page} de ${s.pdf.numPages} del reporte PDF`);
    const task = page.render({canvas,viewport:size,transform:density === 1 ? null : [density,0,0,density,0,0],background:'#ffffff'});
    s.render = task; await task.promise;
    if (session !== s || version !== s.paint) {canvas.width = canvas.height = 0; return;}
    const previous = $('pdfStage').querySelector('canvas'); if (previous) previous.width = previous.height = 0;
    $('pdfStage').replaceChildren(canvas); s.render = null; loading('');
    dialog.dataset.page = s.page; dialog.dataset.rendered = 'true';
    status(`Página ${s.page} de ${s.pdf.numPages} · Zoom ${Math.round(s.scale*100)} %`);
  } catch (error) {
    if (session !== s || version !== s.paint || error.name === 'RenderingCancelledException') return;
    loading(''); status('No se pudo mostrar esta página. '+(error.message || error), true);
  }
}
function thumbnails(s) {
  const queue = [];
  let active = false;
  const drain = async () => {
    if (active) return; active = true;
    try {
      while (queue.length && session === s) {
        const button = queue.shift();
        try {
          const page = await s.pdf.getPage(Number(button.dataset.page));
          if (session !== s) return;
          const viewport = page.getViewport({scale:112 / page.getViewport({scale:1}).width});
          const canvas = document.createElement('canvas'); canvas.setAttribute('aria-hidden','true');
          canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
          s.thumbTask = page.render({canvas,viewport,background:'#ffffff'}); await s.thumbTask.promise;
          if (session !== s) { canvas.width = canvas.height = 0; return; }
          button.prepend(canvas); s.thumbTask = null;
        } catch (error) { if (session === s && error.name !== 'RenderingCancelledException') button.classList.add('pdf-thumbnail-failed'); }
      }
    } finally { active = false; }
  };
  s.observer = new IntersectionObserver(entries => {
    for (const entry of entries) if (entry.isIntersecting) {queue.push(entry.target); s.observer.unobserve(entry.target);}
    drain();
  }, {root:$('pdfPages'),rootMargin:'100px'});
  for (let number = 1; number <= s.pdf.numPages; number++) {
    const button = document.createElement('button'), label = document.createElement('span');
    button.type = 'button'; button.dataset.page = number; button.setAttribute('aria-label','Ir a la página '+number);
    button.setAttribute('aria-current',String(number === 1)); label.textContent = 'Página '+number;
    button.append(label); button.onclick = () => go(number); $('pdfPages').append(button); s.observer.observe(button);
  }
}
async function save() {
  const s = session; if (!s?.pdf || s.saving || s.printing) return;
  s.saving = true; controls(); status('Elige dónde guardar tu reporte…');
  try {
    const path = await HistoryService.savePdf(s.id, s.bytes);
    if (session !== s) return;
    status(path ? 'PDF guardado en '+path : 'Guardado cancelado. Puedes seguir revisando el PDF.');
    if (path) window.dispatchEvent(new CustomEvent('doliop:report-file-saved',{detail:{id:s.id,path}}));
  } catch (error) { if (session === s) status(String(error.message || error),true); }
  finally { if (session === s) {s.saving = false; controls();} }
}
async function print() {
  const s = session; if (!s?.pdf || s.saving || s.printing) return;
  s.printing = true; controls();
  try {
    s.printDocument?.cleanup();
    const {preparePdfPrint} = await import('./pdf-print.js');
    s.printDocument = await preparePdfPrint(s.pdf,(page,total) => status(`Preparando impresión · página ${page} de ${total}…`),s.abort.signal);
    if (session !== s) {s.printDocument.cleanup(); return;}
    status('Documento preparado. Elige tu impresora y las páginas en el diálogo del sistema.');
    s.printDocument.print();
  } catch (error) { if (session === s) status('No se pudo imprimir: '+(error.message || error),true); }
  finally { if (session === s) {s.printing = false; controls();} }
}
export async function openReportPdf({id, title, subtitle = '', load}) {
  ensure();
  if (session?.saving || session?.printing) return;
  finish();
  const s = {id,bytes:null,pdf:null,page:1,mode:'page',scale:1,paint:0,abort:new AbortController(),focus:document.activeElement};
  session = s;
  $('pdfViewerTitle').textContent = title; $('pdfViewerSubtitle').textContent = subtitle;
  $('pdfPageCount').textContent = 'de —'; $('pdfPageNumber').value = 1; $('pdfZoom').value = 'page';
  dialog.dataset.rendered = 'false'; controls(); loading('Preparando tu reporte…'); status('Recuperando los datos del historial…');
  if (!dialog.open) dialog.showModal();
  try {
    const value = await load(); if (session !== s) return;
    s.bytes = pdfBytes(value);
    s.loading = getDocument({data:s.bytes.slice(),standardFontDataUrl:new URL('/pdf-runtime/standard_fonts/',location.href).href,
      cMapUrl:new URL('/pdf-runtime/cmaps/',location.href).href,wasmUrl:new URL('/pdf-runtime/wasm/',location.href).href,
      iccUrl:new URL('/pdf-runtime/iccs/',location.href).href,isEvalSupported:false,enableXfa:false});
    s.pdf = await s.loading.promise; if (session !== s) return;
    $('pdfPageCount').textContent = 'de '+s.pdf.numPages; $('pdfPageNumber').max = s.pdf.numPages;
    controls(); thumbnails(s); await renderPage(s);
    s.resize = new ResizeObserver(() => {if (session === s && ['page','width'].includes(s.mode)) {clearTimeout(s.resizeTimer); s.resizeTimer = setTimeout(() => renderPage(s),100);}});
    s.resize.observe($('pdfViewport'));
  } catch (error) { if (session === s) {loading(''); status('No se pudo abrir el PDF: '+(error.message || error),true);} }
}
