/* Load vector tools only when the user opens SVG analysis; keep module navigation light. */
(function(root){
 let pending;
 const deps=[['SVGnest-master/util/pathsegpolyfill.js',()=>!!root.SVGPathSeg],['SVGnest-master/util/matrix.js',()=>!!root.Matrix],
  ['SVGnest-master/util/clipper.js',()=>!!root.ClipperLib],['SVGnest-master/util/geometryutil.js',()=>!!root.GeometryUtil],
  ['SVGnest-master/svgparser.js',()=>!!root.SvgParser?.contours],['src/core/prearranged/areaSvg.js',()=>!!root.DoliopExactSvgArea],
  ['src/core/prearranged/capas.js',()=>!!root.NestingTextil?.PrearrangedLayers],['src/core/prearranged/frameSvg.js',()=>!!root.NestingTextil?.PrearrangedFrame],['src/core/prearranged/svg.js',()=>!!root.NestingTextil?.PrearrangedSvg],
  ['src/core/prearranged/ejecutor.js',()=>!!root.NestingTextil?.ejecutarPlanoPreacomodado]];
 deps.push(['src/core/patternSvg.js',()=>!!root.DoliopPatternSvg]);
 root.DoliopSvgReader={ready(){return pending||(pending=(async()=>{
  for(const [path,loaded]of deps)if(!loaded())await new Promise((resolve,reject)=>{
   const s=document.createElement('script');s.src='/'+path;s.onload=resolve;s.onerror=()=>{s.remove();reject(Error('No se pudo cargar el lector SVG. Vuelve a abrir esta ventana.'));};document.head.append(s);
  });
 })().catch(e=>{pending=null;throw e;}));}};
})(window);
