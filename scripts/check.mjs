/** Release checks that need no network: licensing configuration, package
 * metadata, text resources, capabilities and a source scan. A failure stops
 * "npm run package". Use --write-licensing after editing config/licensing.json.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root = fileURLToPath(new URL('../', import.meta.url));
const require = createRequire(import.meta.url);
const read = file => readFileSync(path.join(root, file), 'utf8');
const json = file => JSON.parse(read(file));
const problems = [];
const need = (ok, message) => { if (!ok) problems.push(message); };

/** The visual's identity. A published visual's GUID must never change: Power BI
 * treats a different GUID as a different visual and existing reports break. */
const GUID = 'safetyCrossSqdcC8527B4EA0D08623C50937964D4C36E5';

// 1. Licensing
const licensing = json('config/licensing.json');
const serviceId = `${licensing.publisherId}.${licensing.offerId}.${licensing.planId}`;
need(licensing.schemaVersion === 1, 'config/licensing.json: schemaVersion must be 1.');
need(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(licensing.publisherId || ''), 'config/licensing.json: publisherId must be the Partner Center publisher GUID.');
need(/^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$/.test(licensing.offerId || '') && /^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$/.test(licensing.planId || ''), 'config/licensing.json: offerId and planId must be lower-case letters, digits and hyphens.');
need(licensing.servicePlanId === serviceId, `config/licensing.json: servicePlanId must be "${serviceId}".`);
const configSource = `/** Generated from config/licensing.json by scripts/check.mjs --write-licensing.
 * Microsoft's Service ID for the paid plan: <publisher>.<offer>.<plan>.
 * It is an identifier, not a secret; only the Power BI host can say whether
 * the signed-in user holds this plan. */
export const PRO_SERVICE_ID: string = ${JSON.stringify(serviceId)};
`;
if (process.argv.includes('--write-licensing')) { writeFileSync(path.join(root, 'src/licensing/config.ts'), configSource); console.log('Wrote src/licensing/config.ts'); }
need(read('src/licensing/config.ts') === configSource, 'src/licensing/config.ts does not match config/licensing.json: run "node scripts/check.mjs --write-licensing".');

// 2. Package metadata
const pkg = json('package.json'), pbi = json('pbiviz.json'), caps = json('capabilities.json');
need(pbi.visual.guid === GUID, 'pbiviz.json: the visual GUID changed. It must stay ' + GUID + '.');
need(/^[A-Za-z][A-Za-z0-9]*$/.test(pbi.visual.name) && GUID.startsWith(pbi.visual.name), 'pbiviz.json: visual.name must be the prefix of the GUID.');
need(/^\d+\.\d+\.\d+$/.test(pkg.version) && pbi.visual.version === pkg.version + '.0', 'Versions differ: package.json x.y.z must equal pbiviz.json x.y.z.0.');
need(Number(pkg.version.split('.')[0]) >= 1, 'AppSource needs a non-zero major version.');
need(/^\d+\.\d+\.\d+$/.test(pbi.apiVersion) && (pkg.dependencies['powerbi-visuals-api'] || '').split('.').slice(0, 2).join('.') === pbi.apiVersion.split('.').slice(0, 2).join('.'), 'pbiviz.json apiVersion must match the installed powerbi-visuals-api.');
need(Number(pbi.apiVersion.split('.')[0]) > 4 || (Number(pbi.apiVersion.split('.')[0]) === 4 && Number(pbi.apiVersion.split('.')[1]) >= 7), 'The licensing API needs API 4.7 or later.');
need(/^https:\/\//.test(pbi.visual.supportUrl || ''), 'pbiviz.json: supportUrl must be an https address.');
need(/^https:\/\/github\.com\//.test(pbi.visual.gitHubUrl || ''), 'pbiviz.json: gitHubUrl must be the GitHub repository.');
need(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(pbi.author?.email || '') && !!pbi.author?.name, 'pbiviz.json: author name and email are required.');
need(pbi.externalJS === null || (Array.isArray(pbi.externalJS) && pbi.externalJS.length === 0), 'pbiviz.json: externalJS must stay empty.');
need(typeof pbi.visual.description === 'string' && pbi.visual.description.length >= 20, 'pbiviz.json: description is required.');
const icon = readFileSync(path.join(root, pbi.assets.icon));
need(icon.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) && icon.readUInt32BE(16) === 20 && icon.readUInt32BE(20) === 20, 'assets/icon.png must be a 20 x 20 PNG.');
need(pkg.scripts?.eslint === 'npx eslint . --ext .js,.jsx,.ts,.tsx', 'package.json needs the certification eslint script.');
for (const dep of ['typescript', 'eslint', 'eslint-plugin-powerbi-visuals']) need(!!pkg.devDependencies?.[dep], `package.json devDependencies must include ${dep}.`);
const ignore = existsSync(path.join(root, '.gitignore')) ? read('.gitignore').split(/\r?\n/).map(line => line.trim()) : [];
for (const entry of ['node_modules/', '.tmp/', 'dist/']) need(ignore.includes(entry), `.gitignore must list ${entry}`);

// 3. Capabilities
need(Array.isArray(caps.privileges) && caps.privileges.length === 0, 'capabilities.json: no privileges (no web access, no downloads) may be requested.');
need(!/WebAccess|ExportContent|LocalStorage/.test(JSON.stringify(caps)), 'capabilities.json must not mention WebAccess, ExportContent or LocalStorage.');
need(caps.supportsLandingPage === true && caps.supportsEmptyDataView === true && caps.supportsKeyboardFocus === true, 'capabilities.json: landing page, empty data view and keyboard focus must stay on.');
need(caps.tooltips?.supportedTypes?.default === true, 'capabilities.json: tooltips must stay enabled.');

// 4. Texts
const strings = spawnSync(process.execPath, [path.join(root, 'scripts/build-strings.mjs'), '--check'], { cwd: root, stdio: 'inherit' });
need(strings.status === 0, 'Text resources are out of date.');
if (strings.status === 0) {
    const { EN } = require(path.join(root, '.core-build/i18n/strings.js'));
    const keys = [];
    (function walk(node) {
        if (!node || typeof node !== 'object') return;
        for (const [name, value] of Object.entries(node)) { if ((name === 'displayNameKey' || name === 'descriptionKey') && typeof value === 'string') keys.push(value); else walk(value); }
    })(caps);
    for (const key of keys) need(typeof EN[key] === 'string', `capabilities.json uses text key "${key}" that is not in src/i18n/strings.ts.`);
    const en = json('stringResources/en-US/resources.resjson');
    (function compare(node) {
        if (!node || typeof node !== 'object') return;
        if (typeof node.displayNameKey === 'string' && typeof node.displayName === 'string') need(en[node.displayNameKey] === node.displayName, `capabilities.json: "${node.displayName}" differs from the English text for ${node.displayNameKey}.`);
        if (typeof node.descriptionKey === 'string' && typeof node.description === 'string') need(en[node.descriptionKey] === node.description, `capabilities.json: description differs from the English text for ${node.descriptionKey}.`);
        for (const value of Object.values(node)) compare(value);
    })(caps);
}

// 5. Source scan
const { scanApplication } = require('./cert-security.cjs');
const findings = scanApplication(root);
need(findings.length === 0, 'Forbidden calls in the source: ' + JSON.stringify(findings));

if (problems.length) { console.error('Release checks failed:\n - ' + problems.join('\n - ')); process.exit(1); }
console.log(`Release checks passed (${pbi.visual.displayName} ${pbi.visual.version}, API ${pbi.apiVersion}).`);
