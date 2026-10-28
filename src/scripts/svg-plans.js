import '../styles/svg-plans.css';
import {PrearrangedService} from '../services/prearranged.js';
import {MaterialService} from '../services/db.js';
import {createDialog,button,icon} from './svg-plan-dialog-layout.js';
import {buildSvgRequest} from './prearranged-request.mjs';
import './nesting-spacing.js';

const host=new URLSearchParams(location.search).has('engine-host'),nesting=location.pathname.endsWith('doliop-nesting.html');
const node=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
const fmt=(n,d=2)=>Number(n).toLocaleString('es-PE',{maximumFractionDigits:d});
let dialog,scope={},products=[],materials=[],original='',filename='',geometry=null,existing=null,excluded,busy=false,revision=0,previewTimer,offerRevision=0,productRevision=0;
const $=id=>dialog.querySelector('#'+id);
function message(text,error=false){$('svgPlanMessage').textContent=text;$('svgPlanMessage').classList.toggle('is-error',error);}
function drawing(text){
 const source=new DOMParser().parseFromString(text,'image/svg+xml').documentElement,svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 for(const k of ['viewBox','width','height'])if(source.hasAttribute(k))svg.setAttribute(k,source.getAttribute(k));
 const frame=document.createElementNS(svg.namespaceURI,'rect'),box=(source.getAttribute('viewBox')||'').split(/[ ,]+/).map(Number);
 for(const[k,v]of Object.entries({x:box[0]||0,y:box[1]||0,width:box[2],height:box[3],fill:'var(--bg-card)',stroke:'var(--text-muted)','stroke-width':1,'vector-effect':'non-scaling-stroke'}))frame.setAttribute(k,v);svg.append(frame);
 for(const p of source.querySelectorAll('path')){const copy=document.createElementNS(svg.namespaceURI,'path');copy.setAttribute('d',p.getAttribute('d')||'');copy.setAttribute('fill-rule',p.getAttribute('fill-rule')==='evenodd'?'evenodd':'nonzero');copy.setAttribute('data-priority',p.getAttribute('data-priority')==='2'?'2':'1');svg.append(copy);}
 return svg;
}
function tab(name){
 const library=name==='library';$('svgLibrary').hidden=!library;$('svgPlanForm').hidden=library;$('svgPlanSubmit').hidden=library;
 $('svgTabLibrary').setAttribute('aria-pressed',String(library));$('svgTabImport').setAttribute('aria-pressed',String(!library));
 message(library?'Elige un plano o importa uno nuevo.':'La evaluación conserva las posiciones del plano. El inventario no cambia al analizarlo.');
}
function resetPreview(){
 const empty=node('div','svg-preview-empty');empty.append(icon('plan'),node('h3','','Tu acomodo empieza aquí'),node('p','','Arrastra tu plano SVG o elige un archivo. Conservaremos sus posiciones y orientación.'),button('Elegir archivo SVG',()=>$('svgFile').click(),{name:'upload'}));
 $('svgPreview').replaceChildren(empty);$('svgFileName').textContent='Tu lienzo, sin mover sus piezas';$('svgScaleState').textContent='Vista proporcional';$('svgGeometryStatus').textContent='Contornos vectoriales · medidas reales';
 $('svgMiniStats').hidden=true;$('svgContours').hidden=true;$('svgChangeFile').hidden=true;
}
function mode(){
 const product=products.find(p=>String(p.id)===$('svgProduct').value),linked=!!product;
 $('svgLinkFields').hidden=!linked;$('svgOrderFields').hidden=!linked||!nesting;$('svgLayersLabel').hidden=linked||!nesting;
 $('svgCapacityNote').hidden=!linked;$('svgCapacity').required=linked;$('svgQuantity').required=linked&&nesting;
 $('svgLayers').required=!linked&&nesting;
 const selected=$('svgSize').value;$('svgSize').replaceChildren(...(product?.sizes||[]).map(size=>{const o=node('option','',size);o.value=size;return o;}));
 if(product?.sizes.includes(selected))$('svgSize').value=selected;
 $('svgModeHelp').textContent=linked?'El plano cubre las capas completas; el motor genera solo el residual.':'Mide las áreas sin declarar una cantidad de prendas.';
 $('svgPlanSubmit').querySelector('span').textContent=nesting?'Evaluar plano':'Guardar plano';
 allocation();
}
function allocation(){
 if(!$('svgProduct').value||!nesting)return;
 const target=$('svgAllocation');target.replaceChildren();
 try{
  const p=window.NestingTextil.PrearrangedLayers.plan(Number($('svgQuantity').value),Number($('svgCapacity').value),$('svgRounded').checked);
  target.append(node('strong','',p.produced+' prendas previstas'),node('span','',p.layers+' '+(p.layers===1?'capa':'capas')+' del SVG original'+(p.residual?' + un residual de '+p.residual+' prendas':'')),node('small','',p.extra?'+'+p.extra+' prendas al completar las capas.':'Cantidad exacta, sin prendas adicionales.'));
 }catch{target.append(node('small','','Indica la capacidad del plano y la cantidad solicitada.'));}
}
function updatePreview(){
 if(!original)return;
 try{
  geometry=window.NestingTextil.PrearrangedSvg.read(original,{width:Number($('svgWidth').value)*10,height:Number($('svgHeight').value)*10,...(excluded!==undefined?{excluded}: {})});
  excluded=geometry.excluded;$('svgPreview').replaceChildren(drawing(geometry.svg));$('svgChangeFile').hidden=false;
  const p2=geometry.priorities.find(p=>p.priority===2).count;
  $('svgGeometryStatus').textContent=geometry.pieces+' piezas detectadas'+(p2?' · P1: '+(geometry.pieces-p2)+' · P2: '+p2:'')+' · posiciones conservadas';$('svgMiniStats').hidden=false;
  const layers=$('svgProduct').value?1:Number($('svgLayers').value)||1,d=window.NestingTextil.PrearrangedFrame.dimensions(geometry,layers),net=d.width*d.cutHeight;
  const stats=[['En piezas',fmt(geometry.area/1e6,3)+' m²'],[geometry.frame?'Aprovechamiento neto':'Sobre lienzo completo',fmt(geometry.area/net*100)+'%'],...(geometry.frame?[['Sobre área útil completa',fmt(geometry.area/(d.width*d.height)*100)+'%']]:[]),['Espacio libre del área evaluada',fmt((net-geometry.area)/1e6,3)+' m²']];
  $('svgMiniStats').classList.toggle('has-frame',!!geometry.frame);
  $('svgMiniStats').replaceChildren(...stats.map(([title,value])=>{const box=node('div');box.append(node('span','',title),node('strong','',value));return box;}));
  $('svgContours').hidden=false;$('svgContourList').replaceChildren(...geometry.items.map(item=>{
   const label=node('label'),check=document.createElement('input');check.type='checkbox';check.checked=item.included;check.disabled=!!item.auxiliary;check.dataset.contour=item.key;
   check.onchange=()=>{const ids=new Set(excluded);check.checked?ids.delete(item.key):ids.add(item.key);excluded=[...ids];updatePreview();};
   label.append(check,node('span','',item.label+(item.auxiliary?' · auxiliar excluido':item.frame?' · marco del lienzo':'')));return label;
  }));
  message(geometry.warnings.join(' ')||'Geometría lista. Revisa las medidas antes de continuar.');$('svgPlanSubmit').disabled=false;
 }catch(e){geometry=null;$('svgPlanSubmit').disabled=true;message(e.message,true);}
}
async function loadFile(file){
 if(!file)return;if(!/\.svg$/i.test(file.name))throw Error('Elige un archivo SVG con contornos vectoriales.');
 original=await file.text();filename=file.name;existing=null;excluded=undefined;
 const meta=window.NestingTextil.PrearrangedSvg.inspect(original);
 $('svgName').value=file.name.replace(/\.svg$/i,'');$('svgWidth').value=meta.width>0?meta.width/10:'';$('svgHeight').value=meta.height>0?meta.height/10:'';
 $('svgFileName').textContent=filename;$('svgScaleState').textContent=meta.physical?'Dimensiones del SVG':'Confirma la escala';updatePreview();
}
async function chooseSaved(id){
 message('Abriendo el plano…');const plan=await PrearrangedService.get(id);existing=plan;original=plan.original;filename=plan.filename;excluded=plan.geometry.excluded;
 if(plan.productId!=null&&!products.some(p=>String(p.id)===String(plan.productId)))throw Error('El producto vinculado ya no está disponible. Revisa su registro antes de utilizar este plano.');
 $('svgName').value=plan.name;$('svgWidth').value=plan.width/10;$('svgHeight').value=plan.height/10;$('svgFileName').textContent=plan.filename;
 $('svgProduct').value=plan.productId!=null?String(plan.productId):'';mode();if(plan.size)$('svgSize').value=plan.size;$('svgCapacity').value=plan.capacity||'';
 tab('import');updatePreview();allocation();
}
async function renderLibrary(){
 const token=++revision,target=$('svgLibrary');target.replaceChildren(node('p','svg-field-note','Consultando planos guardados…'));
 const rows=await PrearrangedService.list(scope.product?.id??null,scope.size??null);if(token!==revision)return;
 $('svgLibraryCount').textContent=rows.length||'';target.replaceChildren();
 if(!rows.length){
  const box=node('div','svg-library-empty');box.append(icon('plan'),node('h3','',scope.product?'Un acomodo listo para esta talla':'Tu biblioteca de planos'),node('p','',scope.product?'Vincula un SVG a '+scope.product.name+' · '+scope.size+' para reutilizar su distribución.':'Guarda planos externos para evaluar sus áreas o vincularlos a una prenda y talla.'),button('Importar plano SVG',()=>tab('import'),{primary:true,name:'upload'}));target.append(box);return;
 }
 const grid=node('div','svg-library-grid');target.append(grid);
 for(const row of rows){
  const card=node('article','svg-library-card'),mini=node('div','svg-library-mini'),copy=node('div','svg-library-copy'),actions=node('div','svg-library-actions');
  copy.append(node('h3','',row.name),node('p','',fmt(row.width/10)+' × '+fmt(row.height/10)+' cm · '+(row.capacity?row.capacity+' prendas por capa':'Análisis de áreas')+(row.size?' · '+row.size:'')));
  actions.append(button(nesting?'Usar este plano':'Revisar plano',()=>chooseSaved(row.id).catch(e=>message(e.message,true)),{primary:true,name:'arrow'}));
  if(!nesting)actions.append(button('Abrir en Nesting',()=>window.DoliopDesktop.navigate('doliop-nesting.html?plano='+row.id)));
  const remove=button('Quitar',()=>{
   actions.replaceChildren(button('Conservar',()=>renderLibrary()),button('Confirmar retiro',async()=>{try{await PrearrangedService.remove(row.id);await renderLibrary();message('Plano retirado de la biblioteca. Sus reportes anteriores se conservan.');}catch(e){message(e.message,true);}}));
  });actions.append(remove);copy.append(actions);card.append(mini,copy);grid.append(card);
  PrearrangedService.get(row.id).then(p=>{if(token===revision&&mini.isConnected)mini.append(drawing(p.svg));}).catch(()=>{if(mini.isConnected)mini.append(icon('plan'));});
 }
}
function config(){
 const val=(id,fallback)=>{const n=document.getElementById(id);return n?n.type==='checkbox'?n.checked:n.value:fallback;};
 return {engine:val('selMotor','svgnest'),iteracionesMax:Number(val('inputIteraciones',3)),spacing:globalThis.DoliopSpacing.toMm(val('inputSpacing',.2)),rotations:Number(val('selRotaciones',2)),
  spacing_policy:'all-pieces-1',r15_activo:val('chkR15',false),r16_encaje_armonico:val('chkR15',false)&&val('chkR16',false),...(val('chkR15',false)&&val('chkR16',false)?{r16_version:'encaje-4'}:{}),...(val('chkR15',false)?{r15_version:'armonica-2'}:{}),r15_min_edge_length_mm:Number(val('inputR15MinEdge',50)),r15_activar_cascada:val('selR15Cascada','1')==='1',
  orientacion_acomodo:val('selOrientation','top'),franja_devolucion_min_pct:Number(val('inputReturnStripThreshold',0))};
}
async function submit(event){
 event.preventDefault();if(busy||!geometry)return;busy=true;dialog.setAttribute('aria-busy','true');for(const id of ['svgPlanSubmit','svgPlanClose','svgPlanCancel','svgTabLibrary','svgTabImport'])$(id).disabled=true;
 try{
  const product=products.find(p=>String(p.id)===$('svgProduct').value)||null,size=product?$('svgSize').value:null,capacity=product?Number($('svgCapacity').value):null;
  const free=!product;if(!free&&(!Number.isSafeInteger(capacity)||capacity<1))throw Error('Indica cuántas prendas completas contiene una capa.');
  let plan=existing;
  if(!plan||String(plan.productId||'')!==String(product?.id||'')||plan.size!==size||plan.capacity!==capacity||plan.name!==$('svgName').value.trim()||plan.svg!==geometry.svg){
   message('Guardando el plano en tu biblioteca…');plan=await PrearrangedService.save({name:$('svgName').value,filename,original,geometry,productId:product?.id??null,size,capacity});existing=plan;
  }
  if(!nesting){await renderLibrary();tab('library');message(product?'Plano guardado y vinculado a '+product.name+' · '+size+'.':'Plano guardado en la biblioteca.');return;}
  const canvas=window._lienzosFase3?.principal||{},material=materials.find(m=>String(m.idMaterial)===$('svgMaterial').value)||null;
  const request=buildSvgRequest(plan,{product,size,quantity:Number($('svgQuantity').value),layers:Number($('svgLayers').value),rounded:$('svgRounded').checked,
   material,canvas,config:config(),molds:product?.moldesPorTalla?.[size]||[]});
  if(product){window.NestingTextil.gestorProductos.establecerTallaActiva(String(product.id),size);window.seleccionarProductoPrincipal(String(product.id));
   window.sincronizarCantidadP1(request.record.requested);window.onCambioCantidad(request.record.requested);
   const round=document.getElementById('chkRedondeoLienzo');round.checked=$('svgRounded').checked;round.dispatchEvent(new Event('change',{bubbles:true}));}
  if(!window.DoliopJobs)throw Error('Abre DoliOp Studio en Tauri para evaluar y guardar este plano.');
  message('Preparando la evaluación…');await window.DoliopJobs.start(request);dialog.close();
 }catch(e){message(e.message,true);}
 finally{busy=false;dialog.removeAttribute('aria-busy');for(const id of ['svgPlanClose','svgPlanCancel','svgTabLibrary','svgTabImport'])$(id).disabled=false;$('svgPlanSubmit').disabled=!geometry;}
}
function initialize(){
 if(dialog)return;dialog=createDialog();
 const close=()=>{if(!busy){dialog.close();++revision;}};$('svgPlanClose').onclick=close;$('svgPlanCancel').onclick=close;
 dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
 $('svgTabLibrary').onclick=()=>{tab('library');renderLibrary().catch(e=>message(e.message,true));};$('svgTabImport').onclick=()=>tab('import');
 $('svgChooseFile').onclick=$('svgChangeFile').onclick=()=>$('svgFile').click();$('svgFile').onchange=()=>loadFile($('svgFile').files[0]).catch(e=>message(e.message,true));
 $('svgPreview').ondragover=e=>{e.preventDefault();$('svgPreview').classList.add('is-dragging');};$('svgPreview').ondragleave=()=>$('svgPreview').classList.remove('is-dragging');
 $('svgPreview').ondrop=e=>{e.preventDefault();$('svgPreview').classList.remove('is-dragging');loadFile(e.dataTransfer.files[0]).catch(err=>message(err.message,true));};
 for(const id of ['svgWidth','svgHeight'])$(id).oninput=()=>{clearTimeout(previewTimer);previewTimer=setTimeout(updatePreview,180);};
 $('svgProduct').onchange=mode;for(const id of ['svgCapacity','svgQuantity','svgRounded'])$(id).addEventListener('input',allocation);
 $('svgLayers').addEventListener('input',updatePreview);
 $('svgPlanForm').onsubmit=submit;
}
async function open(options={}){
 initialize();if(busy)return;scope=options;original='';filename='';geometry=null;existing=null;excluded=undefined;$('svgPlanForm').reset();
 dialog.showModal();$('svgPlanSubmit').disabled=true;message('Preparando tu biblioteca…');
 try{
  await window.__DOLIOP_CATALOG_READY__;await window.DoliopSvgReader.ready();
  [products,materials]=await Promise.all([window.DoliOpDB.getProducts(),MaterialService.getAll()]);
  $('svgProduct').replaceChildren(node('option','','Solo analizar el lienzo'),...products.map(p=>{const o=node('option','',p.name);o.value=p.id;return o;}));$('svgProduct').options[0].value='';
  $('svgMaterial').replaceChildren(node('option','','Sin especificar · solo áreas y porcentajes'),...materials.map(m=>{const o=node('option','',m.nombre);o.value=m.idMaterial;return o;}));$('svgMaterial').options[0].value='';
  $('svgMaterial').value=window._lienzosFase3?.principal?.telaId||'';
  if(options.product){$('svgProduct').value=options.product.id;mode();$('svgSize').value=options.size;}else mode();
  $('svgQuantity').value=document.getElementById('inputCantidad')?.value||'1';$('svgRounded').checked=!!document.getElementById('chkRedondeoLienzo')?.checked;
  $('svgPlanSubtitle').textContent=options.product?options.product.name+' · '+options.size+' · planos para esta talla':'Conserva el acomodo y conoce su aprovechamiento.';
  resetPreview();
  tab(options.import?'import':'library');await renderLibrary();if(options.planId)await chooseSaved(options.planId);
 }catch(e){message(e.message,true);}
}
async function offer(){
 const target=document.getElementById('nestingSvgOffer');if(!target)return;const token=++offerRevision;
 const id=window._productoActivoKey,size=id?window.NestingTextil.gestorProductos.obtenerTallaActiva(id):null;
 target.hidden=true;if(!id||window._prioridadSeleccionActiva===2)return;
 try{const rows=await PrearrangedService.list(id,size);if(token!==offerRevision||!rows.length)return;
  const product=await window.DoliOpDB.getProductById(id);if(token!==offerRevision)return;
  target.replaceChildren(node('strong','',rows.length===1?'Esta talla tiene un plano listo':'Esta talla tiene '+rows.length+' planos listos'),node('p','',size+' · puedes conservar tu distribución y calcular las capas del pedido.'),button('Usar plano preacomodado',()=>open({product,size}),{name:'plan'}));target.hidden=false;
 }catch(e){console.error(e);}
}
async function mountProduct({id,size}){
 const target=document.getElementById('productSvgPlans');if(!target)return;const token=++productRevision;
 target.className='svg-product-bar';target.replaceChildren(node('span','','Consultando planos…'));
 try{const [product,rows]=await Promise.all([window.DoliOpDB.getProductById(id),PrearrangedService.list(id,size)]);if(token!==productRevision)return;
  const text=node('div');text.append(node('strong','',rows.length+' '+(rows.length===1?'plano preacomodado':'planos preacomodados')),node('p','',size+' · distribuciones listas para reutilizar.'));
  target.replaceChildren(text,button('Gestionar planos',()=>open({product,size}),{name:'plan'}));
 }catch(e){if(token===productRevision)target.textContent='No se pudieron consultar los planos: '+e.message;}
}
if(!host){
 window.DoliopSvgPlans={open,mountProduct};
 const ready=async()=>{
  if(nesting){
   const controls=document.querySelector('.products-catalog-controls');controls?.prepend(button('Planos SVG',()=>open(),{name:'plan'}));
   const parent=document.getElementById('blockTallaDetalle');if(parent){const offer=node('section','svg-offer');offer.id='nestingSvgOffer';offer.hidden=true;parent.after(offer);}
   await window.__DOLIOP_NESTING_READY__;await window.DoliopWorkspace?.ready;offer();
   const params=new URLSearchParams(location.search),id=Number(params.get('plano')),mode=params.get('planos');
   if(id>0)open({planId:id});else if(['importar','biblioteca'].includes(mode))open({import:mode==='importar'});
  }
 };
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>ready().catch(console.error));else ready().catch(console.error);
 window.addEventListener('doliop:product-size-changed',offer);window.addEventListener('doliop:svg-library-changed',()=>{offer();});
}
