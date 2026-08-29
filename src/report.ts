import type { EnvIssue } from './errors.js';

export interface RenderOptions {
  /** Emit ANSI colour codes. Off by default; `defineEnv` turns it on for interactive terminals. */
  color?: boolean;
}

/** Placeholder written in place of a secret's value. */
export const MASKED = '[masked]';

const MISSING = '—'; // em dash
const MAX_VALUE_WIDTH = 40;

const ESC = '[';
const RED_BOLD = `${ESC}31m${ESC}1m`;
const DIM = `${ESC}2m`;
const RESET = `${ESC}0m`;

/**
 * Render every issue as one aligned table, so a single failed boot shows the whole picture.
 * Values reaching this function are already masked for secret-like keys.
 */
export function renderReport(issues: readonly EnvIssue[], options: RenderOptions = {}): string {
  const paint = options.color ? colored : plain;
  const count = issues.length;

  const header = ['VARIABLE', 'PROBLEM', 'RECEIVED'];
  const rows = issues.map((issue) => [issue.key, issue.problem, formatReceived(issue.received)]);
  const widths = header.map((title, column) =>
    Math.max(title.length, ...rows.map((row) => row[column]?.length ?? 0)),
  );
  const line = (cells: string[]) =>
    `  ${cells.map((cell, column) => cell.padEnd(widths[column] ?? 0)).join('  ')}`.trimEnd();

  return [
    paint(`Invalid environment: ${String(count)} problem${count === 1 ? '' : 's'}`, RED_BOLD),
    '',
    paint(line(header), DIM),
    ...rows.map(line),
    '',
    'Fix the variables above and start again.',
  ].join('\n');
}

/** Whether a stream should receive colour, honouring the NO_COLOR convention. */
export function supportsColor(
  stream: { isTTY?: boolean | undefined },
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  if (env.NO_COLOR !== undefined && env.NO_COLOR !== '') return false;
  if (env.TERM === 'dumb') return false;
  return stream.isTTY === true;
}

function formatReceived(value: string | undefined): string {
  if (value === undefined) return MISSING;
  if (value === MASKED) return MASKED;
  const quoted = JSON.stringify(value);
  return quoted.length > MAX_VALUE_WIDTH ? `${quoted.slice(0, MAX_VALUE_WIDTH - 2)}…"` : quoted;
}

function colored(text: string, code: string): string {
  return `${code}${text}${RESET}`;
}

function plain(text: string): string {
  return text;
}
