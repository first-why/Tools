# Tools

这里收录了我整理和开发的实用工具。每个项目都可以单独下载、运行和维护。使用说明和授权信息见各自目录。

## Qt 与 C++ 桌面工具

三个项目都可以单独下载。Windows x64 用户完整解压后双击同名 EXE 即可使用，无需另外安装 Qt、OpenCV 或 Python。源码目录各自包含 CMake 工程、构建脚本、示例和自动化测试。

| 项目 | 适合做什么 | 下载 |
| --- | --- | --- |
| [PixelInspector · 像素分析与差异检测](./pixel-inspector/) | 16 位像素分析、平移对齐、多区差异检测、批量复测与离线报告 | [免安装 ZIP](https://github.com/first-why/Tools/releases/download/pixel-serial-v1.1.0/PixelInspector-1.1.0-windows-x64.zip) |
| [OpenCVLab · 工业检测与图像算法实验室](./opencv-lab/) | 网格查缺、逐件测量、批量报告、42 个算子、流程调试和 C++ 导出 | [免安装 ZIP](https://github.com/first-why/Tools/releases/download/opencv-lab-v1.1.0/OpenCVLab-1.1.0-windows-x64.zip) |
| [SerialMaster · 串口调试与 Modbus 监测](./serial-master/) | 多串口、8 路波形、越限报警、Modbus RTU 读取与通信记录 | [免安装 ZIP](https://github.com/first-why/Tools/releases/download/pixel-serial-v1.1.0/SerialMaster-1.1.0-windows-x64.zip) |

| [PixelInspector](./pixel-inspector/) | [OpenCVLab](./opencv-lab/) | [SerialMaster](./serial-master/) |
| --- | --- | --- |
| [![电路板差异检测](./pixel-inspector/docs/differences.png)](./pixel-inspector/docs/differences.png) | [![工位检测与测量](./opencv-lab/docs/inspection.png)](./opencv-lab/docs/inspection.png) | [![Modbus 读取与趋势](./serial-master/docs/modbus.png)](./serial-master/docs/modbus.png) |

点击缩略图可查看大图。三个应用都可以从右上角的 **?** 或 `F1` 打开可搜索的离线帮助。新版下载和校验值见 [PixelInspector 与 SerialMaster 1.1.0](https://github.com/first-why/Tools/releases/tag/pixel-serial-v1.1.0) 和 [OpenCVLab 1.1.0](https://github.com/first-why/Tools/releases/tag/opencv-lab-v1.1.0)。[Qt 桌面工具 1.0.0](https://github.com/first-why/Tools/releases/tag/qt-tools-v1.0.0) 保留最初的三个版本及相关 Qt 模块源码。三个应用自带演示素材，SerialMaster 启动时使用内置模拟器。

## 其他独立项目

| 工具 | 用途 | 如何启动 | 下载 |
| --- | --- | --- | --- |
| [LocalTool · 离线万能工具箱](./localtool/) | 20 个图片、PDF、文本、开发和日常工具 | 用浏览器打开 `LocalTool.html` | [离线版 ZIP](https://github.com/first-why/Tools/raw/refs/heads/main/localtool/LocalTool.zip) |
| [PromptBox · 离线提示词管理器](./promptbox/) | 分类、标签、变量模板、一键复制、备份迁移 | 用浏览器打开 `PromptBox.html` | [离线版 ZIP](https://github.com/first-why/Tools/raw/refs/heads/main/promptbox/PromptBox.zip) |
| [AI-Compare · 多模型回答对比](./ai-compare/) | 同时向 2 至 4 个模型提问，逐栏比较、重试与导出 | 安装 Node.js 22.18+，按[启动说明](./ai-compare/#启动)运行 | [本机版 ZIP](https://github.com/first-why/Tools/raw/refs/heads/main/ai-compare/AI-Compare.zip) |
| [FilePilot · 智能文件整理助手](./filepilot/) | 分类整理、批量重命名、查重、查找大文件、预览与撤销 | Windows 10 / 11，运行 `FilePilot.exe` | [免安装 ZIP](https://github.com/first-why/Tools/raw/refs/heads/main/filepilot/FilePilot.zip) |
| [课堂宠物园](./class-pet-garden/) | 多班打分、随机点名、3D 宠物养成、积分榜与备份 | 用浏览器打开 `index.html` | [离线版 ZIP](https://github.com/first-why/Tools/raw/refs/heads/main/class-pet-garden/ClassPetGarden.zip) |
| [晶世电子 · 企业官网与业务后台](./jingshi-electronics/) | 产品选型、在线询价、BOM 配单、库存、订单、审批与对账 | Node.js 22.18+，Windows 解压后双击 `启动.bat` | [源码与启动脚本 ZIP](https://github.com/first-why/Tools/raw/refs/heads/main/jingshi-electronics/JingShiElectronics.zip) |

下载 ZIP 后请先完整解压。LocalTool、PromptBox、FilePilot 和课堂宠物园可以离线使用。AI-Compare 可直接看示例，真实对比请配置自己的模型接口或本机 Ollama，云端调用可能计费。

晶世电子是独立的本地演示项目。首次启动需要联网安装依赖，初始管理员凭据保存在本机的 `.env` 中。包内不含原系统的账号、客户数据库和上传资料。课堂宠物园的进度保存在浏览器中，换设备前请先导出 JSON 备份。

## 界面预览

| [PromptBox](./promptbox/) | [AI-Compare](./ai-compare/) |
| --- | --- |
| [![提示词分类与变量预览](./promptbox/docs/home.png)](./promptbox/) | [![多模型对比示例](./ai-compare/docs/example.png)](./ai-compare/) |
| [FilePilot](./filepilot/) | [LocalTool](./localtool/) |
| [![文件整理预览](./filepilot/docs/home.png)](./filepilot/) | [![LocalTool 工具总览](./localtool/docs/home.png)](./localtool/) |
| [课堂宠物园](./class-pet-garden/) | [晶世电子](./jingshi-electronics/) |
| [![课堂打分与宠物养成](./class-pet-garden/docs/pet.png)](./class-pet-garden/) | [![晶世电子产品搜索](./jingshi-electronics/docs/home.png)](./jingshi-electronics/) |

喜欢把提示词和回答分开管理，可以在 PromptBox 中填好模板，导出 TXT，再从 AI-Compare 里「导入文本」。两个项目也能各自单独使用。
