(async()=>{
  await window.DoliOpDB.ready;
  const {productsFromFiles}=await import('/src/scripts/catalog-import.js');
  const scanned=await window.__TAURI__.core.invoke('cmd_escanear_carpeta_moldes',{rutaOrigen:'D:/Proyecto Practicas-Pre/Moldes'});
  const selected=scanned.filter(p=>p.nombre==='GORROS');
  if(selected.length!==1)throw new Error('No se encontró una única carpeta de gorros.');
  const imported=productsFromFiles(selected);
  imported[0].category='Accesorios';
  imported[0].priority=2;
  imported[0].description='Gorro de prueba para rescate de retazos. Cuatro paneles por gorro en tallas S, M y L; medidas de prueba, sin márgenes de costura.';
  const count=Object.values(imported[0].moldesPorTalla).reduce((n,m)=>n+m.length,0);
  if(count!==12)throw new Error('La carpeta debe tener doce paneles, cuatro por talla.');
  await window.DoliOpDB.saveAllProducts(imported);
  const product=window.DoliOpDB.getProductsSync().find(p=>p.name==='GORROS');
  await window.DoliOpDB.updateProduct(product.id,{category:imported[0].category,description:imported[0].description,priority:2});
  const stored=await window.DoliOpDB.getProductById(product.id);
  return {id:stored.id,name:stored.name,category:stored.category,priority:stored.priority,
    sizes:Object.entries(stored.moldesPorTalla).map(([size,molds])=>({size,molds:molds.map(m=>({id:m.id,name:m.name,width_cm:m.width_cm,height_cm:m.height_cm,qty:m.qty,flip:m.previewFlipY,closed:/Z\s*$/i.test(m.svgPath)}))}))};
})()
