// Render only for the system print dialog. Save as always preserves the original PDF bytes.
export async function preparePdfPrint(pdf, onProgress, signal) {
  const frame = document.createElement('iframe'), urls = [];
  frame.className = 'pdf-print-frame';
  frame.title = 'Impresión del reporte PDF';
  frame.setAttribute('aria-hidden', 'true');
  document.body.append(frame);
  const doc = frame.contentDocument;
  const style = doc.createElement('style');
  style.textContent = '@page{size:A4;margin:0}html,body{margin:0;padding:0;background:white}.pdf-print-page{width:210mm;height:297mm;break-after:page;page-break-after:always;overflow:hidden}.pdf-print-page:last-child{break-after:auto;page-break-after:auto}.pdf-print-page img{display:block;width:100%;height:100%;object-fit:contain}';
  doc.head.append(style);
  let task;
  const cleanup = () => { task?.cancel(); urls.forEach(url => URL.revokeObjectURL(url)); frame.remove(); };
  const abort = () => { task?.cancel(); };
  signal.addEventListener('abort', abort, {once:true});
  try {
    for (let number = 1; number <= pdf.numPages; number++) {
      signal.throwIfAborted();
      onProgress(number, pdf.numPages);
      const page = await pdf.getPage(number), viewport = page.getViewport({scale:200 / 72});
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
      task = page.render({canvas, viewport, background:'#ffffff'});
      await task.promise; task = null;
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
      canvas.width = canvas.height = 0;
      if (!blob) throw Error('No se pudo preparar una página para imprimir.');
      signal.throwIfAborted();
      const image = doc.createElement('img'), section = doc.createElement('section');
      section.className = 'pdf-print-page';
      image.alt = 'Página ' + number;
      image.src = URL.createObjectURL(blob); urls.push(image.src);
      section.append(image); doc.body.append(section); await image.decode();
      await new Promise(resolve => setTimeout(resolve, 0));
    }
    signal.throwIfAborted();
    frame.contentWindow.addEventListener('afterprint', cleanup, {once:true});
    return {frame, cleanup, print:() => {frame.contentWindow.focus(); frame.contentWindow.print();}};
  } catch (error) { cleanup(); throw error; }
  finally { signal.removeEventListener('abort', abort); }
}
