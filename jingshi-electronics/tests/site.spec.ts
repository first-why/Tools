import {
  expect,
  test,
  type Page,
  type APIRequestContext,
} from "@playwright/test";
import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { EXPORT_TYPES } from "@/lib/export-types";

const admin = {
  username: process.env.ADMIN_USERNAME!,
  password: process.env.ADMIN_PASSWORD!,
};

async function login(request: APIRequestContext, data = admin) {
  const res = await request.post("/api/auth/login", { data });
  expect(res.status()).toBe(200);
}
async function fit(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    ),
  ).toBeLessThanOrEqual(1);
}
async function snap(page: Page, name: string) {
  if (process.env.CAPTURE && test.info().project.name === "chromium") {
    await page.screenshot({
      path: "test-results/preview/" + name + ".png",
      animations: "disabled",
    });
  }
}

test("home, searchable catalog, retained filters, prefilled inquiry and conversion", async ({
  page,
  request,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "电子元器件",
  );
  await fit(page);
  await snap(page, "home");
  await page.getByRole("searchbox").fill("tny286pg");
  await page.getByRole("button", { name: "查产品" }).click();
  const search = page.getByRole("searchbox", { name: "搜索产品" });
  await expect(search).toHaveValue("tny286pg");
  await expect(page.getByText("找到 1 个型号")).toBeVisible();
  await search.fill("tny DIP7");
  await expect(page.getByText("找到 1 个型号")).toBeVisible();
  await page.getByRole("button", { name: "LED驱动" }).click();
  await expect(page.getByText("没有匹配的型号")).toBeVisible();
  await page.getByRole("button", { name: "清空筛选" }).click();
  await expect(page.getByText(/找到 [6-9] 个型号/)).toBeVisible();
  await search.fill("TNY286PG");
  await expect(page).toHaveURL(/q=TNY286PG/);
  await page.reload();
  await expect(search).toHaveValue("TNY286PG");
  await snap(page, "catalog");
  await page.getByRole("link", { name: /询价该型号/ }).click();
  await expect(page.getByLabel("意向产品")).toHaveValue("TNY286PG");
  await page.getByPlaceholder("您的姓名").fill("示例采购员");
  await page.getByPlaceholder("手机或座机").fill("00000000000");
  await page.locator("textarea").fill("请核对 DIP7 封装和交期。");
  await page.getByRole("button", { name: "提交询价" }).click();
  await expect(page.getByRole("heading", { name: "询价已提交" })).toBeVisible();
  await login(request);
  const { inquiries } = await (
    await request.get("/api/admin/inquiries")
  ).json();
  expect(inquiries[0].product).toBe("TNY286PG");
  const path = "/api/admin/inquiries/" + inquiries[0].id + "/convert";
  expect((await request.post(path)).ok()).toBeTruthy();
  expect((await request.post(path)).status()).toBe(400);
  expect(errors).toEqual([]);
});

test("mobile visitor can register, return to a model and download but cannot enter admin", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await fit(page);
  await snap(page, "mobile");
  await page.getByRole("button", { name: "打开菜单" }).click();
  await page.getByRole("link", { name: "公司产品" }).first().click();
  await page.getByRole("searchbox", { name: "搜索产品" }).fill("TNY286PG");
  await expect(page.getByText("找到 1 个型号")).toBeVisible();
  await fit(page);
  await page.getByRole("link", { name: /登录后下载/ }).click();
  await page.getByRole("link", { name: "去注册" }).click();
  await page.getByLabel("姓名").fill("测试访客");
  await page
    .getByPlaceholder("11位手机号")
    .fill("100" + String(Date.now()).slice(-8));
  await page
    .locator('input[type="password"]')
    .fill(randomBytes(10).toString("hex"));
  await page.getByRole("button", { name: "注册并登录" }).click();
  await expect(page.getByRole("searchbox")).toHaveValue("TNY286PG");
  const url = await page.locator('a[href^="/api/docs/"]').getAttribute("href");
  const res = await page.request.get(url!);
  expect(res.status()).toBe(200);
  expect(await res.text()).toContain("TNY286PG");
  expect((await page.request.get("/api/admin/products")).status()).toBe(403);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/$/);
});

