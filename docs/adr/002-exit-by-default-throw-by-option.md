# ADR 002: Exit by default, throw by option

**Status:** accepted · **Date:** 2026-08-29

## Context

When validation fails, the library can either throw an error and let the caller decide, or print the report and terminate the process itself. Throwing is the conventional library behaviour. But `defineEnv` is designed to run at import time of the first module a service loads, and at that moment there is no caller in a position to decide anything.

An unhandled throw at import time produces a stack trace through the module loader with the actual problem buried in the first line, and Node exits with code 1 anyway. An operator reading container logs, or an orchestrator deciding whether to restart, gets a worse signal from that than from a table and a clean exit.

## Decision

`onError` defaults to `'exit'`: render the report to stderr (colour only when stderr is a TTY and `NO_COLOR` is unset) and call `process.exit(1)`.

`onError: 'throw'` throws an `EnvValidationError` whose `message` is the same rendered table and whose `issues` array carries the structured, already-masked rows. It is the right choice when:

- the runtime owns the process lifecycle (serverless handlers, worker threads, test runners), or
- the caller wants to attach the issues to its own logging or health endpoint.

## Consequences

- The default behaviour is right for the common case — a long-running service in a container — with zero configuration.
- Tests inside this repository use `'throw'` for unit coverage and run the example service as a child process to verify the real exit path, because mocking `process.exit` proves little.
- `process.exit` inside a library is a sharp tool. It is documented prominently, limited to this one code path, and never called when `'throw'` is selected.
