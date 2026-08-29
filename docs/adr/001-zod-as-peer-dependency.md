# ADR 001: zod is a peer dependency, and only zod 4 is supported

**Status:** accepted · **Date:** 2026-08-29

## Context

`defineEnv` accepts a zod schema and returns `z.output<typeof schema>`. The library therefore needs zod's types at build time and zod's `safeParse` at run time, and every consumer already has zod installed — that is where their schema comes from.

Two questions followed: should zod be bundled or declared as a peer, and should the library support both zod 3 and zod 4?

## Decision

- `zod` is a **peer dependency** (`^4.0.0`), marked external in the build. It is a dev dependency here only for tests.
- Only **zod 4** is supported. The helpers use `ctx.addIssue` with the v4 issue shape, `z.globalRegistry` for descriptions, and `z.ZodObject`'s v4 generics.

## Consequences

- No second copy of zod in the consumer's bundle; `instanceof ZodError` and `z.globalRegistry` lookups work across the boundary because there is exactly one zod.
- The size budget in `.size-limit.json` measures this library alone (`"ignore": ["zod"]`), which is the number a consumer actually pays.
- Projects still on zod 3 cannot use this package. Supporting both would mean two code paths for issue construction and metadata, tested against two majors, for a library whose entire point is being small and obvious. If a zod 3 line is ever needed it is a separate major of this package, not a compatibility layer.
- CI installs the newest zod 4 on every run, so a breaking change within the major surfaces here before it surfaces for consumers.
