import { existsSync } from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import { fixture } from "../tests/fixture.mjs";

const require = createRequire(import.meta.url);
if (!existsSync(".next/BUILD_ID")) throw new Error("请先执行 npm run build");
const host = "127.0.0.1";
const probe = createServer();
probe.listen(0, host);
await once(probe, "listening");
const port = probe.address().port;
await new Promise((resolve) => probe.close(resolve));
const test = fixture();
const env = { ...test.env, TEST_SITE: "http://" + host + ":" + port };
const child = spawn(
  process.execPath,
  [
    require.resolve("next/dist/bin/next"),
    "start",
    "--hostname",
    host,
    "--port",
    String(port),
  ],
  { env, windowsHide: true, stdio: "inherit" },
);
const done = once(child, "exit");
try {
  for (let attempt = 0; attempt < 120; attempt++) {
    if (child.exitCode !== null) throw new Error("测试服务启动失败");
    const response = await fetch(env.TEST_SITE + "/api/auth/me", {
      signal: AbortSignal.timeout(3000),
    }).catch(() => null);
    if (response?.ok) break;
    if (attempt === 119) throw new Error("等待测试服务超时");
    await delay(200);
  }
  const result = spawnSync(
    process.execPath,
    [require.resolve("@playwright/test/cli"), "test", ...process.argv.slice(2)],
    { env, windowsHide: true, stdio: "inherit" },
  );
  process.exitCode = result.status ?? 1;
} finally {
  if (child.exitCode === null) child.kill();
  await done;
  test.cleanup();
}
