import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  defineEnv,
  EnvValidationError,
  MASKED,
  renderReport,
  supportsColor,
} from '../src/index.js';
import type { EnvIssue } from '../src/index.js';

const issues: EnvIssue[] = [
  { key: 'DATABASE_URL', problem: 'Missing (required)', received: undefined },
  { key: 'PORT', problem: 'Invalid input: expected number, received NaN', received: 'eighty' },
  {
    key: 'DATABASE_PASSWORD',
    problem: 'Too small: expected string to have >=8 characters',
    received: MASKED,
  },
];

describe('renderReport', () => {
  it('renders every issue as one aligned table without colour by default', () => {
    expect(renderReport(issues)).toMatchInlineSnapshot(`
      "Invalid environment: 3 problems

        VARIABLE           PROBLEM                                            RECEIVED
        DATABASE_URL       Missing (required)                                 —
        PORT               Invalid input: expected number, received NaN       "eighty"
        DATABASE_PASSWORD  Too small: expected string to have >=8 characters  [masked]

      Fix the variables above and start again."
    `);
  });

  it('wraps only the heading and header row in ANSI codes when colour is on', () => {
    const output = renderReport(issues.slice(0, 1), { color: true });
    const lines = output.split('\n');

    expect(lines[0]).toBe('[31m[1mInvalid environment: 1 problem[0m');
    expect(lines[2]?.startsWith('\u001b[2m  VARIABLE')).toBe(true);
    expect(lines[2]?.endsWith('\u001b[0m')).toBe(true);
    expect(lines[3]).toBe('  DATABASE_URL  Missing (required)  —');
    expect(lines.slice(3).join('\n')).not.toContain('');
  });

  it('truncates long values so one bad variable cannot flood the terminal', () => {
    const output = renderReport([{ key: 'LONG', problem: 'Invalid', received: 'x'.repeat(200) }]);
    const row = output.split('\n').find((line) => line.trimStart().startsWith('LONG'));

    expect(row).toBeDefined();
    expect(row?.length).toBeLessThan(120);
    expect(row).toContain('…"');
  });
});

describe('supportsColor', () => {
  it('is on only for a TTY without NO_COLOR and with a capable TERM', () => {
    expect(supportsColor({ isTTY: true }, {})).toBe(true);
    expect(supportsColor({ isTTY: false }, {})).toBe(false);
    expect(supportsColor({}, {})).toBe(false);
    expect(supportsColor({ isTTY: true }, { NO_COLOR: '1' })).toBe(false);
    expect(supportsColor({ isTTY: true }, { NO_COLOR: '' })).toBe(true);
    expect(supportsColor({ isTTY: true }, { TERM: 'dumb' })).toBe(false);
  });
});

describe('secret masking', () => {
  const schema = z.object({
    API_KEY: z.string().min(32),
    DATABASE_PASSWORD: z.string().min(12),
    STRIPE_SECRET: z.string().startsWith('sk_'),
    APP_NAME: z.string().min(1),
  });
  const source = {
    API_KEY: 'short-key-value',
    DATABASE_PASSWORD: 'hunter2',
    STRIPE_SECRET: 'pk_live_wrong_prefix',
    APP_NAME: '',
  };
  const secretValues = [source.API_KEY, source.DATABASE_PASSWORD, source.STRIPE_SECRET];

  function capture(): EnvValidationError {
    try {
      defineEnv({ schema, source, onError: 'throw' });
    } catch (error) {
      if (error instanceof EnvValidationError) return error;
      throw error;
    }
    throw new Error('expected defineEnv to throw');
  }

  it('never puts a secret value into the report or the error message', () => {
    const failure = capture();

    for (const value of secretValues) {
      expect(failure.message).not.toContain(value);
      expect(renderReport(failure.issues)).not.toContain(value);
      for (const issue of failure.issues) {
        expect(issue.problem).not.toContain(value);
        expect(issue.received).not.toBe(value);
      }
    }
  });

  it('still names the variable and describes the problem for a masked value', () => {
    const failure = capture();
    const byKey = Object.fromEntries(failure.issues.map((issue) => [issue.key, issue]));

    expect(byKey.API_KEY).toEqual({
      key: 'API_KEY',
      problem: expect.stringContaining('>=32') as string,
      received: MASKED,
    });
    expect(byKey.STRIPE_SECRET?.received).toBe(MASKED);
    expect(byKey.APP_NAME?.received).toBe('');
  });

  it('reports a missing secret as missing rather than masked', () => {
    const failure = (() => {
      try {
        defineEnv({ schema: z.object({ API_KEY: z.string() }), source: {}, onError: 'throw' });
      } catch (error) {
        return error as EnvValidationError;
      }
      throw new Error('expected defineEnv to throw');
    })();

    expect(failure.issues[0]).toEqual({
      key: 'API_KEY',
      problem: 'Missing (required)',
      received: undefined,
    });
  });

  it('accepts an explicit list of secret names instead of the default pattern', () => {
    const failure = (() => {
      try {
        defineEnv({
          schema: z.object({ SESSION_SALT: z.string().min(16), API_KEY: z.string().min(16) }),
          source: { SESSION_SALT: 'tiny', API_KEY: 'also-tiny' },
          secrets: ['SESSION_SALT'],
          onError: 'throw',
        });
      } catch (error) {
        return error as EnvValidationError;
      }
      throw new Error('expected defineEnv to throw');
    })();
    const byKey = Object.fromEntries(failure.issues.map((issue) => [issue.key, issue]));

    expect(byKey.SESSION_SALT?.received).toBe(MASKED);
    expect(byKey.API_KEY?.received).toBe('also-tiny');
  });

  it('masks a secret value that zod echoes inside its own message', () => {
    const failure = (() => {
      try {
        defineEnv({
          schema: z.object({ AUTH_TOKEN: z.literal('expected-token') }),
          source: { AUTH_TOKEN: 'leaked-token-value' },
          onError: 'throw',
        });
      } catch (error) {
        return error as EnvValidationError;
      }
      throw new Error('expected defineEnv to throw');
    })();

    expect(failure.message).not.toContain('leaked-token-value');
  });
});
