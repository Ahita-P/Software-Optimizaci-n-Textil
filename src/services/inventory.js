import { getDb, SettingsService } from './db.js';

export const InventoryService={
  async threshold(){
    const value=await SettingsService.get('inventory.low_stock_m');
    if(!Number.isFinite(value)||value<0)throw Error('El umbral de aviso del inventario no es válido.');
    return value;
  },
  async setThreshold(value){
    if(!Number.isFinite(value)||value<0)throw Error('Introduce un metraje igual o mayor que cero.');
    await SettingsService.set('inventory.low_stock_m',value);
    window.dispatchEvent(new Event('doliop:inventory-changed'));
  },
  async alerts(){
    const db=await getDb(),threshold=await this.threshold();
    const rows=await db.select("SELECT r.idRollo,r.lote,r.restante,r.longRollo,r.estado,m.nombre FROM Rollo r JOIN Material m ON m.idMaterial=r.idMaterial WHERE r.activo=1 AND m.activo=1 AND (r.restante<= $1 OR r.estado='agotado') ORDER BY r.restante,r.idRollo",[threshold]);
    const seen=await SettingsService.get('inventory.seen')||{};
    return rows.map(row=>{
      const empty=row.restante<=0||row.estado==='agotado';
      const token=JSON.stringify([row.idRollo,row.restante,row.estado,threshold]);
      return {...row,available:empty?0:row.restante,empty,token,unread:seen[row.idRollo]!==token};
    });
  },
  async seen(alerts){
    const prior=await SettingsService.get('inventory.seen')||{};
    for(const alert of alerts)prior[alert.idRollo]=alert.token;
    await SettingsService.set('inventory.seen',prior);
  },
  async cutStatus(id){await getDb();return window.__TAURI__.core.invoke('consultar_consumo_corte',{id:Number(id)});},
  async confirmCut(id){await getDb();return window.__TAURI__.core.invoke('confirmar_corte',{id:Number(id)});}
};
