/* Shared file selection and HTML drop handling. A new selection invalidates older reads. */
(function(root){
 'use strict';
 function bind(zone,input,options){
  let revision=0,disabled=false;
  const reset=()=>{++revision;input.value='';zone.classList.remove('is-dragging');zone.removeAttribute('aria-busy');};
  async function load(files){
   if(disabled||!files?.length)return;
   const ticket=++revision,current=()=>ticket===revision;
   input.value='';zone.classList.remove('is-dragging');zone.setAttribute('aria-busy','true');options.pending?.(true);
   try{
    if(files.length!==1)throw Error('Elige un solo archivo SVG para esta pieza.');
    const file=files[0];if(!/\.svg$/i.test(file.name))throw Error('Elige un archivo SVG; una imagen PNG o JPG no contiene el contorno de corte.');
    options.reading?.(file.name);
    const text=await file.text();if(!current())return;
    if(!text.trim())throw Error('El archivo SVG está vacío.');
    await options.svg(text,file.name,current);
   }catch(error){if(current())options.error?.(error.message||String(error));}
   finally{if(current()){zone.removeAttribute('aria-busy');options.pending?.(false);}}
  }
  function choose(e){if(disabled||e?.target===input)return;input.value='';input.click();}
  zone.addEventListener('click',choose);
  input.addEventListener('click',e=>e.stopPropagation());
  input.addEventListener('change',()=>load(Array.from(input.files||[])));
  zone.addEventListener('dragover',e=>{e.preventDefault();if(!disabled){e.dataTransfer.dropEffect='copy';zone.classList.add('is-dragging');}});
  zone.addEventListener('dragleave',e=>{if(!zone.contains(e.relatedTarget))zone.classList.remove('is-dragging');});
  zone.addEventListener('drop',e=>{e.preventDefault();e.stopPropagation();load(Array.from(e.dataTransfer.files||[]));});
  return {reset,load,disable(value){disabled=!!value;input.disabled=disabled;zone.setAttribute('aria-disabled',String(disabled));}};
 }
 root.DoliopSvgFileInput={bind};
})(window);
