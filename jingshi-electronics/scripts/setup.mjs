import { existsSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

export function run(moduleName, ...args) {
  const result = spawnSync(
    process.execPath,
    [require.resolve(moduleName), ...args],
    {
      stdio: "inherit",
      windowsHide: true,
    },
  );
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

if (!existsSync(".env") && !process.env.DATABASE_URL) {
  const config = [
    'DATABASE_URL="file:./dev.db"',
    'ADMIN_USERNAME="admin-' + randomBytes(4).toString("hex") + '"',
    'ADMIN_PASSWORD="' + randomBytes(24).toString("base64url") + '"',
    "SEED_DEMO=true",
    "",
  ];
  writeFileSync(".env", config.join("\n"), { flag: "wx", mode: 0o600 });
  console.log(
    "已生成 .env，首次登录的管理员账号和密码保存在此文件中，请勿分享。",
  );
}
if (existsSync(".env")) process.loadEnvFile(".env");
if (!process.env.DATABASE_URL?.startsWith("file:")) {
  throw new Error("请在 .env 中设置本地 SQLite 的 DATABASE_URL。");
}

// Some Prisma 5 Windows builds fail to open an absent SQLite file with
// a generic schema-engine error. Create it exclusively, without truncating.
const filename = process.env.DATABASE_URL.slice(5).split("?")[0];
const db = resolve("prisma", filename);
if (/\.(?:db|sqlite3?)$/i.test(filename) && !existsSync(db)) {
  writeFileSync(db, "", { flag: "wx", mode: 0o600 });
}

// Never pass --accept-data-loss or --force-reset. A schema conflict needs review.
run("prisma", "db", "push");
run("tsx/cli", "prisma/seed.ts");
