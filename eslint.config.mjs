import powerbiVisuals from 'eslint-plugin-powerbi-visuals';
import globals from 'globals';

// Microsoft's recommended security rules apply to every shipped source module.
// Build and test code runs in Node, is not shipped, and has its own environment.
export default [
    { ignores: ['node_modules/**', 'dist/**', '.tmp/**', '.core-build/**', 'preview/**', 'docs/qa/**', 'marketplace/**', '.git/**'] },
    { ...powerbiVisuals.configs.recommended, files: ['src/**/*.{js,jsx,ts,tsx}'] },
    {
        files: ['scripts/**/*.{js,cjs,mjs}', 'tests/**/*.{js,cjs,mjs}', 'eslint.config.mjs'],
        languageOptions: { ecmaVersion: 'latest', globals: globals.node },
        rules: { 'no-dupe-args': 'error', 'no-dupe-class-members': 'error', 'no-unreachable': 'error', 'constructor-super': 'error', 'no-const-assign': 'error' },
    },
];
