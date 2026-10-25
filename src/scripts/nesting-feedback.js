(function(root) {
  'use strict';
  function messageForLog(message) {
    if (/R16|optimizando giros/i.test(message)) return 'Optimizando giros y encaje';
    if (/Evaluando el plano SVG original/i.test(message)) return 'Midiendo tu plano original';
    if (/Calculando únicamente el residual/i.test(message)) return 'Acomodando prendas completas';
    if (/Análisis completado/i.test(message)) return 'Comprobando medidas y cantidades';
    if (/Consolidando reporte|Verificando|validaci.n geom.trica/i.test(message)) return 'Comprobando medidas y cantidades';
    if (/corte recto/i.test(message)) return 'Separando la franja que vuelve al rollo';
    if (/Franja sobrante|sin devoluci.n al rollo/i.test(message)) return 'Comprobando medidas y cantidades';
    if (/2DA ETAPA|Probando.*relleno|sets de "|huecos libres/i.test(message)) return 'Buscando espacio para prendas de rescate';
    if (/Disposici.n arm.nica/i.test(message)) return 'Organizando filas y conjuntos de corte';
    if (/R15 Pre|pre-acoplad|acoplados|Super-Molde/i.test(message)) return 'Uniendo los bordes de corte compartido';
    if (/candidato|punto medio|Estimaci.n inicial|sets \(/i.test(message)) return 'Acomodando prendas completas';
    if (/Expandiendo|Particionando|Ancla .nico/i.test(message)) return 'Preparando moldes y telas';
    return null;
  }
  var state='idle', timer=null, started=0;
  var descriptions={
    'Optimizando giros y encaje':'Elegimos los giros permitidos que convienen a tus piezas y acercamos sus contornos conservando el orden de corte.',
    'Organizando filas y conjuntos de corte':'Repetimos motivos y conservamos parejas compatibles para facilitar el marcado y el corte.',
    'Midiendo tu plano original':'Conservamos las posiciones del SVG y calculamos sus áreas en medidas reales.',
    'Preparando moldes y telas':'Revisamos los contornos y las medidas de tu pedido.',
    'Uniendo los bordes de corte compartido':'Buscamos costuras rectas que puedan compartir un recorrido de corte.',
    'Acomodando prendas completas':'Comparamos posiciones y giros para confirmar cuántas prendas caben por capa.',
    'Separando la franja que vuelve al rollo':'Calculamos el largo de corte y la tela que puede permanecer en el rollo.',
    'Buscando espacio para prendas de rescate':'Probamos conjuntos completos de prioridad 2 en los espacios disponibles.',
    'Comprobando medidas y cantidades':'Verificamos contornos, límites y que estén presentes todos los moldes del pedido.',
    'Guardando tu resultado en el historial':'Conservamos tus planos, cantidades y reglas en SQLite.'
  };
  function $(id) { return root.document && root.document.getElementById(id); }
  function render(next, title, description) {
    state=next;
    var card=$('dockProcessState'); if (!card) return;
    card.dataset.state=state;
    $('dockProcessTitle').textContent=title;
    $('dockProcessMessage').textContent=description;
    $('dockStatusTexto').textContent=state==='running' ? 'Optimizando tu corte' : title;
    $('dockProgressPct').textContent=state==='done' ? '100%' : state==='running' ? 'En curso' : '—';
    var bar=$('dockProgressTrack');
    bar.classList.toggle('is-running',state==='running');
    if (state==='running') bar.removeAttribute('aria-valuenow');
    else if(state==='done') bar.setAttribute('aria-valuenow','100');
    else bar.setAttribute('aria-valuenow','0');
    $('dockProgressBar').style.width=state==='done' ? '100%' : '0%';
  }
  function tick() {
    var seconds=Math.max(0,Math.floor((performance.now()-started)/1000));
    var label=seconds<60 ? seconds+' s' : Math.floor(seconds/60)+' min '+String(seconds%60).padStart(2,'0')+' s';
    if($('dockProcessElapsed')) $('dockProcessElapsed').textContent='Tiempo transcurrido · '+label;
  }
  var api={
    reset:function(){clearInterval(timer);timer=null;render('idle','Prepara tu corte','Elige una prenda, su cantidad y las reglas de acomodo.');
      if($('dockProcessElapsed'))$('dockProcessElapsed').textContent='';},
    messageForLog:messageForLog,
    start:function() {
      clearInterval(timer);started=performance.now();
      render('running','Preparando moldes y telas','Revisamos los contornos y las medidas de tu pedido.');
      tick();timer=setInterval(tick,1000);
    },
    ingest:function(message) {
      if(state!=='running')return;
      var title=descriptions[message]?message:messageForLog(String(message));
      if(title && $('dockProcessTitle') && $('dockProcessTitle').textContent!==title) $('dockProcessTitle').textContent=title;
      var description=descriptions[title]||'Respetamos las medidas, el hilo y las reglas que elegiste.';
      if($('dockProcessMessage') && $('dockProcessMessage').textContent!==description) $('dockProcessMessage').textContent=description;
    },
    saving:function() { if(state==='running' && $('dockProcessTitle')) $('dockProcessTitle').textContent='Guardando tu resultado en el historial'; },
    end:function(next, description) {
      if(timer!==null)tick();clearInterval(timer);timer=null;
      render(next,next==='done'?'Tu plan de corte está listo':next==='cancelled'?'Proceso detenido':'Revisa tu configuración',description || (next==='done'?'Puedes revisar las plantillas y sus capas.':'Puedes consultar el detalle del proceso.'));
    }
  };
  root.DoliopNestingFeedback=api;
  if(typeof module!=='undefined' && module.exports)module.exports={messageForLog:messageForLog};
  if(!root.document)return;
  root.document.addEventListener('DOMContentLoaded',function() {
    var dialog=$('processLogDialog');
    if(dialog) {
      ['openProcessLog','cutProcessLog'].forEach(function(id){var button=$(id);if(button)button.onclick=function(){dialog.showModal();};});
      $('closeProcessLog').onclick=function(){dialog.close();};
    }
  });
})(typeof globalThis!=='undefined'?globalThis:this);
