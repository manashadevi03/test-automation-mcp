// A small API to practise on: users is healthy, orders is slow, payments is down.
import http from 'node:http';
import { pathToFileURL } from 'node:url';

export function startDemoApi(port = 4300) {
  const server = http.createServer((req, res) => {
    const { pathname, searchParams } = new URL(req.url, 'http://localhost');
    const send = (status, body) => res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));
    if (pathname === '/users') return send(200, [{ id: 1, name: 'Demo user' }]);
    if (pathname === '/orders') return setTimeout(() => send(200, []), 900);
    if (pathname === '/payments') return send(503, { error: 'Service unavailable' });
    if (pathname === '/total') {
      const price = Number(searchParams.get('price') ?? NaN);
      const count = Number(searchParams.get('count') ?? NaN);
      if (!(price >= 0) || !(count > 0)) return send(400, { error: 'price and count are required' });
      // Planted bug: 10 or more items should get 10 percent off, but this needs 11.
      return send(200, { total: count > 10 ? price * count * 0.9 : price * count });
    }
    return send(404, { error: 'Not found' });
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => resolve({ url: `http://127.0.0.1:${server.address().port}`, stop: () => server.close() }));
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { url } = await startDemoApi();
  console.log(`Demo API on ${url} (press Ctrl+C to stop)`);
}
