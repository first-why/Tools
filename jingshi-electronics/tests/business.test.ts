import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./fixture.mjs";
import { toCsv } from "@/lib/csv-export";
import type { AdminUser, Product } from "@prisma/client";
import type { MutationContext } from "@/lib/approval-flow";

const sandbox = fixture();
Object.assign(process.env, sandbox.env);
let db: typeof import("@/lib/prisma").prisma;
let admin: AdminUser;
let staff: AdminUser;
let flow: typeof import("@/lib/approval-flow");
let item: Product;

before(async () => {
  db = (await import("@/lib/prisma")).prisma;
  flow = await import("@/lib/approval-flow");
  admin = await db.adminUser.findUniqueOrThrow({
    where: { username: sandbox.env.ADMIN_USERNAME },
  });
  staff = await db.adminUser.create({
    data: {
      username: "staff-test",
      name: "示例员工",
      role: "staff",
      passwordHash: "disabled",
    },
  });
  item = await db.product.findUniqueOrThrow({ where: { model: "TNY286PG" } });
});
after(async () => {
  await db?.$disconnect();
  sandbox.cleanup();
});

function mutate(
  entity: string,
  action: MutationContext["action"],
  payload: Record<string, unknown>,
  targetId?: string,
) {
  return flow.submitOrExecute(admin, {
    entity,
    action,
    targetId,
    payload,
    summary: entity + " " + action,
  });
}
const stock = async () =>
  (await db.inventory.findUniqueOrThrow({ where: { productId: item.id } }))
    .quantity;
const move = (type: string, quantity: number) =>
  mutate("inventory", "update", { productId: item.id, type, quantity });

test("initialization preserves the account, product changes, stock and customer records", async () => {
  const initial = await stock();
  const clients = await db.customer.count();
  await move("in", 2);
  await mutate("product", "update", { published: false }, item.id);
  await mutate(
    "product",
    "update",
    { warehouse: "测试仓", safetyStock: 15 },
    item.id,
  );
  sandbox.seed();
  assert.equal(await stock(), initial + 2);
  assert.equal(await db.customer.count(), clients);
  const saved = await db.product.findUniqueOrThrow({ where: { id: item.id } });
  assert.equal(saved.published, false);
  assert.equal(saved.specsJson, item.specsJson);
  assert.equal(saved.featuresJson, item.featuresJson);
  assert.equal(saved.packageType, item.packageType);
  assert.equal(
    (await db.adminUser.findUniqueOrThrow({ where: { id: admin.id } }))
      .passwordHash,
    admin.passwordHash,
  );
});

test("adjustment to zero is allowed, fractions and overdrafts are rejected", async () => {
  await move("adjust", 0);
  await assert.rejects(move("out", 1), /不足/);
  await assert.rejects(move("in", 0.1), /整数/);
  await assert.rejects(move("adjust", -1), /非负/);
  assert.equal(await stock(), 0);
  const log = await db.stockMove.findFirstOrThrow({
    where: { productId: item.id, type: "adjust" },
  });
  assert.equal(log.afterQty, 0);
  assert.ok(log.beforeQty);
});

test("shipping and order updates commit together and only once", async () => {
  await move("adjust", 3);
  const body = {
    orderNo: "SHIP-01",
    customerName: "示例客户",
    phone: "0000000",
    productName: item.name,
    productId: item.id,
    quantity: 5,
    unitPrice: 0.23,
  };
  await assert.rejects(
    mutate("order", "create", { ...body, status: "shipped" }),
    /不足/,
  );
  await mutate("order", "create", body);
  const getOrder = () =>
    db.salesOrder.findUniqueOrThrow({ where: { orderNo: body.orderNo } });
  const { id } = await getOrder();
  await assert.rejects(
    mutate("order", "update", { status: "shipped" }, id),
    /不足/,
  );
  assert.equal((await getOrder()).status, "pending");
  assert.equal(await stock(), 3);
  await move("in", 7);
  await mutate("order", "update", { status: "shipped" }, id);
  const shipment = await getOrder();
  assert.ok(shipment.shippedAt);
  await mutate("order", "update", { status: "completed" }, id);
  await assert.rejects(
    mutate("order", "update", { quantity: 7 }, id),
    /出入库/,
  );
  await assert.rejects(mutate("order", "delete", {}, id), /出入库/);
  assert.equal(await stock(), 5);
  assert.equal(await db.stockMove.count({ where: { refId: id } }), 1);
  assert.equal(
    (await getOrder()).shippedAt?.getTime(),
    shipment.shippedAt.getTime(),
  );
  const payment = { refId: id, refType: "sales_order", type: "receive" };
  await mutate("payment", "create", { ...payment, amount: 0.15 });
  await assert.rejects(
    mutate("payment", "create", { ...payment, amount: 1.01 }),
    /超过/,
  );
  await mutate("payment", "create", { ...payment, amount: 1 });
  assert.equal((await getOrder()).paymentStatus, "paid");
  assert.equal(await db.paymentRecord.count({ where: { refId: id } }), 2);
  const { buildPsiReport } = await import("@/lib/psi-report");
  const report = await buildPsiReport(new Date(0), new Date(Date.now() + 1000));
  assert.equal(report.summary.salesQty, 5);
  assert.equal(report.summary.salesAmount, 1.15);
});

