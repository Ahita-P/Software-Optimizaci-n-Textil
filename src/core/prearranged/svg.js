/* Read closed vector contours in physical mm without changing their relative positions. */
(function(root){
 'use strict';
 const nt=root.NestingTextil=root.NestingTextil||{},ns='http://www.w3.org/2000/svg',scale=10000;
 const el=(tag,attrs={})=>{const n=document.createElementNS(ns,tag);for(const[k,v]of Object.entries(attrs))n.setAttribute(k,String(v));return n;};
 function unit(value){const m=String(value||'').match(/^\s*([+\d.eE-]+)\s*(mm|cm|in|pt|pc|px)?\s*$/);return m?Number(m[1])*({mm:1,cm:10,in:25.4,pt:25.4/72,pc:25.4/6,px:25.4/96}[m[2]||'px']):null;}
 function documentOf(text){const d=new DOMParser().parseFromString(text,'image/svg+xml');if(d.querySelector('parsererror')||d.documentElement.localName!=='svg')throw Error('El archivo no contiene un SVG válido.');return d;}
 function inspect(text){
  const svg=documentOf(text).documentElement,vb=String(svg.getAttribute('viewBox')||'').trim().split(/[\s,]+/).map(Number);
  return {width:unit(svg.getAttribute('width')),height:unit(svg.getAttribute('height')),viewBox:vb.length===4&&vb.every(Number.isFinite)&&vb[2]>0&&vb[3]>0?vb:null,
   physical:/(mm|cm|in|pt|pc)\s*$/.test(svg.getAttribute('width')||'')&&/(mm|cm|in|pt|pc)\s*$/.test(svg.getAttribute('height')||'')};
 }
 function shapePath(n){
  const v=k=>{const s=n.getAttribute(k)||'0';return Number.isFinite(Number(s))?Number(s):unit(s)*96/25.4;},tag=n.localName;
  if(tag==='path')return n.getAttribute('d')||'';
  if(tag==='rect'){
   const x=v('x'),y=v('y'),w=v('width'),h=v('height'),rx=Math.min(w/2,v('rx')||v('ry')),ry=Math.min(h/2,v('ry')||v('rx'));
   if(!(w>0&&h>0))return '';
   if(!(rx>0&&ry>0))return `M${x} ${y}h${w}v${h}h${-w}z`;
   return `M${x+rx} ${y}H${x+w-rx}A${rx} ${ry} 0 0 1 ${x+w} ${y+ry}V${y+h-ry}A${rx} ${ry} 0 0 1 ${x+w-rx} ${y+h}H${x+rx}A${rx} ${ry} 0 0 1 ${x} ${y+h-ry}V${y+ry}A${rx} ${ry} 0 0 1 ${x+rx} ${y}Z`;
  }
  if(tag==='circle'||tag==='ellipse'){
   const x=v('cx'),y=v('cy'),rx=tag==='circle'?v('r'):v('rx'),ry=tag==='circle'?v('r'):v('ry');
   return rx>0&&ry>0?`M${x+rx} ${y}A${rx} ${ry} 0 0 1 ${x-rx} ${y}A${rx} ${ry} 0 0 1 ${x+rx} ${y}Z`:'';
  }
  if(tag==='polygon'||tag==='polyline'){
   const pts=(n.getAttribute('points')||'').trim().split(/[\s,]+/).map(Number);
   if(pts.length<6||pts.length%2||!pts.every(Number.isFinite))return '';
   return pts.map((p,i)=>(i%2?' ':i?'L':'M')+p).join('')+(tag==='polygon'?'Z':'');
  }
  return '';
 }
 function filledArea(contours,rule){
  const clip=root.ClipperLib,paths=contours.map(c=>c.polygon.map(p=>({X:Math.round(p.x*scale),Y:Math.round(p.y*scale)})));
  const area=paths.map(p=>Math.abs(clip.Clipper.Area(p))),parents=paths.map((p,i)=>paths.map((q,j)=>j!==i&&area[j]>area[i]&&clip.Clipper.PointInPolygon(p[0],q)===1?j:-1).filter(j=>j>=0).sort((a,b)=>area[a]-area[b])[0]);
  let exact=0,polygonContribution=0;
  contours.forEach((c,i)=>{
   let parent=parents[i],winding=0,depth=0;
   while(parent!==undefined){winding+=Math.sign(clip.Clipper.Area(paths[parent]));depth++;parent=parents[parent];}
   const before=rule==='evenodd'?depth%2!==0:winding!==0,after=rule==='evenodd'?!before:winding+Math.sign(clip.Clipper.Area(paths[i]))!==0;
   if(before!==after){exact+=(after?1:-1)*root.DoliopExactSvgArea.area(c.element.getAttribute('d'));polygonContribution+=(after?1:-1)*area[i]/scale**2;}
  });
  const engine=new clip.Clipper(),solid=[];engine.AddPaths(paths,clip.PolyType.ptSubject,true);
  const fill=rule==='evenodd'?clip.PolyFillType.pftEvenOdd:clip.PolyFillType.pftNonZero;
  engine.Execute(clip.ClipType.ctUnion,solid,fill,fill);
  const polygonArea=Math.abs(solid.reduce((a,p)=>a+clip.Clipper.Area(p),0))/scale**2;
  // Intersecting subpaths use their filled union/XOR, not the sum of their areas.
  return {exact:exact-(polygonContribution-polygonArea),solid,polygonArea};
 }
 function read(text,options={}){
  const d=documentOf(text),source=d.documentElement,meta=inspect(text),width=Number(options.width??meta.width),height=Number(options.height??meta.height);
  const appExport=source.getAttribute('data-margin-frame')==='1',auxLayers=new Set(['fabric','margins','frame','returned','cut','shared','space']);
  if(![width,height].every(v=>Number.isFinite(v)&&v>0))throw Error('Indica el ancho y el largo reales del lienzo en centímetros.');
  if(source.querySelector('image,foreignObject')||Array.from(source.querySelectorAll('[clip-path],[mask]')).some(n=>!appExport||!auxLayers.has(n.getAttribute('data-layer'))))throw Error('Exporta el plano como contornos vectoriales, sin imágenes, máscaras ni recortes.');
  const outer=el('svg',{width,height,viewBox:`0 0 ${width} ${height}`}),scene=el('svg',{width,height});
  if(meta.viewBox)scene.setAttribute('viewBox',meta.viewBox.join(' '));
  else scene.setAttribute('viewBox',`0 0 ${(meta.width||width)*96/25.4} ${(meta.height||height)*96/25.4}`);
  scene.setAttribute('preserveAspectRatio',source.getAttribute('preserveAspectRatio')||'xMidYMid meet');
  if(source.hasAttribute('transform'))scene.setAttribute('transform',source.getAttribute('transform'));
  outer.append(scene);const entries=[];let ignored=0,frameAnchor=null,frame=null,invalidCut=false;
  function copy(n,parent,rule='nonzero',stack=[],inheritedPriority=1,auxiliary=false){
   if(n.nodeType!==1)return;
   const tag=n.localName,style=n.getAttribute('style')||'';
   const layer=n.getAttribute('data-layer'),priority=n.getAttribute('data-priority')==='2'||layer==='rescue'?2:n.getAttribute('data-priority')==='1'||layer==='primary'?1:inheritedPriority;
   auxiliary=auxiliary||appExport&&auxLayers.has(layer);
   if(n.getAttribute('display')==='none'||n.getAttribute('visibility')==='hidden'||/(?:display\s*:\s*none|visibility\s*:\s*hidden|opacity\s*:\s*0(?:\s|;|$))/.test(style))return;
   rule=n.getAttribute('fill-rule')||style.match(/fill-rule\s*:\s*(evenodd|nonzero)/)?.[1]||rule;
   if(tag==='use'){
    const ref=n.getAttribute('href')||n.getAttribute('xlink:href')||'';
    if(!ref.startsWith('#')||stack.includes(ref))throw Error('El SVG contiene una referencia externa o circular.');
    const target=d.getElementById(ref.slice(1));if(!target)throw Error('No se encontró un contorno referenciado por el SVG.');
    const g=el('g',{transform:(n.getAttribute('transform')||'')+` translate(${Number(n.getAttribute('x')||0)} ${Number(n.getAttribute('y')||0)})`});parent.append(g);copy(target,g,rule,stack.concat(ref),priority,auxiliary);return;
   }
   if(tag==='g'||tag==='svg'){
    const g=el(tag);for(const key of ['transform','x','y','width','height','viewBox','preserveAspectRatio'])if(n.hasAttribute(key))g.setAttribute(key,n.getAttribute(key));
    if(appExport&&layer==='useful-area')frameAnchor=g;
    parent.append(g);for(const child of n.children)copy(child,g,rule,stack,priority,auxiliary);return;
   }
   const path=shapePath(n);if(!path){if(!['defs','metadata','title','desc','style','namedview'].includes(tag))ignored++;return;}
   const p=el('path',{d:path});if(n.hasAttribute('transform'))p.setAttribute('transform',n.getAttribute('transform'));
   const key=String(entries.length),moldId=n.getAttribute('data-molde')||n.getAttribute('data-piece-id'),label=moldId?'Molde '+moldId+' · '+(priority===2?'Rescate':'Principal'):n.getAttribute('inkscape:label')||n.getAttribute('id')||'Contorno '+(entries.length+1);
   parent.append(p);entries.push({p,key,label,rule,priority,moldId,moldAttribute:n.getAttribute('data-molde'),auxiliary,layer});
  }
  for(const child of source.children)copy(child,scene,source.getAttribute('fill-rule')||'nonzero');
  outer.style.cssText=`position:fixed;left:-100000px;top:0;visibility:hidden;width:${width}px;height:${height}px`;document.body.append(outer);
  const output=el('svg',{xmlns:ns,width:width+'mm',height:height+'mm',viewBox:`0 0 ${width} ${height}`}),items=[],solids=[];
  const excluded=new Set(options.excluded||[]);let exact=0,polygonSum=0,pieces=0;
  try{
   const inverse=outer.getScreenCTM().inverse();
   frame=nt.PrearrangedFrame.read(source,scene,frameAnchor,width,height,inverse);
   for(const entry of entries){
    if(entry.auxiliary){excluded.add(entry.key);items.push({key:entry.key,label:({fabric:'Fondo de tela',margins:'Márgenes',frame:'Marco',returned:'Franja devuelta al rollo'})[entry.layer]||'Elemento auxiliar',included:false,auxiliary:true,area:0});continue;}
    const matrix=inverse.multiply(entry.p.getScreenCTM()),container=el('svg'),path=entry.p.cloneNode();
    path.setAttribute('transform',`matrix(${matrix.a} ${matrix.b} ${matrix.c} ${matrix.d} ${matrix.e} ${matrix.f})`);container.append(path);
    const contours=root.SvgParser.contours(container,.1).filter(c=>{
     if(!c.polygon?.length)return false;
     const p=c.element,length=p.getTotalLength(),start=p.getPointAtLength(0),end=p.getPointAtLength(length);
     return /[zZ]\s*$/.test(p.getAttribute('d'))||Math.hypot(start.x-end.x,start.y-end.y)<.001;
    });
    if(!contours.length){ignored++;continue;}
    const data=filledArea(contours,entry.rule);if(!(data.exact>0)){ignored++;continue;}
    const vertices=contours.flatMap(c=>c.polygon),box={minX:Math.min(...vertices.map(p=>p.x)),minY:Math.min(...vertices.map(p=>p.y)),maxX:Math.max(...vertices.map(p=>p.x)),maxY:Math.max(...vertices.map(p=>p.y))};
    const pageFrame=Math.abs(box.minX)<.15&&Math.abs(box.minY)<.15&&Math.abs(box.maxX-width)<.15&&Math.abs(box.maxY-height)<.15&&Math.abs(data.exact-width*height)<.2;
    if(options.excluded===undefined&&pageFrame&&entries.length>1)excluded.add(entry.key);
    const included=!excluded.has(entry.key);items.push({key:entry.key,label:entry.label,area:data.exact,included,frame:pageFrame,priority:entry.priority,moldId:entry.moldId});if(!included)continue;
    if(box.minX<-.15||box.minY<-.15||box.maxX>width+.15||box.maxY>height+.15)throw Error(entry.label+' excede los límites del lienzo. Revisa la escala y el marco del SVG.');
    if(frame&&(box.minX<frame.x-.15||box.minY<frame.y-.15||box.maxX>frame.x+frame.width+.15||box.maxY>frame.y+frame.height+.15))throw Error(entry.label+' invade los márgenes del área útil del SVG.');
    if(frame&&box.maxY>frame.y+frame.cutHeight+.15){frame.cutHeight=frame.height;invalidCut=true;}
    exact+=data.exact;polygonSum+=data.polygonArea;solids.push(...data.solid);pieces++;
    const group=el('g'),normalized=el('path',{d:contours.map(c=>c.element.getAttribute('d')).join(' '),'fill-rule':entry.rule,'data-piece-id':entry.moldId||'svg-'+entry.key,'data-priority':entry.priority,'data-layer':entry.priority===2?'rescue':'primary',fill:entry.priority===2?'#b6dfc9':'#d9ddd8',stroke:entry.priority===2?'#21654a':'#404a43','stroke-width':'.3'});
    if(entry.moldAttribute)normalized.setAttribute('data-molde',entry.moldAttribute);
    group.append(normalized);output.append(group);
   }
  }finally{outer.remove();}
  if(!solids.length)throw Error('No se encontraron contornos cerrados de piezas. Revisa el SVG y los contornos incluidos.');
  const clip=root.ClipperLib,engine=new clip.Clipper(),union=[];engine.AddPaths(solids,clip.PolyType.ptSubject,true);engine.Execute(clip.ClipType.ctUnion,union,clip.PolyFillType.pftNonZero,clip.PolyFillType.pftNonZero);
  const unionArea=Math.abs(union.reduce((n,p)=>n+clip.Clipper.Area(p),0))/scale**2,overlap=Math.max(0,polygonSum-unionArea),area=Math.min(width*height,Math.max(0,exact-overlap));
  const warnings=[];if(!meta.physical)warnings.push('Escala confirmada mediante las dimensiones indicadas para este lienzo.');
  if(ignored)warnings.push(ignored+' elementos auxiliares o abiertos omitidos.');
  if(overlap>.1)warnings.push('Hay contornos superpuestos; el área compartida se contabiliza una sola vez.');
  if(invalidCut)warnings.push('La línea de corte del archivo cruza piezas. Se evalúa el largo útil completo, sin atribuir una franja devuelta.');
  nt.PrearrangedFrame.stamp(output,frame);
  const priorities=[1,2].map(priority=>({priority,count:items.filter(i=>i.included&&i.priority===priority).length,area:items.filter(i=>i.included&&i.priority===priority).reduce((n,i)=>n+i.area,0)}));
  return {width,height,area,pieces,overlap,items,frame,priorities,excluded:[...excluded],warnings,svg:new XMLSerializer().serializeToString(output)};
 }
 nt.PrearrangedSvg={inspect,read,unit,shapePath};
})(typeof globalThis==='undefined'?this:globalThis);
