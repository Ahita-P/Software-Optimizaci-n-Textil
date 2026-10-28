/* Small, illustrative explanations next to the actual rule controls. */
const examples = [
  {
    control:'inputReturnStripThreshold', title:'La franja horizontal libre permanece en el rollo',
    description:'El corte cruza todo el ancho sin tocar ninguna pieza. Los huecos internos se aprovechan mediante rescate.',
    drawing:'<rect class="guide" x="25" y="12" width="155" height="126"/><path class="muted-piece" d="M35 22h55v62H35l10-30Z"/><path class="piece" d="M101 22h66v62h-66l10-30Z"/><path class="highlight" d="M25 92h155" stroke-dasharray="4 3"/><rect class="muted-piece" x="26" y="94" width="153" height="43"/><path class="guide" d="M184 92h20m-20 26h20"/><text x="210" y="89">Corte horizontal</text><text x="210" y="122">Vuelve al rollo</text>'
  },
  {
    control: 'chkR15', title: 'Filas repetibles con parejas y bordes alineados',
    description: 'Repite motivos y mantiene parejas compatibles para facilitar el marcado y el corte del plano completo.',
    drawing: '<text x="72" y="18" text-anchor="middle">Acomodo libre</text><text x="268" y="18" text-anchor="middle">Filas y conjuntos</text><g class="muted-piece"><path d="M20 37h28v35H20l6-17Z" transform="rotate(-15 34 55)"/><path d="M79 40h28l-6 17 6 18H79Z" transform="rotate(18 93 57)"/><path d="M36 92h28v35H36l6-17Z" transform="rotate(12 50 110)"/><path d="M100 91h28l-6 17 6 18H100Z" transform="rotate(-16 114 108)"/></g><path class="guide" d="M150 78h28m-6-5 6 5-6 5"/><g class="piece"><path d="M240 38h28v35h-28l6-17Zm28 0h28l-6 17 6 18h-28Z"/><path d="M240 88h28v35h-28l6-17Zm28 0h28l-6 17 6 18h-28Z"/></g><path class="highlight" d="M268 38v35m0 15v35"/>'
  },
  {
    control: 'chkRedondeoLienzo', title: 'Dos telas producen seis prendas completas',
    description: 'Ejemplo: 2 prendas por capa × 3 capas y 3 prendas por capa × 2 capas producen 6 conjuntos completos.',
    drawing: '<text x="15" y="20">Tela 1 · 2 por capa</text><text x="193" y="20">Tela 2 · 3 por capa</text><g class="muted-piece"><rect x="15" y="37" width="125" height="27" rx="4"/><rect x="15" y="68" width="125" height="27" rx="4"/><rect x="15" y="99" width="125" height="27" rx="4"/></g><g class="piece"><rect x="193" y="52" width="135" height="27" rx="4"/><rect x="193" y="84" width="135" height="27" rx="4"/></g><g class="guide"><path d="M77 37v27m0 4v27m0 4v27M238 52v27m45-27v27m-45 5v27m45-27v27"/></g><text class="example-result" x="165" y="82" text-anchor="middle">=</text>'
  },
  {
    control: 'selProductoRelleno', title: 'Piezas pequeñas ocupan el espacio sobrante entre las prendas principales',
    description: 'Primero se acomoda la prenda principal. Después, las piezas de rescate ocupan los espacios disponibles.',
    drawing: '<rect class="guide" x="18" y="15" width="294" height="110" rx="5" stroke-dasharray="4 4"/><path class="muted-piece" d="M26 24H92L85 55L112 116H26Z"/><path class="muted-piece" d="M123 24H181V116H123L108 72Z"/><path class="muted-piece" d="M191 24H238L262 65H191Z"/><g class="piece"><path d="M198 82Q208 70 218 82L223 113H193Z"/><path d="M238 82Q248 70 258 82L263 113H233Z"/><path d="M276 35Q286 23 296 35L301 65H271Z"/></g><text x="330" y="49">Prenda principal</text><path class="guide" d="M315 45h9"/><text class="example-result" x="330" y="95">Piezas de rescate</text><path class="highlight" d="M315 91h9"/>'
  },
  {
    control: 'selMotor', title: 'Comparación de posiciones para acercar las piezas sin superponerlas',
    description: 'El motor compara posiciones y giros permitidos para buscar un acomodo con menos espacio sobrante.',
    drawing: '<text x="78" y="20" text-anchor="middle">Explorar posiciones</text><rect class="guide" x="20" y="35" width="118" height="90" rx="4" stroke-dasharray="3 4"/><path class="muted-piece" d="M33 50h35v52H33Z"/><path class="muted-piece" d="M96 47h30v28H96Z"/><path class="muted-piece" d="M89 91h30v28H89Z"/><path class="guide" d="M157 80h26m-6-5 6 5-6 5"/><text x="269" y="20" text-anchor="middle">Acomodar las piezas</text><rect class="guide" x="211" y="35" width="118" height="90" rx="4"/><path class="piece" d="M222 46h35v52h-35Z"/><path class="piece" d="M262 46h30v28h-30Z"/><path class="piece" d="M262 79h30v28h-30Z"/>'
  },
  {
    control: 'inputSpacing', title: 'Separación entre piezas y giros compatibles con el hilo de la tela',
    description: 'Distancia mínima entre todas las piezas, también dentro de los grupos R15. Con 0 cm se permite unir bordes. Los giros respetan el hilo de la tela.',
    drawing: '<path class="muted-piece" d="M30 35h50v65H30Z"/><path class="piece" d="M104 35h50v65h-50Z"/><path class="guide" d="M80 115h24m-19-4-5 4 5 4m14-8 5 4-5 4"/><text x="92" y="137" text-anchor="middle">Separación</text><path class="guide" d="M205 25v96m35-96v96m35-96v96m35-96v96" stroke-dasharray="2 5"/><path class="piece" d="M216 39h31v49h-31l8-24Z"/><path class="piece" d="M270 88h31V39h-31l8 24Z"/><path class="highlight" d="M232 49v28m-3-5 3 5 3-5M286 78V50m-3 5 3-5 3 5"/><text x="260" y="137" text-anchor="middle">0° y 180° · ejemplo</text>'
  }
];

