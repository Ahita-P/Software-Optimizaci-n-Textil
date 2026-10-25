/* One physical pattern per file: apply CAD transforms, respect its page, retain internal cuts. */
(function(root){
 'use strict';
 const ns='http://www.w3.org/2000/svg',version=1,EPS=.15;
 const el=(tag,attrs={})=>{const n=document.createElementNS(ns,tag);for(const[k,v]of Object.entries(attrs))n.setAttribute(k,String(v));return n;};
 const same=value=>String(value||'').trim().replace(/[\s,]+/g,' ');
 function sourceHasPath(text,path){const d=new DOMParser().parseFromString(text,'image/svg+xml');return [...d.querySelectorAll('path')].some(p=>same(p.getAttribute('d'))===same(path));}
 function normalize(text,options={}){
  const d=new DOMParser().parseFromString(text,'image/svg+xml'),source=d.documentElement,api=root.NestingTextil.PrearrangedSvg;
  if(d.querySelector('parsererror')||source.localName!=='svg')throw Error('El archivo no contiene un SVG válido.');
  if(source.querySelector('image,foreignObject,[clip-path],[mask]'))throw Error('Exporta el molde como contornos vectoriales sin imágenes ni máscaras.');
  const meta=api.inspect(text),w=meta.width||options.widthMm||meta.viewBox?.[2]*25.4/96,h=meta.height||options.heightMm||meta.viewBox?.[3]*25.4/96;
  if(!(w>0&&h>0))throw Error('El SVG necesita dimensiones físicas o medidas indicadas por el usuario.');
  const outer=el('svg',{width:w,height:h,viewBox:`0 0 ${w} ${h}`}),scene=el('svg',{width:w,height:h,viewBox:(meta.viewBox||[0,0,w*96/25.4,h*96/25.4]).join(' '),preserveAspectRatio:source.getAttribute('preserveAspectRatio')||'xMidYMid meet'});
  if(source.hasAttribute('transform'))scene.setAttribute('transform',source.getAttribute('transform'));
  outer.append(scene);const paths=[];
  function copy(n,parent,stack=[]){
   const tag=n.localName,style=n.getAttribute('style')||'';
   if(n.getAttribute('display')==='none'||n.getAttribute('visibility')==='hidden'||/(?:display\s*:\s*none|visibility\s*:\s*hidden)/.test(style))return;
   if(tag==='defs'||['metadata','style','title','desc','namedview','text'].includes(tag))return;
   if(tag==='use'){
    const ref=n.getAttribute('href')||n.getAttribute('xlink:href')||'';
    if(!ref.startsWith('#')||stack.includes(ref))throw Error('El molde tiene referencias externas o circulares.');
    const target=d.getElementById(ref.slice(1));if(!target)throw Error('Falta una geometría referenciada.');
    const g=el('g',{transform:(n.getAttribute('transform')||'')+` translate(${Number(n.getAttribute('x')||0)} ${Number(n.getAttribute('y')||0)})`});parent.append(g);copy(target,g,stack.concat(ref));return;
   }
   if(tag==='g'||tag==='svg'){
    const g=el(tag);for(const key of ['transform','x','y','width','height','viewBox','preserveAspectRatio'])if(n.hasAttribute(key))g.setAttribute(key,n.getAttribute(key));
    parent.append(g);for(const c of n.children)copy(c,g,stack);return;
   }
   const path=api.shapePath(n);if(!path)return;
   const p=el('path',{d:path});if(n.hasAttribute('transform'))p.setAttribute('transform',n.getAttribute('transform'));
   p.__annotation=n.hasAttribute('aria-label')&&(/stroke\s*:\s*none/.test(style)||n.getAttribute('stroke')==='none');
   parent.append(p);paths.push(p);
  }
  for(const child of source.children)copy(child,scene);
  outer.style.cssText=`position:fixed;left:-100000px;top:0;visibility:hidden;width:${w}px;height:${h}px`;document.body.append(outer);
  const contours=[];let omitted=0;
  try{
   const inverse=outer.getScreenCTM().inverse();
   for(const p of paths){
    const m=inverse.multiply(p.getScreenCTM()),probe=el('svg'),shape=p.cloneNode();shape.setAttribute('transform',`matrix(${m.a} ${m.b} ${m.c} ${m.d} ${m.e} ${m.f})`);probe.append(shape);outer.append(probe);
    for(const c of root.SvgParser.contours(probe,.1)){
     const n=c.element,length=n.getTotalLength(),start=n.getPointAtLength(0),end=n.getPointAtLength(length);
     if(!/[zZ]\s*$/.test(n.getAttribute('d'))&&Math.hypot(start.x-end.x,start.y-end.y)>.001){omitted++;continue;}
     const area=Math.abs(root.GeometryUtil.polygonArea(c.polygon));if(area<.01){omitted++;continue;}
     const b=n.getBBox();
     if(meta.physical&&(b.x< -EPS||b.y< -EPS||b.x+b.width>w+EPS||b.y+b.height>h+EPS)){omitted++;continue;}
     contours.push({...c,area,annotation:p.__annotation,box:{x:b.x,y:b.y,width:b.width,height:b.height}});
    }
    probe.remove();
   }
  }finally{outer.remove();}
  if(!contours.length)throw Error('No se encontró un contorno cerrado dentro de la página del SVG.');
  contours.sort((a,b)=>b.area-a.area);
  options.onContours?.(contours.map(c=>({path:c.element.getAttribute('d'),area:c.area,box:c.box})));
  // A page rectangle is auxiliary when another complete pattern lies inside it.
  if(contours.length>1&&Math.abs(contours[0].area-w*h)<.1)contours.shift();
  const main=contours[0],inside=contours.slice(1).filter(c=>c.polygon.every(p=>root.GeometryUtil.pointInPolygon(p,main.polygon)!==false));
  const separate=contours.slice(1).filter(c=>!inside.includes(c)&&c.area>main.area*.01);
  if(separate.length)throw Error('El SVG contiene varias piezas separadas. Importa un archivo por molde.');
  const b=main.box;if(!(b.width>0&&b.height>0))throw Error('El contorno no tiene dimensiones utilizables.');
  // Labeled CAD text inside a piece is annotation. An accessible label on the main outline is retained.
  const probe=el('svg'),p=el('path',{d:[main,...inside.filter(c=>!c.annotation)].map(c=>c.element.getAttribute('d')).join(' '),transform:`translate(${-b.x} ${-b.y})`});probe.append(p);root.SvgParser.applyTransform(probe);
  const path=p.getAttribute('d'),svg=el('svg',{xmlns:ns,width:b.width+'mm',height:b.height+'mm',viewBox:`0 0 ${b.width} ${b.height}`});
  svg.append(el('path',{d:path,'fill-rule':'evenodd',fill:'none',stroke:'#37434c','stroke-width':'.4'}));
  return {version,svgPath:path,svgViewBox:svg.getAttribute('viewBox'),svgShape:new XMLSerializer().serializeToString(svg),widthCm:b.width/10,heightCm:b.height/10,
   previewFlipY:false,warnings:omitted?[omitted+' trazos abiertos o fuera de la página omitidos.']:[]};
 }
 root.DoliopPatternSvg={version,normalize,sourceHasPath};
})(globalThis);
