/* Build-time-only static checks. Never bundled into the visual.
 * This is an extra guard, NOT Microsoft's certification decision. It looks for
 * the calls Microsoft's certification rules forbid: network access, dynamic
 * code execution and raw HTML.
 */
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

function propertyName(node) {
    if (ts.isPropertyAccessExpression(node)) return node.name.text;
    if (ts.isElementAccessExpression(node) && node.argumentExpression && ts.isStringLiteralLike(node.argumentExpression)) return node.argumentExpression.text;
    return undefined;
}
function isRawHtml(node) { return ['innerHTML', 'outerHTML'].includes(propertyName(node)); }
function parsed(code, file) {
    const kind = /\.tsx$/.test(file) ? ts.ScriptKind.TSX : /\.ts$/.test(file) ? ts.ScriptKind.TS : ts.ScriptKind.JS;
    const tree = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true, kind);
    if (tree.parseDiagnostics.length) throw new Error(`Cannot parse ${file}: ${tree.parseDiagnostics[0].messageText}`);
    return tree;
}
function scan(code, file = 'bundle.js') {
    const tree = parsed(code, file), findings = [];
    const add = (node, rule) => findings.push({ file, line: tree.getLineAndCharacterOfPosition(node.getStart(tree)).line + 1, rule });
    function visit(n) {
        if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.EqualsToken && isRawHtml(n.left)) add(n, 'raw-html-assignment');
        if (ts.isJsxAttribute(n) && n.name.getText(tree) === 'dangerouslySetInnerHTML') add(n, 'raw-html-jsx');
        if (ts.isCallExpression(n) || ts.isNewExpression(n)) {
            const callee = n.expression;
            const name = ts.isIdentifier(callee) ? callee.text : propertyName(callee);
            if (['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'eval', 'Function', 'execScript', 'sendBeacon', 'importScripts'].includes(name)) add(n, 'external-or-dynamic-execution');
            if (['write', 'writeln'].includes(name) && ts.isPropertyAccessExpression(callee) && callee.expression.getText(tree) === 'document') add(n, 'document-write');
            if (name === 'insertAdjacentHTML') add(n, 'raw-html-insertion');
            if (['setTimeout', 'setInterval', 'setImmediate', 'requestAnimationFrame'].includes(name) && n.arguments?.[0] && (ts.isStringLiteralLike(n.arguments[0]) || ts.isTemplateExpression(n.arguments[0]) || ts.isBinaryExpression(n.arguments[0]))) add(n, 'string-callback');
        }
        if (ts.isStringLiteralLike(n) && /^(https?:|wss?:)\/\//i.test(n.text)) add(n, 'url-literal');
        if (ts.isIdentifier(n) && ['localStorage', 'sessionStorage', 'indexedDB'].includes(n.text)) add(n, 'browser-storage');
        if (ts.isPropertyAccessExpression(n) && n.name.text === 'cookie') add(n, 'cookie');
        ts.forEachChild(n, visit);
    }
    visit(tree);
    return findings;
}
function sourceFiles(dir) {
    const out = [];
    for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, item.name);
        if (item.isDirectory()) out.push(...sourceFiles(full));
        else if (/\.(ts|tsx|js|jsx)$/.test(item.name) && !/\.d\.ts$/.test(item.name)) out.push(full);
    }
    return out;
}
/** Every shipped source file of the visual. */
function scanApplication(root) {
    const findings = [];
    for (const file of sourceFiles(path.join(root, 'src'))) findings.push(...scan(fs.readFileSync(file, 'utf8'), path.relative(root, file)));
    return findings;
}
module.exports = { scan, scanApplication };
if (require.main === module) {
    const findings = scanApplication(path.resolve(__dirname, '..'));
    if (findings.length) { console.error(JSON.stringify(findings, null, 2)); process.exit(1); }
    console.log('Source scan: no network, dynamic code, storage or raw HTML calls.');
}
