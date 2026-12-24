# OpenCVLab · 工业检测与图像算法实验室

**[下载 Windows x64 免安装版 1.1.0](https://github.com/first-why/Tools/releases/download/opencv-lab-v1.1.0/OpenCVLab-1.1.0-windows-x64.zip)**　·　[版本说明及校验值](https://github.com/first-why/Tools/releases/tag/opencv-lab-v1.1.0)　·　[快速上手](./QuickStart.txt)　·　[示例方案](./examples/)

打开一盘零件的照片，检查哪里少了件、哪些工件形状异常。切到「算法实验」后，可以逐步调整图像处理流程，导出可复用的 C++ 函数。程序采用 Qt Widgets 和 OpenCV，本地离线运行。

完整解压并运行 `OpenCVLab.exe`。点击右上角 **「？」** 或按 **F1** 打开[可搜索的使用指南](./docs/guide.png)。指南会定位到当前工作区，在调试窗口和测量表中也有对应章节。

![工位检测，标出第 3 行第 5 列缺件、第 4 行第 3 列开口垫圈](./docs/inspection.png)

## 先试两张垫圈图

启动时默认进入「工位检测」。选择「示例图」中的两张样图，观察同一套[垫圈规则](./examples/washers.json)的结果。

| 演示图 | 检出 | 合格 | 不合格 | 缺件 | 结果 |
| --- | ---: | ---: | ---: | ---: | --- |
| 异常垫圈 | 41 | 40 | 1 | 1 | NG |
| 合格垫圈 | 42 | 42 | 0 | 0 | OK |

异常样图中，**R3C5** 是空位。双击右侧 **R4C3**，切换到「掩膜」就能看到开口连通了内孔与背景。这枚垫圈的前景面积仍在合格范围内，但孔数为 0、圆度约 26.6%，未通过 1 个封闭孔和最低圆度 75% 两项检查。按 F 返回全图。

## 换成自己的工件

1. 用 Ctrl+O 打开图片，或拖到画布上。首次从未修改的演示方案换图会自动切到[通用计数](./examples/count.json)。如已调整参数或载入方案，换图会保留设置。
2. 框选 ROI，切换亮目标或暗目标。先看掩膜，确认白色前景覆盖目标。可以用 Otsu 自动阈值，也可拖动灰度直方图指定阈值。
3. 通过开闭运算、去噪面积和触边过滤消除干扰。**去噪面积**排除过小区域，**最小合格面积**保留偏小件并给出不合格原因。
4. 自由计数按数量上下限判定。网格查缺按工件质心分配格位，每格应有 1 件，能标出空位与同位多件。即使两者抵消、总数符合预期，也会判为 NG。
5. 设置面积范围、最低圆度和孔数。点击直尺，在同一拍摄平面内沿参考物拖线，输入实际长度，或填入每像素毫米数。测量表增加毫米与平方毫米列。
6. 点击画布、列表或分布图联动定位。点「测量表」可查看或复制每件的质心、尺寸、面积、外周长、圆度、孔数及平均灰度。小屏可从表格上方查看完整分布图。

### 记录与复查

「导出报告」在指定目录下创建新文件夹，保留 `report.html`、`marked.png`、`mask.png`、`measurements.csv` 和 `inspection.json`。HTML 可离线查看或打印。分享报告时请保留整个文件夹。

「批量检测」逐张使用同一方案处理原图，生成带链接的 `index.html` 和 `summary.csv`。异常件标记为 NG，读图或写出错误单独记录为 ERROR。取消会在当前图片完成后停止。Windows 包内附演示图片及一份可直接打开的样例报告。

### 测量边界

- 工位检测在原分辨率上计算，采用八连通前景。面积为实际前景像素数。圆度按 4π × 外轮廓面积 ÷ 外周长² 计算，孔数按封闭内轮廓及最小孔面积判断。缺件没有实物测量值，不计入不合格件数。
- ROI 以相对坐标存储，面积阈值和形态学半径仍按原图像素设置。更换镜头、分辨率或物距后需要重新校准。网格每边最多 60 格，总计最多 1600 格，候选目标最多 4000 个。
- 网格适用于固定机位和均匀排列的工装。程序不会自动纠正透视、对齐不同托盘或拆分互相粘连的工件。演示图由程序生成，实际应用需要用现场良品和缺陷样本评估误检、漏检和重复性。

## 算法实验

内置 **42 个处理算子**，另有一个原样输出选项。两边的图像与参数彼此独立。可从「检测方案」将原图送入算法实验，也可通过「送入检测」将全尺寸处理结果交给工位检测。

![原图、Canny 边缘、算法参数和 C++ 函数](./docs/home.png)

1. 在算法库搜索中文名或英文标识。调节参数，用并排、滑动或仅结果模式看变化。
2. 点击「固定结果」，再选另一种算法，即可比较两种输出。点击「加入流程」把当前输出作为下一步输入。
3. 点击「逐步调试」，选中任意步骤查看该步输入、输出与耗时。支持插入、移位、删除、临时跳过和修改前置参数，最多 12 步。点击「应用」保留编辑。
4. 当前预览步会随流程保存。兼容旧版 `OpenCVLab/1`，有跳过步骤时保存为 `OpenCVLab/2`。代码导出只包含启用的步骤。检测方案使用独立格式。
5. 选择「复制完整函数」或「流程预设 → 导出 C++ 函数」。函数签名为 `cv::Mat processImage(const cv::Mat &input)`，输入是 8 位三通道 BGR，返回灰度或 BGR 矩阵。输出为算法处理函数，不包含工位判定和报告界面。

![逐步调试中，输入为二值垫圈图，输出为封闭孔洞掩膜](./docs/workflow.png)

[查看滑动对照与串联流程](./docs/flow.png)

## 可以直接试的流程

通过「流程预设 → 内置流程」选择，或者将 JSON 文件拖到画布。预设只保存算法标识和参数，不包含原图或可执行脚本。

| 流程 | 建议样图 | 处理步骤 |
| --- | --- | --- |
| [齿轮边缘](./examples/gear-edges.json) | 精密齿轮 | 高斯滤波、Canny、闭运算 |
| [金色部件分割](./examples/brass-mask.json) | 精密齿轮 | HSV 颜色分割、开运算、闭运算 |
| [垫圈外形检查](./examples/washer-outlines.json) | 缺损垫圈 | 中值滤波、阈值分割和轮廓外接圆 |
| [降噪与锐化](./examples/denoise-sharpen.json) | 噪声样本 | 双边滤波、反锐化掩模 |
| [垫圈内孔提取](./examples/washer-holes.json) | 缺损垫圈 | 中值、Otsu、封闭孔提取、面积过滤 |
| [垫圈外径定位](./examples/washer-circles.json) | 合格垫圈 | 高斯滤波、Hough 圆检测 |

轮廓计数包括满足条件的内外轮廓，不能直接用作合格件数量。实物检测需要根据光照、视野和尺寸重新验证。

## 算法范围

| 分类 | 算法 |
| --- | --- |
| 基础调整 | 灰度、反色、亮度与对比度、Gamma、直方图均衡、CLAHE |
| 颜色空间 | RGB / HSV / Lab / YCrCb 通道查看、HSV 区间分割 |
| 滤波与增强 | 均值、高斯、中值、双边、细节锐化、背景光照校正 |
| 阈值分割 | 灰度区间、固定阈值、Otsu、自适应阈值 |
| 边缘检测 | Canny、Sobel、Scharr、Laplacian |
| 形态学 | 腐蚀、膨胀、开、闭、梯度、顶帽、黑帽 |
| 区域处理 | 连通域面积筛选、孔洞填充与提取、距离变换 |
| 特征与轮廓 | 轮廓筛选与标记、Shi-Tomasi、ORB、SIFT、概率霍夫直线、霍夫圆 |
| 几何变换 | 旋转与缩放、翻转、尺寸调整、透视 |

## 输出与精度

- `Ctrl+O` 打开，`Ctrl+V` 粘贴，`Ctrl+S` 保存结果。按 `F` 适屏，滚轮缩放，两侧同步移动。
- 预览最长边为 1600 像素。保存与批量处理使用原始分辨率重新计算。以像素计的半径、面积等参数在两种分辨率下可能产生不同效果。
- 默认按 8 位 BGR 处理，不保留透明通道。前一步的单通道输出会在下一步前转换为 BGR。需要原始 16 位读数时请使用 PixelInspector。
- 全尺寸输入和尺寸调整结果上限为 2400 万像素，单边最长 10 万像素。ORB 和 SIFT 这两个算子限制为 800 万像素。Hough 圆检测限制为 400 万像素、单边最长 1 万像素。实际可处理尺寸还受内存与 Qt 解码器限制。
- 批量处理在所选目录中新建带时间的子目录，按序号写出 PNG、`pipeline.json` 和 `report.txt`。取消会在当前文件处理完后停止。工位批量检测直接读取选定图像。如需串联预处理，请先用算法实验批量处理，再把输出图片交给工位检测。

## 代码与结果一致性

实际运算和代码导出共用 [kernels.h](./src/kernels.h)。构建时将其嵌入程序，运行时只替换已验证的参数。开启 `OPENCVLAB_VALIDATE_EXPORTS` 后，构建会为全部单步算法、内置流程和五条组合流程生成独立函数。CTest 检查 54 个输出是否与运行引擎逐像素一致，同时校验输入矩阵未被修改。

## 设计参考

- [ImageJ 的 Analyze Particles](https://imagej.net/ij/docs/guide/146-30.html) 介绍了面积与圆度筛选、边界排除、编号标记和结果表。OpenCVLab 将去噪过滤与工件合格判定分开。
- [Cognex In-Sight 的 Count Blobs](https://docs.cognex.com/is-usp_2511/web/EN/InSight_EZ/Content/Topics/EZB/ezb-ui-inspect-count-blobs.htm?TocPath=User+Interface%7CApplication+Steps%7CInspect%7CCounting+Tools%7C_____1) 提供区域计数和数量上下限检查。网格模式在此基础上进一步检查每个格位。
- [Aurora Vision 的预览说明](https://docs.adaptive-vision.com/studio/getting_started/PreviewAndDataPresenting.html) 展示了如何检查步骤的输入、输出与叠加标记。这里把单步预览、参数和跳过操作放在同一窗口。

## 从源码构建

这是独立的 CMake 工程，不依赖仓库中的其他项目。使用 C++17、CMake 3.18+、Qt Widgets 与 Concurrent。启用测试还需 Qt Test。OpenCV 需要 4.5+ 的 core、imgproc 和 features2d 模块。开发时在 Windows x64 上使用 MSVC 2019、Qt 5.15.2 和 Qt 6.6.3、OpenCV 4.9.0 完成了编译与测试。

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

免安装包可直接在 PowerShell 中运行 `.\OpenCVLab.exe --self-test` 进行启动自检。进程退出码 0 表示示例工件计数、算法处理、图像插件加载和界面绘制通过。用 `--lab` 启动算法实验，`--inspect` 启动工位检测。可在参数后提供图片或 JSON 文件路径。

## 授权

本项目自有代码按 [MIT](./LICENSE) 发布。Qt、OpenCV 和随包运行库分别遵循原有许可，详见[第三方组件说明](./THIRD_PARTY.md)。
