#include "inspection.h"
#include <QElapsedTimer>
#include <QJsonArray>
#include <QJsonDocument>
#include <QJsonObject>
#include <algorithm>
#include <cmath>
#include <opencv2/imgproc.hpp>

namespace inspect {
Settings Settings::washers() {
    Settings s;
    s.grid=true;
    s.minPixels=250;
    s.minArea=6200;
    s.maxArea=7700;
    s.minRoundness=75;
    s.holes=1;
    return s;
}
QString Settings::error() const {
    const auto in=[](int n,int low,int high){return n>=low && n<=high;};
    if (!std::isfinite(roi.x()) || !std::isfinite(roi.y()) || !std::isfinite(roi.width()) ||
        !std::isfinite(roi.height()) || !roi.isValid() || roi.left()<0 || roi.top()<0 ||
        roi.right()>1.000000001 || roi.bottom()>1.000000001) return "检测框必须位于图像内部";
    if (!in(threshold,0,255) || !in(openRadius,0,12) || !in(closeRadius,0,12)) return "无效的分割参数";
    if (!in(minPixels,1,24000000) || !in(minArea,0,24000000) || !in(maxArea,0,24000000) ||
        (maxArea>0 && (minArea>maxArea || minPixels>maxArea))) return "请检查面积上下限及去噪面积";
    if (!in(holes,-1,999) || !in(minHolePixels,1,24000000) || !in(minRoundness,0,100)) return "请检查孔数与圆度限制";
    if (!in(rows,1,60) || !in(cols,1,60) || rows*cols>1600) return "单行或列最多 60 格，总计不超过 1600 格";
    if (!in(minCount,0,4000) || !in(maxCount,0,4000) ||
        (maxCount && maxCount<minCount)) return "数量上限不能小于下限";
    if (!std::isfinite(mmPerPixel) || mmPerPixel<0 || mmPerPixel>10000) return "请检查每像素的毫米数";
    return {};
}
QRect Settings::bounds(QSize size) const {
    const int x1=qRound(roi.left()*size.width()),y1=qRound(roi.top()*size.height());
    const int x2=qRound(roi.right()*size.width()),y2=qRound(roi.bottom()*size.height());
    return QRect(x1,y1,x2-x1,y2-y1).intersected(QRect(QPoint(),size));
}
QString dimensions(const QRect &box) {
    return QString("%1 × %2").arg(box.width()).arg(box.height());
}
QString Item::key() const {
    return row>=0?QString("R%1C%2").arg(row+1).arg(col+1):QString("#%1").arg(id);
}
QString Item::reason() const { return ok()?QString("合格"):reasons.join("、"); }
QString Result::verdict() const { return !error.isEmpty()?"ERROR":ok()?"OK":"NG"; }
QString Result::summary(const Settings &s) const {
    if (!error.isEmpty()) return error;
    if (ok()) return QString("检出 %1 件，均符合当前规则").arg(count);
    QStringList list;
    if (missing) list<<QString("缺件 %1").arg(missing);
    if (extra) list<<QString("多件 %1").arg(extra);
    if (failed()) list<<QString("不合格 %1").arg(failed());
    if (!countOk && !s.grid) list<<"数量超出范围";
    return list.join("   ·   ");
}

QByteArray serialize(const Settings &s) {
    if (!s.error().isEmpty()) return {};
    QJsonObject obj{
        {"schema","OpenCVLab/inspection/1"},
        {"roi",QJsonArray{s.roi.x(),s.roi.y(),s.roi.width(),s.roi.height()}},
        {"autoThreshold",s.autoThreshold},{"threshold",s.threshold},{"dark",s.dark},
        {"excludeBorder",s.excludeBorder},{"openRadius",s.openRadius},{"closeRadius",s.closeRadius},
        {"minPixels",s.minPixels},{"minArea",s.minArea},{"maxArea",s.maxArea},
        {"minRoundness",s.minRoundness},{"holes",s.holes},{"minHolePixels",s.minHolePixels},
        {"grid",s.grid},{"rows",s.rows},{"cols",s.cols},{"minCount",s.minCount},
        {"maxCount",s.maxCount},{"mmPerPixel",s.mmPerPixel}
    };
    return QJsonDocument(obj).toJson();
}
bool parse(const QByteArray &data,Settings *out) {
    if (!out || data.size()>65536) return false;
    auto obj=QJsonDocument::fromJson(data).object();
    if (obj.value("schema").toString()!="OpenCVLab/inspection/1") return false;
    auto r=obj.value("roi").toArray();
    if (r.size()!=4) return false;
    for (const auto &n:r) if (!n.isDouble()) return false;
    Settings s;
    s.roi=QRectF(r[0].toDouble(),r[1].toDouble(),r[2].toDouble(),r[3].toDouble());
    for (auto key:{"grid","dark","autoThreshold","excludeBorder"}) if (!obj.value(key).isBool()) return false;
    s.grid=obj.value("grid").toBool();
    s.dark=obj.value("dark").toBool();
    s.autoThreshold=obj.value("autoThreshold").toBool();
    s.excludeBorder=obj.value("excludeBorder").toBool();
    s.mmPerPixel=obj.value("mmPerPixel").toDouble(-1);
    auto readInt=[&](const char *key){return obj.value(key).toInt(-999);};
    s.threshold=readInt("threshold");
    s.openRadius=readInt("openRadius");s.closeRadius=readInt("closeRadius");
    s.minPixels=readInt("minPixels");s.minArea=readInt("minArea");s.maxArea=readInt("maxArea");
    s.minRoundness=readInt("minRoundness");s.holes=readInt("holes");s.minHolePixels=readInt("minHolePixels");
    s.rows=readInt("rows");s.cols=readInt("cols");s.minCount=readInt("minCount");s.maxCount=readInt("maxCount");
    if (!s.error().isEmpty()) return false;
    *out=s;
    return true;
}

namespace {
struct Region {
    int x0=INT_MAX,y0=INT_MAX,x1=-1,y1=-1;
    qint64 massX=0,massY=0,sum=0;
    int area=0;
    void add(int x,int y,int gray) {
        x0=std::min(x,x0);x1=std::max(x,x1);
        y0=std::min(y,y0);y1=std::max(y,y1);
        massX+=x;massY+=y;sum+=gray;++area;
    }
};

void assignGrid(Result &out,const Settings &s) {
    // One component per cell. Checking every position catches a missing and a
    // duplicate part even when the overall count is exactly right.
    QVector<int> occupied(s.rows*s.cols);
    for (auto &part : out.items) {
        auto c=part.center-QPointF(out.roi.topLeft())+QPointF(.5,.5);
        part.col=qBound(0,int(c.x()*s.cols/out.roi.width()),s.cols-1);
        part.row=qBound(0,int(c.y()*s.rows/out.roi.height()),s.rows-1);
        if (++occupied[part.row*s.cols+part.col]>1) ++out.extra;
    }
    for (auto &part : out.items) if (occupied[part.row*s.cols+part.col]>1) part.reasons<<"同位多件";
    for (int i=0;i<occupied.size();++i) {
        if (occupied[i]) continue;
        Item missing;
        missing.row=i/s.cols;missing.col=i%s.cols;
        const auto corner=[&](int x,int y){
            return out.roi.topLeft()+QPoint(qRound(x*double(out.roi.width())/s.cols),qRound(y*double(out.roi.height())/s.rows));
        };
        missing.box=QRect(corner(missing.col,missing.row),corner(missing.col+1,missing.row+1)-QPoint(1,1));
        missing.center=QRectF(missing.box).center()-QPointF(.5,.5);
        missing.reasons<<"缺件";
        out.items<<missing;
        ++out.missing;
    }
    std::stable_sort(out.items.begin(),out.items.end(),[](const Item &a,const Item &b){
        return a.row==b.row?a.col<b.col:a.row<b.row;
    });
}

void components(const cv::Mat &mask,const cv::Mat &gray,const Settings &s,Result &out) {
    cv::Mat labels;
    int n=cv::connectedComponents(mask,labels,8,CV_32S);
    if (n>100001) {out.error="碎片过多，请调整阈值或增加开运算半径";return;}
    std::vector<Region> regions(size_t(n),Region{});
    for(int y=0;y<labels.rows;++y) {
        auto *line=labels.ptr<int>(y);
        auto *luma=gray.ptr<uchar>(y);
        for(int x=0;x<labels.cols;++x) if (line[x]) regions[size_t(line[x])].add(x,y,luma[x]);
    }
    qint64 work=0;
    for (int i=1;i<n;++i) {
        const auto &r=regions[size_t(i)];
        if (r.area<s.minPixels ||
            (s.excludeBorder && (r.x0==0 || r.y0==0 || r.x1+1==mask.cols || r.y1+1==mask.rows))) {
            ++out.ignored;continue;
        }
        cv::Rect span(r.x0,r.y0,r.x1-r.x0+1,r.y1-r.y0+1);
        work+=qint64(span.width)*span.height;
        if (out.items.size()>=4000 || work>96000000) {
            out.error="候选区域过多，请增大去噪面积或缩小检测框";return;
        }
        Item item;
        item.id=int(out.items.size())+1;
        item.area=r.area;
        item.box=QRect(r.x0,r.y0,span.width,span.height).translated(out.roi.topLeft());
        item.mean=double(r.sum)/r.area;
        item.center=QPointF(double(r.massX)/r.area,double(r.massY)/r.area)+QPointF(out.roi.topLeft());
        // Isolate this label before tracing it. A hole in a washer is not a part.
        cv::Mat object=labels(span)==i;
        std::vector<std::vector<cv::Point>> contours;
        std::vector<cv::Vec4i> parents;
        cv::findContours(object,contours,parents,cv::RETR_CCOMP,cv::CHAIN_APPROX_SIMPLE);
        double outerArea=0;
        for(size_t j=0;j<contours.size();++j) {
            const double area=cv::contourArea(contours[j]);
            if (parents[j][3]<0) {
                item.perimeter+=cv::arcLength(contours[j],true);
                outerArea+=area;
            } else if(area>=s.minHolePixels) ++item.holes;
        }
        if(item.perimeter>0)
            item.roundness=std::min(1.,4.*CV_PI*outerArea/(item.perimeter*item.perimeter));
        if(item.area<s.minArea) item.reasons<<"面积偏小";
        if(s.maxArea && item.area>s.maxArea) item.reasons<<"面积偏大";
        if(item.roundness*100<s.minRoundness) item.reasons<<"圆度偏低";
        if(s.holes>=0 && s.holes!=item.holes) item.reasons<<"孔数不符";
        out.items<<item;
    }
    out.count=int(out.items.size());
    out.countOk=out.count>=s.minCount && (!s.maxCount || out.count<=s.maxCount);
    if (s.grid) {
        assignGrid(out,s);
        out.countOk=out.count==s.rows*s.cols;
    }
    for(const auto &part:out.items) if(part.ok()) ++out.passed;
}
}

Result analyze(const QImage &image,const Settings &s) {
    QElapsedTimer timer;
    timer.start();
    Result out;
    out.error=s.error();
    if (!out.error.isEmpty()) return out;
    if (image.isNull()) {out.error="没有有效输入图像";return out;}
    out.size=image.size();
    if (qint64(image.width())*image.height()>24000000 || std::max(image.width(),image.height())>100000) {
        out.error="请使用不超过 2400 万像素、单边不超过 10 万像素的图像";return out;
    }
    out.roi=s.bounds(image.size());
    if (out.roi.width()<2 || out.roi.height()<2 ||
        (s.grid && (out.roi.width()<s.cols || out.roi.height()<s.rows))) {
        out.error="检测框过小，请扩大检测区域或减少网格数";return out;
    }
    try {
        const QImage clipped=(out.roi==image.rect()?image:image.copy(out.roi)).convertToFormat(QImage::Format_BGR888);
        if (clipped.isNull()) {out.error="内存不足，无法提取检测区";return out;}
        cv::Mat bgr(clipped.height(),clipped.width(),CV_8UC3,const_cast<uchar *>(clipped.constBits()),size_t(clipped.bytesPerLine()));
        cv::Mat gray,mask;
        cv::cvtColor(bgr,gray,cv::COLOR_BGR2GRAY);
        for(int y=0;y<gray.rows;++y) {
            auto *line=gray.ptr<uchar>(y);
            for(int x=0;x<gray.cols;++x) ++out.histogram[line[x]];
        }
        int flags=s.dark?cv::THRESH_BINARY_INV:cv::THRESH_BINARY;
        if(s.autoThreshold) flags|=cv::THRESH_OTSU;
        out.threshold=cvRound(cv::threshold(gray,mask,s.threshold,255,flags));
        const auto morph=[&](int radius,int op) {
            if (!radius) return;
            const int k=2*radius+1;
            auto shape=cv::getStructuringElement(cv::MORPH_ELLIPSE,cv::Size(k,k));
            cv::morphologyEx(mask,mask,op,shape);
        };
        morph(s.openRadius,cv::MORPH_OPEN);morph(s.closeRadius,cv::MORPH_CLOSE);
        out.mask=QImage(mask.data,mask.cols,mask.rows,int(mask.step),QImage::Format_Grayscale8).copy();
        if(out.mask.isNull()) {out.error="内存不足，无法创建掩膜";return out;}
        components(mask,gray,s,out);
    } catch (const cv::Exception &) {
        out.error="检测失败，请检查图像尺寸、参数和可用内存";
    } catch (const std::exception &) {
        out.error="资源不足，请缩小检测区域后重试";
    }
    if(!out.error.isEmpty()) out.items.clear();
    out.ms=timer.nsecsElapsed()/1.e6;
    return out;
}
QImage maskImage(const Result &r) {
    if (r.mask.isNull() || !r.error.isEmpty()) return {};
    if (r.mask.size()==r.size) return r.mask;
    QImage full(r.size,QImage::Format_Grayscale8);
    if (full.isNull()) return {};
    full.fill(0);
    for(int y=0;y<r.mask.height();++y)
        std::copy_n(r.mask.constScanLine(y),r.mask.width(),full.scanLine(y+r.roi.y())+r.roi.x());
    return full;
}
}
