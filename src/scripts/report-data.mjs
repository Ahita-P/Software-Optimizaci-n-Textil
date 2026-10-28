import { engineLabel, engineExplanation } from './engine-description.mjs';
import './currency.js';
import './nesting-canvases.js';
export const money = value => globalThis.DoliopCurrency.format(value);
export const states = { COMPLETADO:'Completado', ERROR:'Con error', CANCELADO:'Cancelado', DETENIDO:'Detenido', EN_CURSO:'Sin finalizar' };
export const number = (v, digits=2) => v == null || !Number.isFinite(Number(v)) ? 'No registrado' : Number(v).toLocaleString('es-PE',{maximumFractionDigits:digits});
export function date(value) {
  if (!value) return 'No registrada';
  const d = new Date(/(?:Z|[+-]\d\d:\d\d)$/.test(value) ? value : value.replace(' ','T')+'Z');
  return Number.isNaN(d.getTime()) ? value : d.toLocaleString('es-PE',{dateStyle:'medium',timeStyle:'short'});
}
export const bool = value => value == null ? 'No registrado' : value ? 'Sí' : 'No';
export const fabricName = key => ({principal:'Tela principal',secundaria:'Tela secundaria'}[key] || key);
export const templateName = t => t.origin==='svg_importado'?'Plano importado':t.kind === 'residual' ? 'Corte residual' : t.kind === 'estandar' ? 'Corte estándar' : 'Plano de corte';
export function normalize(detail) {
  const {row,data,plan}=detail, snap=data.snapshot||{};
  const templates=(data.templates||[]).map((t,i)=>({...t,index:i,name:t.name||data.materials?.[t.fabric]?.name||snap.templates?.[i]?.name||fabricName(t.fabric)}));
  return {...detail,analysisOnly:!!data.source?.analysis_only,imported:!!data.source,templates,requests:data.requests||[],warnings:snap.warnings||data.warnings||[],logs:data.logs||[],
    reports:snap.materialReports||[],bindings:plan?.bindings||data.bindings||[],
    title:row.producto, size:row.talla, status:states[row.estado]||row.estado,
    layers:templates.reduce((n,t)=>n+(t.repetitions||0),0),
    rescue:snap.rescueUnits ?? null,
    rules:ruleRows(data),
    summary:[...(data.source?.analysis_only?[['Tipo','Análisis de SVG'],['Contornos',number(data.source.contours,0)]]:[['Solicitadas',number(row.solicitadas,0)],['Prendas completas',row.estado==='COMPLETADO'?number(row.producidas,0):'Sin resultado']]),
      ['Plantillas distintas',number(templates.length,0)],['Capas totales',number(templates.reduce((n,t)=>n+(t.repetitions||0),0),0)],
      ['Aprovechamiento',row.aprovechamiento==null?'No registrado':number(row.aprovechamiento)+' %'],
      ['Rescate completo',number(snap.rescueUnits,0)],['Tiempo de cálculo',row.duracion_ms==null?'No registrado':number(row.duracion_ms/1000)+' s']]
  };
}
export function ruleRows(data) {
  if(data.source?.kind==='svg_importado')return [['Origen',data.source.filename],['Distribución','Posiciones originales conservadas'],
    ...(data.source.analysis_only?[['Evaluación','Áreas del lienzo completo']]:[['Capacidad por capa',number(data.source.capacity,0)+' prendas · declarada'],['Completar capas',bool(data.rounded)],['Residual',data.templates?.some(t=>t.origin==='motor_residual')?'Generado con los moldes de la talla':'No necesario']])];
  const c=data.config||{}, rotations=n=> n==null?'No registrado':`${n} giros`;
  return [
    ['Motor',engineLabel(data)],['Iteraciones',number(data.iterations,0)],['Separación entre moldes',data.spacing_mm==null?'No registrada':number(data.spacing_mm/10,4)+' cm'],
    ['Redondeo de capas / MCM',bool(data.rounded)],[c.r15_version?.startsWith('armonica-')?'Disposición armónica R15':'Corte compartido R15',bool(data.r15)],
    ['Borde recto mínimo',c.r15_min_edge_length_mm==null?'No registrado':number(c.r15_min_edge_length_mm)+' mm'],
    ['Acoplamiento en cascada',bool(c.r15_activar_cascada)],['R15 en rescate',bool(c.r15_relleno_activo)],
    ['Rotaciones de la prenda principal',rotations(c.rotations)],['Rotaciones del rescate',rotations(c.rotacionesRelleno)],
    ['Búsqueda de rescate',data.requests?.every(r=>r.priority!==2)?'Desactivada':c.buscarMaximoRelleno==null?'No registrada':c.buscarMaximoRelleno?'Máxima capacidad':'Cantidad fija: '+number(c.cantidadFijaRelleno,0)],
    ['Devolución de franja al rollo',c.franja_devolucion_min_pct==null?'No registrada':number(c.franja_devolucion_min_pct)+'% mínimo'+(c.franja_solo_una_capa?' · solo 1 capa':c.franja_solo_una_capa===false?' · todas las capas':'')],
    ['Orientación del acomodo',({auto:'Automático',top:'Superior',bottom:'Inferior · lienzo fijo',left:'Izquierda',right:'Derecha'})[c.orientacion_acomodo||'auto']||'No registrada'],
    ...(c.r15_activo&&'r16_encaje_armonico' in c?[['Optimizar giros y encaje',bool(c.r16_encaje_armonico)]]:[])
  ];
}
export function canvasRows(c) {
  if(c.measurement==='gross'){
    const useful=globalThis.DoliopCanvases.geometry(c);
    return [['Tamaño total del lienzo',number(c.ancho)+' × '+number(c.largo)+' cm'],['Área útil',number(useful.ancho)+' × '+number(useful.largo)+' cm'],
      ['Margen en cada lateral',number(c.usarOrillos?c.lateral:0)+' cm'],['Margen superior',number(c.superior)+' cm'],['Margen inferior',number(c.inferior)+' cm'],
      ['Respetar hilo',bool(c.respetarHilo)],['Sentido del hilo',c.hilo||'No registrado'],['Usar orillos',bool(c.usarOrillos)]];
  }
  if(c.measurement==='useful')return [['Área útil',number(c.ancho)+' × '+number(c.largo)+' cm'],
    ['Tela con márgenes',number(c.ancho+(c.usarOrillos?c.lateral:0))+' × '+number(c.largo+c.superior+c.inferior)+' cm'],
    ['Margen lateral total',number(c.lateral)+' cm'],['Margen superior',number(c.superior)+' cm'],['Margen inferior',number(c.inferior)+' cm'],
    ['Respetar hilo',bool(c.respetarHilo)],['Sentido del hilo',c.hilo||'No registrado'],['Usar orillos',bool(c.usarOrillos)]];
  return [['Ancho bruto',number(c.ancho)+' cm'],['Largo disponible',number(c.largo)+' cm'],['Separación del lienzo',number(c.padding)+' cm'],
    ['Margen lateral',number(c.lateral)+' cm'],['Margen superior',number(c.superior)+' cm'],['Margen inferior',number(c.inferior)+' cm'],
    ['Respetar hilo',bool(c.respetarHilo)],['Sentido del hilo',c.hilo||'No registrado'],['Usar orillos',bool(c.usarOrillos)]];
}
export function consumptionTable(report){
  return {headers:['Rollo / Tela','Antes','Consumido','Después'],rows:(report.consumption||[]).map(r=>[
    (r.lote||'Rollo #'+r.idRollo)+' / '+r.material_nombre,number(r.restante_antes,3)+' m',number(r.metros,3)+' m',number(r.restante_despues,3)+' m'])};
}
export function rulesTable(data) {
  if(data.source)return {headers:['Decisión','Configuración'],rows:ruleRows(data)};
  const rows=ruleRows(data),c=data.config||{};
  const help=[
    engineExplanation(data),
    'Número de intentos de mejora configurados.',
    c.spacing_policy==='all-pieces-1'?'Distancia mínima entre todas las piezas, también dentro de los grupos R15. Con cero se permite contacto.':'Separación configurada en esta ejecución. Los registros anteriores pueden conservar bordes unidos por R15.',
    'Puede añadir prendas para completar capas y coordinar las telas.',
    'Une bordes rectos compatibles para recorrer una línea de corte compartida.',
    'Longitud mínima de un borde para poder compartirlo.',
    'Permite agrupar más de dos piezas con bordes compatibles.',
    'Extiende el corte compartido a las prendas de rescate.',
    'Giros posibles, sujetos también al sentido del hilo de cada tela.',
    'Giros permitidos para ocupar espacios con la prenda de rescate.',
    'Añade otra prenda en los huecos del acomodo principal.',
    (c.franja_solo_una_capa?'Solo en planos de 1 capa; con varias capas se utiliza el largo completo. ':c.franja_solo_una_capa===false?'El plano se acorta en todas sus capas; consumo y franja conservada se multiplican por las capas. ':'')+(c.franja_devolucion_min_pct===0?'Conserva en el rollo cualquier franja horizontal libre después del corte.':'Porcentaje mínimo del largo útil para devolver una franja horizontal libre al rollo.'),
    c.orientacion_acomodo&&c.orientacion_acomodo!=='auto'?(c.franja_solo_una_capa?'Concentra P1 hacia el borde elegido. En rollos de una capa, el rescate no alarga P1; con varias capas puede ocupar todo el largo.':'En rollos, prioriza reducir el largo y el rescate no alarga P1. En lienzos fijos, concentra el acomodo hacia el borde elegido.'):'Conserva el criterio anterior de búsqueda.'
  ];
  rows[3][0]='Completar capas';rows[4][0]=c.r15_version?.startsWith('armonica-')?'Disposición armónica':'Compartir bordes de corte';rows[6][0]='Agrupar piezas consecutivas';rows[7][0]='Compartir bordes en rescate';
  if(c.r15_version?.startsWith('armonica-'))help[4]='Organiza P1 en filas y conjuntos repetibles, conservando los supermoldes válidos. Prioriza el orden de corte y puede consumir más tela que un acomodo libre.';
  if(c.spacing_policy==='all-pieces-1'){
    rows[7][0]='Agrupar piezas de rescate';help[7]='Agrupa moldes compatibles del rescate manteniendo la separación elegida.';
  }
  help.push('Elige giros permitidos y acerca contornos conservando el orden armónico y las uniones protegidas.');
  const disabledRescue=data.requests?.every(r=>r.priority!==2);
  return {headers:['Decisión','Configuración','Qué significa'],rows:rows.map((r,i)=>[...r,help[i]]).filter((_,i)=>!(disabledRescue&&[7,9].includes(i))&&!(data.r15===false&&[5,6,7].includes(i)))};
}
export function templateRows(t) {
  return [['Lienzo útil',`${number(t.width_mm/10)} × ${number(t.height_mm/10)} cm`],['Largo útil de corte',t.cut_mm==null?'No registrado':number(t.cut_mm/10)+' cm'],
    ['Corte bruto con márgenes',t.gross_cut_cm==null?'No registrado':number(t.gross_width_cm)+' × '+number(t.gross_cut_cm)+' cm'],
    ['Capas',number(t.repetitions,0)],...(t.units>0?[['Prendas por capa',number(t.units,0)]]:[]),...(t.rescue>0?[['Rescate por capa',number(t.rescue,0)]]:[]),
    ['Consumo bruto previsto',t.gross_cut_cm==null?'No registrado':number(t.gross_cut_cm*t.repetitions/100,3)+' m'],
    ['Aprovechamiento',t.efficiency==null?'No registrado':number(t.efficiency)+' %']];
}
export function outcome(r) {
  if(r.analysisOnly&&r.row.estado==='COMPLETADO')return {title:'Tu plano ha sido evaluado',text:'Se midió el área de las piezas y el espacio libre, conservando la distribución original. Este análisis no declara producción de prendas.'};
  if(r.row.estado!=='COMPLETADO')return {title:'Este cálculo no tiene un resultado completo',text:r.row.error_mensaje||'Revisa el registro del motor antes de preparar un nuevo corte.'};
  if(r.row.producidas==null||r.row.solicitadas==null)return {title:'Resultado conservado',text:'Este registro anterior no contiene todas las cantidades necesarias para comparar el pedido.'};
  const delta=r.row.producidas-r.row.solicitadas;
  return {title:delta===0?'Tu pedido queda cubierto, sin prendas extra':delta>0?'El pedido está cubierto con prendas adicionales':'El resultado no cubre todo el pedido',
    text:delta===0?`${number(r.row.producidas,0)} prendas previstas para ${number(r.row.solicitadas,0)} solicitadas.`:delta>0?`${number(delta,0)} prendas adicionales al completar las capas.`:`Faltan ${number(-delta,0)} prendas para completar el pedido.`};
}
export function orderComparison(r) {
  if(r.analysisOnly)return {headers:['Plano','Contornos','Capas'],rows:[[r.title,number(r.data.source.contours,0),number(r.layers,0)]]};
  const rows=[[r.title+' · principal',number(r.row.solicitadas,0),r.row.estado==='COMPLETADO'?number(r.row.producidas,0):'Sin resultado',r.row.estado!=='COMPLETADO'?'Sin completar':r.row.producidas==null||r.row.solicitadas==null?'No registrado':r.row.producidas===r.row.solicitadas?'Pedido exacto':(r.row.producidas>r.row.solicitadas?'+':'')+number(r.row.producidas-r.row.solicitadas,0)]];
  const rescue=r.requests.find(q=>q.priority===2);
  if(rescue)rows.push([rescue.name+' · rescate',rescue.quantity===0?'Máximo posible':number(rescue.quantity,0),r.row.estado==='COMPLETADO'&&r.rescue===0?'Sin adicionales':number(r.rescue,0),rescue.quantity===0?(r.rescue===0?'Solo producción principal':'Aprovecha sobrantes'):r.rescue==null?'No registrado':r.rescue>=rescue.quantity?'Meta alcanzada':number(rescue.quantity-r.rescue,0)+' pendientes']);
  return {headers:['Prenda','Pedido (u.)','Previstas (u.)','Balance'],rows};
}
export function productionTable(r) {
  if(r.analysisOnly)return {headers:['Plano','Dimensiones','Capas'],rows:r.templates.map(t=>[templateName(t),number(t.width_mm/10)+' × '+number(t.height_mm/10)+' cm',number(t.repetitions,0)])};
  return {headers:['Tela / plantilla','Prendas por capa','Capas','Total en esta tela'],rows:r.templates.map(t=>[`${fabricName(t.fabric)} · ${t.name} / ${templateName(t)}`,number(t.units,0),number(t.repetitions,0),t.units==null||t.repetitions==null?'No registrado':number(t.units*t.repetitions,0)+' u.'])};
}
export function materialStory(material,templates,rescueEnabled) {
  const p=material.material_util?.prendas_efectivas||{}, rescue=material.material_util?.remanente_recuperado||{}, waste=material.residuos_merma||{}, total=material.total_cortado||{};
  const useful=material.material_util?.subtotal_aprovechable?.porcentaje;
  const before=material.comparativa_eficiencia?.residuo_bruto||{},after=material.comparativa_eficiencia?.residuo_final||{};
  const diff=(a,b,unit,inverse=false)=>a==null||b==null?'No registrado':Math.abs(a-b)<.00001?'Sin cambio':number(Math.abs(b-a),3)+' '+unit+' '+((b>a)!==inverse?'más':'menos');
  const areaRow=(label,v)=>[label,number(v.area_m2,3),number(v.peso_kg,3),number(v.costo_usd)];
  const selected=templates.filter(t=>t.fabric===material.fabric_id);
  const gross=selected.length&&selected.every(t=>t.gross_cut_cm!=null)?selected.reduce((sum,t)=>sum+t.gross_cut_cm*t.repetitions/100,0):null;
  const returned=material.devuelto_al_rollo||{};
  return {name:material.material_nombre||fabricName(material.fabric_id),
    intro:useful==null?'Este registro no conserva el porcentaje de aprovechamiento.':`De cada 100 cm² del área útil del lienzo, ${number(useful,1)} cm² se convierten en piezas y ${number(waste.porcentaje,1)} cm² quedan como merma.`,
    useful, waste:waste.porcentaje, rescue:rescue.porcentaje,
    composition:{headers:['Destino de la tela','Área (m²)','Peso (kg)','Costo (S/)'],rows:[areaRow('Prenda principal',p),...(rescueEnabled?[areaRow('Prenda de rescate',rescue)]:[]),areaRow('Merma sin aprovechar',waste),areaRow('Total del área útil cortada',total)]},
    consumption:[['Metraje bruto a preparar',gross==null?'No registrado':number(gross,3)+' m'],['Metraje del área útil cortada',total.longitud_m==null?'No registrado':number(total.longitud_m,3)+' m'],['Precio aplicado en este cálculo',material.precio_por_m2==null?'No registrado':money(material.precio_por_m2)+' / m²']],
    comparison:rescueEnabled&&material.comparativa_eficiencia?{headers:['Indicador','Sin rescate','Con rescate','Cambio'],rows:[
      ['Aprovechamiento',number(before.aprovechamiento_bruto_pct)+' %',number(after.aprovechamiento_final_pct)+' %',diff(before.aprovechamiento_bruto_pct,after.aprovechamiento_final_pct,'puntos')],
      ['Merma',number(before.area_m2,3)+' m²',number(after.area_m2,3)+' m²',diff(before.area_m2,after.area_m2,'m²')],
      ['Costo de la merma',money(before.costo_usd),money(after.costo_usd),diff(before.costo_usd,after.costo_usd,'soles')]]}:null,
    returnNote:returned.area_m2>0?`${number(returned.area_m2,3)} m² quedan en una franja sin cortar (${number(returned.longitud_m,3)} m equivalentes). No se suman a la merma del corte.`:'No se obtuvo una franja sin cortar para devolver al rollo.',
    shared:material.corte_compartido_r15?.longitud_compartida_m>0?`${number(material.corte_compartido_r15.longitud_compartida_m)} m de borde compartido entre piezas. `+(material.corte_compartido_r15.referencia_interna?'La línea interna indica la unión de los moldes y se conserva como referencia.':'Permite recorrer una misma línea de corte para ambas piezas.'):null,
    costNote:'El costo corresponde al área útil calculada por el motor, incluidos sus retazos. El metraje bruto también incluye los márgenes del lienzo; no representa una salida de inventario.'};
}
