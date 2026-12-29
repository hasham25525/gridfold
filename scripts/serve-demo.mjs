// Serves the built site (apps/demo/out) for the browser tests. Build it first: npm run demo:build
import { readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'apps', 'demo', 'out');
const port = Number(process.env.PORT ?? 3211);
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

/**
 * Next.js asks for the data of a page it may go to next as `__next.docs.columns.__PAGE__.txt`. A build
 * made on Windows writes that file as `__next.docs\columns\__PAGE__.txt`, in folders, because the
 * exporter only turns `/` into dots. A build made anywhere else, such as the published site, has the
 * file under the name that is asked for.
 */
function windowsPrefetchFile(file) {
  const match = /^__next\.(.+)\.txt$/.exec(path.basename(file));
  if (!match) return null;
  const [first, ...rest] = match[1].split('.');
  return rest.length ? path.join(path.dirname(file), `__next.${first}`, ...rest) + '.txt' : null;
}

const exists = (file) => stat(file).then(
  () => true,
  () => false
);

createServer(async (request, response) => {
  const { pathname, search } = new URL(request.url ?? '/', 'http://localhost');
  let file = path.join(root, decodeURIComponent(pathname));
  try {
    if (file !== root && !file.startsWith(root + path.sep)) throw new Error('outside the site');
    if (!(await exists(file))) file = windowsPrefetchFile(file) ?? file;
    if ((await stat(file)).isDirectory()) {
      // A page is a folder with an index.html. Without the slash, links inside it would go wrong.
      if (!pathname.endsWith('/')) {
        response.writeHead(308, { location: `${pathname}/${search}` }).end();
        return;
      }
      file = path.join(file, 'index.html');
    }
    const body = await readFile(file);
    response.writeHead(200, { 'content-type': types[path.extname(file)] ?? 'application/octet-stream' }).end(body);
  } catch {
    // What a static host does for a page that is not there.
    const body = await readFile(path.join(root, '404.html')).catch(() => '');
    response.writeHead(404, { 'content-type': types['.html'] }).end(body);
  }
}).listen(port, '127.0.0.1', () => console.log(`Site on http://127.0.0.1:${port}`));
