/* SQLite catalog adapter. The synchronous snapshot exists only for the active motor run. */
(function(root) {
  'use strict';
  let snapshot = null, failure = null, resolveReady, rejectReady;
  const ready = new Promise((resolve,reject) => { resolveReady=resolve; rejectReady=reject; });
  ready.catch(() => {});
  const service = () => {
    if (!root.DoliOpDBService?.ProductoService) throw new Error('SQLite no está disponible. Abre DoliOp Studio en Tauri.');
    return root.DoliOpDBService.ProductoService;
  };
  const announce = () => root.dispatchEvent?.(new CustomEvent('doliop:data-changed',{detail:{catalog:true}}));
  const sizesOf = sizes => Array.isArray(sizes) ? sizes : String(sizes || '').split(',').map(s=>s.trim()).filter(Boolean);
  const filtersOf = (list,filters={}) => list.filter(p => {
    if (filters.category && filters.category!=='all' && p.category!==filters.category) return false;
    const q=String(filters.search||'').trim().toLocaleLowerCase('es');
    return !q || [p.name,p.sku,p.category,...(p.sizes||[])].some(v=>String(v||'').toLocaleLowerCase('es').includes(q));
  });
  const api = {
    ready,
    async refresh() { snapshot=await service().getAll();failure=null;return snapshot; },
    markReady() { resolveReady(snapshot); },
    markFailed(error) { snapshot=null;failure=error;rejectReady(error); },
    async getProducts(filters={}) { await ready; return filtersOf(await this.refresh(),filters); },
    getProductsSync(filters={}) {
      if (failure) throw failure;
      if (!snapshot) throw new Error('El catálogo SQLite todavía se está cargando.');
      return filtersOf(snapshot,filters);
    },
    async getProductById(id) { return (await this.getProducts()).find(p=>String(p.id)===String(id))||null; },
    async createProduct(data) {
      await ready;
      const id=await service().create({nomProd:data.name,sku:data.sku,categoria:data.category||'General',descripcion:data.description||'',prioridad:data.priority||1,tallas:sizesOf(data.sizes),fabric:data.fabric});
      await this.refresh();announce();return snapshot.find(p=>String(p.id)===String(id));
    },
    async updateProduct(id,data) {
      await ready;
      await service().update(id,{nomProd:data.name,sku:data.sku,categoria:data.category,descripcion:data.description,prioridad:data.priority,tallas:data.sizes===undefined?undefined:sizesOf(data.sizes),fabric:data.fabric});
      await this.refresh();announce();return snapshot.find(p=>String(p.id)===String(id));
    },
    async deleteProduct(id) { await ready;await service().delete(id);await this.refresh();announce();return true; },
    async getPatternsBySize(id,size) { const p=await this.getProductById(id);return p?.moldesPorTalla?.[size]||[]; },
    async addPattern(id,size,data) {
      await ready;const moldId=await service().addMolde(id,size,data);await this.refresh();announce();
      return snapshot.find(p=>String(p.id)===String(id))?.moldesPorTalla?.[size]?.find(m=>String(m.id)===String(moldId));
    },
    async updatePattern(id,size,moldId,data) {
      await ready;await service().updateMolde(moldId,data);await this.refresh();announce();
      return snapshot.find(p=>String(p.id)===String(id))?.moldesPorTalla?.[size]?.find(m=>String(m.id)===String(moldId));
    },
    async deletePattern(id,size,moldId) { await ready;await service().deleteMolde(moldId);await this.refresh();announce();return true; },
    async saveAllProducts(list) {
      await ready;
      const current=await this.refresh();
      for(const item of list) {
        let stored=current.find(p=>String(p.id)===String(item.id)||p.name.trim().toLocaleLowerCase('es')===item.name.trim().toLocaleLowerCase('es'));
        const sizes=sizesOf(item.sizes);
        if(!stored) {
          const id=await service().create({nomProd:item.name,sku:item.sku,categoria:item.category||'General',descripcion:item.description||'',prioridad:item.priority||1,tallas:sizes});
          stored={id:String(id),name:item.name,sizes,moldesPorTalla:{}};current.push(stored);
        } else {
          await service().update(stored.id,{tallas:[...new Set([...stored.sizes,...sizes])]});
        }
        for(const size of sizes) {
          const saved=stored.moldesPorTalla[size]||[];
          for(const mold of item.moldesPorTalla?.[size]||[]) {
            const path=String(mold.rutaSvg||mold.file||'').replaceAll('\\','/').toLowerCase();
            const duplicate=saved.find(m=>path&&String(m.rutaSvg||m.file||'').replaceAll('\\','/').toLowerCase()===path);
            if(!duplicate) { const id=await service().addMolde(stored.id,size,mold);saved.push({...mold,id:String(id)}); }
          }
          stored.moldesPorTalla[size]=saved;
        }
      }
      await this.refresh();announce();return snapshot;
    }
  };
  root.DoliOpDB=api;
  root.__DOLIOP_CATALOG_READY__=ready;
})(typeof window!=='undefined'?window:globalThis);
