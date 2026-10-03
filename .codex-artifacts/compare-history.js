(async()=>{
 const db=await DoliOpDBService.getDb();
 const rows=await db.select('SELECT idEjecucion,registro_json FROM Ejecucion WHERE idEjecucion IN (1,3)');
 return rows.map(r=>{
  const d=JSON.parse(r.registro_json);
  return {id:r.idEjecucion,keys:Object.keys(d),snapshot:d.snapshot&&Object.fromEntries(Object.entries(d.snapshot).filter(([k])=>!['templates','materials','input','stats'].includes(k))),data:Object.fromEntries(Object.entries(d).filter(([k])=>!['templates','snapshot','input'].includes(k))),templates:d.templates.map(t=>Object.fromEntries(Object.entries(t).filter(([k])=>!['svg','views'].includes(k))))};
 });
})()