examples.forEach((example) => {
  const control = document.getElementById(example.control);
  const card = control?.closest('.rule-bento-card');
  if (!card) return;
  const figure = document.createElement('figure');
  figure.className = 'rule-example';
  const wide = example.control === 'selProductoRelleno';
  figure.innerHTML = '<svg viewBox="0 0 ' + (wide ? 460 : 350) + ' 150" role="img" aria-label="' + example.title + '">' + example.drawing + '</svg><figcaption><div></div><span>Ejemplo ilustrativo · el resultado depende de tus moldes.</span></figcaption>';
  const caption = figure.querySelector('figcaption div');
  function update() {
    let enabled = control.type !== 'checkbox' || control.checked;
    if (example.control === 'selProductoRelleno') enabled = Boolean(control.value);
    figure.classList.toggle('is-disabled', !enabled);
    caption.textContent = enabled ? example.description : 'Regla desactivada. Actívala para aplicar este comportamiento al corte.';
    if(example.control==='chkR15'&&!enabled)caption.textContent='Máximo aprovechamiento: el motor puede intercalar piezas y prioriza reducir el consumo de tela.';
    if (example.control === 'inputSpacing') caption.textContent = control.value + ' cm entre piezas · ' + document.getElementById('selRotaciones').selectedOptions[0].textContent + '. ' + example.description;
  }
  card.children[0].after(figure);
  control.addEventListener('input', update);
  control.addEventListener('change', update);
  if (example.control === 'inputSpacing') document.getElementById('selRotaciones').addEventListener('change', update);
  document.addEventListener('DOMContentLoaded', update, { once: true });
  update();
});
