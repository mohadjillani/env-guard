import { createServer } from 'node:http';
import { env } from './config.mjs';

const server = createServer((request, response) => {
  response.setHeader('content-type', 'application/json');
  response.end(
    JSON.stringify({
      ok: true,
      mode: env.NODE_ENV,
      metrics: env.ENABLE_METRICS,
      origins: env.CORS_ORIGINS,
    }),
  );
});

server.listen(env.PORT, () => {
  console.log(`listening on http://localhost:${String(env.PORT)} (${env.NODE_ENV})`);
});
