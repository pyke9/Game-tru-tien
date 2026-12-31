import { fileURLToPath } from 'node:url';
import { existsSync, createReadStream, readdirSync } from 'node:fs';
import { defineConfig } from 'vite';
import { assetCatalog } from '../tools/assetCatalog';

const root = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  root,
  plugins: [assetCatalog(), {
    name: 'jade-local',
    apply: 'serve',
    config() {
      const v2 = root + '../reference/reports/TruTienJade15/pair-v2/';
      const parts = existsSync(v2) ? readdirSync(v2).filter(f => /^[a-z_0-9-]+\.glb$/.test(f)).map(f => f.slice(0, -4)) : [];
      const icons = existsSync(v2 + 'icon') ? readdirSync(v2 + 'icon').filter(f => f.endsWith('.png')).map(f => f.slice(0, -4)) : [];
      return { define: { __JADE_V2__: JSON.stringify(parts), __JADE_ICONS__: JSON.stringify(icons) } };
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const match = /^\/jade-local\/v2\/(?:([a-z_0-9-]+\.glb)|(icon\/[a-z_0-9-]+\.png))$/.exec(req.url ?? '');
        if (!match) return next();
        const name = match[1] ?? match[2];
        const file = root + '../reference/reports/TruTienJade15/pair-v2/' + name;
        res.setHeader('Content-Type', match[1] ? 'model/gltf-binary' : 'image/png');
        createReadStream(file).on('error', () => { res.statusCode = 404; res.end(); }).pipe(res);
      });
    },
  }],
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
