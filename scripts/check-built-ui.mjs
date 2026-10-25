// Native WebViews execute classic inline scripts that bundlers may leave unchecked.
import fs from 'node:fs/promises';
import vm from 'node:vm';
const pages=(await fs.readdir('dist')).filter(f=>/^doliop-.*\.html$/.test(f));
let count=0;
for(const page of pages){
 const html=await fs.readFile('dist/'+page,'utf8');
 for(const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){
  if(/\bsrc\s*=|\btype\s*=\s*["']module["']/i.test(match[1]))continue;
  new vm.Script(match[2],{filename:page});count++;
 }
}
console.log(`${pages.length} interfaces compiladas y ${count} scripts de interfaz con sintaxis válida.`);
