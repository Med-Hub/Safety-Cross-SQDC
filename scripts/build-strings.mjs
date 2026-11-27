/** Writes stringResources/<locale>/resources.resjson from src/i18n/strings.ts,
 * so the texts Power BI itself shows (field wells) come from the same source
 * as the texts the visual draws. Run with --check to only compare. */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root = fileURLToPath(new URL('../', import.meta.url));
const require = createRequire(import.meta.url);
const tsc = spawnSync(process.execPath, [path.join(root, 'node_modules/typescript/bin/tsc'), '-p', 'tsconfig.core.json'], { cwd: root, stdio: 'inherit' });
if (tsc.status !== 0) process.exit(tsc.status || 1);
const { EN, NL } = require(path.join(root, '.core-build/i18n/strings.js'));
const check = process.argv.includes('--check');
let stale = 0;
for (const [locale, table] of [['en-US', EN], ['nl-NL', NL]]) {
    const file = path.join(root, 'stringResources', locale, 'resources.resjson');
    const wanted = JSON.stringify(table, null, 2) + '\n';
    if (check) {
        if (!existsSync(file) || readFileSync(file, 'utf8') !== wanted) { console.error(`stringResources/${locale}/resources.resjson is out of date: run "npm run strings".`); stale++; }
    } else {
        mkdirSync(path.dirname(file), { recursive: true });
        writeFileSync(file, wanted);
        console.log(`Wrote stringResources/${locale}/resources.resjson (${Object.keys(table).length} texts).`);
    }
}
if (stale) process.exit(1);
