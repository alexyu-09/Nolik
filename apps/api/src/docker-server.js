import { createServer } from 'node:http';

const port = Number(process.env.PORT ?? 3000);

const server = createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ service: 'api', status: 'ok' }));
    return;
  }

  res.writeHead(200, { 'content-type': 'text/plain' });
  res.end('family-finance-api');
});

server.listen(port, '0.0.0.0');
