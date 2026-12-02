import http from 'node:http';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { SRC, generateSiteData, toPosix } from './build.mjs';

const PORT = Number(process.env.PORT || 5173);
const clients = new Set();

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.map': 'application/json; charset=utf-8',
};

const LIVE_RELOAD_SCRIPT = `<script>
(function () {
  var source = new EventSource('/__sse__');
  source.onmessage = function (event) {
    if (event.data === 'reload') window.location.reload();
  };
})();
</script>`;

function broadcast() {
  for (const client of clients) {
    client.write('data: reload\n\n');
  }
}

function normalizeWatchPath(value) {
  let rel = toPosix(String(value || ''));
  const prefix = `${toPosix(SRC)}/`;
  if (rel.startsWith(prefix)) rel = rel.slice(prefix.length);
  return rel;
}

async function serveFile(filePath, res) {
  const ext = path.extname(filePath).toLowerCase();
  const type = MIME[ext] || 'application/octet-stream';
  const content = await fs.readFile(filePath);

  if (type.startsWith('text/html')) {
    let html = content.toString('utf8');
    html = /<\/body>/i.test(html)
      ? html.replace(/<\/body>/i, `${LIVE_RELOAD_SCRIPT}</body>`)
      : `${html}${LIVE_RELOAD_SCRIPT}`;
    res.writeHead(200, {
      'Content-Type': type,
      'Cache-Control': 'no-cache',
    });
    res.end(html);
    return;
  }

  res.writeHead(200, {
    'Content-Type': type,
    'Cache-Control': 'no-cache',
  });
  res.end(content);
}

const server = http.createServer(async (req, res) => {
  const requestUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

  if (requestUrl.pathname === '/__sse__') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    });
    res.write(': connected\n\n');
    clients.add(res);
    req.on('close', () => clients.delete(res));
    return;
  }

  let pathname;
  try {
    pathname = decodeURIComponent(requestUrl.pathname);
  } catch {
    res.writeHead(400).end('Bad Request');
    return;
  }

  let filePath = path.resolve(SRC, `.${pathname}`);
  if (filePath !== SRC && !filePath.startsWith(`${SRC}${path.sep}`)) {
    res.writeHead(403).end('Forbidden');
    return;
  }

  try {
    const stat = await fs.stat(filePath);
    if (stat.isDirectory()) filePath = path.join(filePath, 'index.html');
    await serveFile(filePath, res);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('404 Not Found');
  }
});

await generateSiteData();

let timer = null;
const watcher = fsSync.watch(SRC, { recursive: true }, (_event, filename) => {
  const rel = normalizeWatchPath(filename);
  if (!rel || rel.startsWith('api/')) return;
  if (!(rel.startsWith('store/') || rel === 'iframe/gallery.html')) return;

  clearTimeout(timer);
  timer = setTimeout(async () => {
    try {
      await generateSiteData();
      broadcast();
    } catch (error) {
      console.error('[watch]', error instanceof Error ? error.message : error);
    }
  }, 200);
});

server.listen(PORT, () => {
  console.log(`实时预览已启动：http://localhost:${PORT}`);
});

process.on('SIGINT', () => {
  watcher.close();
  server.close();
  process.exit(0);
});
