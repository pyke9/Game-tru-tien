import { fileURLToPath } from 'node:url';
import { existsSync, createReadStream } from 'node:fs';
import { defineConfig } from 'vite';
import { assetCatalog } from '../tools/assetCatalog';

const root = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  root,
  plugins: [assetCatalog(), {
    name: 'jade-local',
    apply: 'serve',
    config() {
      const dir = root + '../reference/reports/TruTienJade15/jade-pair/';
      const names = ['male', 'female', 'guard', 'healer'].filter(n => existsSync(dir + n + '.glb'));
      return { define: { __JADE_MODELS__: JSON.stringify(names) } };
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const match = /^\/jade-local\/(male|female|guard|healer)\.glb$/.exec(req.url ?? '');
        if (!match) return next();
        const file = root + '../reference/reports/TruTienJade15/jade-pair/' + match[1] + '.glb';
        res.setHeader('Content-Type', 'model/gltf-binary');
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
