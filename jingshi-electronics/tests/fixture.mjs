import { randomBytes } from "node:crypto";
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { join, relative, resolve, dirname } from "node:path";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";

const require = createRequire(import.meta.url);

export function fixture() {
  const root = resolve(".runtime");
  mkdirSync(root, { recursive: true });
  const dir = mkdtempSync(join(root, "test-"));
  const db = join(dir, "test.db");
  const env = {
    ...process.env,
    DATABASE_URL: "file:" + relative("prisma", db).replaceAll("\\", "/"),
    ADMIN_USERNAME: "tester-" + randomBytes(5).toString("hex"),
    ADMIN_PASSWORD: randomBytes(20).toString("hex"),
    SEED_DEMO: "true",
    STORAGE_DIR: join(dir, "storage"),
    NEXT_TELEMETRY_DISABLED: "1",
  };
  const run = (tool, ...args) =>
    execFileSync(process.execPath, [require.resolve(tool), ...args], {
      env,
      windowsHide: true,
      stdio: ["ignore", "pipe", "inherit"],
      encoding: "utf8",
    });
  const seed = () => run("tsx/cli", "prisma/seed.ts");
  function cleanup() {
    if (dirname(dir) !== root || !dir.startsWith(join(root, "test-")))
      throw new Error("unexpected test directory");
    rmSync(dir, {
      recursive: true,
      force: true,
      maxRetries: 6,
      retryDelay: 150,
    });
  }
  try {
    writeFileSync(db, "", { flag: "wx" });
    run("prisma", "db", "push", "--skip-generate");
    seed();
    return { dir, env, seed, cleanup };
  } catch (error) {
    cleanup();
    throw error;
  }
}
