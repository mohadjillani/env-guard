# Why validate configuration at boot

A service reads its configuration from environment variables because that is what containers, CI systems, and platform dashboards give it. It is a good interface with one weakness: every variable is an untyped, optional string, and the program finds out what it was given only at the moment it uses it.

Consider the ordinary shape of a bad deploy:

1. A variable is renamed in the code — `DB_URL` becomes `DATABASE_URL` — and the deployment configuration is updated in staging but not in production.
2. The new build starts. The health check passes, because the health endpoint does not touch the database.
3. The orchestrator routes traffic to it. The first request that needs a connection fails with a driver error about `undefined`.
4. Someone reads the logs, finds the driver error, works backwards to the config, fixes one variable, and redeploys.
5. The next request fails on `SESSION_SECRET`, which was also renamed.

Steps 3–5 are the cost. They happen under traffic, they involve the wrong error (a driver's, not a config error), and they repeat once per wrong variable.

Validating at boot changes where and how the failure happens:

- **Where:** in the first millisecond, before a port opens, so the orchestrator never routes traffic to the broken instance and the previous version keeps serving.
- **How:** with the variable's name, the problem, and the received value, for every variable at once, so one failed deploy carries all the information needed to fix it.

The library exists to make that the default rather than something each service reimplements with a page of `if (!process.env.X) throw`. The extra pieces — masking, coercion helpers, the generated example file — are what that page always ends up needing once it meets a real environment.
