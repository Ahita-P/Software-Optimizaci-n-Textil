import { defineConfig } from 'vite';
import { resolve } from 'path';
import { pdfRuntime } from './scripts/pdf-runtime.mjs';

export default defineConfig({
  plugins: [pdfRuntime()],
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    host: '127.0.0.1',
    watch: {
      ignored: [
        '**/src-tauri/**', '**/docs/**', '**/_backups/**', '**/Moldes/**',
        '**/output/**', '**/tmp/**', '**/Demos/**', '**/demo-resources/**',
        '**/.codex-artifacts/**', '**/*.zip', '**/*.rar'
      ]
    }
  },
  build: {
    outDir: 'dist',
    rollupOptions: {
      input: {
        dashboard: resolve(import.meta.dirname, 'doliop-bento-dashboard.html'),
        reportes: resolve(import.meta.dirname, 'doliop-reportes.html'),
        productos: resolve(import.meta.dirname, 'doliop-productos.html'),
        nesting: resolve(import.meta.dirname, 'doliop-nesting.html'),
        rollos: resolve(import.meta.dirname, 'doliop-rollos.html')
      }
    }
  }
});
