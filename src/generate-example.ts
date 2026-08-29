import { z } from 'zod';
import { DEFAULT_SECRET_PATTERN, secretMatcher, type SecretSelector } from './secrets.js';

export interface GenerateEnvExampleOptions {
  /** Which variables are secrets; they get a `secret` marker. Same default as `defineEnv`. */
  secrets?: SecretSelector;
  /** Comment placed at the top of the file. Pass `false` for none. */
  header?: string | false;
}

const DEFAULT_HEADER =
  '# Generated from the env schema by env-guard. Edit the schema, then regenerate this file.';

/**
 * Produce the text of a `.env.example` from the same schema `defineEnv` validates against, so
 * the example can never drift from what the code actually requires.
 *
 * Each variable becomes one block: its `.describe()` text as a comment, a `required` /
 * `optional` / `secret` marker, and `KEY=default` (default), `KEY=` (required) or `# KEY=`
 * (optional).
 */
export function generateEnvExample(
  schema: z.ZodObject,
  options: GenerateEnvExampleOptions = {},
): string {
  const isSecret = secretMatcher(options.secrets ?? DEFAULT_SECRET_PATTERN);
  const header = options.header ?? DEFAULT_HEADER;

  const fields = Object.entries<z.ZodType>(schema.shape);
  const blocks = fields.map(([key, field]) => {
    const lines: string[] = [];
    const description = z.globalRegistry.get(field)?.description;
    if (description) lines.push(`# ${description}`);

    const markers: string[] = [];
    const probe = field.safeParse(undefined);
    const hasDefault = probe.success && probe.data !== undefined;
    const isOptional = probe.success && probe.data === undefined;

    if (!probe.success) markers.push('required');
    if (isOptional) markers.push('optional');
    if (isSecret(key)) markers.push('secret');
    if (markers.length > 0) lines.push(`# ${markers.join(', ')}`);

    if (hasDefault) lines.push(`${key}=${formatDefault(probe.data)}`);
    else if (isOptional) lines.push(`# ${key}=`);
    else lines.push(`${key}=`);

    return lines.join('\n');
  });

  return `${header ? `${header}\n\n` : ''}${blocks.join('\n\n')}\n`;
}

function formatDefault(value: unknown): string {
  if (Array.isArray(value)) return value.map(String).join(',');
  if (typeof value === 'string') return /[\s#"'=]/.test(value) ? JSON.stringify(value) : value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return JSON.stringify(value);
}
