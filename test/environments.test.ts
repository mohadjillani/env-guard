import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { defineEnv, EnvValidationError, MASKED, envPort } from '../src/index.js';

function failure(run: () => unknown): EnvValidationError {
  try {
    run();
  } catch (error) {
    if (error instanceof EnvValidationError) return error;
    throw error;
  }
  throw new Error('expected defineEnv to throw');
}

describe('per-environment overrides', () => {
  const schema = z.object({
    NODE_ENV: z.enum(['development', 'test', 'production']),
    SENTRY_DSN: z.url(),
    PORT: envPort(),
  });
  const environments = {
    test: { SENTRY_DSN: z.url().optional(), PORT: envPort().default(0) },
  };

  it('applies the override matching NODE_ENV from the source', () => {
    const env = defineEnv({
      schema,
      environments,
      source: { NODE_ENV: 'test' },
      onError: 'throw',
    });

    expect(env).toEqual({ NODE_ENV: 'test', PORT: 0 });
  });

  it('leaves the base schema alone for environments without an override', () => {
    const problems = failure(() =>
      defineEnv({ schema, environments, source: { NODE_ENV: 'production' }, onError: 'throw' }),
    );

    expect(problems.issues.map((issue) => issue.key)).toEqual(['SENTRY_DSN', 'PORT']);
  });

  it('lets the environment be chosen explicitly instead of from NODE_ENV', () => {
    const env = defineEnv({
      schema,
      environments,
      environment: 'test',
      source: { NODE_ENV: 'production' },
      onError: 'throw',
    });

    expect(env.PORT).toBe(0);
  });

  it('does nothing when the source has no NODE_ENV and no environment is given', () => {
    const problems = failure(() =>
      defineEnv({
        schema: z.object({ REQUIRED: z.string() }),
        environments: { test: { REQUIRED: z.string().optional() } },
        source: {},
        onError: 'throw',
      }),
    );

    expect(problems.issues).toHaveLength(1);
  });
});

describe('strict unknown-key reporting', () => {
  const schema = z.object({ APP_DATABASE_URL: z.string(), APP_PORT: envPort() });

  it('is off by default, so unrelated variables in process.env are ignored', () => {
    const env = defineEnv({
      schema,
      source: { APP_DATABASE_URL: 'postgres://x', APP_PORT: '80', PATH: '/usr/bin' },
      onError: 'throw',
    });

    expect(Object.keys(env)).toEqual(['APP_DATABASE_URL', 'APP_PORT']);
  });

  it('reports typos under a prefix while still ignoring everything else', () => {
    const problems = failure(() =>
      defineEnv({
        schema,
        strict: { prefix: 'APP_' },
        source: {
          APP_DATABSE_URL: 'postgres://x',
          APP_PORT: '80',
          PATH: '/usr/bin',
          APP_ZZZ: '1',
        },
        onError: 'throw',
      }),
    );

    expect(problems.issues).toEqual([
      { key: 'APP_DATABASE_URL', problem: 'Missing (required)', received: undefined },
      {
        key: 'APP_DATABSE_URL',
        problem: 'Not declared in the schema (typo?)',
        received: 'postgres://x',
      },
      { key: 'APP_ZZZ', problem: 'Not declared in the schema (typo?)', received: '1' },
    ]);
  });

  it('reports every unknown variable when strict is true', () => {
    const problems = failure(() =>
      defineEnv({
        schema,
        strict: true,
        source: { APP_DATABASE_URL: 'postgres://x', APP_PORT: '80', EXTRA: 'value' },
        onError: 'throw',
      }),
    );

    expect(problems.issues).toEqual([
      { key: 'EXTRA', problem: 'Not declared in the schema (typo?)', received: 'value' },
    ]);
  });

  it('masks the value of an unknown variable that looks like a secret', () => {
    const problems = failure(() =>
      defineEnv({
        schema,
        strict: { prefix: 'APP_' },
        source: { APP_DATABASE_URL: 'postgres://x', APP_PORT: '80', APP_API_KEY: 'leaked' },
        onError: 'throw',
      }),
    );

    expect(problems.issues[0]?.received).toBe(MASKED);
    expect(problems.message).not.toContain('leaked');
  });

  it('considers variables added by an environment override as declared', () => {
    const env = defineEnv({
      schema,
      environments: { test: { APP_MOCK_UPSTREAM: z.string() } },
      strict: { prefix: 'APP_' },
      source: {
        NODE_ENV: 'test',
        APP_DATABASE_URL: 'postgres://x',
        APP_PORT: '80',
        APP_MOCK_UPSTREAM: 'http://localhost:9',
      },
      onError: 'throw',
    });

    expect(env).toEqual({
      APP_DATABASE_URL: 'postgres://x',
      APP_PORT: 80,
      APP_MOCK_UPSTREAM: 'http://localhost:9',
    });
  });
});
