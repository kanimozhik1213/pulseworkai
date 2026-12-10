import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import { defineConfig, globalIgnores } from "eslint/config";

export default defineConfig([
  globalIgnores(["dist", "node_modules"]),

  {
    files: ["**/*.{js,jsx}"],

    extends: [
      js.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],

    languageOptions: {
      globals: globals.browser,

      parserOptions: {
        ecmaFeatures: {
          jsx: true,
        },
      },
    },
  },

  // Jest globals for test files.
  {
    files: [
      "tests/**/*.{js,jsx}",
      "**/*.test.{js,jsx}",
    ],

    languageOptions: {
      globals: {
        ...globals.jest,
      },
    },
  },

  // Node.js globals for Vite configuration.
  {
    files: ["vite.config.js"],

    languageOptions: {
      globals: {
        ...globals.node,
      },
    },
  },
]);