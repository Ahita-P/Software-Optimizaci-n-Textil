const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const setup=require('./helpers/sqlite.cjs');
function service(){const context=setup();vm.runInContext(fs.readFileSync('src/services/dashboard-tools.js','utf8').replace("import {getDb} from './db.js';",'').replace('export const DashboardToolsService=','window.tools='),context.scope);return {...context,tools:context.scope.window.tools};}
test('home document shortcuts retain a real empty state without changing stored data',async()=>{
 const {tools,sqlite}=service();const before=sqlite.prepare('SELECT total_changes() n').get().n;
 const result=await tools.summary();assert.equal(result.report,null);assert.equal(result.book,null);assert.equal(result.plans,0);assert.equal(sqlite.prepare('SELECT total_changes() n').get().n,before);
});
test('home selects the latest completed active report, its own PDF and only that workbook receipts',async()=>{
 const {tools,sqlite}=service();
 const insert=sqlite.prepare("INSERT INTO Ejecucion(fecha_hora,motor,estado,estado_registro,registro_json,activo) VALUES(?,'svg',?,?,?,?)");
 const complete=insert.run('2026-10-20T10:00:00Z','COMPLETADO','COMPLETADO',JSON.stringify({product:'Plano',requested:0,produced:0,source:{analysis_only:true}}),1).lastInsertRowid;
 insert.run('2026-10-21T10:00:00Z','ERROR','ERROR','{}',1);insert.run('2026-10-22T10:00:00Z','COMPLETADO','COMPLETADO','{}',0);
 sqlite.prepare("INSERT INTO ArchivoEjecucion(idEjecucion,tipo,ruta) VALUES(?,'pdf','old.pdf'),(?,'svg','plan.svg'),(?,'pdf','latest.pdf')").run(complete,complete,complete);
 sqlite.exec("INSERT INTO CorteArchivo(ruta) VALUES('C:/catalogo.xlsx'),('C:/otro.xlsx'); INSERT INTO Configuracion(clave,valor_json) VALUES('corte.ultimo_archivo','\"C:/catalogo.xlsx\"')");
 const add=sqlite.prepare("INSERT INTO CorteExportacion(idExcel,idEjecucion,lote,payload_json,estado,huella_antes,confirmado_en) VALUES(?,?,'1','{}',?,'sha',?)");
 add.run(1,complete,'COMPLETADO','2026-10-20T12:00:00Z');add.run(2,complete,'COMPLETADO','2026-10-21T12:00:00Z');
 const r=await tools.summary();assert.equal(r.report.id,Number(complete));assert.equal(r.report.producto,'Plano');assert.equal(r.report.pdf,3);assert.equal(r.book.path,'C:/catalogo.xlsx');assert.equal(r.book.cuts,1);assert.equal(r.book.updated,'2026-10-20T12:00:00Z');
});
test('home excludes retired SVGs and layouts belonging to inactive products from the library count',async()=>{
 const {tools,sqlite,services}=service();const id=await services.ProductoService.create({nomProd:'Producto',tallas:['M']});
 const size=sqlite.prepare('SELECT idProdTalla FROM ProductoTalla WHERE idProducto=?').get(id).idProdTalla;
 const add=sqlite.prepare("INSERT INTO PlanoPreacomodado(idProductoTalla,nombre,archivo_nombre,svg_original,svg_normalizado,ancho_mm,alto_mm,area_piezas_mm2,prendas_por_capa,geometria_json,activo) VALUES(?,'Plano','plano.svg','<svg/>','<svg/>',100,100,100,1,'{}',?)");
 add.run(null,1);add.run(null,0);add.run(size,1);assert.equal((await tools.summary()).plans,2);
 await services.ProductoService.delete(id);assert.equal((await tools.summary()).plans,1);
});
