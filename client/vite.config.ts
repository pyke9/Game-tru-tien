import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { assetCatalog } from '../tools/assetCatalog';

const root = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  root,
  plugins: [assetCatalog()],
  server: {
    host: true, // lắng nghe mọi card mạng để máy khác trong LAN vào được
    port: 5173,
    strictPort: true,
    fs: { allow: ['..'] },
  },
  build: {
    outDir: '../dist/client',
    emptyOutDir: true,
    chunkSizeWarningLimit: 1500,
    // Trang phụ showroom.html: phòng trưng bày model (công cụ debug)
    rollupOptions: { input: { hero: `${root}hero.html`, main: `${root}index.html`, showroom: `${root}showroom.html` } },
  },
});
