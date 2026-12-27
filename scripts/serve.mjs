import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const ASSETS = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/index.html', ['index.html', 'text/html; charset=utf-8']],
  ['/styles.css', ['styles.css', 'text/css; charset=utf-8']],
  ['/src/app.mjs', ['src/app.mjs', 'text/javascript; charset=utf-8']],
  ['/src/core.mjs', ['src/core.mjs', 'text/javascript; charset=utf-8']],
  ['/src/github.mjs', ['src/github.mjs', 'text/javascript; charset=utf-8']]
]);
const CSP = "default-src 'none'; script-src 'self'; style-src 'self'; connect-src https://api.github.com; img-src 'none'; base-uri 'none'; form-action 'none'; object-src 'none'; frame-ancestors 'none'";
const HEADERS = {
  'Content-Security-Policy': CSP,
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'no-store',
  'Cross-Origin-Resource-Policy': 'same-origin'
};

export function createLocalServer() {
  const files = new Map([...ASSETS.entries()].map(([path, [file, type]]) => [
    path, { type, data:readFileSync(resolve(ROOT, file)) }
  ]));
  return createServer((req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { ...HEADERS, Allow:'GET, HEAD', 'Content-Type':'text/plain; charset=utf-8' });
      res.end('Method not allowed.');
      return;
    }
    const selection = files.get(req.url);
    if (!selection) {
      res.writeHead(404, { ...HEADERS, 'Content-Type':'text/plain; charset=utf-8' });
      res.end(req.method === 'HEAD' ? undefined : 'Not found.');
      return;
    }
    res.writeHead(200, { ...HEADERS, 'Content-Type':selection.type, 'Content-Length':selection.data.length });
    res.end(req.method === 'HEAD' ? undefined : selection.data);
  });
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const args = process.argv.slice(2);
  if (args.length && (args.length !== 2 || args[0] !== '--port' || !/^\d+$/.test(args[1]))) {
    console.error('Usage: node scripts/serve.mjs [--port PORT]');
    process.exitCode = 1;
  } else {
    const port = args.length ? Number(args[1]) : 4173;
    if (!Number.isInteger(port) || port < 0 || port > 65535 || (port !== 0 && port < 1024)) {
      console.error('Choose port 0 or 1024–65535.');
      process.exitCode = 1;
    } else {
      const server = createLocalServer();
      server.on('error', error => {
        console.error('Local server failed: ' + error.code);
        process.exitCode = 1;
      });
      server.listen(port, '127.0.0.1', () => {
        console.log('ForkLens: http://127.0.0.1:' + server.address().port + '/');
      });
    }
  }
}
