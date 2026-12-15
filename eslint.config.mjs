import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const primitiveImports = {
  group: ["@base-ui/react", "@base-ui/react/**", "radix-ui", "radix-ui/**", "@radix-ui/**", "vaul", "vaul/**"],
  message: "Import the corresponding wrapper from @/components/ui.",
};

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["app/api/**/action.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: 'Program:not(:has(> ExpressionStatement[directive="use server"]:first-child))',
          message: 'Start the action module with "use server".',
        },
      ],
    },
  },
  {
    files: ["app/api/**/action.ts"],
    ignores: ["app/api/auth/action.ts"],
    rules: {
      "no-restricted-globals": ["error", {
        globals: [{ name: "fetch", message: "Use fetchAuthenticated from the shared backend transport." }],
        checkGlobalObject: true,
      }],
    },
  },
  {
    files: ["app/**/*.{ts,tsx}", "components/**/*.{ts,tsx}", "hooks/**/*.{ts,tsx}"],
    ignores: ["components/ui/**"],
    rules: {
      "no-restricted-imports": ["error", {
        patterns: [primitiveImports],
      }],
    },
  },
  {
    files: ["app/lib/**/permissions.ts"],
    rules: {
      "no-restricted-imports": ["error", {
        patterns: [
          primitiveImports,
          {
            group: ["@clerk/**", "next/headers", "@/app/api/**", "**/api/**", "**/permissions-server", "**/i18n/server"],
            message: "Keep permission constants and predicates client-safe. Use a server-only module for lookup.",
          },
        ],
      }],
    },
  },
  {
    files: ["app/**/*.{js,jsx,ts,tsx}", "components/**/*.{js,jsx,ts,tsx}", "hooks/**/*.{js,jsx,ts,tsx}"],
    ignores: ["app/api/**", "app/lib/**"],
    rules: {
      "no-restricted-syntax": ["error",
        {
          selector: String.raw`:matches(Literal[value=/^\u002f(vi|en)(\u002f|[?#]|$)/], TemplateLiteral > TemplateElement:first-child[value.cooked=/^\u002f(vi|en)(\u002f|[?#]|$)/])`,
          message: "Build internal paths with the active locale using the routing helpers.",
        },
        {
          selector: 'CallExpression[callee.property.name="toLocaleString"], CallExpression[callee.property.value="toLocaleString"]',
          message: "Use a locale-aware formatter from app/lib/i18n/format for rendered values.",
        },
      ],
    },
  },
  {
    files: ["app/**/*.{js,jsx,ts,tsx}", "components/**/*.{js,jsx,ts,tsx}", "hooks/**/*.{js,jsx,ts,tsx}"],
    ignores: ["app/api/**", "app/lib/**", "components/localized-link.tsx", "components/ui/**"],
    rules: {
      "no-restricted-imports": ["error", {
        paths: [{ name: "next/link", message: "Use LocalizedLink from @/components/localized-link." }],
        patterns: [primitiveImports],
      }],
    },
  },
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "coverage/**",
    "next-env.d.ts",
    "test-results/**",
  ]),
]);

export default eslintConfig;
