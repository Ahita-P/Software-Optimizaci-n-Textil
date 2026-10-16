// Schematic rule illustration. These shapes are not cut geometry or report data.
const labels = {auto:'Automático',top:'Superior',left:'Izquierda',right:'Derecha',bottom:'Inferior'};
const edges = {top:'M18 22H198',left:'M18 22V188',right:'M198 22V188',bottom:'M18 188H198'};
const arrows = {top:'M108 8v8m-4-4 4 4 4-4',left:'M4 105h8m-4-4 4 4-4 4',right:'M212 105h-8m4-4-4 4 4 4',bottom:'M108 202v-8m-4 4 4-4 4 4'};
const garment = 'M9 0 0 10 6 19 9 17 7 44H31L29 17 32 19 38 10 29 0 24 4H14Z';

export function orientationPreview(edge, isRoll) {
  edge = Object.hasOwn(labels, edge) ? edge : 'auto';
  const unavailable = edge === 'bottom' && isRoll;
  const roll = isRoll && !unavailable;
  const startX = edge === 'left' ? 26 : edge === 'right' ? 64 : 45;
  const startY = edge === 'bottom' ? 84 : !roll && ['left','right','auto'].includes(edge) ? 53 : 31;
  const pieces = Array.from({length:6}, (_,i) => {
    const x = startX + i % 3 * 43, y = startY + Math.floor(i / 3) * 52;
    return `<path class="orientation-piece" d="${garment}" transform="translate(${x} ${y})"/>`;
  }).join('');
  const border = edge === 'auto' ? '' : `<path class="orientation-edge" d="${edges[edge]}"/><path class="orientation-arrow" d="${arrows[edge]}"/>`;
  const title = unavailable ? 'Inferior requiere un lienzo fijo' : `Concentrar el acomodo: ${labels[edge]}`;
  const description = unavailable ? 'El borde inferior solo está disponible en lienzos fijos.' : edge === 'auto'
    ? 'El motor conserva su criterio de búsqueda sin imponer un borde preferido. La distribución es ilustrativa.' : roll
    ? 'Las piezas principales se concentran hacia el borde elegido, priorizando un corte corto. Solo una franja horizontal completamente libre puede permanecer en el rollo, según el umbral configurado.'
    : 'Las piezas principales se concentran hacia el borde elegido. El lienzo fijo se utiliza completo y no genera devolución al rollo.';
  return `<div class="orientation-preview-heading"><span>Vista orientativa</span><span>${unavailable?'Requiere lienzo fijo':roll?'Rollo de tela':'Lienzo fijo'}</span></div>
    <svg viewBox="0 0 440 210" role="img" aria-labelledby="orientationPreviewTitle orientationPreviewDescription">
      <title id="orientationPreviewTitle">${title}</title><desc id="orientationPreviewDescription">${description}</desc>
      <defs><pattern id="orientationReturnPattern" width="7" height="7" patternUnits="userSpaceOnUse"><path d="M-1 1 1-1M0 7 7 0M6 8 8 6"/></pattern></defs>
      <rect class="orientation-fabric" x="18" y="22" width="180" height="166" rx="3"/>
      ${roll?'<rect class="orientation-return" x="19" y="135" width="178" height="52" fill="url(#orientationReturnPattern)"/>':''}
      ${pieces}${border}
      ${roll?'<path class="orientation-cut" d="M18 134H198"/>':''}
      <path class="orientation-leader" d="M202 65h23"/>
      <text class="orientation-label" x="235" y="62">Piezas principales</text>
      <text class="orientation-hint" x="235" y="79">Giros e hilo se respetan</text>
      ${roll?'<path class="orientation-cut" d="M202 134h23"/><text class="orientation-label" x="235" y="130">Línea de corte</text><text class="orientation-hint" x="235" y="147">Cruza todo el ancho</text><path class="orientation-leader" d="M202 172h23"/><text class="orientation-label" x="235" y="174">Franja sin cortar</text>':'<path class="orientation-leader" d="M202 157h23"/><text class="orientation-label" x="235" y="153">Se usa el lienzo completo</text><text class="orientation-hint" x="235" y="170">Sin devolución al rollo</text>'}
    </svg>
    <figcaption>${edge==='auto'?'Sin preferencia de borde':`Borde ${labels[edge].toLowerCase()}`}<span>${roll?'Franja sujeta al umbral de devolución':'Se conservan los giros permitidos'}</span></figcaption>`;
}

export function updateOrientationPreview(edge, isRoll) {
  const figure = document.getElementById('orientationPreview');
  if (!figure || figure.dataset.state === `${edge}:${isRoll}`) return;
  figure.innerHTML = orientationPreview(edge, isRoll);
  figure.dataset.state = `${edge}:${isRoll}`;
}
