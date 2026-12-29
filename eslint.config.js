// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require("eslint/config");
const expoConfig = require("eslint-config-expo/flat");
const jsdoc = require("eslint-plugin-jsdoc");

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
        plugins: { jsdoc },
        rules: {
            // Only exported functions need a comment. `@param` and `@returns` are optional, but a
            // `@param` must name a real parameter.
            "jsdoc/require-jsdoc": [
                "error",
                {
                    publicOnly: true,
                    require: {
                        FunctionDeclaration: true,
                        ArrowFunctionExpression: true,
                        FunctionExpression: true,
                        MethodDefinition: true,
                    },
                },
            ],
            "jsdoc/check-param-names": ["error", { checkDestructured: false, disableMissingParamChecks: true }],
            // TypeScript already has the types, and a misspelled tag is an error.
            "jsdoc/no-types": "error",
            "jsdoc/check-tag-names": ["error", { definedTags: ["remarks"] }],
        },
    },
    {
        ignores: ["dist/*", "api-docs/*"],
    },
]);
