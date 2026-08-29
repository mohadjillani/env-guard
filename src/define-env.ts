import type { z } from 'zod';
import { EnvValidationError, type EnvIssue } from './errors.js';
import { MASKED, renderReport, supportsColor } from './report.js';

/** Anything shaped like `process.env`. */
export type EnvSource = Readonly<Record<string, string | undefined>>;

/** Default matcher for variables whose values must never be printed. */
export const DEFAULT_SECRET_PATTERN = /SECRET|TOKEN|KEY|PASSWORD|PASSWD|PRIVATE|CREDENTIAL/i;

export interface DefineEnvOptions<S extends z.ZodObject> {
  /** A `z.object()` describing every variable the process needs. */
  schema: S;
  /** Where to read values from. Defaults to `process.env`. */
  source?: EnvSource;
  /**
   * Per-environment adjustments to the schema, keyed by environment name and applied with
   * `schema.extend()`. Use them to relax or add variables for one environment — for example
   * making `SENTRY_DSN` optional under `test`. The returned type follows the base schema.
   */
  environments?: Readonly<Record<string, z.ZodRawShape>>;
  /** Which entry of `environments` applies. Defaults to `source.NODE_ENV`. */
  environment?: string;
  /**
   * Report variables present in the source that the schema does not declare.
   * - `true`: every unknown variable is an issue. Only sensible for a filtered source.
   * - `{ prefix }`: only unknown variables starting with `prefix` (for example `APP_`) are
   *   reported — catches typos like `APP_DATABSE_URL` without complaining about `PATH`.
   */
  strict?: boolean | { prefix: string };
  /**
   * Which variables hold secrets. Their values are replaced with `[masked]` in reports and errors.
   * Either a list of exact names or a pattern tested against each name.
   * Defaults to a pattern matching SECRET, TOKEN, KEY, PASSWORD, PRIVATE and CREDENTIAL.
   */
  secrets?: readonly string[] | RegExp;
  /**
   * What to do when validation fails.
   * - `'exit'` (default): print the report to stderr and `process.exit(1)`.
   * - `'throw'`: throw an `EnvValidationError` carrying the issues.
   */
  onError?: 'exit' | 'throw';
}

/**
 * Validate the environment once, at import time, and return a frozen, fully typed config object.
 * If anything is wrong the process does not start.
 */
export function defineEnv<S extends z.ZodObject>(
  options: DefineEnvOptions<S>,
): Readonly<z.output<S>> {
  const { schema, source = process.env, onError = 'exit' } = options;
  const isSecret = secretMatcher(options.secrets ?? DEFAULT_SECRET_PATTERN);
  const effective = applyEnvironment(schema, options, source);

  const result = effective.safeParse(source);
  const issues: EnvIssue[] = result.success ? [] : toIssues(result.error, source, isSecret);
  issues.push(...unknownKeyIssues(effective, source, options.strict, isSecret));

  if (issues.length === 0) {
    return Object.freeze((result as z.ZodSafeParseSuccess<z.output<S>>).data);
  }

  if (onError === 'throw') {
    throw new EnvValidationError(issues, renderReport(issues));
  }

  process.stderr.write(`${renderReport(issues, { color: supportsColor(process.stderr) })}\n`);
  process.exit(1);
}

function applyEnvironment<S extends z.ZodObject>(
  schema: S,
  options: DefineEnvOptions<S>,
  source: EnvSource,
): z.ZodObject {
  const name = options.environment ?? source.NODE_ENV;
  const overrides = name === undefined ? undefined : options.environments?.[name];
  return overrides ? schema.extend(overrides) : schema;
}

function toIssues(
  error: z.ZodError,
  source: EnvSource,
  isSecret: (key: string) => boolean,
): EnvIssue[] {
  return error.issues.map((issue) => {
    const key = String(issue.path[0] ?? '');
    const raw = source[key];
    let problem = describeProblem(issue, raw);
    let received = raw;

    if (raw !== undefined && isSecret(key)) {
      received = MASKED;
      if (raw !== '') problem = problem.split(raw).join(MASKED);
    }

    return { key, problem, received };
  });
}

function unknownKeyIssues(
  schema: z.ZodObject,
  source: EnvSource,
  strict: DefineEnvOptions<z.ZodObject>['strict'],
  isSecret: (key: string) => boolean,
): EnvIssue[] {
  if (!strict) return [];
  const prefix = strict === true ? '' : strict.prefix;
  const declared = new Set(Object.keys(schema.shape));

  return Object.keys(source)
    .filter((key) => key.startsWith(prefix) && !declared.has(key))
    .sort()
    .map((key) => ({
      key,
      problem: 'Not declared in the schema (typo?)',
      received: isSecret(key) ? MASKED : source[key],
    }));
}

function describeProblem(issue: z.core.$ZodIssue, received: string | undefined): string {
  if (received === undefined && issue.code === 'invalid_type') {
    return 'Missing (required)';
  }
  return issue.message;
}

function secretMatcher(secrets: readonly string[] | RegExp): (key: string) => boolean {
  if (secrets instanceof RegExp) {
    return (key) => {
      secrets.lastIndex = 0;
      return secrets.test(key);
    };
  }
  const names = new Set(secrets);
  return (key) => names.has(key);
}
