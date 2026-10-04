(function(root){
  'use strict';
  function rotations(allowed, canvas, stored) {
    if(stored?.length)allowed=allowed.filter(function(angle){return stored.includes(angle);});
    if(!allowed.length)throw new Error('Los giros elegidos no coinciden con los permisos guardados del molde.');
    if (!canvas || !canvas.respetarHilo || canvas.hilo === 'libre') return allowed.slice();
    var grain = canvas.hilo === 'ancho' ? [90,270] : [0,180];
    var result = allowed.filter(function(angle){return grain.indexOf(angle)!==-1;});
    if(!result.length) throw new Error('Los giros elegidos no respetan el sentido del hilo. Ajusta las reglas o el hilo de la tela.');
    return result;
  }
  function product(product) {
    if(!product || !product.moldes || !product.moldes.length) throw new Error('La talla seleccionada no tiene moldes.');
    var warnings=[];
    product.moldes.forEach(function(m){
      if(!Number.isSafeInteger(m.qty_per_unit) || m.qty_per_unit<1) throw new Error('Revisa la cantidad por prenda de '+m.nombre+'.');
      if(!m.svgPath) throw new Error('El molde '+m.nombre+' no tiene un contorno de corte.');
      var path=m.svgPath;
      // Preserve an imported CAD transform when it belongs to this stored path.
      if (m.svgShape && /transform=/.test(m.svgShape) && root.SvgParser) {
        var parsed=new DOMParser().parseFromString(m.svgShape,'image/svg+xml').documentElement;
        var paths=parsed.querySelectorAll('path');
        if(paths.length===1 && paths[0].getAttribute('d')===m.svgPath) {
          root.SvgParser.applyTransform(parsed);
          path=parsed.querySelector('path').getAttribute('d');
        }
      }
      var ns='http://www.w3.org/2000/svg', svg=document.createElementNS(ns,'svg'), p=document.createElementNS(ns,'path');
      p.setAttribute('d',path);svg.append(p);svg.style.cssText='position:fixed;left:-100000px;visibility:hidden';document.body.append(svg);
      try {
        var box=p.getBBox(), w=Number(m.ancho_mm), h=Number(m.alto_mm);
        if(![box.width,box.height,w,h].every(n=>Number.isFinite(n)&&n>0)) throw new Error('Introduce ancho y alto positivos para '+m.nombre+' y comprueba que tenga un contorno.');
        var sx=w/box.width,sy=h/box.height;
        if(Math.abs(box.width-w)>.2 || Math.abs(box.height-h)>.2) {
          var fmt=n=>(n/10).toLocaleString('es-PE',{maximumFractionDigits:2});
          warnings.push(m.nombre+': contorno ajustado de '+fmt(box.width)+' × '+fmt(box.height)+' cm a tus medidas '+fmt(w)+' × '+fmt(h)+' cm.'+
            (Math.abs(sx/sy-1)>.002?' El ancho y el alto cambian en distinta proporción.':' Se conserva la proporción.'));
        }
        // Saved user dimensions are authoritative. Transform the actual geometry
        // so calculations, placed contours and exported millimeters agree.
        if(Math.abs(sx-1)>1e-7 || Math.abs(sy-1)>1e-7) {
          p.setAttribute('transform','scale('+sx+' '+sy+')');root.SvgParser.applyTransform(svg);
        }
        m.svgPath=p.getAttribute('d');
        m.ancho_mm=w;m.alto_mm=h;m.ancho_cm=m.width_cm=w/10;m.alto_cm=m.height_cm=h/10;
      } finally {svg.remove();}
    });
    return warnings;
  }
  function sourceGeometry(m, text) {
    var doc=new DOMParser().parseFromString(text,'image/svg+xml'), original=doc.documentElement;
    if(doc.querySelector('parsererror'))throw new Error('SVG de origen inválido.');
    var same=d=>String(d||'').trim().replace(/[\s,]+/g,' ');
    var selected=Array.from(original.querySelectorAll('path')).find(p=>same(p.getAttribute('d'))===same(m.svgPath));
    // Never replace edited geometry with a different shape from the source file.
    if(!selected)throw new Error('El contorno guardado difiere del archivo de origen.');
    var unit=raw=>{var match=String(raw||'').match(/^\s*([\d.]+)\s*(mm|cm|in|pt|px)\s*$/i);return match?Number(match[1])*({mm:1,cm:10,in:25.4,pt:25.4/72,px:25.4/96})[match[2].toLowerCase()]:0;};
    var vb=String(original.getAttribute('viewBox')||'').trim().split(/[\s,]+/).map(Number);
    var width=unit(original.getAttribute('width')),height=unit(original.getAttribute('height'));
    if(!(width>0&&height>0&&vb.length===4&&vb[2]>0&&vb[3]>0))throw new Error('El archivo de origen necesita unidades físicas explícitas.');
    var sx=width/vb[2],sy=height/vb[3],aspect=original.getAttribute('preserveAspectRatio')||'';
    if(!/\bnone\b/.test(aspect))sx=sy=/\bslice\b/.test(aspect)?Math.max(sx,sy):Math.min(sx,sy);
    var transforms=[],current=selected;
    while(current&&current.nodeType===1){if(current.hasAttribute('transform'))transforms.unshift(current.getAttribute('transform'));if(current===original)break;current=current.parentElement;}
    var svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),p=selected.cloneNode(false);
    p.setAttribute('transform','scale('+sx+' '+sy+') '+transforms.join(' '));svg.append(p);
    root.SvgParser.applyTransform(svg);
    svg.style.cssText='position:fixed;left:-100000px;visibility:hidden';document.body.append(svg);
    try {
      var box=p.getBBox();
      return {path:p.getAttribute('d'),width:box.width,height:box.height,pageWidth:width,pageHeight:height};
    }finally{svg.remove();}
  }
  async function prepare(def, loadSource) {
    var prepared=[],warnings=[];
    for(var m of def.moldes||[]) {
      var copy=Object.assign({},m);
      var notes=product({moldes:[copy]});
      var source=m.rutaSvg||m.archivo_origen||m.file;
      if(loadSource&&source&&(notes.length || /transform\s*=/.test(m.svgShape||''))) {
        try {
          var geometry=sourceGeometry(m,await loadSource(source));
          var original=Object.assign({},m,{svgPath:geometry.path,svgShape:''});
          notes=product({moldes:[original]});copy=original;
        }catch(sourceError){ /* Original missing/edited: retain the user's stored contour. */ }
      }
      warnings.push(...notes);
      prepared.push(copy);
    }
    if(!prepared.length)throw new Error('La talla seleccionada no tiene moldes.');
    def.moldes=prepared;return warnings;
  }
  var api={rotations:rotations,product:product,prepare:prepare,sourceGeometry:sourceGeometry};root.DoliopPreflight=api;
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
