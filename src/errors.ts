/** One thing wrong with the environment, as reported to the operator. */
export interface EnvIssue {
  /** Environment variable name. */
  key: string;
  /** What is wrong, in plain language. */
  problem: string;
  /**
   * The raw value as seen in the source, or `undefined` when the variable is missing.
   * Values for secret-like keys are masked before they reach this object.
   */
  received: string | undefined;
}

/** Thrown by `defineEnv` when `onError` is `'throw'`. `message` is the rendered report. */
export class EnvValidationError extends Error {
  override readonly name = 'EnvValidationError';
  readonly issues: readonly EnvIssue[];

  constructor(issues: readonly EnvIssue[], report: string) {
    super(report);
    this.issues = issues;
  }
}
