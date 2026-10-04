import DOMPurify from 'dompurify';
export function parseSvg(source) {
  if (!source) throw new Error('Este registro no conserva un SVG.');
  const clean = DOMPurify.sanitize(source,{USE_PROFILES:{svg:true,svgFilters:true},FORBID_TAGS:['foreignObject','image','a','use','style','animate','set'],FORBID_ATTR:['href','xlink:href']});
  const doc=new DOMParser().parseFromString(clean,'image/svg+xml');
  if(doc.querySelector('parsererror') || doc.documentElement.localName!=='svg') throw new Error('El SVG guardado no se puede leer.');
  const svg=doc.documentElement;
  // No external resources are needed for the engine's vector paths.
  for(const el of [svg,...svg.querySelectorAll('*')]) for(const a of [...el.attributes]) {
    if(/url\(\s*['"]?(?!#)/i.test(a.value)) el.removeAttribute(a.name);
  }
  svg.setAttribute('preserveAspectRatio','xMidYMid meet');
  // Stronger outlines belong to the report preview only; the exported cutting SVG is untouched.
  const view=svg.getAttribute('viewBox')?.split(/[ ,]+/).map(Number);
  const stroke=view?.[2]>0?Math.max(view[2]/650,.3):1;
  for(const piece of svg.querySelectorAll('[data-molde], [data-piece-id]')){
    if(['path','polygon','rect'].includes(piece.localName)){
      const rescue=piece.getAttribute('data-layer')==='rescue'||piece.getAttribute('data-priority')==='2';
      piece.setAttribute('data-priority',rescue?'2':'1');
      piece.setAttribute('fill',piece.classList.contains('hole')?'#ffffff':rescue?'#b6dfc9':'#d9dde0');
      piece.setAttribute('stroke',rescue?'#21654a':'#37434c');piece.setAttribute('stroke-width',String(stroke));
      if(rescue)piece.setAttribute('stroke-dasharray',`${stroke*5} ${stroke*3}`);else piece.removeAttribute('stroke-dasharray');
    }
  }
  return svg;
}
