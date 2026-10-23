const {chromium}=require(process.env.DOLIOP_PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),path=require('node:path');
const output=path.resolve(process.env.DOLIOP_QA_OUTPUT||'output/verification/v'+require('../package.json').version);
(async()=>{
 const browser=await chromium.launch({channel:process.env.DOLIOP_BROWSER_CHANNEL||'msedge',headless:true});
 try{
  const page=await browser.newPage(),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/@vite/client',route=>route.abort());
  const origin=process.env.DOLIOP_TEST_ORIGIN||'http://127.0.0.1:1420';
  await page.goto(new URL('/tests/nesting-browser.html',origin).href);
  // This is the test runner's wait limit, not a limit imposed on the nesting engine.
  const monitor=setInterval(async()=>{try{const value=await page.locator('#status').textContent({timeout:1000});fs.mkdirSync(output,{recursive:true});fs.writeFileSync(path.join(output,'browser-progress.txt'),value);}catch{}},10000);
  try{await page.waitForFunction(()=>!document.getElementById('run').disabled,{},{timeout:300000});}finally{clearInterval(monitor);}
  const status=await page.locator('#status').textContent();
  fs.mkdirSync(output,{recursive:true});
  fs.writeFileSync(path.join(output,'browser-engine-performance.txt'),status+'\n'+JSON.stringify(errors));
  fs.writeFileSync(path.join(output,'orientation-geometry.json'),JSON.stringify(await page.evaluate(()=>window.orientationTestResults||[]),null,2));
  console.log(status);console.log({errors});
  if(!status.includes('COMPLETADO:')||status.includes('FAIL')||errors.length)process.exitCode=1;
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
