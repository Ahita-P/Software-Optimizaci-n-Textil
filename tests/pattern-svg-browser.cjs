const assert=require('node:assert/strict');
const {chromium}=require(process.env.DOLIOP_PLAYWRIGHT_MODULE||'playwright');
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try{
  const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  for(const s of ['nesting-browser','nesting-orientation-browser'])await page.route('**/tests/'+s+'.js',r=>r.fulfill({body:'',contentType:'text/javascript'}));
  await page.goto((process.env.DOLIOP_TEST_ORIGIN||'http://127.0.0.1:1421')+'/tests/nesting-browser.html');
  await page.addScriptTag({url:'/src/scripts/svg-reader-loader.js'});await page.evaluate(()=>DoliopSvgReader.ready());
  const checks=await page.evaluate(async()=>{
   const checks=[],check=(ok,label)=>{if(!ok)throw Error(label);checks.push(label);},near=(a,b)=>Math.abs(a-b)<.02;
   const source=body=>'<svg xmlns="http://www.w3.org/2000/svg" width="200mm" height="300mm" viewBox="0 0 200 300">'+body+'</svg>';
   const read=body=>DoliopPatternSvg.normalize(source(body));
   const n=read('<path d="M0 0L20 20"/><path d="M900 0H1000V200H900Z"/><g transform="translate(30 40)"><path d="M0 0H100V200H0Z M20 30H40V50H20Z"/><path aria-label="Label" style="stroke:none" d="M5 10H10V15H5Z"/></g>');
   check(near(n.widthCm,10)&&near(n.heightCm,20),'Open marks, outlined text and off-page master patterns do not replace the physical piece');
   check(near(NestingTextil.PrearrangedSvg.read(n.svgShape).area,19600),'An actual internal opening is preserved without treating letters as holes');
   check(!n.previewFlipY&&!n.svgShape.includes('transform'),'CAD geometry is flattened once without an extra vertical reflection');
   check(read('<path aria-label="Delantero" style="stroke:none" d="M0 0H100V200H0Z"/>').widthCm===10,'An accessible name on the primary outline never makes it disappear');
   const rotate=read('<g transform="translate(120 20) rotate(90)"><g transform="scale(2)"><path d="M0 0H50V30H0Z"/></g></g>');
   check(near(rotate.widthCm,6)&&near(rotate.heightCm,10),'Nested scale and rotation produce real millimeter bounds');
   const use=read('<defs><path id="p" d="M0 0H100V200H0Z"/></defs><use href="#p" x="30" y="20"/>');
   check(near(use.widthCm,10)&&near(use.heightCm,20),'Local reused geometry preserves its transform');
   const offset=DoliopPatternSvg.normalize('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 400"><path d="M1000 2000h100v200h-100Z"/></svg>',{widthMm:300,heightMm:400});
   check(near(offset.widthCm,10)&&near(offset.heightCm,20),'ViewBox-only legacy files use supplied measurements without false page cropping');
   const safe=read('<script>window.injectedPattern=true</script><path onclick="window.injectedPattern=true" d="M0 0H100V200H0Z"/>');
   check(!window.injectedPattern&&!safe.svgShape.includes('onclick')&&!safe.svgShape.includes('script'),'Active content cannot enter the live SVG');
   for(const body of ['<path d="M0 0H100"/>','<rect width="40" height="100"/><rect x="100" width="40" height="100"/>','<use href="https://example.invalid/#p"/>']){
    let failed=false;try{read(body);}catch{failed=true;}check(failed,'Empty, ambiguous or externally referenced geometry is reported instead of silently choosing a wrong piece');
   }
   check(DoliopPatternSvg.sourceHasPath(source('<path d="M0,0 H100 V200 Z"/>'),'M0 0 H100 V200 Z'),'Legacy source matching tolerates separators');
   check(!DoliopPatternSvg.sourceHasPath(source('<path d="M0 0H100Z"/>'),'M0 0H120Z'),'An edited contour cannot be silently repaired from an old file');
   const {patternFromSvg,productsFromFiles}=await import('/src/scripts/catalog-import.js'),p=patternFromSvg(source('<path d="M0 0H100V200H0Z"/>'));
   check(p.geometryVersion===1&&p.width_cm===10&&p.svgPath&&p.svgContenidoOriginal===p.svgShape,'New product imports persist canonical geometry and its version');
   const imported=await productsFromFiles([{nombre:'PRENDA...._',tallas:[{talla:'T-M',piezas:[{nombre:'Delantero',ruta_relativa:'Moldes/PRENDA...._/Moldes SVG/T-M/panel.svg',svg_content:source('<path d="M0 0H100V200H0Z"/>')}]}]}]);
   check(imported[0].name==='PRENDA'&&imported[0].sizes[0]==='T-M'&&imported[0].moldesPorTalla['T-M'][0].rutaSvg==='Moldes/PRENDA...._/Moldes SVG/T-M/panel.svg','Decorative folder suffixes do not become product names or change original SVG paths');
   return checks;
  });
  assert.deepEqual(errors,[]);console.log(checks.length+' comprobaciones de importación física SVG aprobadas.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
