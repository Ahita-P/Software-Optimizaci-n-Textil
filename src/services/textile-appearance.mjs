const finishes = new Set(['sin_definir','liso','estampado']);
const clean = value => String(value ?? '').trim();
export function appearance(data = {}, inherit = false) {
  if (inherit && data.acabado == null && data.color_textil == null && data.estampado == null)
    return {color_textil:null,acabado:null,estampado:null};
  const acabado = data.acabado || 'sin_definir';
  if (!finishes.has(acabado)) throw Error('Selecciona si la tela es lisa, estampada o está pendiente de definir.');
  const color_textil=clean(data.color_textil), estampado=acabado==='liso'?'':clean(data.estampado);
  if (color_textil.length>120 || estampado.length>200) throw Error('El color admite hasta 120 caracteres y el estampado hasta 200.');
  return {color_textil,acabado,estampado};
}
export function appearanceLabel(data = {}) {
  const finish=data.acabado_efectivo ?? data.acabado;
  const print=data.estampado_efectivo ?? data.estampado;
  return [data.color_textil_efectivo ?? data.color_textil,
    finish==='liso'?'Lisa':finish==='estampado'?(print?'Estampado: '+print:'Estampada'):''].filter(Boolean).join(' · ') || 'Aspecto pendiente de definir';
}
