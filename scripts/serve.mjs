// Development server. Only the listed application files are reachable.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const host = '127.0.0.1';
const port = Number(process.env.PORT ?? 8000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be an integer between 1 and 65535.');
}
const pages = new Map([
  ['/', ['index.html', 'text/html']],
  ['/index.html', ['index.html', 'text/html']],
  ['/styles.css', ['styles.css', 'text/css']],
  ...['app', 'engine', 'safety', 'clinical', 'evidence'].map(name => [
    '/' + name + '.mjs', [name + '.mjs', 'text/javascript'],
  ]),
  ['/dist/psych-safety-chatbot.html', ['dist/psych-safety-chatbot.html', 'text/html']],
]);

const server = createServer(async (request, response) => {
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('Referrer-Policy', 'no-referrer');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('X-Frame-Options', 'DENY');
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }
  const page = pages.get(request.url?.split('?')[0]);
  if (!page) {
    response.writeHead(404).end();
    return;
  }
  try {
    const [filename, mime] = page;
    const contents = await readFile(new URL(filename, root));
    response.writeHead(200, { 'Content-Type': mime + '; charset=utf-8' });
    response.end(request.method === 'HEAD' ? undefined : contents);
  } catch {
    response.writeHead(404).end();
  }
});

server.on('error', error => {
  console.error('Unable to start the local server:', error.message);
  process.exitCode = 1;
});
server.listen(port, host, () => console.log('Psych Casebook: http://' + host + ':' + port + '/'));
