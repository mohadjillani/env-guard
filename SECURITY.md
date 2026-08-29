# Security

## Reporting a vulnerability

Please use GitHub's private vulnerability reporting on this repository (Security → Report a vulnerability) rather than a public issue. Reports are acknowledged within a few days.

## What masking does

When validation fails, `env-guard` prints or throws a report containing variable names, a description of each problem, and the received value. For any key matching the `secrets` selector (by default `SECRET`, `TOKEN`, `KEY`, `PASSWORD`, `PASSWD`, `PRIVATE`, `CREDENTIAL`, case-insensitive) the received value is replaced with `[masked]` before it reaches:

- the table written to stderr,
- `EnvValidationError.message`,
- `EnvValidationError.issues[].received` and `issues[].problem`.

If zod's own message quotes the value (for example `z.literal`), the quoted value is masked as well.

## What masking does not do

- It does not protect a secret whose variable name does not match the selector. `DB_PASS` is not masked by default; pass `secrets: ['DB_PASS']` or a broader `RegExp`.
- It does not redact the value from anywhere else — your own logs, crash reporters, or a caller that reads `source` directly.
- It does not prevent a valid secret from being used. The library validates shape, not authenticity.
- Masking applies only to failed validation output. On success the returned object contains the real values, as it must.

## Supply chain

Releases are published from GitHub Actions with npm provenance, so the package page shows the exact commit and workflow that produced each version. The package has one peer dependency (`zod`) and no runtime dependencies.
