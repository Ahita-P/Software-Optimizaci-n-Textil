import {appearanceLabel} from '../services/textile-appearance.mjs';
const $=id=>document.getElementById(id);
export function setupAppearance(prefix, roll=false) {
  let materialDefaults={};
  const host=document.createElement('fieldset');host.className='textile-appearance';
  host.innerHTML=`<legend>Aspecto de la tela</legend>${roll?`<label class="textile-inherit"><input type="checkbox" id="${prefix}Inherit" checked> Usar el color y estampado del material</label>`:''}
    <div class="form-grid-2"><div class="form-row"><label class="form-label" for="${prefix}ColorTextil">Color predominante de la tela</label><input class="form-input" id="${prefix}ColorTextil" maxlength="120" placeholder="Nombre o referencia del color"></div>
    <div class="form-row"><label class="form-label" for="${prefix}Acabado">Presentación</label><select class="form-select" id="${prefix}Acabado"><option value="sin_definir">Sin definir</option><option value="liso">Lisa</option><option value="estampado">Estampada</option></select></div></div>
    <div class="form-row"><label class="form-label" for="${prefix}Estampado">Nombre o referencia del estampado</label><input class="form-input" id="${prefix}Estampado" maxlength="200" placeholder="Diseño o código del estampado"></div><p class="stock-panel-hint" id="${prefix}AppearanceHint"></p>`;
  $(roll?'rollFormError':'materialUsageNote').before(host);
  const sync=()=>{
    const inherited=roll&&$(prefix+'Inherit').checked;
    const plain=$(prefix+'Acabado').value==='liso';
    if(plain)$(prefix+'Estampado').value='';
    $(prefix+'Estampado').closest('.form-row').hidden=plain;
    for(const key of ['ColorTextil','Acabado','Estampado'])$(prefix+key).disabled=!!inherited||(key==='Estampado'&&$(prefix+'Acabado').value==='liso');
  };
  const populate=value=>{$(prefix+'ColorTextil').value=value.color_textil||'';$(prefix+'Acabado').value=value.acabado||'sin_definir';$(prefix+'Estampado').value=value.estampado||'';};
  $(prefix+'Acabado').addEventListener('change',sync);if(roll)$(prefix+'Inherit').addEventListener('change',()=>{if($(prefix+'Inherit').checked)populate(materialDefaults);sync();});
  return {
    load(data={},material={}) {
      materialDefaults=material;
      if(roll)$(prefix+'Inherit').checked=data.acabado==null&&data.color_textil==null&&data.estampado==null;
      const actual=roll&&$(prefix+'Inherit').checked?material:data;
      populate(actual);
      $(prefix+'AppearanceHint').textContent=roll?'Ficha del material: '+appearanceLabel(material)+'. Puedes definir un aspecto propio para este rollo.':'Estos datos describen la tela real. El color de identificación de la interfaz se mantiene separado.';sync();
    },
    read(){return roll&&$(prefix+'Inherit').checked?{color_textil:null,acabado:null,estampado:null}:{color_textil:$(prefix+'ColorTextil').value,acabado:$(prefix+'Acabado').value,estampado:$(prefix+'Estampado').value};}
  };
}
