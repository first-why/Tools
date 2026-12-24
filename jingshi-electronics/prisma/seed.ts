import { existsSync } from "node:fs";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { partners, productImages, products } from "./demo";

if (existsSync(".env")) process.loadEnvFile(".env");
const prisma = new PrismaClient();

async function main() {
  // The account and the optional demo records are one atomic first-run operation.
  if (await prisma.adminUser.count()) {
    console.log("已有账号，保留现有密码、目录和业务记录。");
    return;
  }

  const username = process.env.ADMIN_USERNAME?.trim();
  const password = process.env.ADMIN_PASSWORD;
  if (
    !username ||
    username.length > 64 ||
    !password ||
    password.length < 12 ||
    Buffer.byteLength(password) > 72
  ) {
    throw Error(
      "请在 .env 中设置 ADMIN_USERNAME 和长度至少 12 个字符、至多 72 字节的 ADMIN_PASSWORD。",
    );
  }
  const passwordHash = await bcrypt.hash(password, 12);
  await prisma.$transaction(async (tx) => {
    if (await tx.adminUser.count()) return;
    await tx.adminUser.create({
      data: { username, passwordHash, name: "系统管理员", role: "admin" },
    });
    if (process.env.SEED_DEMO !== "true") return;
    // A pre-existing database with no users may still contain business records.
    if (
      (await tx.product.count()) ||
      (await tx.partner.count()) ||
      (await tx.customer.count()) ||
      (await tx.salesOrder.count()) ||
      (await tx.purchaseOrder.count()) ||
      (await tx.productionOrder.count()) ||
      (await tx.inquiry.count()) ||
      (await tx.paymentRecord.count())
    )
      return;

    for (const [sortOrder, item] of partners.entries()) {
      await tx.partner.create({ data: { ...item, sortOrder } });
    }
    const now = Date.now();
    const day = 86_400_000;
    for (const [sortOrder, item] of products.entries()) {
      const quantity = [1200, 2800, 610, 75, 1900, 540][sortOrder];
      const product = await tx.product.create({
        data: {
          ...item,
          imageUrl: productImages[item.model],
          sortOrder,
          inventory: {
            create: { quantity, safetyStock: 100, warehouse: "示例仓" },
          },
          stockMoves: {
            create: {
              type: "in",
              quantity,
              reason: "示例期初库存",
              operator: "demo",
              createdAt: new Date(now - (sortOrder + 1) * 3 * day),
            },
          },
        },
      });
      if (sortOrder !== 0) continue;
      const customer = await tx.customer.create({
        data: {
          name: "示例客户",
          companyName: "演示企业 A",
          phone: "00000000000",
        },
      });
      const reference = {
        productId: product.id,
        productName: product.name,
        model: product.model,
        remark: "演示记录",
      };
      await tx.productionOrder.create({
        data: {
          ...reference,
          batchNo: "DEMO-MO-01",
          quantity: 300,
          completed: 60,
          status: "in_progress",
          startDate: new Date(now),
          dueDate: new Date(now + 5 * day),
        },
      });
      await tx.purchaseOrder.create({
        data: {
          ...reference,
          orderNo: "DEMO-PO-01",
          supplierName: "演示供应商 B",
          quantity: 500,
          unitPrice: 2,
          amount: 1000,
          status: "pending",
        },
      });
      for (let index = 1; index <= 4; index++) {
        await tx.salesOrder.create({
          data: {
            ...reference,
            orderNo: "DEMO-SO-0" + index,
            customerName: customer.name,
            companyName: customer.companyName,
            phone: customer.phone,
            customerId: customer.id,
            quantity: index * 20,
            unitPrice: 3,
            amount: index * 60,
            status: index % 2 ? "pending" : "confirmed",
            createdAt: new Date(now - (index - 1) * 4 * day),
            dueDate: new Date(now + index * day),
          },
        });
      }
    }
  });
  console.log("首次初始化完成。请使用初始化时提供的管理员凭据登录。");
}

main()
  .catch((error) => {
    console.error(
      error?.code ||
        (error instanceof Error && error.message.startsWith("请在")
          ? error.message
          : "初始化失败，请检查数据库配置。"),
    );
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
