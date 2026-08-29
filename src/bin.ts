import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { z } from 'zod';
import { generateEnvExample } from './generate-example.js';

const USAGE = `Usage: env-guard-example <module> [--export <name>]

Prints a .env.example generated from the zod object schema exported by <module>.
The module is loaded with Node's import(), so point it at JavaScript — a build
output, or a .ts file when Node is started with TypeScript support.

Options:
  --export <name>   Named export holding the schema (default: "schema", falling back
                    to the default export)
  -h, --help        Show this help`;

async function main(argv: readonly string[]): Promise<number> {
  const args = [...argv];
  let file: string | undefined;
  let exportName = 'schema';
  let explicitExport = false;

  while (args.length > 0) {
    const arg = args.shift();
    if (arg === '-h' || arg === '--help') {
      process.stdout.write(`${USAGE}\n`);
      return 0;
    }
    if (arg === '--export') {
      const name = args.shift();
      if (!name) return fail('--export needs a name');
      exportName = name;
      explicitExport = true;
      continue;
    }
    if (arg?.startsWith('-')) return fail(`Unknown option: ${arg}`);
    if (file !== undefined) return fail(`Unexpected argument: ${String(arg)}`);
    file = arg;
  }

  if (file === undefined) return fail(USAGE);

  const moduleUrl = pathToFileURL(resolve(process.cwd(), file)).href;
  const loaded = (await import(moduleUrl)) as Record<string, unknown>;
  const candidate = loaded[exportName] ?? (explicitExport ? undefined : loaded.default);

  if (!isZodObject(candidate)) {
    return fail(`${file} does not export a zod object schema as "${exportName}"`);
  }

  process.stdout.write(generateEnvExample(candidate));
  return 0;
}

function isZodObject(value: unknown): value is z.ZodObject {
  return (
    typeof value === 'object' &&
    value !== null &&
    'shape' in value &&
    typeof (value as { safeParse?: unknown }).safeParse === 'function'
  );
}

function fail(message: string): number {
  process.stderr.write(`${message}\n`);
  return 2;
}

main(process.argv.slice(2)).then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 2;
  },
);
