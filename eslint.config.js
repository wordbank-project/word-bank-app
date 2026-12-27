// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require("eslint/config");
const expoConfig = require("eslint-config-expo/flat");
const tsdoc = require("eslint-plugin-tsdoc");

module.exports = defineConfig([
    expoConfig,
    {
        rules: {
            // Every if/for/while body must be braced, even single-statement ones —
            // matches word-bank-server's convention, see AGENTS.md's "Code style".
            curly: ["error", "all"],
        },
    },
    {
        // Comments follow TSDoc, see AGENTS.md's "Code comment style".
        files: ["**/*.ts", "**/*.tsx"],
        plugins: { tsdoc },
        rules: {
            "tsdoc/syntax": "warn",
        },
    },
    {
        ignores: ["dist/*", "api-docs/*"],
    },
]);
