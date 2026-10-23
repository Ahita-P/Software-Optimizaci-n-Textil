// Independent audit: integrate the browser's SVG curves, never use the engine's saved area.
(function(root){
  const ns='http://www.w3.org/2000/svg';
  function integrate(shape,step){
    if(shape.localName==='path')return root.DoliopExactSvgArea.area(shape.getAttribute('d'));
    if(shape.localName==='rect')return shape.width.baseVal.value*shape.height.baseVal.value;
    if(shape.localName==='circle')return Math.PI*shape.r.baseVal.value**2;
    if(shape.localName==='ellipse')return Math.PI*shape.rx.baseVal.value*shape.ry.baseVal.value;
    const length=shape.getTotalLength(),n=Math.min(4096,Math.max(64,Math.ceil(length/step)));
    let previous=shape.getPointAtLength(0),first=previous,twice=0;
    for(let i=1;i<=n;i++){
      const p=shape.getPointAtLength(length*i/n);twice+=previous.x*p.y-p.x*previous.y;previous=p;
    }
    return Math.abs((twice+previous.x*first.y-first.x*previous.y)/2);
  }
  function measure(text,step=.5){
    const svg=new DOMParser().parseFromString(text,'image/svg+xml').documentElement;
    if(svg.localName!=='svg')throw Error('SVG inválido');
    svg.style.cssText='position:fixed;left:-50000px;top:0;visibility:hidden';document.body.append(svg);
    const totals={primary:0,rescue:0,unknown:0,holes:0,shapes:0,compound:0,perimeter_mm:0,counts:{},bounds:{minX:Infinity,minY:Infinity,maxX:-Infinity,maxY:-Infinity}};
    try{
      const inverse=svg.getCTM().inverse();
      for(const shape of svg.querySelectorAll('path,polygon,rect,circle,ellipse')){
        if(!shape.closest('g')||shape.style.display==='none'||shape.closest('defs,mask,clipPath'))continue;
        const id=shape.getAttribute('data-molde')||shape.getAttribute('data-piece-id');
        if(!id)continue;
        const matrix=inverse.multiply(shape.getCTM()),det=Math.abs(matrix.a*matrix.d-matrix.b*matrix.c);
        const hole=shape.classList.contains('hole');
        if(shape.localName==='path'&&(shape.getAttribute('d').match(/[Mm]/g)||[]).length!==1){totals.compound++;continue;}
        const physicalScale=Math.max(Math.hypot(matrix.a,matrix.b),Math.hypot(matrix.c,matrix.d));
        const area=integrate(shape,step/physicalScale)*det/1e6;
        const priority=shape.getAttribute('data-priority');
        const key=priority==='2'||shape.dataset.layer==='rescue'?'rescue':priority==='1'||shape.dataset.layer==='primary'?'primary':'unknown';
        totals[key]+=hole?-area:area;
        if(hole){totals.holes++;continue;}
        totals.perimeter_mm+=shape.getTotalLength()*physicalScale;
        totals.shapes++;totals.counts[id]=(totals.counts[id]||0)+1;
        const b=shape.getBBox();
        for(const [x,y] of [[b.x,b.y],[b.x+b.width,b.y],[b.x,b.y+b.height],[b.x+b.width,b.y+b.height]]){
          const p=new DOMPoint(x,y).matrixTransform(matrix);
          totals.bounds.minX=Math.min(totals.bounds.minX,p.x);totals.bounds.maxX=Math.max(totals.bounds.maxX,p.x);
          totals.bounds.minY=Math.min(totals.bounds.minY,p.y);totals.bounds.maxY=Math.max(totals.bounds.maxY,p.y);
        }
      }
      return totals;
    }finally{svg.remove();}
  }
  async function raster(text,width,height,cut,priority){
    const svg=new DOMParser().parseFromString(text,'image/svg+xml').documentElement;
    // The persisted frame adds margins outside the useful-area group.
    const frame=svg.querySelector('[data-layer="useful-area"]');
    const outer=document.createElementNS(ns,'svg');outer.setAttribute('xmlns',ns);outer.setAttribute('viewBox',`0 0 ${width} ${cut}`);
    if(frame){const copy=frame.cloneNode(true);copy.removeAttribute('transform');outer.append(copy);}
    else for(const group of svg.children)if(group.localName==='g')outer.append(group.cloneNode(true));
    outer.querySelectorAll('rect[data-layer],line,defs,title').forEach(n=>n.remove());
    for(const shape of outer.querySelectorAll('path,polygon,rect,circle,ellipse')){
      const id=shape.getAttribute('data-molde')||shape.getAttribute('data-piece-id');
      if(!id||shape.style.display==='none'||(priority&&shape.getAttribute('data-priority')!==String(priority))){shape.remove();continue;}
      shape.style.cssText='';shape.setAttribute('stroke','none');shape.setAttribute('fill',shape.classList.contains('hole')?'#000':'#fff');
    }
    const scale=2,canvas=document.createElement('canvas');canvas.width=Math.ceil(width*scale);canvas.height=Math.ceil(cut*scale);
    outer.setAttribute('width',canvas.width);outer.setAttribute('height',canvas.height);
    const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(outer)],{type:'image/svg+xml'}));
    try{
      const image=new Image();image.src=url;await image.decode();
      const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.fillStyle='#000';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0);
      const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;let coverage=0;
      for(let i=0;i<pixels.length;i+=4)coverage+=pixels[i]/255;
      return coverage/(canvas.width*canvas.height)*width*cut/1e6;
    }finally{URL.revokeObjectURL(url);canvas.width=canvas.height=1;}
  }
  root.DoliopNumericalAudit={measure,raster};
})(window);
