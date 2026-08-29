import { expectTypeOf, test } from 'vitest';
import { z } from 'zod';
import { defineEnv, envBool, envInt, envList, envPort, envUrl } from '../src/index.js';

test('defineEnv returns the inferred output type of the schema, read-only', () => {
  const env = defineEnv({
    schema: z.object({
      NAME: z.string(),
      PORT: envPort().default(3000),
      WORKERS: envInt({ min: 1 }),
      DEBUG: envBool().optional(),
      ORIGINS: envList(),
      API_URL: envUrl(),
      LEVEL: z.enum(['debug', 'info']).default('info'),
    }),
    source: {},
    onError: 'throw',
  });

  expectTypeOf(env.NAME).toEqualTypeOf<string>();
  expectTypeOf(env.PORT).toEqualTypeOf<number>();
  expectTypeOf(env.WORKERS).toEqualTypeOf<number>();
  expectTypeOf(env.DEBUG).toEqualTypeOf<boolean | undefined>();
  expectTypeOf(env.ORIGINS).toEqualTypeOf<string[]>();
  expectTypeOf(env.API_URL).toEqualTypeOf<string>();
  expectTypeOf(env.LEVEL).toEqualTypeOf<'debug' | 'info'>();

  // @ts-expect-error the config object is read-only
  env.NAME = 'changed';
});
