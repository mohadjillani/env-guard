// Import this module first, anywhere. If the environment is wrong the process stops here,
// before a database client is created or a port is opened.
import { z } from 'zod';
import { defineEnv } from '@mohadjillani/env-guard';
import { schema } from './schema.mjs';

export const env = defineEnv({
  schema,
  environments: {
    // Tests never need a real session secret; everything else stays as strict as production.
    test: { SESSION_SECRET: z.string().default('test-only-session-secret-not-for-production') },
  },
  strict: { prefix: 'APP_' },
});
