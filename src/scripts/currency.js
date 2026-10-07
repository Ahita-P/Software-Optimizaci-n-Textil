/* Prices entered in Rollos use soles. Legacy *_usd keys retain their numeric values. */
(function(root) {
  'use strict';
  var formatter = new Intl.NumberFormat('es-PE', {minimumFractionDigits:2,maximumFractionDigits:2});
  function format(value) {
    if(value==null || value==='' || !Number.isFinite(Number(value)))return 'No registrado';
    return 'S/ '+formatter.format(Number(value));
  }
  var api={code:'PEN',symbol:'S/',format:format};
  root.DoliopCurrency=api;
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
