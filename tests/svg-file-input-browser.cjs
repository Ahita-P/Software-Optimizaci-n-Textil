const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {chromium}=require(process.env.DOLIOP_PLAYWRIGHT_MODULE||'playwright');
(async()=>{
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),'doliop-svg-upload-'));
 const file=path.join(directory,'pieza.svg');fs.writeFileSync(file,'<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0H10V20Z"/></svg>');
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try{
  const page=await browser.newPage();
  await page.setContent('<div id="zone" role="button" tabindex="0"><span>Cargar SVG</span><input id="file" type="file" hidden></div>');
  await page.addScriptTag({path:path.resolve('src/scripts/svg-file-input.js')});
  await page.evaluate(()=>{
   window.reads=[];window.failures=[];window.pending=false;
   window.control=DoliopSvgFileInput.bind(document.getElementById('zone'),document.getElementById('file'),{
    pending:p=>window.pending=p,error:e=>failures.push(e),
    svg:async(text,name,current)=>{if(new DOMParser().parseFromString(text,'image/svg+xml').querySelector('parsererror'))throw Error('SVG inválido');if(current())reads.push({name,text});}
   });
  });
  let choosers=0;page.on('filechooser',()=>choosers++);
  for(const count of [1,2]){
   const choice=page.waitForEvent('filechooser');await page.locator('#zone>span').click();await(await choice).setFiles(file);
   await page.waitForFunction(n=>reads.length===n&&!pending,count);
   assert.equal(await page.locator('#file').inputValue(),'');
  }
  assert.equal(choosers,2,'A nested file input opens one chooser per click and accepts the same file again');
  const checks=await page.evaluate(async()=>{
   let count=0;const check=(ok,message)=>{if(!ok)throw Error(message);count++;};
   const event=(files)=>{const data=new DataTransfer();for(const f of files)data.items.add(f);const e=new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:data});document.getElementById('zone').dispatchEvent(e);return e;};
   const e=event([new File(['<svg/>'],'arrastrado.svg')]);check(e.defaultPrevented,'An SVG drop belongs to its upload area');
   await new Promise(r=>setTimeout(r,20));check(reads.at(-1).name==='arrastrado.svg','Dropped file contents reach the editor');
   event([new File(['image'],'foto.png')]);await Promise.resolve();check(failures.at(-1).includes('SVG'),'Nonvector files have an explanation');
   event([new File(['<svg/>'],'a.svg'),new File(['<svg/>'],'b.svg')]);await Promise.resolve();check(failures.at(-1).includes('solo'),'Two pieces cannot silently replace one mold');
   event([new File(['<svg'],'roto.svg')]);await new Promise(r=>setTimeout(r,20));check(failures.at(-1)==='SVG inválido','A parsing failure is visible');
   let finish;const old=control.load([{name:'lento.svg',text:()=>new Promise(r=>finish=r)}]);
   await control.load([{name:'nuevo.svg',text:async()=>'<svg/>'}]);const length=reads.length;finish('<svg/>');await old;
   check(reads.length===length&&reads.at(-1).name==='nuevo.svg','A late read cannot overwrite the latest selection');
   const cancelled=control.load([{name:'cancelado.svg',text:()=>new Promise(r=>finish=r)}]);control.reset();finish('<svg/>');await cancelled;
   check(reads.length===length,'Closing or switching pieces invalidates a pending read');
   control.disable(true);await control.load([{name:'bloqueado.svg',text:async()=>'<svg/>'}]);check(reads.length===length,'Saving prevents another file from being applied');
   return count;
  });
  assert.equal(require('../src-tauri/tauri.conf.json').app.windows[0].dragDropEnabled,false,'Windows must route OS file drops into the HTML interface');
  console.log((checks+3)+' comprobaciones de selección, arrastre, errores y cambios concurrentes aprobadas.');
 }finally{
  await browser.close();const resolved=fs.realpathSync(directory);assert.ok(resolved.startsWith(fs.realpathSync(os.tmpdir())+path.sep)&&path.basename(resolved).startsWith('doliop-svg-upload-'));
  fs.rmSync(resolved,{recursive:true,force:true});
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
