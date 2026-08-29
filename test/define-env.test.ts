import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { defineEnv, EnvValidationError } from '../src/index.js';

const schema = z.object({
  DATABASE_URL: z.url(),
  PORT: z.coerce.number().int().min(1).max(65535),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
});

describe('defineEnv', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    delete process.env.ENV_GUARD_TEST_VALUE;
  });

  it('returns a typed, frozen config when every variable is valid', () => {
    const env = defineEnv({
      schema,
      source: { DATABASE_URL: 'postgres://localhost/app', PORT: '8080' },
      onError: 'throw',
    });

    expect(env).toEqual({
      DATABASE_URL: 'postgres://localhost/app',
      PORT: 8080,
      LOG_LEVEL: 'info',
    });
    expect(Object.isFrozen(env)).toBe(true);
  });

  it('reads from process.env by default', () => {
    process.env.ENV_GUARD_TEST_VALUE = 'present';
    const env = defineEnv({
      schema: z.object({ ENV_GUARD_TEST_VALUE: z.string() }),
      onError: 'throw',
    });
    expect(env.ENV_GUARD_TEST_VALUE).toBe('present');
  });

  it('throws an EnvValidationError listing every problem, not just the first', () => {
    const attempt = () =>
      defineEnv({ schema, source: { PORT: 'not-a-number', LOG_LEVEL: 'loud' }, onError: 'throw' });

    expect(attempt).toThrow(EnvValidationError);
    try {
      attempt();
    } catch (error) {
      const failure = error as EnvValidationError;
      expect(failure.issues.map((issue) => issue.key)).toEqual([
        'DATABASE_URL',
        'PORT',
        'LOG_LEVEL',
      ]);
      expect(failure.issues[0]).toEqual({
        key: 'DATABASE_URL',
        problem: 'Missing (required)',
        received: undefined,
      });
      expect(failure.issues[1]?.received).toBe('not-a-number');
      expect(failure.message).toContain('3 problems');
    }
  });

  it('uses singular wording for a single problem', () => {
    expect(() =>
      defineEnv({ schema: z.object({ ONLY: z.string() }), source: {}, onError: 'throw' }),
    ).toThrow(/1 problem\b/);
  });

  it('writes the report to stderr and exits with code 1 by default', () => {
    const stderr = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    const exit = vi.spyOn(process, 'exit').mockImplementation(() => {
      throw new Error('exit called');
    });

    expect(() => defineEnv({ schema, source: {} })).toThrow('exit called');

    expect(exit).toHaveBeenCalledWith(1);
    const output = String(stderr.mock.calls[0]?.[0]);
    expect(output).toContain('Invalid environment: 2 problems');
    expect(output).toMatch(/DATABASE_URL\s+Missing \(required\)/);
    expect(output).toMatch(/PORT\s+Missing \(required\)/);
  });
});
