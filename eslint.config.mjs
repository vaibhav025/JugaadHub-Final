import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // Listing and proof photos are user uploads (Cloudinary URLs already resized with f_auto/q_auto/w_*,
      // camera blobs, data: previews). next/image can't take blob/data URLs and would re-proxy Cloudinary.
      // Bundled assets (public/hero) do use next/image.
      "@next/next/no-img-element": "off",
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    ".next-e2e/**", // isolated Playwright build (scripts/build-e2e.mjs)
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
