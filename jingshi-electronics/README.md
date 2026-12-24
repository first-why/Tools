# 晶世电子 · 企业官网与业务后台

一套可在本机运行的电子元器件业务系统。从官网搜索料号、提交询价，到后台转订单、查库存、审批发货和收付款，使用同一个本地 SQLite 数据库。

**[下载完整源码和 Windows 启动脚本](https://github.com/first-why/Tools/raw/refs/heads/main/jingshi-electronics/JingShiElectronics.zip)**　·　[产品目录](./docs/catalog.png)　·　[手机首页](./docs/mobile.png)　·　[手机库存管理](./docs/inventory-mobile.png)

![晶世电子官网首页与型号搜索](./docs/home.png)

## 在本机启动

使用 [Node.js](https://nodejs.org/) 22.18 或更高版本，建议使用 Node.js 24。首次安装和构建需要联网。请把 ZIP 完整解压到自己有写入权限的文件夹。

- **Windows**　双击 `启动.bat`，保持终端窗口打开。程序会安装依赖、初始化数据库并构建站点。看到启动成功提示后，打开 [官网](http://127.0.0.1:3000/) 或 [后台](http://127.0.0.1:3000/admin)。
- **命令行**　在本项目目录执行下面两条命令。以后可以直接运行 `npm run local`。

```sh
npm ci
npm run local
```

第一次使用默认配置时，启动脚本在项目根目录创建 `.env`。用文本编辑器查看其中的 `ADMIN_USERNAME` 和 `ADMIN_PASSWORD`，分别填入登录页的账号和密码框。**每次全新安装单独生成，不提供通用密码。** 管理员可以在「员工账号」中修改密码，修改后原有会话失效。已有账号时不会按 `.env` 重设密码。

按 Ctrl+C 结束服务。启动脚本不设置开机自启，也不会结束其他程序。若 3000 端口已占用，在 PowerShell 中执行下面的命令，随后访问 [本机 3100 端口](http://127.0.0.1:3100/)。

```powershell
$env:PORT = "3100"
npm run local
```

默认服务仅监听本机。GitHub 仓库提供源代码与下载包，前后台需要 Node.js 服务和持久化数据库，无法通过双击 HTML 或静态页面托管运行。

## 跟着示例走一遍

1. 在首页搜索 `TNY286PG`，也可以组合输入 `TNY DIP7`。筛选会同步到网址。点「询价该型号」会把料号带入表单，使用虚构的联系人和测试电话提交。
2. 用本机管理员登录后台，在「询价留言」查看并转订单。系统只自动关联完全匹配的型号，生成的待确认订单数量为 1。请先核对实际数量、单价和交期。转单后显示关联单号，防止重复转单。
3. 在「BOM 配单」粘贴下面三行，查看可用库存和缺口。同一料号多次出现时按行分配，预览不扣减实际库存。遇到多个可能型号时会提示核对。

```text
型号,数量
TNY286PG,800
TNY286PG,900
```

4. 在「员工账号」新增员工。员工提交的业务变更进入审批中心，管理员通过后生效。管理员直接操作时会写入操作日志。
5. 在「采购进货」确认收货时入库，在「客户订单」发货时出库。库存不足会回滚订单变更，已出入库的单据不能直接删除或更改关联数量。对账中心按未结清余额登记收付款。
6. 在「日志与导出」下载 CSV，或在「进销存」按月份核对数据。销售月份以发货时间为准。低库存预警可以直接跳转到已筛选的库存列表。

![后台总览、库存预警和订单趋势](./docs/admin.png)

## 本地数据与配置

默认初始化包含 6 个样例型号、示例品牌、虚构客户、订单和库存，方便试用。若需要从空白业务库开始，**首次运行前**将 `.env.example` 复制为 `.env`，自行填写初始账号和至少 12 个字符、至多 72 字节的密码，保留 `SEED_DEMO=false`。

| 配置或目录 | 用途 |
| --- | --- |
| `DATABASE_URL` | 默认 `file:./dev.db`，文件位于 `prisma/dev.db`。相对路径以 Prisma 模型所在目录为基准。 |
| `ADMIN_USERNAME`、`ADMIN_PASSWORD` | 仅用于首次创建管理员。生成后请妥善保管，改密码后文件中的初始值不会更新。 |
| `SEED_DEMO` | 仅在首次建立空库时决定是否写入样例。反复运行初始化会保留原有密码、业务数据和配置。 |
| `NEXT_PUBLIC_COMPANY_PHONE`、`NEXT_PUBLIC_COMPANY_EMAIL`、`NEXT_PUBLIC_COMPANY_ADDRESS` | 可选的公开联系方式。修改后重新构建，仅填写允许公开的信息。 |
| `storage/products/` | 本机上传的图片和规格书，和数据库一起备份。可用 `STORAGE_DIR` 指定存储根目录。 |

管理员可以在产品编辑页上传不超过 8 MB 的 JPG、PNG、WebP、GIF 封面或 PDF、TXT、DOC、DOCX 资料。封面转为静态 WebP，发布后可公开访问。规格书存放在静态资源目录外，需登录并且产品仍已发布才能下载。未上传资料时，按目录参数生成 TXT。

## 使用边界

- 该版本用于本机演示和二次开发。未携带原项目的数据库、私有配置、人员账号、客户记录或上传文件。示例产品参数、品牌、图片与业务数字仅用于展示，选型请核对原厂资料。
- 访客注册不验证短信，不能用来证明手机号归属。所有启用的注册账号都可下载已发布产品的规格资料，请勿上传机密文档。员工有权查看多项业务信息。
- 上线前需自行核对企业名称、商标、图片和公开内容的使用范围，配置 HTTPS、访问限制、请求限速、身份验证、备份和恢复。`deploy/nginx.node.conf.example` 仅是反向代理片段。此版本没有对公网部署。
- 停服后同时备份 `.env`、SQLite 文件和 `storage`。升级前先在副本中验证模型变更。不要用旧系统的业务库直接进行演示或自动初始化。
- 项目使用浏览器会话、应用服务和单机 SQLite。若需要多实例或高并发部署，需先设计共享数据库和文件存储方案。

## 开发与验证

项目使用 Next.js 16、React 19、TypeScript、Tailwind CSS、Prisma 和 SQLite。运行以下命令可在本机开发。

```sh
npm ci
npm run db:setup
npm run dev
```

- `npm run build` 构建正式版本。更新代码或公开配置后请重新构建，再运行 `npm start`。
- `npm run check` 执行 ESLint、类型检查、业务测试、正式构建和浏览器测试。在干净的安装中请先执行 `npm run db:setup`。测试使用 `.runtime` 内的独立数据库与临时端口，不复用演示账号。
- Windows 有 Edge 时可直接运行浏览器测试。其他环境先执行 `npx playwright install chromium`。安装 Playwright 的 Firefox 与 WebKit 后，将 `CROSS_BROWSER` 设为 `1` 可测试三种浏览器。
- 路由在 `src/app`，页面组件在 `src/components`，业务事务在 `src/lib/approval-flow.ts` 和 `src/lib/services`。初始化位于 `scripts/setup.mjs` 与 `prisma/seed.ts`。
