// Production build for the Playwright suite, isolated from a running `next dev`:
// output goes to .next-e2e, and the two shared files `next build` rewrites
// (tsconfig.json, next-env.d.ts) are restored afterwards so the dev server never sees them change.
import { execSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const shared = ["tsconfig.json", "next-env.d.ts"];
const saved = Object.fromEntries(shared.map((f) => [f, readFileSync(f, "utf8")]));
try {
  execSync("npx next build", { stdio: "inherit", env: { ...process.env, NEXT_DIST_DIR: ".next-e2e" } });
} finally {
  for (const [f, text] of Object.entries(saved)) if (readFileSync(f, "utf8") !== text) writeFileSync(f, text);
}