test("admin sign in, reports and mobile navigation", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/login\?from=/);
  await page.getByPlaceholder("账号或已注册的手机号").fill(admin.username);
  await page.locator('input[type="password"]').fill(admin.password);
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await expect(page.getByText("工作台总览").last()).toBeVisible();
  await expect(page.getByText(/DEMO-SO-/).first()).toBeVisible();
  await fit(page);
  await snap(page, "admin");
  await page.setViewportSize({ width: 360, height: 800 });
  await fit(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await fit(page);
  await snap(page, "admin-mobile");
  await page.getByRole("link", { name: /低库存预警/ }).click();
  await expect(
    page.getByRole("checkbox", { name: "仅看低库存" }),
  ).toBeChecked();
  await expect(page.getByText("1 个 SKU")).toBeVisible();
  await fit(page);
  await snap(page, "inventory-mobile");
  await page.getByRole("button", { name: "后台导航" }).click();
  await page.getByRole("link", { name: "BOM 配单" }).last().click();
  await page
    .getByLabel("物料清单")
    .fill("型号,数量\nTNY286PG,800\ntny286pg,900");
  await page.getByRole("button", { name: "批量查库存" }).click();
  await expect(page.getByText("缺 500", { exact: true })).toBeVisible();
  await fit(page);
  for (const segment of [
    "dashboard",
    "products",
    "inventory",
    "production",
    "orders",
    "customers",
    "purchases",
    "reconciliation",
    "psi",
    "logs",
    "visitors",
    "users",
    "partners",
    "approvals",
  ]) {
    const res = await page.request.get("/api/admin/" + segment);
    expect(res.status(), segment).toBe(200);
  }
  for (const item of EXPORT_TYPES) {
    const result = await page.request.get("/api/admin/export?type=" + item.id);
    expect(result.status(), item.id).toBe(200);
    expect(result.headers()["content-type"]).toContain("text/csv");
  }
  const res = await page.request.post("/api/admin/bom", {
    data: { text: "TNY286PG,10\nFS8205A,100" },
  });
  expect((await res.json()).items[0].matched.model).toBe("TNY286PG");
});

test("staff approval, reset password, disable and logout revoke active sessions", async ({
  request,
  playwright,
}) => {
  expect((await request.get("/api/admin/users")).status()).toBe(401);
  await login(request);
  const staff = await playwright.request.newContext({
    baseURL: process.env.TEST_SITE,
  });
  try {
    const credentials = {
      username: "operator-" + randomBytes(4).toString("hex"),
      password: randomBytes(14).toString("hex"),
    };
    const { user } = await (
      await request.post("/api/admin/users", {
        data: { ...credentials, name: "示例员工", role: "staff" },
      })
    ).json();
    const path = "/api/admin/users/" + user.id;
    await login(staff, credentials);
    expect((await staff.get("/api/admin/users")).status()).toBe(403);
    const pending = await staff.post("/api/admin/partners", {
      data: { name: "Sample", nameCn: "示例品牌" },
    });
    expect(pending.status()).toBe(202);
    const approvalPath =
      "/api/admin/approvals/" + (await pending.json()).approval.id;
    const approve = { data: { action: "approve" } };
    expect((await staff.put(approvalPath, approve)).status()).toBe(403);
    expect((await request.put(approvalPath, approve)).status()).toBe(200);
    expect((await request.put(approvalPath, approve)).status()).toBe(400);
    const password = randomBytes(12).toString("hex");
    expect((await request.put(path, { data: { password } })).ok()).toBeTruthy();
    expect((await staff.get("/api/admin/products")).status()).toBe(401);
    await login(staff, { ...credentials, password });
    expect(
      (await request.put(path, { data: { active: false } })).ok(),
    ).toBeTruthy();
    expect(
      (await request.put(path, { data: { active: true } })).ok(),
    ).toBeTruthy();
    expect((await staff.get("/api/admin/products")).status()).toBe(401);
    const state = await request.storageState();
    expect((await request.post("/api/auth/logout")).ok()).toBeTruthy();
    const stale = await playwright.request.newContext({
      baseURL: process.env.TEST_SITE,
      storageState: state,
    });
    expect((await stale.get("/api/admin/dashboard")).status()).toBe(401);
    await stale.dispose();
  } finally {
    await staff.dispose();
  }
});

test("private datasheet, generated cover and unpublished product", async ({
  request,
  page,
}) => {
  await login(request);
  const { products } = await (
    await request.get("/api/admin/products?q=FS8205A")
  ).json();
  const id = products[0].id;
  const path = "/api/admin/products/" + id;
  const docUrl = "/api/docs/" + id;
  const upload = (
    kind: string,
    name: string,
    mimeType: string,
    buffer: Buffer,
  ) =>
    request.post(path + "/upload", {
      multipart: { kind, file: { name, mimeType, buffer } },
    });
  expect((await page.request.get(docUrl)).status()).toBe(401);
  expect(
    (
      await upload(
        "doc",
        "wrong.pdf",
        "application/pdf",
        Buffer.from("invalid"),
      )
    ).status(),
  ).toBe(400);
  expect(
    (
      await upload("image", "wrong.png", "image/png", Buffer.from("invalid"))
    ).status(),
  ).toBe(400);
  const bytes = Buffer.from("示例规格书");
  expect((await upload("doc", "spec.txt", "text/plain", bytes)).status()).toBe(
    200,
  );
  const doc = await request.get(docUrl);
  expect(await doc.body()).toEqual(bytes);
  expect(doc.headers()["cache-control"]).toContain("no-store");
  expect((await page.request.get(docUrl)).status()).toBe(401);
  const jpg = await readFile("public/images/products/fs8205a.jpg");
  const image = await upload("image", "chip.jpg", "image/jpeg", jpg);
  expect(image.status()).toBe(200);
  const { path: src } = await image.json();
  expect((await page.request.get(src)).headers()["content-type"]).toBe(
    "image/webp",
  );
  try {
    expect(
      (await request.put(path, { data: { published: false } })).ok(),
    ).toBeTruthy();
    expect((await request.get(docUrl)).status()).toBe(404);
    expect((await page.request.get(src)).status()).toBe(404);
  } finally {
    await request.put(path, { data: { published: true } });
  }
});
