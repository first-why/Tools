#include "comparison.h"
#include "coverage.h"
#include <QElapsedTimer>
#include <QJsonArray>
#include <QJsonDocument>
#include <QJsonObject>
#include <algorithm>
#include <cmath>
#include <limits>

namespace pi {
Recipe Recipe::demo() {
    Recipe r;
    r.size={1600,1100};
    r.zones={{"芯片表面",{546,296,508,508},{}},{"右侧引脚",{1056,312,70,476},{}},
             {"左侧电阻",{170,185,195,709},{}}};
    return r;
}
QString Recipe::error() const {
    if (size.isEmpty() || qint64(size.width())*size.height()>24000000 ||
        std::max(size.width(),size.height())>100000) return "差异分析上限为 2400 万像素，单边最长 10 万像素";
    const QRect source(QPoint(),size);
    if (bits!=8 && bits!=16) return "仅支持 8 位或 16 位通道";
    if (threshold<1 || threshold>((1<<bits)-1) || minArea<1 || minArea>24000000 ||
        allowed<0 || allowed>24000000) return "差值阈值、最小面积或容许像素数无效";
    if (shift.x() < -4096 || shift.x()>4096 || shift.y() < -4096 || shift.y()>4096 ||
        !source.intersects(source.translated(-shift))) return "偏移后两幅图没有重叠区域";
    if (zones.size()>64) return "一个方案最多保存 64 个检测区";
    qint64 visits=0,edges=0;
    for (const auto &zone:zones) {
        if (zone.name.trimmed().isEmpty() || zone.name.size()>48 || zone.name.contains('\n') ||
            zone.name.contains('\r') || zone.name.contains('\t')) return "区域名称需为 1 到 48 个字符";
        if(!zone.poly.isEmpty()) {
            if(zone.poly.size()<3 || zone.poly.size()>256) return "多边形需有 3 到 256 个顶点";
            for(auto pt:zone.poly) if(!source.contains(pt)) return "多边形顶点超出图像";
        }
        const auto bounds=zone.bounds();
        if(bounds.isEmpty() || !source.contains(bounds)) return "检测区超出参考图或面积为零";
        visits+=qint64(bounds.width())*bounds.height();
        edges+=qint64(bounds.height())*zone.poly.size();
    }
    if (visits>96000000 || edges>16000000) return "检测区重叠过多或轮廓过于复杂";
    return {};
}
double Metrics::mae() const {return count?double(total)/count:0.;}
double Metrics::rmse() const {return count?std::sqrt(double(square)/count):0.;}
double Metrics::rate() const {return count?changed*100./count:0.;}
QString Metrics::psnr(int bits) const {
    if(!count) return "—";
    if(!square) return "∞";
    return QString::number(20*std::log10(((1<<bits)-1)/rmse()),'f',2);
}
void Metrics::add(int d,int threshold) {
    ++count;
    if(d>=threshold) ++above;
    total+=d;square+=quint64(d)*d;peak=std::max(peak,d);
}
int difference(const QImage &a,QPoint pa,const QImage &b,QPoint pb,bool color) {
    if(!color) return std::abs(intensity(a,pa.x(),pa.y())-intensity(b,pb.x(),pb.y()));
    const auto x=pixel(a,pa),y=pixel(b,pb);
    return std::max({std::abs(x.r-y.r),std::abs(x.g-y.g),std::abs(x.b-y.b)});
}
namespace {
QString checkPair(const QImage &a,const QImage &b) {
    if (a.isNull() || b.isNull()) return "请同时载入参考图 A 和待测图 B";
    if (a.size()!=b.size()) return "两张图的像素尺寸不同，请选择同尺寸图像";
    if (deep(a)!=deep(b)) return "位深不同，请选择相同位深的图像";
    return {};
}
int deltaAt(const QImage &im,int x,int y) {
    return deep(im)?reinterpret_cast<const quint16 *>(im.constScanLine(y))[x]:im.constScanLine(y)[x];
}
// Mask labels: 0 outside/no change, 1 candidate, 2 queued, 255 retained.
// Visit each pixel once even where named regions overlap.
void components(Comparison &out,const Recipe &r,const Cancel &cancel) {
    const int w=r.size.width(),h=r.size.height(),stride=out.mask.bytesPerLine();
    auto *mask=out.mask.bits();
    std::vector<int> queue;
    for (int y=0;y<h;++y) {
        if(cancel && cancel->load()) return;
        for(int x=0;x<w;++x) {
            if(mask[y*stride+x]!=1) continue;
            queue.clear();queue.push_back(y*stride+x);mask[y*stride+x]=2;
            int l=x,t=y,right=x,bottom=y;
            Spot spot;
            for (size_t index=0;index<queue.size();++index) {
                if ((index&8191u)==0 && cancel && cancel->load()) return;
                const auto at=queue[index];
                const int px=at%stride,py=at/stride;
                const int d=deltaAt(out.delta,px,py);
                if(d>spot.peak) {spot.peak=d;spot.peakAt={px,py};}
                spot.sum+=d;
                l=std::min(l,px);right=std::max(right,px);t=std::min(t,py);bottom=std::max(bottom,py);
                for (int dy=std::max(0,py-1);dy<=std::min(h-1,py+1);++dy) {
                    for(int dx=std::max(0,px-1);dx<=std::min(w-1,px+1);++dx) {
                        const int next=dy*stride+dx;
                        if(mask[next]==1) {mask[next]=2;queue.push_back(next);}
                    }
                }
            }
            spot.count=int(queue.size());
            const bool keep=spot.count>=r.minArea;
            for (int k:queue) mask[k]=keep?255:0;
            if(!keep) continue;
            if(out.spots.size()>=5000) {out.error="变化区域超过 5000 处，请提高差值阈值或最小面积";return;}
            spot.rect=QRect(QPoint(l,t),QPoint(right,bottom));
            out.spots<<spot;
            out.all.changed+=spot.count;
        }
    }
    std::stable_sort(out.spots.begin(),out.spots.end(),[](const Spot &a,const Spot &b){return a.count>b.count;});
}
}
Comparison compare(const QImage &a,const QImage &b,const Recipe &r,const Cancel &stop,bool overlay) {
    QElapsedTimer clock;clock.start();
    Comparison out;
    out.error=checkPair(a,b);
    if(!out.error.isEmpty()) return out;
    out.error=r.error();
    if(!out.error.isEmpty()) return out;
    if (r.size!=a.size() || r.bits!=(deep(a)?16:8)) {out.error="图像尺寸或位深与方案不符";return out;}
    out.overlap=a.rect().intersected(b.rect().translated(-r.shift));
    out.mask=QImage(r.size,QImage::Format_Grayscale8);
    out.delta=QImage(r.size,deep(a)?QImage::Format_Grayscale16:QImage::Format_Grayscale8);
    if(out.mask.isNull() || out.delta.isNull()) {out.error="内存不足，请缩小图像";return out;}
    out.mask.fill(0);out.delta.fill(0);
    try {
        auto zones=r.zones;
        if(zones.isEmpty()) zones<<Zone{"全图",a.rect(),{}};
        out.regions.resize(zones.size());
        for(int i=0;i<zones.size();++i) {
            auto &stats=out.regions[i];
            const auto &zone=zones.at(i);
            QRect box=zone.bounds().intersected(out.overlap);
            for(int y=box.top();y<=box.bottom();++y) {
                if(stop && stop->load()) return {};
                auto *mask=out.mask.scanLine(y),*values=out.delta.scanLine(y);
                spans(zone.poly,y,box,[&](int start,int end){
                    for (int x=start;x<=end;++x) {
                        int d;
                        if(mask[x]==0) {
                            d=difference(a,{x,y},b,QPoint(x,y)+r.shift,r.color);
                            // 3 marks a below-threshold, already-measured pixel.
                            mask[x]=d>=r.threshold?1:3;
                            if(r.bits==16) reinterpret_cast<quint16 *>(values)[x]=quint16(d);
                            else values[x]=uchar(d);
                            out.all.add(d,r.threshold);
                        } else d=r.bits==16?reinterpret_cast<const quint16 *>(values)[x]:values[x];
                        stats.add(d,r.threshold);
                    }
                });
            }
            if (!stats.count) {out.error=zone.name+" 没有有效重叠像素";return out;}
        }
        for(int y=0;y<a.height();++y) {
            auto *m=out.mask.scanLine(y);
            std::replace(m,m+a.width(),uchar(3),uchar(0));
        }
        components(out,r,stop);
        if(!out.error.isEmpty() || (stop && stop->load())) return out;
        for(int i=0;i<zones.size();++i) {
            auto &stats=out.regions[i];
            const auto &zone=zones.at(i);
            QRect box=zone.bounds().intersected(out.overlap);
            for(int y=box.top();y<=box.bottom();++y) {
                if(stop && stop->load()) return {};
                const auto *mask=out.mask.constScanLine(y);
                spans(zone.poly,y,box,[&](int left,int right){
                    for(int x=left;x<=right;++x) if(mask[x]) ++stats.changed;
                });
            }
        }
        if(overlay) {
            out.overlay=QImage(r.size,QImage::Format_RGB32);
            if(out.overlay.isNull()) {out.error="无法创建差异图，内存不足";return out;}
            for(int y=0;y<a.height();++y) {
                if(stop && stop->load()) return {};
                auto *dst=reinterpret_cast<QRgb *>(out.overlay.scanLine(y));
                const auto *mask=out.mask.constScanLine(y);
                for(int x=0;x<a.width();++x) {
                    const auto pt=QPoint(x,y)+r.shift;
                    if(!b.rect().contains(pt)) {dst[x]=qRgb(22,30,40);continue;}
                    if(mask[x]) {
                        const bool brighter=intensity(b,pt.x(),pt.y())>=intensity(a,x,y);
                        dst[x]=brighter?qRgb(255,169,82):qRgb(86,219,245);
                    } else dst[x]=b.pixel(pt)|0xff000000;
                }
            }
        }
    } catch(const std::exception &) {out.error="分析失败，请检查可用内存";return out;}
    out.ms=clock.nsecsElapsed()/1.e6;
    return out;
}

// Exhaustive search on a fixed, sparse set of interior points. Use a common
// support for all offsets; otherwise large shifts can win by clipping defects.
Alignment align(const QImage &a,const QImage &b) {
    Alignment out;
    out.error=checkPair(a,b);
    if(!out.error.isEmpty()) return out;
    int radius=std::min({16,(a.width()-1)/4,(a.height()-1)/4});
    if(radius<1) {out.error="图像过小，无法估计平移";return out;}
    struct Point {int x,y,gray;};
    QVector<Point> samples;
    int stepX=std::max(1,(a.width()-2*radius)/58);
    int stepY=std::max(1,(a.height()-2*radius)/45);
    for(int y=radius;y<a.height()-radius;y+=stepY)
        for(int x=radius;x<a.width()-radius;x+=stepX)
            samples<<Point{x,y,intensity(a,x,y)};
    auto score=[&](int dx,int dy) {
        qint64 sum=0;
        for (const auto &p:samples) sum+=std::abs(p.gray-intensity(b,p.x+dx,p.y+dy));
        return double(sum)/samples.size();
    };
    out.before=out.after=score(0,0);
    for (int dy=-radius;dy<=radius;++dy) for(int dx=-radius;dx<=radius;++dx) {
        double current=score(dx,dy);
        if(current<out.after || (current==out.after && std::abs(dx)+std::abs(dy)<out.shift.manhattanLength())) {
            out.after=current;out.shift={dx,dy};
        }
    }
    return out;
}
QByteArray encodeRecipe(const Recipe &r) {
    if(!r.error().isEmpty()) return {};
    QJsonArray zones;
    for (const auto &z:r.zones) {
        QJsonObject obj{{"name",z.name}};
        if(z.poly.isEmpty()) obj["rect"]=QJsonArray{z.rect.x(),z.rect.y(),z.rect.width(),z.rect.height()};
        else {
            QJsonArray arr;
            for (const auto pt:z.poly) arr.append(QJsonArray{pt.x(),pt.y()});
            obj["polygon"]=arr;
        }
        zones.append(obj);
    }
    QJsonObject obj{{"format","PixelInspector/compare/1"},{"width",r.size.width()},{"height",r.size.height()},
        {"bits",r.bits},{"threshold",r.threshold},{"minArea",r.minArea},{"allowed",r.allowed},
        {"color",r.color},{"dx",r.shift.x()},{"dy",r.shift.y()},{"zones",zones}};
    return QJsonDocument(obj).toJson(QJsonDocument::Compact);
}
bool decodeRecipe(const QByteArray &data,Recipe *out) {
    if(!out || data.size()>512*1024) return false;
    auto obj=QJsonDocument::fromJson(data).object();
    if (obj.value("format").toString()!="PixelInspector/compare/1" ||
        !obj.value("color").isBool() || !obj.value("zones").isArray()) return false;
    auto n=[&](const char *key){return obj.value(key).toInt(-1000001);};
    Recipe r;
    r.size={n("width"),n("height")};r.bits=n("bits");r.threshold=n("threshold");
    r.minArea=n("minArea");r.allowed=n("allowed");r.color=obj.value("color").toBool();
    r.shift={n("dx"),n("dy")};
    if(!r.error().isEmpty()) return false;
    for(auto value:obj.value("zones").toArray()) {
        if(r.zones.size()>=64) return false;
        auto z=value.toObject();Zone zone;zone.name=z.value("name").toString();
        if (z.contains("rect")==z.contains("polygon")) return false;
        if(z.contains("rect")) {
            const auto arr=z.value("rect").toArray();
            if(arr.size()!=4) return false;
            for(auto num:arr) if(num.toInt(-1)<0 || num.toInt()>100000) return false;
            zone.rect={arr[0].toInt(),arr[1].toInt(),arr[2].toInt(),arr[3].toInt()};
        } else {
            auto arr=z.value("polygon").toArray();
            if (arr.size()<3 || arr.size()>256) return false;
            for(auto pair:arr) {
                auto p=pair.toArray();
                if(p.size()!=2) return false;
                zone.poly<<QPoint(p[0].toInt(-1),p[1].toInt(-1));
            }
        }
        r.zones<<zone;
    }
    if(!r.error().isEmpty()) return false;
    *out=r;return true;
}
}
