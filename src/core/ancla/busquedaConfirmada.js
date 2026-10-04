/* A budget counts solver calls, not garments. Failed heuristics remain retryable. */
(function(root) {
  'use strict';
  var nt=root.NestingTextil=root.NestingTextil||{};
  async function buscarConfirmada(options) {
    var limit=options.limite, budget=options.presupuesto;
    if(!Number.isSafeInteger(limit)||limit<0||!Number.isSafeInteger(budget)||budget<1)throw new Error('Límites inválidos para explorar el acomodo.');
    if(!limit)return {capacidad:0,resultadoLayout:null,pruebas:0};
    var candidate=options.inicio??1;
    if(!Number.isSafeInteger(candidate)||candidate<1||candidate>limit)throw new Error('Candidato inicial inválido.');
    var best=0,layout=null,high=Infinity,calls=0;
    var attempts=new Map(),failed=[];
    while(calls<budget && best<limit) {
      calls++;
      attempts.set(candidate,(attempts.get(candidate)||0)+1);
      var result=await options.probar(candidate,calls);
      if(result && result.fitsCompletely) {
        if(candidate>best){best=candidate;layout=result;}
        // A success beyond a previous failure invalidates that heuristic bracket.
        if(best>=high)high=Infinity;
        candidate=high===Infinity ? Math.min(limit,Math.max(best+1,best>limit/2?limit:best*2)) : best+Math.floor((high-best)/2);
      } else {
        failed.push(candidate);high=Math.min(high,candidate);
        candidate=best+Math.floor((high-best)/2);
      }
      if(candidate<=best || attempts.has(candidate)) {
        // Retry the boundary; if it still fails, try beyond it once before settling.
        var retry=failed.find(n=>n===high && n>best && (attempts.get(n)||0)<2);
        var beyond=best+2;
        if(retry!==undefined)candidate=retry;
        else if(beyond<=limit && !attempts.has(beyond))candidate=beyond;
        else break;
      }
    }
    return {capacidad:best,resultadoLayout:layout,pruebas:calls,limite_explorado:limit,
      presupuesto_agotado:calls>=budget && best<limit};
  }
  nt.buscarCapacidadConfirmada=buscarConfirmada;
  if(typeof module!=='undefined'&&module.exports)module.exports={buscarConfirmada};
})(typeof globalThis!=='undefined'?globalThis:this);
