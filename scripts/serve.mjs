import './build.mjs';
import { createServer } from 'node:http';
import { readFile, readdir } from 'node:fs/promises';
import { extname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { handle } from '../src/api.ts';

const mime = {
  '.html': 'text/html;charset=utf-8',
  '.js': 'text/javascript;charset=utf-8',
  '.css': 'text/css;charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain;charset=utf-8',
};
const files = new Set(await readdir('dist'));
export function listen(port = 0) {
  const server = createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    const fail = (code) => {
      res.writeHead(code, { 'Content-Type': 'application/json' });
      res.end('{"error":"Request refused"}');
    };
    try {
      const path = (req.url || '/').split('?')[0];
      if (path === '/api/lab' || path === '/api/solstice') {
        if (req.method !== 'POST') return fail(405);
        if (req.headers['content-type']?.split(';')[0] !== 'application/json') return fail(415);
        const chunks = [];
        let size = 0;
        for await (const chunk of req) {
          size += chunk.length;
          if (size > 32768) return fail(413);
          chunks.push(chunk);
        }
        const result = handle(JSON.parse(Buffer.concat(chunks).toString('utf8')));
        res.setHeader('Content-Type', 'application/json');
        return res.end(JSON.stringify(result));
      }
      const file = path.replace(/^\/play\/solstice-drift\//, '/').slice(1) || 'index.html';
      if (!files.has(file) || !['GET', 'HEAD'].includes(req.method)) return fail(404);
      res.setHeader('Content-Type', mime[extname(file)]);
      res.end(await readFile('dist/' + file));
    } catch {
      fail(400);
    }
  });
  return new Promise((ok, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => ok(server));
  });
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const server = await listen(Number(process.env.PORT ?? 4197));
  console.log('Solstice Drift running on http://127.0.0.1:' + server.address().port);
}
