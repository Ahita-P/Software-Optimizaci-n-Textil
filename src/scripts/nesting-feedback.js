(function(root) {
  'use strict';
  function messageForLog(message) {
    if (/Consolidando reporte|Verificando|validaci.n geom.trica/i.test(message)) return 'Comprobando medidas y cantidades';
    if (/Franja sobrante|corte recto/i.test(message)) return 'Separando la franja que vuelve al rollo';
    if (/2DA ETAPA|Probando.*relleno|sets de "|huecos libres/i.test(message)) return 'Buscando espacio para prendas de rescate';
    if (/R15 Pre|pre-acoplad|acoplados|Super-Molde/i.test(message)) return 'Uniendo los bordes de corte compartido';
    if (/candidato|punto medio|Estimaci.n inicial|sets \(/i.test(message)) return 'Acomodando prendas completas';
    if (/Expandiendo|Particionando|Ancla .nico/i.test(message)) return 'Preparando moldes y telas';
    return null;
  }
  var state='idle', timer=null, started=0;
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
    messageForLog:messageForLog,
    start:function() {
      clearInterval(timer);started=performance.now();
      render('running','Preparando moldes y telas','Revisamos los contornos y las medidas de tu pedido.');
      tick();timer=setInterval(tick,1000);
    },
    ingest:function(message) {
      if(state!=='running')return;
      var title=messageForLog(String(message));
      if(title && $('dockProcessTitle') && $('dockProcessTitle').textContent!==title) $('dockProcessTitle').textContent=title;
      var description='Respetamos las medidas, el hilo y las reglas que elegiste.';
      if($('dockProcessMessage') && $('dockProcessMessage').textContent!==description) $('dockProcessMessage').textContent=description;
    },
    saving:function() { if(state==='running' && $('dockProcessTitle')) $('dockProcessTitle').textContent='Guardando tu resultado en el historial'; },
    end:function(next, description) {
      if(timer!==null)tick();clearInterval(timer);timer=null;
      render(next,next==='done'?'Tu plan de corte está listo':next==='cancelled'?'Proceso detenido':'Revisa tu configuración',description || (next==='done'?'Puedes revisar las plantillas y sus repeticiones.':'Puedes consultar el detalle del proceso.'));
    }
  };
  root.DoliopNestingFeedback=api;
  if(typeof module!=='undefined' && module.exports)module.exports={messageForLog:messageForLog};
  if(!root.document)return;
  root.document.addEventListener('DOMContentLoaded',function() {
    var button=$('openProcessLog'),dialog=$('processLogDialog');
    if(button && dialog) {
      button.onclick=function(){dialog.showModal();};
      $('closeProcessLog').onclick=function(){dialog.close();};
    }
  });
})(typeof globalThis!=='undefined'?globalThis:this);
