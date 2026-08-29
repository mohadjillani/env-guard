# ADR 003: The schema generates `.env.example`

**Status:** accepted · **Date:** 2026-08-29

## Context

Most repositories keep a hand-written `.env.example`. It is written once, during setup, and then falls behind: a variable is added to the code and not to the example; a default changes; a variable is removed and the example keeps advertising it. The next person to onboard discovers the drift the hard way.

With `defineEnv`, the zod schema is already the complete, executable list of what the process needs, including descriptions, defaults, and which variables are optional.

## Decision

`generateEnvExample(schema)` produces the example file from the schema, and the `env-guard-example` CLI wraps it for use from `package.json` scripts. The generator uses only public zod API:

- `z.globalRegistry.get(field)?.description` for the comment line;
- `field.safeParse(undefined)` to classify each variable as required (fails), optional (succeeds with `undefined`), or defaulted (succeeds with a value) — no dependency on zod's internal wrapper classes.

A repository keeps the generated file committed and runs a drift check in CI (`scripts/check-example.mjs` here) so that changing the schema without regenerating is a failing build.

## Consequences

- The example cannot lie about what the code requires.
- Secrets are marked (`# required, secret`) so the example itself documents which values must never be committed, using the same matcher `defineEnv` masks with.
- Example _values_ for required variables are blank. Filling them from `.meta({ example })` is a reasonable follow-up, but blanks are correct by default: a plausible-looking fake URL in an example file is how fake URLs end up in staging.
- The CLI has to `import()` the schema module, so a schema kept in the same file as `defineEnv(...)` would validate the environment as a side effect of generating the example. The documented layout keeps the schema in its own module.
