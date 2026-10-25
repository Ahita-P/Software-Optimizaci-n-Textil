import {ProductoService} from '../services/db.js';
import {productsFromFiles} from './catalog-import.js';
window.DoliopCatalogImport={productsFromFiles};
let dialog,product,pendingImage='',busy=false,imageLoading=false;
const $=id=>dialog.querySelector('#'+id);
function mode(){return dialog.querySelector('[name="productArtworkMode"]:checked').value;}
function preview(){
 const selected=mode(),p={...product,artwork:{mode:selected,moldId:$('artworkMold').value,data:pendingImage}};
 $('artworkMoldField').hidden=selected!=='molde';$('artworkUpload').hidden=selected!=='imagen';
 $('artworkPreview').replaceChildren(window.DoliopProductArt.node(p));window.DoliopGarmentPreview.fitAll(dialog);
}
async function image(file){
 if(!file||!['image/png','image/jpeg','image/webp','image/svg+xml'].includes(file.type))throw Error('Elige una imagen PNG, JPG, WebP o SVG.');
 if(file.size>12*1024*1024)throw Error('La imagen supera los 12 MB. Utiliza una copia de menor tamaño.');
 const url=URL.createObjectURL(file),img=new Image();
 try{img.src=url;await img.decode();const ratio=Math.min(1,640/Math.max(img.naturalWidth,img.naturalHeight));
  const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.naturalWidth*ratio));canvas.height=Math.max(1,Math.round(img.naturalHeight*ratio));
  canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);return canvas.toDataURL('image/webp',.9);
 }finally{URL.revokeObjectURL(url);}
}
function mount(){
 if(dialog)return;
 dialog=document.createElement('dialog');dialog.className='product-art-dialog';dialog.setAttribute('aria-labelledby','artworkTitle');
 dialog.innerHTML=`<form id="artworkForm"><header><div><span class="artwork-eyebrow">PORTADA DEL PRODUCTO</span><h2 id="artworkTitle">Elige cómo reconocer tu prenda</h2></div><button type="button" id="artworkClose" aria-label="Cerrar">×</button></header>
 <p class="artwork-note">La portada representa el producto. Sus moldes de corte conservan su geometría y sus medidas.</p>
 <div class="artwork-layout"><div id="artworkPreview" class="artwork-preview"></div><div class="artwork-options">
 <label><input type="radio" name="productArtworkMode" value="auto"><span><strong>Delantero automático</strong><small>Usa el molde delantero disponible.</small></span></label>
 <label><input type="radio" name="productArtworkMode" value="molde"><span><strong>Otro molde</strong><small>Elige una pieza de tu colección.</small></span></label>
 <div id="artworkMoldField"><label for="artworkMold">Molde de portada</label><select id="artworkMold"></select></div>
 <label><input type="radio" name="productArtworkMode" value="imagen"><span><strong>Imagen propia</strong><small>Una fotografía o ilustración del producto.</small></span></label>
 <label id="artworkUpload" class="artwork-upload">Elegir imagen<input id="artworkFile" type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml"><small>PNG, JPG, WebP o SVG</small></label></div></div>
 <p id="artworkError" role="alert"></p><footer><button type="button" id="artworkCancel">Cancelar</button><button type="submit" id="artworkSave" class="artwork-save">Guardar portada</button></footer></form>`;
 document.body.append(dialog);$('artworkClose').onclick=$('artworkCancel').onclick=()=>{if(!busy&&!imageLoading)dialog.close();};
 dialog.addEventListener('cancel',e=>{if(busy||imageLoading)e.preventDefault();});
 dialog.addEventListener('change',preview);
 $('artworkFile').addEventListener('change',async()=>{if(!$('artworkFile').files.length)return;imageLoading=true;$('artworkSave').disabled=true;
  try{pendingImage=await image($('artworkFile').files[0]);$('artworkError').textContent='';preview();}catch(e){$('artworkError').textContent=e.message;}
  finally{imageLoading=false;$('artworkSave').disabled=busy;}});
 $('artworkForm').onsubmit=async e=>{e.preventDefault();if(busy||imageLoading)return;busy=true;$('artworkSave').disabled=true;
  try{const selected=mode();if(selected==='imagen'&&!pendingImage)throw Error('Elige una imagen para la portada.');
   await ProductoService.setArtwork(product.id,{mode:selected,moldId:$('artworkMold').value,data:pendingImage});await window.DoliOpDB.refresh();
   window.dispatchEvent(new CustomEvent('doliop:product-artwork-changed',{detail:{id:product.id}}));window.dispatchEvent(new CustomEvent('doliop:data-changed',{detail:{catalog:true}}));dialog.close();
  }catch(error){$('artworkError').textContent=error.message;}finally{busy=false;$('artworkSave').disabled=false;}};
}
window.DoliopProductArtwork={async open(id){mount();product=await window.DoliOpDB.getProductById(id);if(!product)return;
 pendingImage=product.artwork?.data||'';$('artworkMold').replaceChildren();
 for(const [size,molds]of Object.entries(product.moldesPorTalla||{})){const group=document.createElement('optgroup');group.label=size;for(const m of molds){const option=document.createElement('option');option.value=m.id;option.textContent=m.name;group.append(option);}$('artworkMold').append(group);}
 const selected=product.artwork?.mode||'auto';dialog.querySelector('[value="'+selected+'"][name="productArtworkMode"]').checked=true;
 if(product.artwork?.moldId)$('artworkMold').value=product.artwork.moldId;
 $('artworkError').textContent='';$('artworkFile').value='';dialog.showModal();preview();
}};
