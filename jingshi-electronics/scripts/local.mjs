import { existsSync } from "node:fs";
import { createServer } from "node:net";

const host = "127.0.0.1";
const port = Number(process.env.PORT || 3000);

function checkPort() {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once("error", reject);
    probe.listen(port, host, () => probe.close(resolve));
  });
}

try {
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error("PORT");
  await checkPort();
} catch {
  console.error(
    "端口 " + port + " 不可用。请检查是否已启动，或设置其他 PORT 后重试。",
  );
  process.exit(1);
}

const { run } = await import("./setup.mjs");
if (!existsSync(".next/BUILD_ID")) run("next/dist/bin/next", "build");
console.log(
  "本地站点 http://" +
    host +
    ":" +
    port +
    "  ·  登录 /login  ·  按 Ctrl+C 退出",
);
console.log("首次生成的账号和密码见项目根目录 .env。");
run("next/dist/bin/next", "start", "--hostname", host, "--port", String(port));
