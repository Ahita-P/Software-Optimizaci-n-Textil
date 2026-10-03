import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
const before=JSON.parse(await fs.readFile('.codex-artifacts/engine-before-audit.json','utf8'));
const differences=[];
for(const [file,hash]of Object.entries(before)){
  const now=createHash('sha256').update(await fs.readFile(file)).digest('hex');
  if(now!==hash)differences.push(file);
}
const result={checked:Object.keys(before).length,changed:differences};
await fs.writeFile('.codex-artifacts/engine-audit-boundary-results.json',JSON.stringify(result,null,2));
console.log(JSON.stringify(result));
if(differences.length)process.exitCode=1;
