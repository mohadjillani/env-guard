// Fails when examples/http-service/.env.example no longer matches what the schema generates.
// Run in CI so a schema change without a regenerated example is a red build, not an onboarding surprise.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const examplePath = 'examples/http-service/.env.example';
const schemaPath = 'examples/http-service/schema.mjs';

const committed = readFileSync(examplePath, 'utf8');
const generated = execFileSync(process.execPath, ['dist/bin.js', schemaPath], { encoding: 'utf8' });

if (committed === generated) {
  console.log(`${examplePath} matches ${schemaPath}`);
  process.exit(0);
}

console.error(
  `${examplePath} is out of date. Run \`npm run example:generate\` and commit the result.\n`,
);
const before = committed.split('\n');
const after = generated.split('\n');
const length = Math.max(before.length, after.length);
for (let index = 0; index < length; index += 1) {
  if (before[index] !== after[index]) {
    if (before[index] !== undefined) console.error(`- ${before[index]}`);
    if (after[index] !== undefined) console.error(`+ ${after[index]}`);
  }
}
process.exit(1);
