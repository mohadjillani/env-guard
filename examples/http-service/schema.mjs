// The single source of truth for what this service needs from its environment.
// `config.mjs` validates against it at boot; `.env.example` is generated from it.
import { z } from 'zod';
import { envBool, envList, envPort, envUrl } from '@mohadjillani/env-guard';

export const schema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development')
    .describe('Runtime mode'),
  PORT: envPort().default(3000).describe('TCP port the HTTP server listens on'),
  DATABASE_URL: envUrl({ protocols: ['postgres:', 'postgresql:'] }).describe(
    'PostgreSQL connection string',
  ),
  SESSION_SECRET: z
    .string()
    .min(32)
    .describe('Signs session cookies. Rotating it logs every user out.'),
  CORS_ORIGINS: envList()
    .default([])
    .describe('Comma-separated browser origins allowed to call the API'),
  ENABLE_METRICS: envBool().default(false).describe('Expose /metrics for Prometheus'),
  SENTRY_DSN: envUrl().optional().describe('Error reporting endpoint; omit to disable'),
});
