/* Inventory UI adapter. All durable reads and writes use the shared SQLite services. */
(function(root) {
  'use strict';
  const ready=async()=>{await root.__DOLIOP_CATALOG_READY__;if(!root.DoliOpDBService)throw new Error('Abre DoliOp Studio en Tauri para usar el inventario SQLite.');return root.DoliOpDBService;};
  const material=m=>({...m,id:String(m.idMaterial),densidad_kg_m2:m.gramaje==null?null:Number(m.gramaje)/1000,precio_por_m2:m.costo_m2});
  const roll=r=>({...r,id:String(r.idRollo),material_id:String(r.idMaterial),longDisponible:Number(r.restante),fechaIngreso:r.fecha_ingreso,ubicacion:r.ubicacion||''});
  const api={
    validateMaterial(data) {
      if(!String(data.nombre||'').trim())throw new Error('Escribe el nombre del material.');
      if(data.densidad_kg_m2==null||data.densidad_kg_m2===''||!Number.isFinite(Number(data.densidad_kg_m2))||Number(data.densidad_kg_m2)<=0)throw new Error('La densidad debe ser mayor que cero.');
      if(data.precio_por_m2==null||data.precio_por_m2===''||!Number.isFinite(Number(data.precio_por_m2))||Number(data.precio_por_m2)<0)throw new Error('El precio debe ser un número igual o mayor que cero.');
      if(!/^#[0-9a-f]{6}$/i.test(data.color))throw new Error('Elige un color de identificación válido.');
    },
    async validateRoll(data) {
      if(!(await this.getMaterials()).some(m=>m.id===String(data.material_id)))throw new Error('Selecciona un material registrado.');
      const values=[data.anchoRollo,data.longRollo,data.longDisponible,data.costoTotal];
      if(values.some(v=>v==null||v===''||!Number.isFinite(Number(v))))throw new Error('Completa las medidas, el metraje disponible y el costo con números válidos.');
      const [width,total,remaining,cost]=values.map(Number);
      if(width<=0||total<=0)throw new Error('El ancho y la longitud total deben ser mayores que cero.');
      if(remaining<0||remaining>total)throw new Error('El metraje disponible debe estar entre cero y la longitud total.');
      if(cost<0)throw new Error('El costo no puede ser negativo.');
      if(!['disponible','en_uso','agotado'].includes(data.estado))throw new Error('Selecciona un estado válido.');
      if(data.estado==='agotado'&&remaining>0)throw new Error('Un rollo agotado debe tener cero metros disponibles.');
      return {...data,anchoRollo:width,longRollo:total,longDisponible:remaining,costoTotal:cost,estado:remaining===0?'agotado':data.estado};
    },
    async getMaterials(filters={}) {const db=await ready();const rows=(await db.MaterialService.getAll()).map(material);const q=String(filters.search||'').toLowerCase();return q?rows.filter(m=>[m.nombre,m.tipo].some(v=>String(v||'').toLowerCase().includes(q))):rows;},
    async getMaterialById(id) {return (await this.getMaterials()).find(m=>m.id===String(id))||null;},
    async createMaterial(data) {this.validateMaterial(data);const db=await ready();const id=await db.MaterialService.create({nombre:data.nombre,tipo:data.tipo,color:data.color,gramaje:Number(data.densidad_kg_m2)*1000,costo_m2:Number(data.precio_por_m2)});return this.getMaterialById(id);},
    async updateMaterial(id,data) {const current=await this.getMaterialById(id);if(!current)throw new Error('Material no encontrado');const value={...current,...data};this.validateMaterial(value);const db=await ready();await db.MaterialService.update(id,{nombre:value.nombre,tipo:value.tipo,color:value.color,gramaje:Number(value.densidad_kg_m2)*1000,costo_m2:Number(value.precio_por_m2)});return this.getMaterialById(id);},
    async deleteMaterial(id) {const db=await ready();await db.MaterialService.delete(id);return true;},
    async getRolls(filters={}) {const db=await ready();let rows=(await db.RolloService.getAll()).map(roll);if(filters.status&&filters.status!=='all')rows=rows.filter(r=>r.estado===filters.status);if(filters.material_id)rows=rows.filter(r=>r.material_id===String(filters.material_id));if(filters.search){const q=String(filters.search).toLowerCase();rows=rows.filter(r=>[r.lote,r.material_nombre,r.ubicacion].some(v=>String(v||'').toLowerCase().includes(q)));}return rows;},
    async getRollById(id) {return (await this.getRolls()).find(r=>r.id===String(id))||null;},
    async createRoll(data) {const value=await this.validateRoll(data);const db=await ready();const id=await db.RolloService.create({...value,idMaterial:Number(value.material_id),restante:value.longDisponible});return this.getRollById(id);},
    async updateRoll(id,data) {const current=await this.getRollById(id);if(!current)throw new Error('Rollo no encontrado');const value=await this.validateRoll({...current,...data});const db=await ready();await db.RolloService.update(id,{...value,idMaterial:Number(value.material_id),restante:value.longDisponible});return this.getRollById(id);},
    async deleteRoll(id) {const db=await ready();await db.RolloService.delete(id);return true;}
  };
  root.DoliOpRollosDB=api;
})(typeof window!=='undefined'?window:globalThis);