test("receiving on creation posts stock once and prevents invalid payments", async () => {
  const initial = await stock();
  const body = {
    orderNo: "BUY-01",
    supplierName: "演示供应商",
    productId: item.id,
    productName: item.name,
    quantity: 10,
    unitPrice: 2,
    status: "received",
  };
  await mutate("purchase", "create", body);
  const { id, receivedAt } = await db.purchaseOrder.findUniqueOrThrow({
    where: { orderNo: body.orderNo },
  });
  assert.ok(receivedAt);
  await mutate("purchase", "update", { status: "received" }, id);
  await assert.rejects(
    mutate("purchase", "update", { status: "pending" }, id),
    /出入库/,
  );
  assert.equal(await stock(), initial + 10);
  const payment = {
    refId: id,
    refType: "purchase_order",
    type: "pay",
    amount: 20,
  };
  await assert.rejects(
    mutate("payment", "create", { ...payment, type: "receive" }),
    /不匹配/,
  );
  await assert.rejects(
    mutate("payment", "create", { ...payment, amount: 0.003 }),
    /两位/,
  );
  await mutate("payment", "create", payment);
  await assert.rejects(
    mutate("purchase", "update", { amount: 10 }, id),
    /已结算/,
  );
});

test("concurrent approval runs once and failed requests stay pending", async () => {
  const initial = await stock();
  const apply = async (quantity: number) => {
    const outcome = await flow.submitOrExecute(staff, {
      entity: "inventory",
      action: "update",
      payload: { productId: item.id, quantity, type: "out" },
      summary: "出库",
    });
    if (outcome.direct) throw Error("unexpected direct operation");
    return outcome.approval.id;
  };
  const id = await apply(1);
  assert.equal(await stock(), initial);
  await assert.rejects(flow.reviewApproval(staff, id, "approve", ""), /管理员/);
  const result = await Promise.allSettled([
    flow.reviewApproval(admin, id, "approve", ""),
    flow.reviewApproval(admin, id, "approve", ""),
  ]);
  assert.equal(result.filter((x) => x.status === "fulfilled").length, 1);
  assert.equal(await stock(), initial - 1);
  const failed = await apply(initial + 10);
  await assert.rejects(
    flow.reviewApproval(admin, failed, "approve", ""),
    /库存不足/,
  );
  assert.equal(
    (await db.approvalRequest.findUniqueOrThrow({ where: { id: failed } }))
      .status,
    "pending",
  );
  await flow.reviewApproval(admin, failed, "reject", "数量有误");
  assert.equal(await stock(), initial - 1);
});

test("inquiry conversion links the exact model, cannot overwrite customers or double-submit", async () => {
  const client = await db.customer.findFirstOrThrow();
  const inquiry = await db.inquiry.create({
    data: {
      phone: client.phone,
      name: "新的询价人",
      product: item.model,
      message: "测试询价",
    },
  });
  const convert = () => mutate("inquiry", "convert", {}, inquiry.id);
  await convert();
  await assert.rejects(convert(), /已转/);
  const result = await db.inquiry.findUniqueOrThrow({
    where: { id: inquiry.id },
  });
  const order = await db.salesOrder.findUniqueOrThrow({
    where: { orderNo: result.convertedOrderNo! },
  });
  assert.equal(order.customerId, client.id);
  assert.equal(order.productId, item.id);
  assert.equal(
    (await db.customer.findUniqueOrThrow({ where: { id: client.id } })).name,
    client.name,
  );
});

test("CSV quotes separators and neutralizes spreadsheet formulas", () => {
  assert.equal(
    toCsv([["=1+2", "   +123", "-1.50", "A,B", 'X"Y']]),
    '\'=1+2,\'   +123,-1.50,"A,B","X""Y"',
  );
});
