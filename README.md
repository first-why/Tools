# Tools

我的开源工具合集。每行都是一个独立项目，有自己的源码、运行入口、使用说明和许可证。只下载需要的工具即可。

| 工具 | 用途 | 如何启动 | 下载 |
| --- | --- | --- | --- |
| [LocalTool · 离线万能工具箱](./localtool/) | 20 个图片、PDF、文本、开发和日常工具 | 用浏览器打开 `LocalTool.html` | [离线版 ZIP](https://github.com/first-why/Tools/raw/refs/heads/main/localtool/LocalTool.zip) |
| [PromptBox · 离线提示词管理器](./promptbox/) | 分类、标签、变量模板、一键复制、备份迁移 | 用浏览器打开 `PromptBox.html` | [离线版 ZIP](https://github.com/first-why/Tools/raw/refs/heads/main/promptbox/PromptBox.zip) |
| [AI-Compare · 多模型回答对比](./ai-compare/) | 同时向 2 至 4 个模型提问，逐栏比较、重试与导出 | 安装 Node.js 22.18+，按[启动说明](./ai-compare/#启动)运行 | [本机版 ZIP](https://github.com/first-why/Tools/raw/refs/heads/main/ai-compare/AI-Compare.zip) |
| [FilePilot · 智能文件整理助手](./filepilot/) | 分类整理、批量重命名、查重、查找大文件、预览与撤销 | Windows 10 / 11，运行 `FilePilot.exe` | [免安装 ZIP](https://github.com/first-why/Tools/raw/refs/heads/main/filepilot/FilePilot.zip) |

下载 ZIP 后请先完整解压。LocalTool、PromptBox 和 FilePilot 可以离线使用。AI-Compare 可直接看示例，真实对比请配置自己的模型接口或本机 Ollama，云端调用可能计费。

## 界面预览

| [PromptBox](./promptbox/) | [AI-Compare](./ai-compare/) |
| --- | --- |
| [![提示词分类与变量预览](./promptbox/docs/home.png)](./promptbox/) | [![多模型对比示例](./ai-compare/docs/example.png)](./ai-compare/) |
| [FilePilot](./filepilot/) | [LocalTool](./localtool/) |
| [![文件整理预览](./filepilot/docs/home.png)](./filepilot/) | [![LocalTool 工具总览](./localtool/docs/home.png)](./localtool/) |

喜欢把提示词和回答分开管理，可以在 PromptBox 中填好模板，导出 TXT，再从 AI-Compare 里「导入文本」。两个项目也能各自单独使用。
