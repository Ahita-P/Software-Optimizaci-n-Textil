import fs from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
const root = path.resolve(import.meta.dirname, '..');
const files = [];
for (const dir of ['src/core', 'src/motor', 'src/engines']) {
  for (const name of await fs.readdir(path.join(root, dir), { recursive:true })) {
    if (name.endsWith('.js')) files.push(path.join(dir, name));
  }
}
const failures = [];
for (const file of files) {
  const source = await fs.readFile(path.join(root, file), 'utf8');
  const lines = source.trimEnd().split(/\r?\n/).length;
  if (lines > 500) failures.push(`${file}: ${lines} líneas; límite 500`);
  const check = spawnSync(process.execPath, ['--check', file], { cwd:root, encoding:'utf8' });
  if (check.status !== 0) failures.push(`${file}: ${check.stderr}`);
}
if (failures.length) { console.error(failures.join('\n')); process.exitCode=1; }
else console.log(`${files.length} módulos propios del motor: sintaxis válida y hasta 500 líneas. Librerías externas e interfaces HTML se comprueban por separado.`);
