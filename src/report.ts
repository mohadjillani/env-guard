import type { EnvIssue } from './errors.js';

/** Render every issue as one block of text, so a single failed boot shows the whole picture. */
export function renderReport(issues: readonly EnvIssue[]): string {
  const count = issues.length;
  const lines = [`Invalid environment: ${String(count)} problem${count === 1 ? '' : 's'}`];
  for (const issue of issues) {
    lines.push(`  ${issue.key}: ${issue.problem}`);
  }
  return lines.join('\n');
}
