import fs from 'node:fs/promises';
import path from 'node:path';

// Bundle Mozilla's fonts and decoders locally; the viewer never needs a CDN.
export function pdfRuntime() {
  const root = path.resolve('node_modules/pdfjs-dist');
  const folders = ['standard_fonts', 'cmaps', 'wasm', 'iccs'];
  return {
    name: 'doliop-pdf-runtime',
    configureServer(server) {
      server.middlewares.use('/pdf-runtime', async (req, res, next) => {
        const relative = decodeURIComponent((req.url || '').split('?')[0]).replace(/^\/+/, '');
        const file = path.resolve(root, relative);
        if (!file.startsWith(root + path.sep) || !folders.includes(relative.split('/')[0])) return next();
        try {
          res.setHeader('Content-Type', file.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream');
          res.end(await fs.readFile(file));
        } catch { next(); }
      });
    },
    async generateBundle() {
      for (const folder of folders) for (const name of await fs.readdir(path.join(root, folder))) {
        const file = path.join(root, folder, name);
        if ((await fs.stat(file)).isFile()) this.emitFile({type:'asset',fileName:`pdf-runtime/${folder}/${name}`,source:await fs.readFile(file)});
      }
      this.emitFile({type:'asset',fileName:'pdf-runtime/LICENSE',source:await fs.readFile(path.join(root,'LICENSE'))});
    }
  };
}
