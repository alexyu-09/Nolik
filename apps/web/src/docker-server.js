import { createServer } from 'node:http';

const port = Number(process.env.PORT ?? 3001);

const server = createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ service: 'web', status: 'ok' }));
    return;
  }

  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  res.end('<h1>Family Finance Web</h1>');
});

server.listen(port, '0.0.0.0');
