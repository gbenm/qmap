import js from "@eslint/js"
import tseslint from "typescript-eslint"

export default tseslint.config(
  { ignores: ["**/dist/", "**/*.ignore.*", ".yarn/", "docs/"] },
  {
    files: ["**/*.ts"],
    extends: [js.configs.recommended, tseslint.configs.recommended],
    rules: {
      "quotes": ["error", "double"],
      "semi": ["error", "never"],
      "@typescript-eslint/no-explicit-any": "off"
    }
  },
  {
    // its variables are only used as types
    files: ["packages/client/test/types.ts"],
    rules: { "@typescript-eslint/no-unused-vars": "off" }
  }
)
