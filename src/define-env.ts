import type { z } from 'zod';
import { EnvValidationError, type EnvIssue } from './errors.js';
import { renderReport } from './report.js';

/** Anything shaped like `process.env`. */
export type EnvSource = Readonly<Record<string, string | undefined>>;

export interface DefineEnvOptions<S extends z.ZodObject> {
  /** A `z.object()` describing every variable the process needs. */
  schema: S;
  /** Where to read values from. Defaults to `process.env`. */
  source?: EnvSource;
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

  const result = schema.safeParse(source);
  if (result.success) {
    return Object.freeze(result.data);
  }

  const issues = toIssues(result.error, source);
  const report = renderReport(issues);

  if (onError === 'throw') {
    throw new EnvValidationError(issues, report);
  }

  process.stderr.write(`${report}\n`);
  process.exit(1);
}

function toIssues(error: z.ZodError, source: EnvSource): EnvIssue[] {
  return error.issues.map((issue) => {
    const key = String(issue.path[0] ?? '');
    const received = source[key];
    return { key, problem: describeProblem(issue, received), received };
  });
}

function describeProblem(issue: z.core.$ZodIssue, received: string | undefined): string {
  if (received === undefined && issue.code === 'invalid_type') {
    return 'Missing (required)';
  }
  return issue.message;
}
