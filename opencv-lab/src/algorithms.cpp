#include "algorithms.h"
#include "kernels.h"
#include "kernel_text.h"
#include <QElapsedTimer>
#include <QJsonArray>
#include <QJsonDocument>
#include <algorithm>

namespace lab {
const QVector<Op> &all() {
    static const QVector<Op> items = {
        {"identity", "基础调整", "原样输出",
         "查看已加入流程的处理结果。选择其他算法即可继续调试。",
         {}, &kernels::identity},
        {"grayscale", "基础调整", "灰度化",
         "按 BGR 通道的加权亮度转换为单通道灰度图。",
         {}, &kernels::grayscale},
        {"invert", "基础调整", "颜色反转",
         "将各通道的 8 位值从 255 中减去，观察暗部细节。",
         {}, &kernels::invert},
        {"adjust", "基础调整", "亮度与对比度",
         "先用增益缩放各通道，再加亮度偏移，超出范围的值截断到 0 或 255。",
         {{"对比度 (%)", "contrastPercent", 0, 300, 125},
          {"亮度", "brightness", -160, 160, 8}}, &kernels::adjust},
        {"gamma", "基础调整", "Gamma 校正",
         "使用幂函数调整中间调。低于 100 会提亮，高于 100 会压暗。",
         {{"Gamma × 100", "gamma100", 5, 400, 65}}, &kernels::gamma},
        {"equalize", "基础调整", "直方图均衡",
         "重新分配灰度值以扩展整体对比度。",
         {}, &kernels::equalize},
        {"clahe", "基础调整", "CLAHE 局部均衡",
         "在 Lab 的亮度通道局部增强对比度。限制越高，纹理与噪声越明显。",
         {{"裁剪限制 × 10", "clip10", 1, 100, 20},
          {"分块数", "tiles", 2, 24, 8}}, &kernels::clahe},
        {"channel", "颜色空间", "颜色通道分离",
         "将选中颜色空间的一个通道显示为灰度图，便于确定分割阈值。",
         {{"颜色空间", "colorSpace", 0, 3, 1, {"RGB","HSV","Lab","YCrCb"}},
          {"通道", "channel", 0, 2, 0, {"R / H / L / Y","G / S / a / Cr","B / V / b / Cb"}}}, &kernels::channel},
        {"hsvRange", "颜色空间", "HSV 色彩分割",
         "选取指定色相、最小饱和度和最小亮度。色相起点高于终点时范围跨过红色。",
         {{"色相起点", "firstHue", 0, 179, 5},
          {"色相终点", "lastHue", 0, 179, 32},
          {"最低饱和度", "minSaturation", 0, 255, 90},
          {"最低亮度", "minValue", 0, 255, 90}}, &kernels::hsvRange},
        {"boxFilter", "滤波与增强", "均值滤波",
         "以窗口内的均值代替中心像素。窗口边长为半径的两倍加一。",
         {{"半径 (px)", "radius", 1, 25, 3}}, &kernels::boxFilter},
        {"gaussian", "滤波与增强", "高斯滤波",
         "距离中心越远权重越低。标准差设为零时按核大小估算。",
         {{"半径 (px)", "radius", 1, 25, 3},
          {"标准差 × 10", "sigma10", 0, 120, 16}}, &kernels::gaussian},
        {"median", "滤波与增强", "中值滤波",
         "保留边界并抑制孤立亮点和暗点，适合处理椒盐噪声。",
         {{"半径 (px)", "radius", 1, 12, 2}}, &kernels::median},
        {"bilateral", "滤波与增强", "双边滤波",
         "同时考虑空间与色彩距离，在平滑区域的同时保留对比强烈的边界。",
         {{"直径", "diameter", 1, 17, 7},
          {"颜色差", "colorSigma", 1, 180, 55},
          {"空间距离", "spatialSigma", 1, 180, 35}}, &kernels::bilateral},
        {"unsharp", "滤波与增强", "细节锐化",
         "通过反锐化掩模增强高频信息。强度过高会产生光晕。",
         {{"强度 (%)", "strengthPercent", 1, 300, 120},
          {"标准差 × 10", "sigma10", 1, 60, 16}}, &kernels::unsharp},
        {"shading", "滤波与增强", "背景光照校正",
         "以局部均值估计背景，减去背景后加上基准灰度。半径应覆盖目标纹理，适合缓慢变化的照明。",
         {{"背景半径 (px)","backgroundRadius",1,200,48},
          {"基准灰度","baseline",0,255,128}}, &kernels::shading},
        {"grayBand", "阈值分割", "灰度区间筛选",
         "保留灰度处于两个端点之间的像素，含端点。可同时去掉过暗背景与过亮反光。",
         {{"端点 A","levelA",0,255,95},{"端点 B","levelB",0,255,205}}, &kernels::grayBand},
        {"binary", "阈值分割", "固定阈值",
         "选择一个全局灰度阈值。切换极性可交换前景与背景。",
         {{"灰度阈值", "threshold", 0, 255, 125},
          {"极性", "inverse", 0, 1, 0, {"亮目标","暗目标"}}}, &kernels::binary},
        {"otsu", "阈值分割", "Otsu 自动阈值",
         "根据灰度直方图自动寻找阈值，适合灰度分布有两个明显峰值的图像。",
         {{"极性", "inverse", 0, 1, 0, {"亮目标","暗目标"}}}, &kernels::otsu},
        {"adaptive", "阈值分割", "自适应阈值",
         "各区域单独求阈值，适合照明不均匀的场景。偏移量会从局部统计量中减去。",
         {{"邻域半径", "radius", 1, 70, 13},
          {"偏移量 C", "bias", -60, 60, 6},
          {"局部方法", "method", 0, 1, 1, {"均值","高斯加权"}},
          {"极性", "inverse", 0, 1, 0, {"亮目标","暗目标"}}}, &kernels::adaptive},
        {"canny", "边缘检测", "Canny 边缘",
         "先做高斯降噪，再用双阈值连接边缘。调高阈值可以减少纹理产生的碎边。",
         {{"低阈值", "low", 0, 400, 45},
          {"高阈值", "high", 0, 600, 125},
          {"降噪半径", "blurRadius", 0, 8, 1},
          {"梯度范数", "normType", 0, 1, 1, {"L1","L2"}}}, &kernels::canny},
        {"sobel", "边缘检测", "Sobel 梯度",
         "计算水平、垂直或合成梯度。输出取绝对值，以便观察双向边界。",
         {{"方向", "direction", 0, 2, 2, {"X 方向","Y 方向","合成"}},
          {"增益 (%)", "gainPercent", 1, 300, 100}}, &kernels::sobel},
        {"scharr", "边缘检测", "Scharr 梯度",
         "计算水平、垂直或合成梯度。输出取绝对值，以便观察双向边界。",
         {{"方向", "direction", 0, 2, 2, {"X 方向","Y 方向","合成"}},
          {"增益 (%)", "gainPercent", 1, 300, 30}}, &kernels::scharr},
        {"laplacian", "边缘检测", "Laplacian 二阶",
         "提取灰度快速变化的区域，可配合前置滤波抑制噪声。",
         {{"核半径", "radius", 0, 3, 1},
          {"增益 (%)", "gainPercent", 1, 250, 100}}, &kernels::laplacian},
        {"morph_erode", "形态学", "腐蚀",
         "用邻域最小值收缩亮区。 结构元素大小由半径和形状共同决定。",
         {{"半径 (px)", "radius", 1, 22, 4},
          {"迭代次数", "iterations", 1, 6, 1},
          {"形状", "shape", 0, 2, 1, {"矩形","椭圆","十字"}}}, &kernels::morph_erode},
        {"morph_dilate", "形态学", "膨胀",
         "用邻域最大值扩张亮区。 结构元素大小由半径和形状共同决定。",
         {{"半径 (px)", "radius", 1, 22, 4},
          {"迭代次数", "iterations", 1, 6, 1},
          {"形状", "shape", 0, 2, 1, {"矩形","椭圆","十字"}}}, &kernels::morph_dilate},
        {"morph_open", "形态学", "开运算",
         "先腐蚀再膨胀，移除小的亮斑。 结构元素大小由半径和形状共同决定。",
         {{"半径 (px)", "radius", 1, 22, 4},
          {"迭代次数", "iterations", 1, 6, 1},
          {"形状", "shape", 0, 2, 1, {"矩形","椭圆","十字"}}}, &kernels::morph_open},
        {"morph_close", "形态学", "闭运算",
         "先膨胀再腐蚀，填补小的暗斑。 结构元素大小由半径和形状共同决定。",
         {{"半径 (px)", "radius", 1, 22, 4},
          {"迭代次数", "iterations", 1, 6, 1},
          {"形状", "shape", 0, 2, 1, {"矩形","椭圆","十字"}}}, &kernels::morph_close},
        {"morph_gradient", "形态学", "形态学梯度",
         "膨胀与腐蚀之差，突出物体的轮廓。 结构元素大小由半径和形状共同决定。",
         {{"半径 (px)", "radius", 1, 22, 4},
          {"迭代次数", "iterations", 1, 6, 1},
          {"形状", "shape", 0, 2, 1, {"矩形","椭圆","十字"}}}, &kernels::morph_gradient},
        {"morph_tophat", "形态学", "顶帽",
         "原图与开运算结果之差，提取局部亮点。 结构元素大小由半径和形状共同决定。",
         {{"半径 (px)", "radius", 1, 22, 4},
          {"迭代次数", "iterations", 1, 6, 1},
          {"形状", "shape", 0, 2, 1, {"矩形","椭圆","十字"}}}, &kernels::morph_tophat},
        {"morph_blackhat", "形态学", "黑帽",
         "闭运算结果与原图之差，提取局部暗点。 结构元素大小由半径和形状共同决定。",
         {{"半径 (px)", "radius", 1, 22, 4},
          {"迭代次数", "iterations", 1, 6, 1},
          {"形状", "shape", 0, 2, 1, {"矩形","椭圆","十字"}}}, &kernels::morph_blackhat},
        {"areaFilter", "区域处理", "连通域面积筛选",
         "先按亮目标二值化，再按八连通区域的实际像素数筛选。最大面积为 0 时不设上限。适合去除孤立噪点。",
         {{"灰度阈值","threshold",0,255,127},{"最小面积 (px²)","minPixels",1,1000000,120},
          {"最大面积 (0 不限)","maxPixels",0,24000000,0}}, &kernels::areaFilter},
        {"fillHoles", "区域处理", "孔洞填充与提取",
         "通过图像外围的背景漫水填充识别封闭孔洞。可以填平孔洞，也可以只输出孔洞掩膜。",
         {{"灰度阈值","threshold",0,255,127},{"输出","holesOnly",0,1,0,{"填充目标","只提取孔洞"}}}, &kernels::fillHoles},
        {"distanceMap", "区域处理", "距离变换",
         "以亮度表示前景到最近背景的近似欧氏距离。上限为 0 时按当前最大距离归一化。可观察工件厚度和中心区域。",
         {{"灰度阈值","threshold",0,255,127},{"上限 px (0 自动)","distanceLimit",0,512,0}}, &kernels::distanceMap},
        {"contours", "特征与轮廓", "轮廓分析",
         "按阈值分割并筛选轮廓。面积下限以像素平方计，可叠加外接矩形或最小外接圆。",
         {{"灰度阈值", "threshold", 0, 255, 110},
          {"面积下限", "minArea", 1, 8000, 320},
          {"标记", "marker", 0, 2, 0, {"边界","矩形","圆形"}},
          {"极性", "inverse", 0, 1, 1, {"亮目标","暗目标"}}}, &kernels::contours},
        {"corners", "特征与轮廓", "Shi-Tomasi 角点",
         "筛选在多个方向上都有明显亮度变化的位置，最小间距控制角点密度。",
         {{"最多角点", "maxCorners", 1, 1500, 140},
          {"质量 (%)", "qualityPercent", 1, 95, 6},
          {"最小间距", "distance", 1, 100, 14}}, &kernels::corners},
        {"orb", "特征与轮廓", "ORB 特征点",
         "检测局部特征。圆圈大小和方向线表示关键点的尺度和主方向。为控制内存，输入上限为 800 万像素。",
         {{"特征点上限", "maxFeatures", 5, 2000, 150}}, &kernels::orb},
        {"sift", "特征与轮廓", "SIFT 特征点",
         "检测局部特征。圆圈大小和方向线表示关键点的尺度和主方向。为控制内存，输入上限为 800 万像素。",
         {{"特征点上限", "maxFeatures", 5, 2000, 150}}, &kernels::sift},
        {"houghLines", "特征与轮廓", "Hough 直线",
         "经 Canny 处理后使用概率霍夫变换查找直线段。投票下限越大，筛选越严格。",
         {{"投票下限", "votes", 5, 250, 70},
          {"最短线段", "minLength", 1, 350, 50},
          {"最大间隔", "maxGap", 0, 80, 12}}, &kernels::houghLines},
        {"houghCircles", "特征与轮廓", "Hough 圆检测",
         "用梯度霍夫变换检测圆，并标出圆心。按两个端点限定半径范围，增大圆心间距可减少重复圆。输入限 400 万像素、单边 1 万像素。",
         {{"半径 A (px)","radiusA",2,250,42},{"半径 B (px)","radiusB",2,250,64},
          {"最小圆心间距","minDistance",8,512,80},{"投票下限","votes",15,160,42}}, &kernels::houghCircles},
        {"rotate", "几何变换", "旋转与缩放",
         "围绕图像中心旋转，按比例缩放内容，保持画布宽高不变。",
         {{"角度 (°)", "degrees", -180, 180, 22},
          {"缩放 (%)", "scalePercent", 10, 300, 86}}, &kernels::rotate},
        {"flip", "几何变换", "图像翻转",
         "沿水平方向、垂直方向或两个方向同时镜像。",
         {{"方向", "direction", 0, 2, 0, {"左右","上下","同时"}}}, &kernels::flip},
        {"resize", "几何变换", "尺寸调整",
         "按输入尺寸的百分比调整分辨率。缩小时可尝试区域插值。",
         {{"比例 (%)", "scalePercent", 10, 250, 70},
          {"插值", "interpolation", 0, 3, 2, {"最近邻","线性","区域","三次"}}}, &kernels::resize},
        {"perspective", "几何变换", "透视变换",
         "调整上边与下边的内缩比例，观察四点映射对几何形状的影响。",
         {{"顶部内缩 (%)", "topInset", 0, 45, 16},
          {"底部内缩 (%)", "bottomInset", 0, 45, 2}}, &kernels::perspective},
    };
    return items;
}
const QVector<QPair<QString,Pipeline>> &recipes() {
    static const QVector<QPair<QString,Pipeline>> choices={
        {"齿轮边缘", {{"gaussian",{2,12}},{"canny",{42,118,1,1}},{"morph_close",{1,1,1}}}},
        {"金色部件分割", {{"hsvRange",{5,32,65,75}},{"morph_open",{2,1,1}},{"morph_close",{3,1,1}}}},
        {"垫圈外形检查", {{"median",{2}},{"contours",{118,1300,2,0}}}},
        {"降噪与锐化", {{"bilateral",{9,52,40}},{"unsharp",{65,18}}}},
        {"垫圈内孔提取", {{"median",{1}},{"otsu",{0}},{"fillHoles",{127,1}},{"areaFilter",{127,500,3500}}}},
        {"垫圈外径定位", {{"gaussian",{2,12}},{"houghCircles",{45,62,75,42}}}}
    };
    return choices;
}

const Op *find(const QString &id) {
    for (const auto &op : all()) if (op.id==id) return &op;
    return nullptr;
}
Step defaults(const QString &id) {
    Step step{id,{}};
    if (const auto *op=find(id)) for (const auto &p : op->params) step.args << p.initial;
    return step;
}
bool valid(const Pipeline &steps) {
    if (steps.isEmpty() || steps.size()>12) return false;
    for (const auto &s : steps) {
        const auto *op=find(s.id);
        if (!op || s.args.size()!=op->params.size()) return false;
        for(int i=0;i<s.args.size();++i)
            if (s.args[i]<op->params[i].min || s.args[i]>op->params[i].max) return false;
    }
    return true;
}
QByteArray preset(const Pipeline &steps) {
    if (!valid(steps)) return {};
    QJsonArray arr;
    bool bypass=false;
    for (const auto &s : steps) {
        QJsonArray args;
        for (int v : s.args) args.append(v);
        QJsonObject obj{{"id",s.id},{"args",args}};
        if (!s.enabled) {obj.insert("enabled",false);bypass=true;}
        arr.append(obj);
    }
    return QJsonDocument(QJsonObject{{"format",bypass?"OpenCVLab/2":"OpenCVLab/1"},{"steps",arr}}).toJson();
}
bool parse(const QByteArray &json,Pipeline *out) {
    if (!out || json.size()>65536) return false;
    const QJsonObject doc=QJsonDocument::fromJson(json).object();
    const auto version=doc.value("format").toString();
    if (version!="OpenCVLab/1" && version!="OpenCVLab/2") return false;
    Pipeline draft;
    for (const auto &item : doc.value("steps").toArray()) {
        auto obj=item.toObject();
        if (!obj.value("args").isArray()) return false;
        Step s{obj.value("id").toString(),{}};
        if (obj.contains("enabled")) {
            if (version!="OpenCVLab/2" || !obj.value("enabled").isBool()) return false;
            s.enabled=obj.value("enabled").toBool();
        }
        for (const auto &value : obj.value("args").toArray()) {
            if (!value.isDouble() || value.toDouble()!=value.toInt()) return false;
            s.args<<value.toInt();
        }
        draft<<s;
    }
    if (!valid(draft)) return false;
    *out=draft;
    return true;
}

QString code(const Pipeline &pipeline) {
    if (!valid(pipeline)) return {};
    Pipeline steps;
    for (const auto &s:pipeline) if (s.enabled) steps<<s;
    if (steps.isEmpty()) steps<<defaults("identity");
    // Pull each function body directly from kernels.h. Only substitute validated
    // integer literals, and never interpret imported strings as instructions.
    const QString src=QString::fromUtf8(kernelText);
    QString out=src.mid(src.indexOf("#include"),src.indexOf("namespace kernels")-src.indexOf("#include"));
    out+="// Input: 8-bit BGR. Output: 8-bit BGR or grayscale.\n"
         "cv::Mat processImage(const cv::Mat &input) {\n"
         "    CV_Assert(!input.empty() && input.type() == CV_8UC3);\n"
         "    cv::Mat src = input, dst;\n";
    for (int i=0; i<steps.size(); ++i) {
        const auto &s=steps[i];
        auto start=src.indexOf("inline cv::Mat "+s.id+"(");
        if (start<0) return {};
        const QString decl="    cv::Mat dst;\n";
        auto left=src.indexOf(decl,start)+decl.size();
        auto end=src.indexOf("    return dst;",left);
        if (end<left) return {};
        auto body=src.mid(left,end-left);
        QStringList assignments;
        const auto &params=find(s.id)->params;
        for (int j=0;j<s.args.size();++j) {
            body.replace(QString("p[%1]").arg(j),params[j].variable);
            assignments<<params[j].variable+" = "+QString::number(s.args[j]);
        }
        out+=QString("    // %1. %2\n").arg(i+1).arg(s.id);
        out+="    {\n";
        if (!assignments.isEmpty()) out+="        int "+assignments.join(", ") + ";\n";
        for (const auto &line : body.split('\n',Qt::SkipEmptyParts)) out+="    "+line+"\n";
        out+="    }\n";
        if (i+1<steps.size()) out+="    src.release();\n    if (dst.channels() == 1) cv::cvtColor(dst, src, cv::COLOR_GRAY2BGR);\n"
                                  "    else src = dst;\n"
                                  "    dst.release();\n";
    }
    out+="    return dst;\n}\n";
    return out;
}

cv::Mat bgr(const QImage &src) {
    if (src.isNull()) return {};
    auto im=src.convertToFormat(QImage::Format_BGR888);
    if (im.isNull()) return {};
    return cv::Mat(im.height(),im.width(),CV_8UC3,im.bits(),size_t(im.bytesPerLine())).clone();
}
QImage toImage(const cv::Mat &m) {
    if (m.empty() || (m.type()!=CV_8UC1 && m.type()!=CV_8UC3)) return {};
    const auto fmt=m.channels()==3?QImage::Format_BGR888:QImage::Format_Grayscale8;
    return QImage(m.data,m.cols,m.rows,int(m.step),fmt).copy();
}
Result run(const QImage &input,const Pipeline &steps) {
    Result res;
    if (input.isNull() || !valid(steps)) { res.error="输入图像或处理流程无效"; return res; }
    if (qint64(input.width())*input.height()>24000000 || qMax(input.width(),input.height())>100000) {
        res.error="全尺寸处理最多支持 2400 万像素，单边最长 10 万像素。请先缩小图像。"; return res;
    }
    try {
        cv::Mat m=bgr(input);
        if (m.empty()) {res.error="图像转换失败"; return res;}
        QElapsedTimer timer;
        timer.start();
        for (const auto &s : steps) {
            if (!s.enabled) continue;
            if (m.channels()==1) cv::cvtColor(m,m,cv::COLOR_GRAY2BGR);
            std::vector<int> p(s.args.cbegin(),s.args.cend());
            m=find(s.id)->evaluate(m,p);
        }
        res.ms=timer.nsecsElapsed()/1.e6;
        res.image=toImage(m);
        if (res.image.isNull()) res.error="未能生成结果，请降低图像分辨率。";
    } catch (const std::length_error &e) {
        if (QString::fromUtf8(e.what()).startsWith("Circle")) {
            res.error="圆检测输入上限为 400 万像素，单边不超过 1 万像素。请先缩小图像。";
            return res;
        }
        res.error=QString::fromUtf8(e.what()).startsWith("Feature") ?
            "特征检测输入上限为 800 万像素，请先缩小图像。" :
            "调整后图像超过 2400 万像素或单边超过 10 万像素，请减小缩放比例。";
    } catch (const cv::Exception &e) {
        res.error="OpenCV 无法处理当前尺寸或参数。"+QString::fromStdString(e.err).left(160);
    } catch (const std::exception &e) {
        res.error="处理失败。"+QString::fromUtf8(e.what()).left(160);
    }
    return res;
}
}
