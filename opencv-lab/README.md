# OpenCVLab · 图像算法实验室

拖入图像、调整参数、观察输出，再把同一套处理步骤导出成 C++ 函数。内置 36 个处理算子和一个原样输出选项，适合学习 OpenCV、验证工业视觉思路和整理可复用的图像处理流程。

**[下载 Windows x64 免安装包](https://github.com/first-why/Tools/releases/download/qt-tools-v1.0.0/OpenCVLab-1.0.0-windows-x64.zip)**　·　[快速上手](./QuickStart.txt)　·　[流程示例](./examples/)

![原图、Canny 边缘、算法参数和 C++ 函数](./docs/home.png)

## 用一张齿轮图比较两个算法

1. 完整解压并运行 `OpenCVLab.exe`。默认载入内置齿轮图和 Canny 边缘算法。
2. 拖动低阈值、高阈值和降噪半径，查看结果与处理时间。耗时只包含本次算法流程，不含图片读写、界面绘制与显示转换。
3. 点击「固定结果」，搜索 Sobel 并选择该算法。左边保留 Canny 输出，右边切换为 Sobel。点击「滑动」可拖动分界线，双击恢复适屏。
4. 点击「加入流程」，再选择下一个算子。最后一步是当前预览，保存流程时会一起保存。使用「撤回」取出上一个步骤重新编辑。最多 12 步。
5. 点「复制完整函数」或「流程预设 → 导出 C++ 函数」。函数签名为 `cv::Mat processImage(const cv::Mat &input)`，输入是 8 位三通道 BGR，返回灰度或 BGR 矩阵。需要链接 OpenCV 的 core、imgproc、features2d 模块。

![滑动对照与串联流程](./docs/flow.png)

## 可以直接试的流程

通过「流程预设 → 内置流程」选择，或者将 JSON 文件拖到画布。预设只保存算法标识和参数，不包含原图或可执行脚本。

| 流程 | 建议样图 | 处理步骤 |
| --- | --- | --- |
| [齿轮边缘](./examples/gear-edges.json) | 精密齿轮 | 高斯滤波、Canny、闭运算 |
| [金色部件分割](./examples/brass-mask.json) | 精密齿轮 | HSV 颜色分割、开运算、闭运算 |
| [垫圈外形检查](./examples/washer-outlines.json) | 缺损垫圈 | 中值滤波、阈值分割和轮廓外接圆 |
| [降噪与锐化](./examples/denoise-sharpen.json) | 噪声样本 | 双边滤波、反锐化掩模 |

轮廓计数包括满足条件的内外轮廓，不能直接用作合格件数量。实物检测需要根据光照、视野和尺寸重新验证。

## 算法范围

| 分类 | 算法 |
| --- | --- |
| 基础调整 | 灰度、反色、亮度与对比度、Gamma、直方图均衡、CLAHE |
| 颜色空间 | RGB / HSV / Lab / YCrCb 通道查看、HSV 区间分割 |
| 滤波与增强 | 均值、高斯、中值、双边、细节锐化 |
| 阈值分割 | 固定阈值、Otsu、自适应阈值 |
| 边缘检测 | Canny、Sobel、Scharr、Laplacian |
| 形态学 | 腐蚀、膨胀、开、闭、梯度、顶帽、黑帽 |
| 特征与轮廓 | 轮廓筛选与标记、Shi-Tomasi、ORB、SIFT、概率霍夫直线 |
| 几何变换 | 旋转与缩放、翻转、尺寸调整、透视 |

## 输出与精度

- `Ctrl+O` 打开，`Ctrl+V` 粘贴，`Ctrl+S` 保存结果。按 `F` 适屏，滚轮缩放，两侧同步移动。
- 预览最长边为 1600 像素。保存与批量处理使用原始分辨率重新计算。以像素计的半径、面积等参数在两种分辨率下可能产生不同效果。
- 默认按 8 位 BGR 处理，不保留透明通道。前一步的单通道输出会在下一步前转换为 BGR。需要原始 16 位读数时请使用 PixelInspector。
- 全尺寸输入和尺寸调整结果上限为 2400 万像素，单边最长 10 万像素。ORB 和 SIFT 这两个算子限制为 800 万像素。实际可处理尺寸还受内存与 Qt 解码器限制。
- 批量处理在所选目录中新建带时间的子目录，按序号写出 PNG、`pipeline.json` 和 `report.txt`。取消会在当前文件处理完后停止。

## 代码与结果一致性

实际运算和代码导出共用 [kernels.h](./src/kernels.h)。构建时将其嵌入程序，运行时只替换已验证的参数。开启 `OPENCVLAB_VALIDATE_EXPORTS` 后，构建会为全部单步算法、内置流程和两条组合流程生成独立函数。CTest 检查 43 个输出是否与运行引擎逐像素一致，同时校验输入矩阵未被修改。

## 从源码构建

这是独立的 CMake 工程，不依赖仓库中的其他项目。使用 C++17、CMake 3.18+、Qt Widgets 与 Concurrent。启用测试还需 Qt Test。OpenCV 需要 4.5+ 的 core、imgproc 和 features2d 模块。开发时在 Windows x64 上使用 MSVC 2019、Qt 5.15.2 和 Qt 6.6.3、OpenCV 4.9.0完成了编译与测试。

在当前项目目录中打开 PowerShell，确保 CMake 可用。将下面的示例路径替换为自己安装的 MSVC x64 开发包路径。

```powershell
.\build-windows.ps1 -QtRoot 'C:\Qt\6.6.3\msvc2019_64' -OpenCVDir 'C:\opencv\build\x64\vc16\lib' -ValidateExports -Generator 'Visual Studio 16 2019' -Run
```

也可以直接使用 CMake。设置 OpenCV_DIR 指向含 OpenCVConfig.cmake 的目录，测试时让相应的 DLL 位于 PATH。在 Qt Creator 里可直接打开 `CMakeLists.txt`，选择匹配的编译套件。

```sh
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release -DBUILD_TESTING=ON
cmake --build build --config Release --parallel 4
cd build
ctest -C Release --output-on-failure
```

免安装包可直接在 PowerShell 中运行 `.\OpenCVLab.exe --self-test` 进行启动自检。进程退出码 0 表示示例图处理、图像插件加载和界面绘制通过。

## 授权

本项目自有代码按 [MIT](./LICENSE) 发布。Qt、OpenCV 和随包运行库分别遵循原有许可，详见[第三方组件说明](./THIRD_PARTY.md)。
