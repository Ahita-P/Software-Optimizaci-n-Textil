/* Physical SVG adapter for the harmonic R15 rows, with contour-aware horizontal pitch. */
(function(root){
  'use strict';
  const nt=root.NestingTextil=root.NestingTextil||{},ns='http://www.w3.org/2000/svg',SCALE=10000;
  const shape=(tag,attrs)=>{const e=root.document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);return e;};
  function geometry(d){
    const svg=shape('svg',{});svg.append(shape('path',{d}));
    const contours=root.SvgParser.contours(svg,.1);
    if(!contours.length)throw Error('R15: no se pudo medir un contorno.');
    const sorted=contours.sort((a,b)=>Math.abs(root.GeometryUtil.polygonArea(b.polygon))-Math.abs(root.GeometryUtil.polygonArea(a.polygon)));
    const outer=sorted[0],holes=sorted.slice(1);
    if(holes.some(c=>root.GeometryUtil.pointInPolygon(c.polygon[0],outer.polygon)!==true)||holes.some((a,i)=>holes.some((b,j)=>i!==j&&root.GeometryUtil.pointInPolygon(a.polygon[0],b.polygon)===true)))
      throw Error('R15: un molde contiene contornos separados. Registra cada pieza física como un molde antes de ordenar.');
    return {points:outer.polygon,paths:sorted.map((c,i)=>({d:c.element.getAttribute('d'),hole:i>0})),
      area:Math.abs(root.GeometryUtil.polygonArea(outer.polygon))-holes.reduce((n,c)=>n+Math.abs(root.GeometryUtil.polygonArea(c.polygon)),0)};
  }
  function option(points,rotation,key,spacing,vertical){
    const radians=rotation*Math.PI/180,c=Math.cos(radians),s=Math.sin(radians);
    const rotated=points.map(p=>({x:p.x*c-p.y*s,y:p.x*s+p.y*c}));
    const bounds=root.GeometryUtil.getPolygonBounds(rotated),clipper=root.ClipperLib;
    // Reserve the curve approximation error outside each contour as well as half the spacing.
    const input=rotated.map(p=>({X:Math.round((p.x-bounds.x)*SCALE),Y:Math.round((p.y-bounds.y)*SCALE)}));
    if(!clipper.Clipper.Orientation(input))input.reverse();
    const offset=new clipper.ClipperOffset(2,.01*SCALE),expanded=[];
    offset.AddPath(input,clipper.JoinType.jtRound,clipper.EndType.etClosedPolygon);
    offset.Execute(expanded,(spacing/2+.15)*SCALE);
    // A concave outline can enclose a hole after expansion. Block that opening
    // conservatively, but never drop a disconnected physical island.
    const outer=expanded.filter(p=>clipper.Clipper.Orientation(p));
    if(outer.length!==1)throw Error('R15: envolvente de separación no válida.');
    const path=clipper.Clipper.CleanPolygon(outer[0],.02*SCALE).map(p=>({x:p.X/SCALE,y:p.Y/SCALE})),box=root.GeometryUtil.getPolygonBounds(path);
    const normalized=path.map(p=>({x:p.x-box.x,y:p.y-box.y}));
    return {key,rotation,bounds,padX:-box.x,padY:-box.y,
      width:vertical?box.height:box.width,height:vertical?box.width:box.height,
      points:vertical?normalized.map(p=>({x:p.y,y:p.x})):normalized};
  }
  function pitchCalculator(){
    const cache=new Map();
    function span(points,y){
      let left=Infinity,right=-Infinity;
      for(let i=0;i<points.length;i++){
        const p=points[i],q=points[(i+1)%points.length];
        if(y<Math.min(p.y,q.y)-1e-7||y>Math.max(p.y,q.y)+1e-7)continue;
        if(Math.abs(p.y-q.y)<1e-7){left=Math.min(left,p.x,q.x);right=Math.max(right,p.x,q.x);}
        else{const x=p.x+(y-p.y)*(q.x-p.x)/(q.y-p.y);left=Math.min(left,x);right=Math.max(right,x);}
      }
      return {left,right};
    }
    return function(a,b){
      const key=JSON.stringify([a.key,b.key]);if(cache.has(key))return cache.get(key);
      // At each polygon vertex height the horizontal envelopes change slope.
      // Their maximum difference gives a safe pitch without constructing a quadratic NFP union.
      let right=0;
      const ys=new Set(a.points.concat(b.points).map(p=>p.y));
      for(const y of ys){
        if(y>Math.min(a.height,b.height)+1e-7)continue;
        const A=span(a.points,y),B=span(b.points,y);right=Math.max(right,A.right-B.left);
      }
      const result=Number.isFinite(right)?Math.max(0,right+.0002):a.width;
      cache.set(key,result);return result;
    };
  }
  async function nest(pieces,canvas,options){
    const width=canvas.width??canvas.ancho,height=canvas.height??canvas.alto,spacing=options.spacing??2;
    const policy=root.NestingOrientation.policy(options.orientacion_acomodo??options.placementOrientation,canvas);
    const groups=new Map(),instances=new Map();let total=0;
    const check=()=>{if(options.signal?.aborted){const e=Error('Optimización cancelada.');e.name='AbortError';throw e;}};
    check();
    for(const piece of pieces){
      if(piece.fixedPosition)throw Error('R15: las filas nuevas no pueden reorganizar posiciones fijadas.');
      const d=piece.svg_path||piece.svgPath||(piece.poligono?piece.poligono.map((p,i)=>(i?'L':'M')+p.x+' '+p.y).join(' ')+' Z':null);
      const rotations=[...new Set(piece.rotaciones_permitidas||piece.allowed_rotations_deg||[0,180])].sort((a,b)=>a-b);
      const type=JSON.stringify([d,rotations]),quantity=piece.quantity??piece.cantidad_total??1;
      if(!Number.isSafeInteger(quantity)||quantity<1||!rotations.length||!rotations.every(Number.isFinite))throw Error('R15: cantidad o giros inválidos.');
      if(!groups.has(type)){
        const measured=geometry(d),index=groups.size;
        groups.set(type,{type:index,instances:[],geometry:measured,rotations});
      }
      const group=groups.get(type),id=String(piece.id||piece.molde_id);
      for(let i=0;i<quantity;i++){const instance=++total;group.instances.push(instance);instances.set(instance,{id,d,geometry:group.geometry});}
    }
    let packed=null,vertical=false,evaluations=0,orders=0,encajeEvaluations=0,encajeApplied=false;
    const fitEnabled=options.r16_encaje_armonico===true,budget=root.NestingSearch.budget(options);
    const firstVertical=canvas.tipo==='fijo'&&['left','right'].includes(policy.edge);
    for(const [axis,v] of [firstVertical,!firstVertical].entries()){
      const candidates=[...groups.values()].map(g=>({...g,options:g.rotations.map(r=>option(g.geometry.points,r,g.type+':'+r,spacing,v))}));
      const bin={width:v?height:width,height:v?width:height};
      const settings={
        beamWidth:budget.evaluations,pitch:pitchCalculator(),check,
        score:box=>{
          const w=v?box.height:box.width,h=v?box.width:box.height;
          return root.NestingOrientation.score({x:policy.edge==='right'?width-w:0,y:policy.edge==='bottom'?height-h:0,width:w,height:h},
            {x:0,y:0,width,height},policy).concat(box.rows);
        },yield:()=>new Promise(resolve=>setTimeout(resolve,0)),onProgress:p=>options.onProgreso?.((axis+p*(fitEnabled ? .5 : 1))/2)};
      let candidate=await root.NestingHarmony.pack(candidates,bin,settings);
      if(fitEnabled){
        settings.repairScore=box=>{
          const rank=settings.score(box);
          if(policy.objective==='roll-length')rank.splice(2,0,v?box.momentX:box.momentY);
          return rank;
        };
        const contacts=root.NestingHarmonicContacts.create();
        try{
          const fitted=await root.NestingHarmonyFit.pack(candidates,bin,{...settings,beamWidth:budget.population,incumbent:candidate,
            pitch:contacts.pitch,verticalPitch:contacts.verticalPitch,offsets:contacts.offsets,select:root.NestingHarmonicContacts.select,
            gravityAxis:v?'x':'y',repairPasses:options.searchPhase==='capacity'?0:budget.generations,
            consumption:box=>policy.objective==='roll-length'?(v?box.width:box.height):box.width*box.height,
            onProgress:p=>options.onProgreso?.((axis+.5+p*.5)/2)});
          encajeEvaluations+=fitted.evaluations;
          if(fitted.state&&(!candidate.state||root.NestingHarmony.better(fitted.rank,settings.repairScore(candidate.extents)))){
            root.NestingHarmonicContacts.validate(fitted.state,bin);candidate=fitted;candidate.encajeApplied=true;
          }
        }catch(error){if(error.name==='AbortError')throw error;options.onLog?.('Encaje descartado: '+error.message);}
        if(candidate.state)candidate.rank=settings.repairScore(candidate.extents);
      }
      evaluations+=candidate.evaluations;orders+=candidate.orders;
      if(candidate.state&&(!packed||root.NestingHarmony.better(candidate.rank,packed.rank))){packed=candidate;vertical=v;encajeApplied=!!candidate.encajeApplied;}
    }
    const searchStats={version:root.NestingHarmony.version,evaluations,orders,...(fitEnabled?{encaje_version:root.NestingHarmonyFit.version,encaje_evaluaciones:encajeEvaluations}:{} )};
    if(options.incumbent?.fitsCompletely&&options.incumbent.disposicion_armonica?.version===root.NestingHarmony.version&&
      options.incumbent.disposicion_armonica?.orden_verificado===true&&
      (!fitEnabled||options.incumbent.disposicion_armonica.encaje?.version===root.NestingHarmonyFit.version)&&
      (!packed||!root.NestingHarmony.better(packed.rank,options.incumbent.orientation_rank))){
      return Object.assign({},options.incumbent,{search_stats:{...searchStats,incumbentPreserved:true}});
    }
    if(!packed)packed={state:null,version:root.NestingHarmony.version};
    if(!packed.state)return {fitsCompletely:false,placements:[],piezas_colocadas:0,total_piezas:total,no_colocadas:total,lienzos_usados:0,porcentaje_uso:0,waste_percent:100,desperdicio_pct:100,
      unplaced:[...instances.values()].map(p=>p.id),search_stats:searchStats};
    if(!root.NestingHarmony.ordered(packed.state))throw Error('El plano no conserva filas y motivos armónicos.');
    const svg=shape('svg',{xmlns:ns,width:width+'mm',height:height+'mm',viewBox:'0 0 '+width+' '+height}),placements=[];
    const used=packed.extents.height;let area=0;
    for(let rowIndex=0;rowIndex<packed.state.rows.length;rowIndex++){
      const row=packed.state.rows[rowIndex];
      for(const item of row.items){
        const o=item.option,source=instances.get(item.id);
        let across=item.x,along=row.y+(item.y||0);
        if(!vertical&&policy.edge==='right')across+=width-(encajeApplied?packed.extents.width:row.width);
        if(!vertical&&policy.edge==='bottom')along+=height-used;
        if(vertical&&policy.edge==='right')along+=width-used;
        if(vertical&&policy.edge==='bottom')across+=height-(encajeApplied?packed.extents.width:row.width);
        let x=(vertical?along:across)+o.padX-o.bounds.x,y=(vertical?across:along)+o.padY-o.bounds.y;
        const g=shape('g',{transform:'translate('+x+' '+y+') rotate('+o.rotation+')','data-harmonic-row':rowIndex+1,'data-harmonic-source':source.d});
        for(const contour of source.geometry.paths)g.append(shape('path',{d:contour.d,...(contour.hole?{class:'hole'}:{'data-piece-id':source.id,'data-instance-id':'instance_'+item.id}),fill:'none',stroke:'#1d2525','stroke-width':.3}));svg.append(g);
        placements.push({piece_id:source.id,x,y,rotation_deg:o.rotation,mirrored:false,sheet_index:0});
        area+=source.geometry.area;
      }
    }
    const use=Math.min(1,area/(width*height));options.onProgreso?.(1);
    return {fitsCompletely:true,placements,svg_element:svg,svg_resultados:[svg],colocaciones:[svg],piezas_colocadas:total,total_piezas:total,
      no_colocadas:0,unplaced:[],lienzos_usados:1,area_piezas_mm2:area,porcentaje_uso:use,waste_percent:(1-use)*100,desperdicio_pct:(1-use)*100,
      spacing_mm:spacing,disposicion_armonica:{version:packed.version,orden_verificado:true,filas:packed.state.rows.length,eje:vertical?'columnas':'filas',evaluaciones:evaluations,
        ...(fitEnabled?{encaje:{version:root.NestingHarmonyFit.version,activo:true,aplicado:encajeApplied,evaluaciones:encajeEvaluations}}:{})},
      orientation_rank:packed.rank,search_stats:searchStats,orientacion_acomodo:policy.edge};
  }
  nt.nestHarmonic=nest;
})(typeof globalThis!=='undefined'?globalThis:this);
