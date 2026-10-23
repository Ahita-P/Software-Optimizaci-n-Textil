const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {DatabaseSync}=require('node:sqlite');
// Real SQLite schema and queries; only the Tauri transport is replaced in Node.
module.exports=function database(){
 const sqlite=new DatabaseSync(':memory:');
 for(const file of ['01_clean_schema.sql','02_cut_plans.sql','03_execution_history.sql','04_unified_storage.sql','05_legacy_history_identity.sql','06_roll_consumption.sql','07_excel_corte.sql','08_textile_appearance.sql','09_prearranged_svg.sql'])sqlite.exec(fs.readFileSync(path.join(__dirname,'../../src-tauri/migrations',file),'utf8'));
 const transport={async select(sql,args=[]){const stmt=sqlite.prepare(sql);return args.length?stmt.all(Object.fromEntries(args.map((v,i)=>['$'+(i+1),v]))):stmt.all();},async execute(sql,args=[]){const stmt=sqlite.prepare(sql);const result=args.length?stmt.run(Object.fromEntries(args.map((v,i)=>['$'+(i+1),v]))):stmt.run();return {lastInsertId:Number(result.lastInsertRowid),rowsAffected:Number(result.changes)};}};
 const scope={window:{},console,transport,Event:class{constructor(type){this.type=type;}},CustomEvent:class{constructor(type,options){this.type=type;this.detail=options?.detail;}}};scope.window.dispatchEvent=()=>{};
 vm.createContext(scope);vm.runInContext(fs.readFileSync(path.join(__dirname,'../../src/services/textile-appearance.mjs'),'utf8').replaceAll('export ',''),scope);
 let code=fs.readFileSync(path.join(__dirname,'../../src/services/db.js'),'utf8').replace("import {appearance} from './textile-appearance.mjs';",'').replace('let _dbInstance = null;','let _dbInstance = transport;').replaceAll('export ','');vm.runInContext(code,scope);
 const load=name=>vm.runInContext(fs.readFileSync(path.join(__dirname,'../../src/scripts',name),'utf8'),scope);
 return {scope,sqlite,transport,load,services:scope.window.DoliOpDBService};
};
