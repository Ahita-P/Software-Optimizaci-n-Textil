export function engineLabel(data = {}) {
  const info = data.engine_info;
  if (info?.backend && typeof info.display_name === 'string' && info.display_name.trim()) return info.display_name;
  const id = data.engine;
  if (id === 'deepnest') return 'Deepnest · registro anterior';
  if (id === 'svgnest') return 'SVGnest · registro anterior';
  return id || 'No registrado';
}

export function engineExplanation(data = {}) {
  if(data.source?.kind==='svg_importado')return 'El SVG conserva su acomodo original. Solo el residual, cuando hace falta, utiliza los moldes y las reglas de la talla seleccionada.';
  if (data.engine_info?.backend === 'svgnest-js') return 'Modo de SVGnest utilizado para buscar el acomodo. Se mantiene durante toda la ejecución.';
  return 'Nombre guardado en esta ejecución. Este registro no identifica la implementación geométrica utilizada.';
}
