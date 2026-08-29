import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { envBool, envList, envPort, envUrl, generateEnvExample } from '../src/index.js';

describe('generateEnvExample', () => {
  const schema = z.object({
    NODE_ENV: z.enum(['development', 'production']).default('development').describe('Runtime mode'),
    PORT: envPort().default(3000).describe('Listening port'),
    DATABASE_URL: envUrl().describe('Connection string'),
    API_KEY: z.string().min(32),
    ENABLE_METRICS: envBool().default(false),
    CORS_ORIGINS: envList().default(['http://localhost:3000', 'http://localhost:5173']),
    SENTRY_DSN: envUrl().optional().describe('Omit to disable'),
    WEBHOOK_SECRET: z.string().optional(),
    GREETING: z.string().default('hello world'),
  });

  it('renders one block per variable with description, markers, and the right assignment form', () => {
    expect(generateEnvExample(schema)).toMatchInlineSnapshot(`
      "# Generated from the env schema by env-guard. Edit the schema, then regenerate this file.

      # Runtime mode
      NODE_ENV=development

      # Listening port
      PORT=3000

      # Connection string
      # required
      DATABASE_URL=

      # required, secret
      API_KEY=

      ENABLE_METRICS=false

      CORS_ORIGINS=http://localhost:3000,http://localhost:5173

      # Omit to disable
      # optional
      # SENTRY_DSN=

      # optional, secret
      # WEBHOOK_SECRET=

      GREETING="hello world"
      "
    `);
  });

  it('never writes a default value for a secret without marking it', () => {
    const output = generateEnvExample(z.object({ API_TOKEN: z.string().default('dev-token') }));
    expect(output).toContain('# secret\nAPI_TOKEN=dev-token');
  });

  it('accepts a custom header or none', () => {
    const tiny = z.object({ A: z.string() });
    expect(generateEnvExample(tiny, { header: '# my header' }).startsWith('# my header\n\n')).toBe(
      true,
    );
    expect(generateEnvExample(tiny, { header: false })).toBe('# required\nA=\n');
  });

  it('honours an explicit secrets list', () => {
    const output = generateEnvExample(z.object({ SALT: z.string(), API_KEY: z.string() }), {
      secrets: ['SALT'],
    });
    expect(output).toContain('# required, secret\nSALT=');
    expect(output).toContain('# required\nAPI_KEY=');
  });

  it('is deterministic across runs', () => {
    expect(generateEnvExample(schema)).toBe(generateEnvExample(schema));
  });
});
