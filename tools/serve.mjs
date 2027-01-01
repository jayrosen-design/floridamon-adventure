// node tools/serve.mjs [port] - serves the game folder for local play.
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const types = {
  html: 'text/html', js: 'text/javascript', mjs: 'text/javascript', json: 'application/json', webp: 'image/webp', glb: 'model/gltf-binary', woff2: 'font/woff2', css: 'text/css', mp3: 'audio/mpeg', png: 'image/png', svg: 'image/svg+xml',
};

export default function serve(port = 0) {
  return new Promise((done) => {
    const server = createServer((req, res) => {
      let file = path.normalize(path.join(root, 'game', decodeURIComponent(req.url.split('?')[0])));
      if (req.url === '/favicon.ico') { res.writeHead(204).end(); return; }
      if (/^\/(tools|tests)\//.test(req.url)) file = path.normalize(path.join(root, decodeURIComponent(req.url.split('?')[0])));
      if (!file.startsWith(root)) { res.writeHead(403).end(); return; }
      if (existsSync(file) && statSync(file).isDirectory()) file = path.join(file, 'index.html');
      if (!existsSync(file)) { res.writeHead(404).end(); return; }
      res.writeHead(200, { 'content-type': types[path.extname(file).slice(1)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
      createReadStream(file).pipe(res);
    }).listen(port, () => done(server));
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const server = await serve(Number(process.argv[2] ?? 8080));
  console.log(`Floridamon Adventures: http://localhost:${server.address().port}`);
}
