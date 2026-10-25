/* Validated physical frame from DoliOp exports. Arbitrary SVGs use their full viewport. */
(function(root){
 'use strict';
 const nt=root.NestingTextil=root.NestingTextil||{};
 function read(source,scene,anchor,width,height,inverse){
  if(source.getAttribute('data-margin-frame')!=='1')return null;
  const w=Number(source.getAttribute('data-usable-width-mm')),h=Number(source.getAttribute('data-usable-height-mm'));
  if(!(w>0&&h>0))return null;
  const matrix=inverse.multiply((anchor||scene).getScreenCTM());
  if(Math.abs(matrix.b)>1e-8||Math.abs(matrix.c)>1e-8||matrix.a<=0||matrix.d<=0)return null;
  const ox=anchor?0:Number(source.getAttribute('data-usable-origin-x-mm')),oy=anchor?0:Number(source.getAttribute('data-usable-origin-y-mm'));
  if(!Number.isFinite(ox)||!Number.isFinite(oy))return null;
  const x=ox*matrix.a+matrix.e,y=oy*matrix.d+matrix.f,uw=w*matrix.a,uh=h*matrix.d,bottom=height-y-uh;
  // The current margin model has symmetric left and right borders.
  if(x<-.01||y<-.01||bottom<-.01||Math.abs(width-uw-2*x)>.01)return null;
  const grossCut=Number(source.getAttribute('data-gross-cut-mm'))*matrix.d+inverse.multiply(scene.getScreenCTM()).f;
  const cut=grossCut-y-bottom;
  return {x:Math.max(0,x),y:Math.max(0,y),width:uw,height:uh,bottom:Math.max(0,bottom),cutHeight:cut>0&&cut<=uh+.01?Math.min(uh,cut):uh};
 }
 function stamp(svg,frame){
  if(!frame)return;
  for(const[k,v]of Object.entries({'data-margin-frame':1,'data-usable-width-mm':frame.width,'data-usable-height-mm':frame.height,
   'data-usable-origin-x-mm':frame.x,'data-usable-origin-y-mm':frame.y,'data-gross-cut-mm':frame.y+frame.cutHeight+frame.bottom}))svg.setAttribute(k,v);
 }
 function usefulSvg(geometry){
  const svg=new DOMParser().parseFromString(geometry.svg,'image/svg+xml').documentElement,f=geometry.frame;
  if(!f)return svg;
  const g=document.createElementNS(svg.namespaceURI,'g');g.setAttribute('transform',`translate(${-f.x} ${-f.y})`);
  while(svg.firstChild)g.append(svg.firstChild);svg.append(g);
  for(const a of Array.from(svg.attributes))if(a.name.startsWith('data-'))svg.removeAttribute(a.name);
  svg.setAttribute('width',f.width+'mm');svg.setAttribute('height',f.height+'mm');svg.setAttribute('viewBox',`0 0 ${f.width} ${f.height}`);return svg;
 }
 function dimensions(geometry,layers=1,config={}){const f=geometry.frame;return {width:f?.width||geometry.width,height:f?.height||geometry.height,cutHeight:f&&(layers===1||config.franja_solo_una_capa!==true)?f.cutHeight:f?.height||geometry.height};}
 nt.PrearrangedFrame={read,stamp,usefulSvg,dimensions};
})(globalThis);
