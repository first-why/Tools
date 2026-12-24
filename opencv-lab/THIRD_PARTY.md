# OpenCVLab 1.1.0 依赖说明

项目自有代码使用 MIT 许可证，见源码中的 `LICENSE` 或免安装包中的 `LICENSE.txt`。第三方库保留各自的许可和版权声明。

## Windows x64 发行包

- Qt 6.6.3，The Qt Company Ltd. 及其他贡献者。使用 Core、Gui、Widgets、Concurrent、JPEG、TIFF、WebP、GIF 和 ICO 图像插件，以及 Windows 平台插件。随包提供的 Qt 组件采用动态链接，Qt 库按 GNU LGPL v3 使用。Qt 的第三方组件分别遵循其原有许可。
- 免安装包中的 `licenses/qtbase/LGPL-3.0-only.txt`、`licenses/qtbase/GPL-3.0-only.txt`、`licenses/qtbase/3rdparty/` 及 `licenses/qtimageformats/` 包含许可文本和第三方声明。
- 可使用兼容 ABI 的修改版 Qt 动态库和对应插件替换随包提供的版本。允许为调试这些修改而进行逆向工程。建议在应用副本中替换并运行 `OpenCVLab.exe --self-test` 检查。
- OpenCV 4.9.0 通过 `opencv_world490.dll` 动态加载。主库采用 Apache License 2.0。OpenCV 及其内含组件的许可信息位于 `licenses/opencv/`，对应 [OpenCV 4.9.0 源码](https://github.com/opencv/opencv/tree/4.9.0)。
- Microsoft Visual C++ x64 运行库的版权和许可归 Microsoft 所有。

## 对应 Qt 源码

本版本使用未修改的 Qt 6.6.3 MSVC 2019 x64 发行库。对应源码由本仓库的 Qt 桌面工具 1.0.0 发布页提供，可下载 [qtbase](https://github.com/first-why/Tools/releases/download/qt-tools-v1.0.0/qtbase-everywhere-src-6.6.3.tar.xz) 和 [qtimageformats](https://github.com/first-why/Tools/releases/download/qt-tools-v1.0.0/qtimageformats-everywhere-src-6.6.3.tar.xz)。完整模块也可在 [Qt 6.6.3 源码归档](https://download.qt.io/archive/qt/6.6/6.6.3/submodules/) 找到。

若要重新构建本应用，请参考项目 README 中的 CMake 命令，指定自己的 Qt 安装目录。更多信息见 [Qt 开源许可说明](https://www.qt.io/development/open-source-lgpl-obligations)。
