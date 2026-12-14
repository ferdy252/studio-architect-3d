import { defineConfig } from 'vite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function createMediaMiddleware(rootDir) {
  const mimeTypes = {
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.json': 'application/json'
  };

  return (req, res, next) => {
    const urlPath = (req.url || '').split('?')[0];

    if (urlPath === '/api/studio-media') {
      const readImages = (folder) => {
        const full = path.join(rootDir, folder);
        if (!fs.existsSync(full)) return [];
        return fs
          .readdirSync(full)
          .filter((f) => /\.(jpe?g|png|webp)$/i.test(f) && !f.startsWith('.'))
          .sort()
          .map((name) => ({
            name,
            url: `/studio-media/${folder}/${encodeURIComponent(name)}`
          }));
      };
      res.setHeader('Content-Type', 'application/json');
      res.end(
        JSON.stringify({
          photos: readImages('photos'),
          mockups: readImages('mockups')
        })
      );
      return;
    }

    const match = urlPath.match(/^\/studio-media\/(photos|mockups)\/(.+)$/);
    if (match) {
      const folder = match[1];
      const filename = path.basename(decodeURIComponent(match[2]));
      const filePath = path.join(rootDir, folder, filename);
      if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
        const ext = path.extname(filename).toLowerCase();
        res.setHeader('Content-Type', mimeTypes[ext] || 'application/octet-stream');
        fs.createReadStream(filePath).pipe(res);
        return;
      }
    }
    next();
  };
}

function studioMediaPlugin() {
  return {
    name: 'studio-media-middleware',
    configureServer(server) {
      server.middlewares.use(createMediaMiddleware(__dirname));
    },
    configurePreviewServer(server) {
      server.middlewares.use(createMediaMiddleware(__dirname));
    }
  };
}

export default defineConfig({
  plugins: [studioMediaPlugin()],
  server: {
    port: 4178,
    host: '127.0.0.1'
  },
  preview: {
    port: 4178,
    host: '127.0.0.1'
  }
});
