export const clampPage = (value, count) => Math.max(1, Math.min(count, Math.trunc(Number(value) || 1)));
export function pageScale(mode, page, available) {
  if (mode === 'width') return Math.max(.1, (available.width - 48) / page.width);
  if (mode === 'page') return Math.max(.1, Math.min((available.width - 48) / page.width, (available.height - 48) / page.height));
  return Math.max(.25, Math.min(3, Number(mode) || 1));
}
export function renderDensity(viewport, deviceRatio = 1) {
  return Math.min(Math.max(1, deviceRatio), 2, Math.sqrt(8_000_000 / (viewport.width * viewport.height)));
}
export function pdfBytes(value) {
  const bytes = value instanceof Uint8Array ? value : new Uint8Array(value);
  if (bytes.length > 100_000_000 || new TextDecoder().decode(bytes.subarray(0, 5)) !== '%PDF-') throw Error('El archivo no contiene un PDF válido.');
  return bytes;
}
