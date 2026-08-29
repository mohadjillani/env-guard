# Contributing

## Setup

```sh
git clone https://github.com/mohadjillani/env-guard
cd env-guard
npm ci
npm test
```

Node 20 or newer (`.nvmrc` pins the version CI uses for publishing).

## Scripts

| Script                     | What it does                                                                  |
| -------------------------- | ----------------------------------------------------------------------------- |
| `npm test`                 | Builds, then runs unit, snapshot, type, and process-level tests with coverage |
| `npm run lint`             | ESLint with type-aware rules                                                  |
| `npm run typecheck`        | `tsc --noEmit`                                                                |
| `npm run size`             | Checks the bundle against `.size-limit.json`                                  |
| `npm run example:generate` | Regenerates `examples/http-service/.env.example` from its schema              |
| `npm run example:check`    | Fails if that file is stale (runs in CI)                                      |

## Making a change

1. Branch from `main`.
2. Add or adjust tests alongside the change. Anything that affects the rendered report or the generated example should update the inline snapshots deliberately, not with `-u` on autopilot.
3. Run `npx changeset` and describe the change from a user's point of view. Choose `patch` for fixes, `minor` for new options or helpers, `major` for anything that changes existing behaviour.
4. Open a pull request. CI runs on Node 20, 22, and 24.

Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/): `feat:`, `fix:`, `docs:`, `test:`, `ci:`, `chore:`, `refactor:`.

## Releasing

Merging a pull request with a changeset makes the release workflow open (or update) a "Version Packages" pull request. Merging that publishes to npm with provenance and creates the GitHub release.
