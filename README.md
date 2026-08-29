# env-guard

[![ci](https://github.com/mohadjillani/env-guard/actions/workflows/ci.yml/badge.svg)](https://github.com/mohadjillani/env-guard/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/@mohadjillani/env-guard)](https://www.npmjs.com/package/@mohadjillani/env-guard)
[![license](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

**Fail at boot, not at 2am.** Validate `process.env` against a zod schema when the process starts, see _every_ problem in one table, and generate `.env.example` from the same schema so it can never drift.

```sh
npm install @mohadjillani/env-guard zod
```

## Overview

A service that reads `process.env.DATABASE_URL` directly has no idea whether the value is missing, misspelled, or pointing at the wrong protocol until the first query fails — often minutes after deploy, under traffic. `env-guard` moves that failure to the first millisecond of the process and makes it legible:

- **Typed config.** `defineEnv` returns a frozen object whose type is inferred from the schema. Nothing else in the codebase touches `process.env`.
- **Every problem at once.** A deploy with three wrong variables fails once with three rows, not three times with one line each.
- **Secrets stay secret.** Values for keys that look like credentials are replaced with `[masked]` in the report and in thrown errors.
- **Schema-generated `.env.example`.** One command produces the example file; a CI check fails the build when it is stale.
- **Coercions that mean what they say.** `envBool()` rejects `"maybe"`, `envPort()` rejects `0`, and `"false"` is never `true`.

This is a small, production-oriented library: one function, six helpers, and a CLI, under 1 KB for `defineEnv` alone and about 2 KB for everything (minified + brotli, zod excluded). The `size-limit` check in CI keeps it that way.

## Quick start

```ts
// src/config.ts — import this first, anywhere
import { z } from 'zod';
import { defineEnv, envBool, envPort, envUrl } from '@mohadjillani/env-guard';

export const env = defineEnv({
  schema: z.object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: envPort().default(3000),
    DATABASE_URL: envUrl({ protocols: ['postgres:'] }),
    SESSION_SECRET: z.string().min(32),
    ENABLE_METRICS: envBool().default(false),
  }),
});

env.PORT; // number
env.ENABLE_METRICS; // boolean
```

### What failure looks like

Starting the [example service](examples/http-service) with a wrong port, a relative database URL, and a short secret:

```
Invalid environment: 3 problems

  VARIABLE        PROBLEM                                             RECEIVED
  PORT            Expected a port number between 1 and 65535          "eighty"
  DATABASE_URL    Expected an absolute URL                            "localhost/app"
  SESSION_SECRET  Too small: expected string to have >=32 characters  [masked]

Fix the variables above and start again.
```

Exit code `1`, nothing on stdout, no stack trace. The heading is red when stderr is an interactive terminal; plain when it is a log file (`NO_COLOR` is honoured).

## How it works

```mermaid
flowchart LR
  A[import config.ts] --> B[defineEnv]
  B --> C{schema.safeParse<br/>process.env}
  C -- ok --> D[frozen, typed env]
  C -- issues --> E[mask secrets<br/>render table]
  E --> F{onError}
  F -- exit --> G[stderr + exit 1]
  F -- throw --> H[EnvValidationError]
```

## API

### `defineEnv(options)`

| Option         | Type                                | Default                            | Purpose                                                                                                                 |
| -------------- | ----------------------------------- | ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `schema`       | `z.ZodObject`                       | —                                  | Every variable the process needs.                                                                                       |
| `source`       | `Record<string, string\|undefined>` | `process.env`                      | Where values come from. Pass an object in tests.                                                                        |
| `environments` | `Record<string, ZodRawShape>`       | —                                  | Per-environment adjustments applied with `schema.extend()`. See below.                                                  |
| `environment`  | `string`                            | `source.NODE_ENV`                  | Which `environments` entry applies.                                                                                     |
| `strict`       | `boolean \| { prefix }`             | `false`                            | Report variables the schema does not declare. Use `{ prefix: 'APP_' }` to catch typos without complaining about `PATH`. |
| `secrets`      | `string[] \| RegExp`                | `/SECRET\|TOKEN\|KEY\|PASSWORD…/i` | Which values to mask.                                                                                                   |
| `onError`      | `'exit' \| 'throw'`                 | `'exit'`                           | Print and `process.exit(1)`, or throw `EnvValidationError`.                                                             |

Returns `Readonly<z.output<typeof schema>>`. The object is frozen; assigning to it is a type error and a runtime no-op.

### Helpers

Environment variables are strings. These turn them into the value the program wants and reject anything ambiguous — deliberately not `z.coerce`, whose `Boolean("false") === true` is the exact bug a config validator exists to prevent.

| Helper                               | Accepts                                            | Returns    |
| ------------------------------------ | -------------------------------------------------- | ---------- |
| `envBool()`                          | `true/false`, `1/0`, `yes/no`, `on/off` (any case) | `boolean`  |
| `envInt({ min?, max? })`             | base-10 integers; no floats, hex, or exponents     | `number`   |
| `envPort()`                          | integers 1–65535                                   | `number`   |
| `envUrl({ protocols? })`             | absolute URLs, optionally restricted by protocol   | `string`   |
| `envList({ separator?, nonEmpty? })` | `"a, b,,c"` → `["a","b","c"]`                      | `string[]` |
| `envEnum([...])`                     | one of the words, trimmed                          | union      |

All compose with zod: `envPort().default(3000)`, `envUrl().optional()`, `envList().default([])`.

### `EnvValidationError`

Thrown when `onError: 'throw'`. `message` is the rendered table; `issues` is `{ key, problem, received }[]` with secret values already masked — safe to log.

### `generateEnvExample(schema, { secrets?, header? })` and the CLI

```sh
npx env-guard-example ./dist/config/schema.js > .env.example
```

The CLI imports the module with Node, reads its `schema` export (or `--export <name>`, or the default export), and prints the example. Point it at built JavaScript, or at a `.ts` file when Node is started with TypeScript support (`node --experimental-strip-types`, `tsx`).

## Per-environment overrides

Tests rarely need a real Sentry DSN or a 32-character session secret. Rather than making those variables optional everywhere — which weakens production — relax them for one environment:

```ts
export const env = defineEnv({
  schema,
  environments: {
    test: {
      SENTRY_DSN: envUrl().optional(),
      SESSION_SECRET: z.string().default('test-only-value'),
    },
  },
});
```

The override is chosen by `NODE_ENV` (or the explicit `environment` option) and applied with `schema.extend()`. The returned **type** follows the base schema, so overrides should only relax or add variables, never change a variable's type.

## Secrets and masking

Any key matching `SECRET`, `TOKEN`, `KEY`, `PASSWORD`, `PASSWD`, `PRIVATE`, or `CREDENTIAL` (case-insensitive) has its value replaced with `[masked]` in the table, in `EnvValidationError.message`, and in `issues[].received`. If zod's own message echoes the value (as `z.literal` does), that is masked too. Pass `secrets: ['SESSION_SALT']` or a `RegExp` to override the default. See [SECURITY.md](SECURITY.md) for what masking does and does not protect against.

## Generating `.env.example`

The schema is the only place variables are declared, so the example file is generated from it rather than maintained by hand:

<table>
<tr><th>Schema</th><th>Generated <code>.env.example</code></th></tr>
<tr><td>

```ts
z.object({
  PORT: envPort().default(3000).describe('Listening port'),
  DATABASE_URL: envUrl().describe('Connection string'),
  API_KEY: z.string().min(32),
  SENTRY_DSN: envUrl().optional(),
});
```

</td><td>

```dotenv
# Listening port
PORT=3000

# Connection string
# required
DATABASE_URL=

# required, secret
API_KEY=

# optional
# SENTRY_DSN=
```

</td></tr>
</table>

Keep it honest in CI with one line — this repository does exactly this for its own example service ([`scripts/check-example.mjs`](scripts/check-example.mjs)):

```sh
npx env-guard-example ./dist/schema.js | diff - .env.example
```

## Testing

```sh
npm test            # unit + snapshot + type tests + the example service as a real child process
npm run example:check
npm run size
```

The suite runs on Node 20, 22 and 24 in CI. The tests most worth reading:

- [`test/report.test.ts`](test/report.test.ts) — asserts that no secret value reaches stderr, the error message, or `issues[]`.
- [`test/process.test.ts`](test/process.test.ts) — spawns the example service and checks the real exit code and stderr, not a mocked `process.exit`.
- [`test/helpers.test.ts`](test/helpers.test.ts) — the accept/reject tables for every coercion.

Coverage thresholds are enforced (95% lines) so the number means something; what coverage cannot tell you is whether the messages are useful, which is why the process-level test compares literal output.

## Design decisions

Each is recorded as an ADR in [`docs/adr/`](docs/adr):

1. [zod is a peer dependency, and only zod 4 is supported](docs/adr/001-zod-as-peer-dependency.md) — consumers already have it; bundling would duplicate it and break `instanceof` checks.
2. [Exit by default, throw by option](docs/adr/002-exit-by-default-throw-by-option.md) — at boot, a table and exit code 1 is what an operator and an orchestrator both want; `'throw'` exists for serverless and tests.
3. [The schema generates `.env.example`](docs/adr/003-schema-generates-env-example.md) — a hand-maintained example drifts; a generated one that CI diffs cannot.

The motivating scenario is written up in [`docs/why.md`](docs/why.md).

## Tradeoffs

- **Name-based masking** is safe by default and needs no API surface, but a secret in an unusually named variable (`DB_PASS`) is not masked unless you say so. The explicit `secrets` option exists for that.
- **All-errors reporting** costs nothing — zod already collects every issue — but the table assumes flat `KEY=value` variables; nested objects and arrays of objects are out of scope.
- **`strict: true`** against the raw `process.env` will report `PATH`, `HOME`, and everything else. It is meant for a filtered source or with a `prefix`.
- **The CLI imports your module.** Side effects at import time run. Keep the schema in its own file, as the example does.

## Limits

- Does not load `.env` files. Use `node --env-file`, `dotenv`, or your platform; this library reads whatever is in `process.env` (or the `source` you pass).
- The returned type ignores `environments` overrides. Overrides that make a variable optional in one environment leave the type non-optional.
- Descriptions come from `.describe()`; zod's `.meta()` is not read.

## Future improvements

- A `--check` flag on the CLI so the drift check needs no script.
- Reading `.meta({ example })` to fill in example values instead of blanks.
- A `defineEnvAsync` for sources that need to be fetched (secret managers).

## License

MIT © Mohad Jillani
