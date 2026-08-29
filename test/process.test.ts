// End-to-end: run the example service as a real child process against the built package.
// These tests exercise the actual exit code and stderr, not a mocked process.exit.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('..', import.meta.url));
const server = 'examples/http-service/server.mjs';
const config = 'examples/http-service/config.mjs';
const baseEnv = { PATH: process.env.PATH ?? '', NODE_ENV: 'production' };

function run(args: string[], env: Record<string, string>) {
  return spawnSync(process.execPath, args, { cwd: root, env, encoding: 'utf8' });
}

describe('example service as a child process', () => {
  it('exits 1 and prints every problem when the environment is wrong', () => {
    const result = run([server], {
      ...baseEnv,
      PORT: 'eighty',
      DATABASE_URL: 'localhost/app',
      SESSION_SECRET: 'hunter2-is-not-long-enough',
      APP_FEATURE_FLGS: 'typo',
    });

    expect(result.status).toBe(1);
    expect(result.stdout).toBe('');
    expect(result.stderr).toContain('Invalid environment: 4 problems');
    expect(result.stderr).toMatch(/PORT\s+Expected a port number between 1 and 65535\s+"eighty"/);
    expect(result.stderr).toMatch(/DATABASE_URL\s+Expected an absolute URL/);
    expect(result.stderr).toMatch(/SESSION_SECRET\s+.*\[masked\]/);
    expect(result.stderr).toMatch(/APP_FEATURE_FLGS\s+Not declared in the schema/);
    expect(result.stderr).not.toContain('hunter2-is-not-long-enough');
    expect(result.stderr).not.toContain('');
  });

  it('boots with a typed, coerced config when the environment is valid', () => {
    const result = run(
      [
        '--input-type=module',
        '-e',
        `const { env } = await import('./${config}'); console.log(JSON.stringify(env));`,
      ],
      {
        ...baseEnv,
        DATABASE_URL: 'postgres://app@localhost/app',
        SESSION_SECRET: 'x'.repeat(40),
        CORS_ORIGINS: 'https://a.example, https://b.example',
        ENABLE_METRICS: 'yes',
      },
    );

    expect(result.stderr).toBe('');
    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout) as unknown).toEqual({
      NODE_ENV: 'production',
      PORT: 3000,
      DATABASE_URL: 'postgres://app@localhost/app',
      SESSION_SECRET: 'x'.repeat(40),
      CORS_ORIGINS: ['https://a.example', 'https://b.example'],
      ENABLE_METRICS: true,
    });
  });

  it('relaxes the session secret under NODE_ENV=test through the environment override', () => {
    const result = run(
      [
        '--input-type=module',
        '-e',
        `const { env } = await import('./${config}'); console.log(env.SESSION_SECRET);`,
      ],
      { ...baseEnv, NODE_ENV: 'test', DATABASE_URL: 'postgres://app@localhost/app' },
    );

    expect(result.status).toBe(0);
    expect(result.stdout.trim()).toBe('test-only-session-secret-not-for-production');
  });
});

describe('env-guard-example cli', () => {
  it('prints exactly the committed .env.example for the example schema', () => {
    const result = run(['dist/bin.js', 'examples/http-service/schema.mjs'], baseEnv);

    expect(result.status).toBe(0);
    expect(result.stdout).toBe(readFileSync(`${root}examples/http-service/.env.example`, 'utf8'));
  });

  it('explains itself and fails clearly on bad input', () => {
    expect(run(['dist/bin.js', '--help'], baseEnv).stdout).toContain('Usage: env-guard-example');
    expect(run(['dist/bin.js'], baseEnv).status).toBe(2);

    const wrongExport = run(
      ['dist/bin.js', 'examples/http-service/schema.mjs', '--export', 'nope'],
      baseEnv,
    );
    expect(wrongExport.status).toBe(2);
    expect(wrongExport.stderr).toContain('does not export a zod object schema as "nope"');

    const missing = run(['dist/bin.js', 'examples/does-not-exist.mjs'], baseEnv);
    expect(missing.status).toBe(2);
    expect(missing.stderr).toContain('Cannot find module');
  });
});
