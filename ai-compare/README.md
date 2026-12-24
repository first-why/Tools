# AI-Compare · 多模型回答对比

同一个问题，同时交给 2 至 4 个模型。可以比较写作风格、检查代码建议，或看不同模型给出的方案有什么差别。每一栏独立显示回答、耗时和错误，可单独停止或重试。

**[下载 AI-Compare.zip](https://github.com/first-why/Tools/raw/refs/heads/main/ai-compare/AI-Compare.zip)**　·　[快速上手](./使用说明.txt)　·　[MIT 许可证](./LICENSE)

![AI-Compare 工作台](./docs/home.png)

## 启动

1. 在电脑安装 [Node.js](https://nodejs.org/) 22.18 或更新版本。已安装可用 `node --version` 检查。
2. 解压整个 ZIP。Windows 双击「启动 AI-Compare.cmd」。macOS 和 Linux 在解压目录执行 `node runtime/start.mjs --open`。成品无需运行 `npm install`。
3. 保持命令窗口开启。若浏览器没有自动打开，请访问 [本机工作台](http://127.0.0.1:48127/)。退出时按 `Ctrl + C` 或关闭命令窗口。
4. 点击「查看示例」可先体验对比和导出。示例文章是预先编写的演示文案，不消耗额度。「复用问题」只将草稿带回工作台。

[查看示例界面](./docs/example.png)

## 第一次真实对比

- **使用云端服务**　打开「模型设置」，为要用的服务商分别填写临时 API 密钥。点回答栏顶部名称，可切换服务商或填写可用模型 ID。用右上角的 × 移除不用的栏，也可以在同一家服务商中选择不同的模型。
- **使用本地模型**　在电脑上启动 [Ollama](https://docs.ollama.com/openai)，准备至少两个能运行的模型。用 `ollama list` 查看已安装的模型名。保留两栏，各自切换到 Ollama，并填入不同的本地模型名。本工具不会替你下载模型。
- 输入问题，或点击「导入文本」加载 UTF-8 编码的 TXT、Markdown 文件。也可使用 PromptBox 导出的 TXT。问题上限为 8 万字符，系统提示词上限为 8000 字符。各模型还受其自身的上下文限制。
- 点击「开始对比」或按 `Ctrl + Enter` / `⌘ + Enter`。核对服务地址和模型名，确认后发送。**云端调用可能产生费用，单独重试也会发起新请求。** 停止请求不保证服务商停止计费。
- 可以复制单栏回答、标记优选、保存对比或导出 Markdown。服务商有提供时会显示总 token 数。不同服务的计量方法可能不同。若修改问题，下方会保留上一次结果，导出仍使用上一轮实际发送的问题。

## 服务配置

程序使用兼容 Chat Completions 的文本接口。下列模型 ID 是起始示例，实际可用性由账号、地域、本地安装情况和服务商决定。点击服务名查看对应官方文档。

| 服务 | 示例模型 ID | 环境变量 |
| --- | --- | --- |
| [DeepSeek](https://api-docs.deepseek.com/zh-cn/) | `deepseek-flash` | `DEEPSEEK_API_KEY` |
| [OpenAI](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create) | [`gpt-5-mini`](https://developers.openai.com/api/docs/models/gpt-5-mini) | `OPENAI_API_KEY` |
| [通义千问 · 百炼北京地域](https://help.aliyun.com/zh/model-studio/compatibility-of-openai-with-dashscope) | `qwen4-max` | `DASHSCOPE_API_KEY` |
| [Gemini](https://ai.google.dev/gemini-api/docs/openai) | `gemini-helium` | `GEMINI_API_KEY` |
| [Ollama](https://docs.ollama.com/api/tags) | `qwen3:8b` | 默认连接 `127.0.0.1:11434`，无需密钥 |
| 自定义兼容服务 | 自行填写 | `CUSTOM_BASE_URL`、`CUSTOM_MODEL`、可选 `CUSTOM_API_KEY` |

如果希望每次打开时自动加载配置，将 `start.mjs` 旁边的 `.env.example` 复制为 `.env`，只填写所需变量并重启。下载包里它们都在 `runtime` 目录，源代码版本则直接放在项目目录。临时密钥优先，清除后回到环境变量配置。

自定义地址只能写在本机配置里。例如本机已有兼容服务监听 8080 端口，可按以下格式填写，模型 ID 请换成实际名称。

```dotenv
CUSTOM_BASE_URL=http://127.0.0.1:8080/v1
CUSTOM_MODEL=my-model
```

程序会自动追加 `/chat/completions`。远程自定义服务需使用 HTTPS。服务必须能接受 `stream: true` 的文本对话请求，支持标准 SSE 流式响应，也能读取返回完整 JSON 的兼容接口。

## 数据与排错

- 本机服务只监听 `127.0.0.1:48127`。请在自己的受信任电脑上使用，不要转发到公网或提供给多人共用。
- 问题、系统提示词和模型 ID 只在确认发送后交给对应的服务。不要把隐私材料、口令或其他人的密钥放进问题。服务商对数据的处理以各自的政策为准。
- 临时密钥只留在本机服务进程中，关闭浏览器标签页不会停止该进程。关闭启动窗口或清除临时密钥后失效。`.env` 是本机明文文件，不要上传、截图或随 ZIP 分享。参见 [API 密钥使用建议](https://help.openai.com/en/articles/5112595-best-practices-for-api-key-safety)。
- 浏览器记住模型选择和主题。只有主动点击「保存对比」才会将问答明文写入当前浏览器的本地存储。「已保存」中可查看或删除，清理数据前请导出重要内容。导出的 Markdown 包含问题、系统提示词与回答，请妥善保管。
- 只打开 HTML 可浏览示例。真实提问需按上方步骤启动本机服务。遇到端口占用，请先检查是否已有本工具在运行。遇到 401/403 请检查密钥、权限和地域，404 检查模型名和地址，429 检查额度及频率限制。单次请求等待上限为 180 秒。

## 开发与测试

本项目可单独检出并运行。`server.mjs` 提供本机接口，`providers.mjs` 处理服务地址与响应格式，`src` 是工作台界面。源码目录自带已构建的 HTML，直接执行 `node start.mjs --open` 即可试用。

```sh
npm ci
npm run build
npm test
npx playwright install chromium
npm run test:e2e
```

`npm run check` 依次完成构建、接口和浏览器测试。设置 `CROSS_BROWSER=1` 并安装对应浏览器可增加 Firefox 与 WebKit。所有自动化测试使用本机模拟响应，无需真实密钥。测试覆盖并发、分段返回、停止、超时、独立重试、记录和导出。
