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

  const result = schema.safeParse(source);
  if (result.success) {
    return Object.freeze(result.data);
  }

  const issues = toIssues(result.error, source, isSecret);

  if (onError === 'throw') {
    throw new EnvValidationError(issues, renderReport(issues));
  }

  process.stderr.write(`${renderReport(issues, { color: supportsColor(process.stderr) })}\n`);
  process.exit(1);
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
