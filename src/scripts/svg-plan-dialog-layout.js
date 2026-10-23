export function icon(name){
 const paths={upload:'M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5',plan:'M4 3h16v18H4zM8 7h4v6H8zm7 0h2v3h-2zm-7 9h9',close:'m6 6 12 12M6 18 18 6',arrow:'M4 12h16m-6-6 6 6-6 6',library:'M4 4h6v16H4zm10 0h6v16h-6',check:'m5 12 4 4L19 6'};
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');for(const[k,v]of Object.entries({viewBox:'0 0 24 24',width:18,height:18,fill:'none',stroke:'currentColor','stroke-width':1.7,'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':true}))svg.setAttribute(k,v);
 const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',paths[name]||paths.plan);svg.append(path);return svg;
}
export function button(text,fn,{primary=false,name}={}){
 const b=document.createElement('button');b.type='button';b.className='svg-btn'+(primary?' svg-btn-primary':'');if(name)b.append(icon(name));const label=document.createElement('span');label.textContent=text;b.append(label);b.onclick=fn;return b;
}
export function createDialog(){
 const d=document.createElement('dialog');d.className='svg-dialog';d.id='svgPlanDialog';d.setAttribute('aria-labelledby','svgPlanTitle');
 d.innerHTML=`<header class="svg-dialog-head"><div><p class="svg-eyebrow">TU DISTRIBUCIÓN · TUS RESULTADOS</p><h2 id="svgPlanTitle">Planos preacomodados</h2><p id="svgPlanSubtitle">Conserva el acomodo y conoce su aprovechamiento.</p></div><button class="svg-btn svg-close" id="svgPlanClose" type="button" aria-label="Cerrar planos SVG"></button></header>
 <nav class="svg-tabs" aria-label="Origen del plano"><button type="button" id="svgTabLibrary" aria-pressed="true">Biblioteca de planos <span id="svgLibraryCount"></span></button><button type="button" id="svgTabImport" aria-pressed="false">Importar SVG</button></nav>
 <div class="svg-dialog-scroll"><section id="svgLibrary" aria-label="Planos guardados"></section>
 <form id="svgPlanForm" hidden><div class="svg-editor-grid"><section class="svg-preview-column"><div class="svg-preview-head"><span id="svgFileName">Tu lienzo, sin mover sus piezas</span><span id="svgScaleState">Vista proporcional</span></div>
 <div id="svgPreview" class="svg-preview"><div class="svg-preview-empty" id="svgPreviewEmpty"><div id="svgPlaceholderIcon"></div><h3>Tu acomodo empieza aquí</h3><p>Arrastra tu plano SVG o elige un archivo. Conservaremos sus posiciones y orientación.</p><button type="button" class="svg-btn" id="svgChooseFile">Elegir archivo SVG</button></div></div>
 <input type="file" id="svgFile" accept=".svg,image/svg+xml" hidden><div class="svg-preview-footer"><span id="svgGeometryStatus">Contornos vectoriales · medidas reales</span><button type="button" class="svg-btn svg-btn-small" id="svgChangeFile" hidden>Cambiar archivo</button></div>
 <div class="svg-mini-stats" id="svgMiniStats" hidden></div><details class="svg-contours" id="svgContours" hidden><summary>Revisar contornos del plano</summary><p>Excluye marcos o elementos auxiliares que no sean piezas de corte.</p><div id="svgContourList"></div></details></section>
 <section class="svg-fields"><div class="svg-section-heading"><span class="svg-step">1</span><div><h3>Identifica tu plano</h3><p>Guárdalo para volver a utilizarlo.</p></div></div>
 <label class="svg-field">Nombre del plano<input id="svgName" maxlength="160" required placeholder="Nombre del acomodo"></label>
 <div class="svg-field-pair"><label class="svg-field">Ancho del lienzo (cm)<input id="svgWidth" type="number" min="0.001" step="any" required inputmode="decimal"></label><label class="svg-field">Largo del lienzo (cm)<input id="svgHeight" type="number" min="0.001" step="any" required inputmode="decimal"></label></div><p class="svg-field-note">Estas medidas corresponden al lienzo completo del archivo, incluidos sus espacios libres.</p>
 <label class="svg-field">Vincular a un producto<select id="svgProduct"><option value="">Solo analizar el lienzo</option></select></label>
 <div class="svg-field-pair" id="svgLinkFields" hidden><label class="svg-field">Talla<select id="svgSize"></select></label><label class="svg-field">Prendas completas por capa<input id="svgCapacity" type="number" min="1" step="1" inputmode="numeric"></label></div>
 <div class="svg-section-heading"><span class="svg-step">2</span><div><h3>Prepara el análisis</h3><p id="svgModeHelp">Mide la tela ocupada y el espacio libre.</p></div></div>
 <label class="svg-field">Tela para peso y valoración<select id="svgMaterial"><option value="">Sin especificar · solo áreas y porcentajes</option></select></label>
 <label class="svg-field" id="svgLayersLabel">Capas del lienzo<input id="svgLayers" type="number" min="1" step="1" value="1"></label>
 <div id="svgOrderFields" hidden><label class="svg-field">Prendas solicitadas<input id="svgQuantity" type="number" min="1" step="1" inputmode="numeric"></label><label class="svg-rounding"><input id="svgRounded" type="checkbox"><span><strong>Completar capas · redondeo</strong><small>Repite el plano completo hasta cubrir el pedido.</small></span></label><div class="svg-allocation" id="svgAllocation" aria-live="polite"></div></div>
 <p class="svg-field-note" id="svgCapacityNote" hidden>La cantidad por capa es una declaración del usuario. El residual se comprueba con los moldes de la talla seleccionada.</p></section></div></form></div>
 <footer class="svg-dialog-footer"><p id="svgPlanMessage" role="status" aria-live="polite"></p><div><button type="button" id="svgPlanCancel" class="svg-btn">Cerrar</button><button type="submit" form="svgPlanForm" id="svgPlanSubmit" class="svg-btn svg-btn-primary" hidden><span>Evaluar plano</span></button></div></footer>`;
 d.querySelector('#svgPlanClose').append(icon('close'));d.querySelector('#svgPlaceholderIcon').append(icon('plan'));
 d.addEventListener('keydown',e=>{if(['Escape','Tab'].includes(e.key))e.stopPropagation();});document.body.append(d);return d;
}
