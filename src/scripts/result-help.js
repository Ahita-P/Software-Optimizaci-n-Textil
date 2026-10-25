(function(root) {
  'use strict';
  const notes={
    rescueEmpty:'El rescate solo incorpora prendas completas con todos sus moldes. En este resultado no se añadieron conjuntos completos. Se conserva la producción principal y se muestran su aprovechamiento, la merma y el consumo previsto; no se atribuye un ahorro al rescate.',
    rescueUnits:'Prendas completas de prioridad 2 previstas en todo el pedido. Incluye las capas de los planos. Si una prenda utiliza dos telas, se cuenta una sola vez. No incluye moldes sueltos ni prendas extra por redondeo.',
    recovered:'Área de las piezas de rescate que aprovechan la tela del corte. Incluye todos los planos y sus capas. La franja que permanece en el rollo se muestra por separado.',
    area:'Superficie útil de la tela destinada a cada fila, en metros cuadrados. Incluye las capas de los planos. Las cifras visibles se redondean; los totales usan las áreas originales antes de redondear.',
    materialPrimary:'Tela que se convierte en los moldes de la prenda principal (P1). La fila muestra su área, peso estimado y valor de material, incluyendo todas las capas. No incluye los moldes de rescate.',
    materialValue:'Área de esta fila × precio registrado por m² de la tela, expresado en soles. Es el valor del material de ese destino; no incluye mano de obra ni precio de venta. Se calcula con el área original y el importe visible se redondea a dos decimales.',
    price:'Precio por metro cuadrado conservado en esta ejecución, en soles. Se usa para valorar el material de cada destino. Cambiar el precio actual del catálogo no cambia el precio de un resultado ya guardado.',
    weight:'Peso estimado = área en m² × densidad registrada en kg/m². Se calcula por tela con su densidad y después se suman los pesos. Incluye las capas indicadas. No es un pesaje con balanza. Si no se conservó una densidad o un peso, se indica como no registrado.',
    recoveredValue:'Área de las piezas de rescate × precio registrado por m² para cada tela. Es el valor del material aprovechado en prendas adicionales, en soles. No representa ingresos, utilidad ni un reembolso; no incluye confección ni precio de venta.',
    gain:'Aprovechamiento con rescate menos aprovechamiento sin rescate, sobre la misma área útil cortada. Ejemplo: de 50 % a 65 % se muestra +15 %. Es la parte adicional del corte que se convierte en piezas; no un aumento relativo del 15 % sobre el valor inicial. Se suman las áreas y capas antes de dividir.',
    efficiency:'Área de las piezas principales y de rescate ÷ área útil realmente cortada × 100. Excluye los márgenes y la franja que permanece sin cortar en el rollo. Se calcula antes de redondear las cifras visibles.',
    fullEfficiency:'Área de las piezas ÷ área útil completa del lienzo configurado × 100. Este denominador sí incluye la franja sin cortar, por eso puede mostrar un porcentaje menor. Esa franja permanece en el rollo y no se cuenta como merma del corte.',
    shared:'Longitud de los bordes compartidos que registra la regla R15, incluidas las capas. Una misma línea puede servir para cortar ambas piezas. No equivale a metros de tela ahorrados ni a un tiempo de corte medido.',
    comparison:'Compara este mismo acomodo principal sin piezas de rescate y con ellas. No es una segunda ejecución del motor. Ambas barras utilizan la misma área útil cortada; la franja conservada y los márgenes quedan fuera de la comparación.',
    legacy:'Este registro no permite verificar que P1 conserve sus posiciones entre las vistas, o no conserva todas las áreas necesarias. Se muestra la distribución disponible, sin atribuirle una mejora comparativa ni prometer el mismo largo de corte.',
    waste:'Tela libre dentro del área útil cortada después de ubicar P1 y P2. Su valor usa el precio registrado por m². La franja que permanece en el rollo no se incluye como merma.',
    avoided:'Merma del mismo corte con P1 solamente menos merma después de añadir P2. Los kg son estimados según la densidad de cada tela. Este material se aprovecha en prendas de rescate; no se suma otra vez a la franja conservada.',
    returned:'Área útil de la franja horizontal libre que queda fuera de la línea de corte, según el umbral configurado. Permanece en el rollo. Se muestra aparte de las piezas de rescate y de la merma; excluye los márgenes.',
    gross:'Largo físico previsto para cada corte, incluidos los márgenes, multiplicado por sus capas. Es el metraje que debe revisarse al confirmar el corte. Dos planos que usan el mismo rollo comparten su inventario disponible.',
    cutValue:'Valor del área útil cortada, incluidas piezas y merma, al precio registrado por m². Excluye los márgenes. Es una estimación del material, no el costo completo de fabricación.',
    inventory:'El cálculo propone un consumo. La tela se descuenta del inventario al confirmar el corte, una sola vez. Reabrir el resultado o exportarlo no vuelve a descontar tela.',
    primary:'Prendas principales completas previstas para el pedido. Los extras por redondeo se indican aparte y no se cuentan como prendas de rescate. Una prenda que usa dos telas se cuenta una sola vez.',
    layers:'Una capa es una hoja o tendido de tela que utiliza este plano. El total suma las capas de todos los planos y telas; una capa puede contener varias prendas y una prenda puede requerir dos telas.',
    plane:'Las cifras de esta sección corresponden solo al plano seleccionado y a una capa, salvo la producción que indica explícitamente su multiplicación. El resumen superior corresponde a todo el pedido.',
    dimensions:'Dimensiones físicas totales y área útil del plano, separadas por los márgenes. La vista del SVG es proporcional y conserva la geometría de los moldes en milímetros.'
  };
  let tooltip,anchor,pinned=false,timer,placementFrame,serial=0;
  const registry=new WeakMap();
  function close() {
    clearTimeout(timer);cancelAnimationFrame(placementFrame);placementFrame=null;if(!tooltip)return;
    if(tooltip.hidePopover&&tooltip.matches(':popover-open'))tooltip.hidePopover();tooltip.hidden=true;
    anchor?.removeAttribute('aria-describedby');anchor?.setAttribute('aria-expanded','false');anchor=null;pinned=false;
  }
  function position() {
    if(!anchor||!tooltip||tooltip.hidden)return;
    const rect=anchor.getBoundingClientRect(),box=tooltip.getBoundingClientRect(),gap=9;
    if(!anchor.isConnected||rect.bottom<0||rect.top>innerHeight||rect.right<0||rect.left>innerWidth){close();return;}
    tooltip.style.left=Math.max(12,Math.min(rect.left,innerWidth-box.width-12))+'px';
    tooltip.style.top=Math.max(12,rect.bottom+gap+box.height>innerHeight?rect.top-box.height-gap:rect.bottom+gap)+'px';
  }
  function schedulePosition() {
    if(!anchor||placementFrame)return;
    placementFrame=requestAnimationFrame(()=>{placementFrame=null;position();});
  }
  function show(button) {
    clearTimeout(timer);
    if(!tooltip){
      tooltip=document.createElement('div');tooltip.className='result-help-popover';tooltip.id='result-help-'+(++serial);
      tooltip.setAttribute('role','tooltip');tooltip.setAttribute('popover','manual');document.body.append(tooltip);
      tooltip.addEventListener('pointerenter',()=>clearTimeout(timer));tooltip.addEventListener('pointerleave',deferClose);
    }
    if(anchor!==button){close();anchor=button;}
    const {title,text}=registry.get(button);
    const heading=document.createElement('strong'),body=document.createElement('p');heading.textContent=title;body.textContent=text;
    tooltip.replaceChildren(heading,body);tooltip.hidden=false;
    if(tooltip.showPopover&&!tooltip.matches(':popover-open'))tooltip.showPopover();
    button.setAttribute('aria-describedby',tooltip.id);button.setAttribute('aria-expanded','true');
    position();
  }
  function deferClose(){clearTimeout(timer);timer=setTimeout(()=>{if(!pinned&&document.activeElement!==anchor)close();},180);}
  function info(title,key,extra='') {
    const button=document.createElement('button');button.type='button';button.className='benefit-info';
    button.setAttribute('aria-label','Explicar: '+title);button.setAttribute('aria-expanded','false');
    button.innerHTML='<svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><circle cx="10" cy="10" r="7.5"/><path d="M10 9v5m0-8v1"/></svg>';
    registry.set(button,{title,text:(notes[key]||key)+(extra?' '+extra:'')});
    button.addEventListener('pointerenter',()=>show(button));button.addEventListener('pointerleave',deferClose);
    button.addEventListener('focus',()=>show(button));button.addEventListener('blur',()=>{pinned=false;deferClose();});
    button.addEventListener('click',()=>{if(anchor===button&&pinned){close();return;}show(button);pinned=true;});
    return button;
  }
  if(root.document){
    document.addEventListener('keydown',e=>{if(e.key==='Escape')close();});
    document.addEventListener('pointerdown',e=>{if(anchor&&!anchor.contains(e.target)&&!tooltip.contains(e.target))close();});
    document.addEventListener('scroll',e=>{if(tooltip&&!tooltip.contains(e.target))schedulePosition();},true);
    root.addEventListener('resize',schedulePosition);
  }
  root.DoliopResultHelp={info,close,notes};
})(typeof globalThis!=='undefined'?globalThis:this);
