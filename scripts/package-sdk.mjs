/** Builds the .pbiviz with Microsoft's SDK and verifies what came out.
 * The package is exactly what "pbiviz package --certification-audit" produced:
 * nothing is patched afterwards, so anyone can reproduce it from this source.
 */
import { readFile, writeFile, readdir, stat, mkdir, copyFile, rm } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const require = createRequire(import.meta.url), root = fileURLToPath(new URL('../', import.meta.url));
const { scan } = require('./cert-security.cjs');
const sha = data => createHash('sha256').update(data).digest('hex');
const run = (file, args = []) => { const r = spawnSync(process.execPath, [file, ...args], { cwd: root, stdio: 'inherit' }); if (r.error || r.status !== 0) throw new Error('Build stage failed: ' + path.basename(file)); };

run('scripts/check.mjs');
const pkg = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
const pbi = JSON.parse(await readFile(path.join(root, 'pbiviz.json'), 'utf8'));
const dist = path.join(root, 'dist');
await mkdir(dist, { recursive: true });
for (const name of await readdir(dist)) if (name.endsWith('.pbiviz')) await rm(path.join(dist, name));
run('node_modules/powerbi-visuals-tools/bin/pbiviz.js', ['package', '--certification-audit']);
const made = (await readdir(dist)).filter(name => name.endsWith('.pbiviz'));
if (made.length !== 1) throw new Error('Expected exactly one .pbiviz from the SDK, found ' + made.length + '.');

const JSZip = require('jszip');
const raw = await readFile(path.join(dist, made[0]));
const zip = await JSZip.loadAsync(raw);
const outer = JSON.parse(await zip.file('package.json').async('string'));
const resourceFile = outer.resources?.[0]?.file;
if (!resourceFile || !zip.file(resourceFile)) throw new Error('The visual resource is missing from the package.');
const resource = JSON.parse(await zip.file(resourceFile).async('string'));
const fail = message => { throw new Error('Package check failed: ' + message); };
if (resource.visual.guid !== pbi.visual.guid || outer.visual.guid !== pbi.visual.guid) fail('GUID differs from pbiviz.json.');
if (resource.visual.version !== pbi.visual.version) fail('version differs from pbiviz.json.');
if (resource.apiVersion !== pbi.apiVersion) fail('API version differs from pbiviz.json.');
if (JSON.stringify(resource.capabilities) !== JSON.stringify(JSON.parse(await readFile(path.join(root, 'capabilities.json'), 'utf8')))) fail('capabilities differ from capabilities.json.');
const icon = 'data:image/png;base64,' + (await readFile(path.join(root, pbi.assets.icon))).toString('base64');
if (resource.content.iconBase64 !== icon) fail('icon differs from assets/icon.png.');
for (const locale of ['en-US', 'nl-NL']) if (!resource.stringResources?.[locale]?.Role_Date) fail('text resources for ' + locale + ' are missing.');
if (typeof resource.content.js !== 'string' || resource.content.js.length < 1000) fail('the bundle is empty.');
if (!resource.content.js.includes(JSON.parse(await readFile(path.join(root, 'config/licensing.json'), 'utf8')).servicePlanId)) fail('the licensing Service ID is not in the bundle.');
// The whole bundle (our code plus Microsoft's formatting library) must be free
// of network calls, dynamic code and raw HTML.
const findings = scan(resource.content.js, 'bundle.js');
if (findings.length) fail('forbidden calls in the bundle: ' + JSON.stringify(findings.slice(0, 10)));

const name = `SafetyCross_SQDC_${pkg.version}.pbiviz`;
await copyFile(path.join(dist, made[0]), path.join(dist, name));
if (made[0] !== name) await rm(path.join(dist, made[0]));
const sources = {};
async function walk(dir) { for (const item of await readdir(dir, { withFileTypes: true })) { const full = path.join(dir, item.name); if (item.isDirectory()) await walk(full); else sources[path.relative(root, full).split(path.sep).join('/')] = sha(await readFile(full)); } }
await walk(path.join(root, 'src'));
for (const file of ['package.json', 'package-lock.json', 'pbiviz.json', 'capabilities.json', 'config/licensing.json', 'assets/icon.png']) sources[file] = sha(await readFile(path.join(root, file)));
const commit = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' });
await writeFile(path.join(dist, 'BUILD_REPORT.json'), JSON.stringify({
    file: name, sha256: sha(raw), bytes: (await stat(path.join(dist, name))).size,
    visual: { name: pbi.visual.displayName, guid: pbi.visual.guid, version: pbi.visual.version, apiVersion: pbi.apiVersion },
    buildCommand: 'npm run package', sdk: 'powerbi-visuals-tools ' + pkg.devDependencies['powerbi-visuals-tools'], certificationAudit: true,
    bundle: { javascriptBytes: resource.content.js.length, cssBytes: (resource.content.css || '').length, javascriptSHA256: sha(resource.content.js), forbiddenCalls: 0 },
    sourceCommit: commit.status === 0 ? commit.stdout.trim() : null, sources,
    testedInPowerBIDesktop: false,
    note: 'Built and checked outside Power BI. Testing in Power BI Desktop and the Power BI service is done by the publisher.',
}, null, 2) + '\n');
console.log(`\n${name} is ready in dist/ (${(raw.length / 1024).toFixed(0)} KB, sha256 ${sha(raw).slice(0, 16)}...).`);
