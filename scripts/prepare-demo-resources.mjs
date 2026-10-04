import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const project = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sourceRoot = path.join(project, 'Moldes');
const outputRoot = path.join(project, 'demo-resources', 'Moldes');

function sanitizeSvg(raw) {
  return String(raw)
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<color-profile\b[^>]*>[\s\S]*?<\/color-profile>/gi, '')
    .replace(/<color-profile\b[^>]*\/\s*>/gi, '')
    .replace(/<metadata\b[^>]*>[\s\S]*?<\/metadata>/gi, '')
    .replace(/<sodipodi:namedview\b[^>]*>[\s\S]*?<\/sodipodi:namedview>/gi, '')
    .replace(/<sodipodi:namedview\b[^>]*\/\s*>/gi, '')
    .trim();
}

async function collect(dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const absolute = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...await collect(absolute));
    else if (entry.isFile() && entry.name.toLowerCase().endsWith('.svg')) files.push(absolute);
  }
  return files;
}

const resolvedOutput = path.resolve(outputRoot);
if (!resolvedOutput.startsWith(path.resolve(project, 'demo-resources') + path.sep) || resolvedOutput === path.resolve(sourceRoot)) {
  throw new Error('El destino de recursos generados queda fuera de demo-resources.');
}
await fs.rm(resolvedOutput, { recursive: true, force: true });
const sourceFiles = await collect(sourceRoot);
let bytes = 0;
for (const sourceFile of sourceFiles) {
  const relative = path.relative(sourceRoot, sourceFile);
  const outputFile = path.join(outputRoot, relative);
  await fs.mkdir(path.dirname(outputFile), { recursive: true });
  const clean = sanitizeSvg(await fs.readFile(sourceFile, 'utf8'));
  bytes += Buffer.byteLength(clean);
  await fs.writeFile(outputFile, clean, 'utf8');
}

console.log(`Demo resources: ${sourceFiles.length} SVG limpios · ${(bytes / 1024 / 1024).toFixed(2)} MB`);
