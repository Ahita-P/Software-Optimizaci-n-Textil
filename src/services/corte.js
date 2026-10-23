import {getDb} from './db.js';

async function invoke(command,args){
  if(!window.__TAURI__&&!window.__TAURI_INTERNALS__)throw Error('Abre DoliOp Studio para registrar un corte en Excel.');
  await getDb();
  return (window.__TAURI__?.core?.invoke||window.__TAURI_INTERNALS__.invoke)(command,args);
}
export const CorteService={
  context:id=>invoke('corte_contexto',{id}),
  open:(reuse=false)=>invoke('corte_abrir_excel',{reuse}),
  save:args=>invoke('corte_guardar_excel',args),
  viewer:({reuse=false,sourceToken=null}={})=>invoke('excel_abrir_visor',{reuse,sourceToken}),
  sheet:args=>invoke('excel_hoja_visor',args),
  closeViewer:token=>invoke('excel_cerrar_visor',{token})
};
