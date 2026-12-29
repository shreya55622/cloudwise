import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const outDir = path.join(process.cwd(), ".tmp-test");
fs.rmSync(outDir, { recursive: true, force: true });

try {
  execSync(
    "npx tsc --module commonjs --target es2022 --moduleResolution node --esModuleInterop --skipLibCheck --outDir .tmp-test scripts/verify-engine.ts",
    { stdio: "inherit" }
  );
  execSync("node .tmp-test/scripts/verify-engine.js", { stdio: "inherit" });
} finally {
  fs.rmSync(outDir, { recursive: true, force: true });
}
