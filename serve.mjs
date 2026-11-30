import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const files = new Map([
  ['/', ['index.html', 'text/html']],
  ['/index.html', ['index.html', 'text/html']],
  ['/style.css', ['style.css', 'text/css']],
  ...['app', 'timer', 'art', 'report'].map(name => [`/${name}.mjs`, [`${name}.mjs`, 'text/javascript']]),
]);
const port = Number(process.env.PIXEL_BREAK_PORT ?? 4180);
createServer(async (req, res) => {
  const file = files.get(req.url.split('?')[0]);
  if (!file || !['HEAD', 'GET'].includes(req.method)) { res.writeHead(404).end(); return; }
  try {
    const body = await readFile(new URL(file[0], import.meta.url));
    res.writeHead(200, { 'Content-Type': file[1] + '; charset=utf-8', 'Cache-Control': 'no-store' })
      .end(req.method === 'HEAD' ? undefined : body);
  } catch {
    res.writeHead(500).end('Unable to read app file');
  }
}).listen(port, '127.0.0.1', () => console.log(`Pixel Break is running at http://localhost:${port}`));

