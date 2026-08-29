# Example: HTTP service

A minimal `node:http` service whose configuration is validated at boot.

- `schema.mjs` — the zod schema, the only place variables are declared
- `config.mjs` — `defineEnv({ schema, … })`; importing it validates the environment
- `server.mjs` — the service; it never sees `process.env`, only the typed `env`
- `.env.example` — generated from `schema.mjs`, checked for drift in CI

From the repository root (after `npm run build`):

```sh
# Fails with a table of everything that is wrong
node examples/http-service/server.mjs

# Boots
DATABASE_URL=postgres://app@localhost/app SESSION_SECRET=$(head -c 48 /dev/urandom | base64) \
  node examples/http-service/server.mjs

# Regenerate the example file after changing the schema
npm run example:generate
```

Inside this repository the example imports `@mohadjillani/env-guard` through Node's package
self-reference, which resolves to `dist/`. In your own project it is the published package.
