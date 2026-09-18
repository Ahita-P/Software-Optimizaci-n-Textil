import { defineConfig } from 'vite';
import { resolve } from 'path';

export default defineConfig({
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    host: '127.0.0.1',
    watch: {
      ignored: ['**/src-tauri/**', '**/docs/**', '**/_backups/**', '**/*.zip', '**/*.rar']
    }
  },
  build: {
    outDir: 'dist',
    rollupOptions: {
      input: {
        dashboard: resolve(import.meta.dirname, 'doliop-bento-dashboard.html'),
        productos: resolve(import.meta.dirname, 'doliop-productos.html'),
        motor: resolve(import.meta.dirname, 'index.html'),
        nesting: resolve(import.meta.dirname, 'doliop-nesting.html'),
        rollos: resolve(import.meta.dirname, 'doliop-rollos.html')
      }
    }
  }
});
