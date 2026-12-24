import { test } from "node:test";
import assert from "node:assert/strict";
import { matchBom, parseBomText } from "@/lib/bom-parser";
import { returnPath } from "@/lib/return-path";

const samples = ["ABC-01", "ABC-02"].map((model) => ({
  id: model,
  model,
  name: model,
  category: "测试",
  inventory: { quantity: 10 },
}));

test("BOM ignores the header and comments, matches case insensitively and shares repeated quantities", () => {
  const data = matchBom(
    parseBomText("型号\t数量\n# 备注\nabc-01 7\nABC-01，5\nABC-01\t2"),
    samples,
  );
  assert.deepEqual(
    data.items.map((item) => item.shortage),
    [0, 2, 2],
  );
  assert.equal(samples[0].inventory.quantity, 10);
  assert.deepEqual(data.summary, { total: 3, matched: 3, shortage: 2 });
});
test("BOM rejects bad quantities and leaves ambiguous part codes for manual review", () => {
  assert.throws(() => parseBomText("ABC-01,0"), /第 1 行/);
  assert.throws(() => parseBomText("ABC-01,2.4"), /正整数/);
  const result = matchBom(parseBomText("ABC 1"), samples);
  assert.equal(result.items[0].matched, null);
  assert.deepEqual(result.items[0].candidates, ["ABC-01", "ABC-02"]);
});
test("login returns visitors to their model and only routes staff to internal pages", () => {
  assert.equal(returnPath("/products?q=abc", "visitor"), "/products?q=abc");
  assert.equal(returnPath("/admin/users", "visitor"), "/");
  assert.equal(returnPath("/admin/orders", "staff"), "/admin/orders");
  assert.equal(returnPath("https://example.com", "admin"), "/admin");
});
