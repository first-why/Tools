#include "inspectionview.h"
#include "ui.h"
#include <QDragEnterEvent>
#include <QMimeData>
#include <QMouseEvent>
#include <QPainterPath>
#include <QUrl>
#include <QWheelEvent>
#include <algorithm>
#include <cmath>

namespace inspect {
namespace {
QRectF mapBox(const QRectF &box,const QRectF &frame,QSize source) {
    const auto sx=frame.width()/source.width(),sy=frame.height()/source.height();
    return {frame.x()+box.x()*sx,frame.y()+box.y()*sy,box.width()*sx,box.height()*sy};
}
QPointF position(QMouseEvent *e) {
#if QT_VERSION >= QT_VERSION_CHECK(6,0,0)
    return e->position();
#else
    return e->localPos();
#endif
}
void shade(QPainter &p,const QRectF &frame,const QRectF &cut) {
    QPainterPath outside;
    outside.addRect(frame);
    outside.addRect(cut);
    p.fillPath(outside,QColor(13,19,30,143));
    p.setBrush(Qt::NoBrush);
    p.setPen(QPen(QColor("#88bfff"),1.5));
    p.drawRect(cut);
}
}

void annotate(QPainter &p,const QRectF &frame,const Result &r,const Settings &cfg,
              int active,bool showPassed,bool showGrid,bool fullSize) {
    if (!r.error.isEmpty() || r.size.isEmpty()) return;
    p.save();
    p.setClipRect(frame,Qt::IntersectClip);
    p.setRenderHint(QPainter::Antialiasing);
    auto roi=mapBox(r.roi,frame,r.size);
    if (r.roi.size()!=r.size) shade(p,frame,roi);
    const double unit=fullSize?qBound(1.,std::min(frame.width(),frame.height())/830.,5.):1.;
    if (cfg.grid && showGrid) {
        QPen grid(QColor(185,201,220,104),unit,Qt::DashLine);
        grid.setDashPattern({4.,5.});
        p.setPen(grid);
        for(int i=1;i<cfg.cols;++i) {
            const double x=roi.left()+roi.width()*i/cfg.cols;
            p.drawLine(QPointF(x,roi.top()),QPointF(x,roi.bottom()));
        }
        for(int i=1;i<cfg.rows;++i) {
            const double y=roi.top()+roi.height()*i/cfg.rows;
            p.drawLine(QPointF(roi.left(),y),QPointF(roi.right(),y));
        }
    }

    QFont font=p.font();
    font.setPixelSize(qRound(unit*12));font.setBold(true);
    p.setFont(font);
    const QColor danger("#ff816e"),warning("#ffbd69"),passed("#58d6bc");
    for (int i=0;i<r.items.size();++i) {
        const auto &item=r.items.at(i);
        if (item.ok() && !showPassed && i!=active) continue;
        auto box=mapBox(item.box,frame,r.size);
        if (!fullSize && !box.adjusted(-12,-30,12,30).intersects(p.viewport())) continue;
        if (item.missing()) {
            double m=std::min(box.width(),box.height())*.13;
            box.adjust(m,m,-m,-m);
        } else box.adjust(-3*unit,-3*unit,3*unit,3*unit);
        const auto color=item.ok()?passed:item.missing()?danger:warning;
        p.setPen(QPen(color,(item.ok()?1.25:2.)*unit,item.missing()?Qt::DashLine:Qt::SolidLine));
        QColor fill=color;fill.setAlpha(item.ok()?0:25);
        p.setBrush(fill);
        p.drawRoundedRect(box,4*unit,4*unit);
        if (item.missing() && box.width()>26*unit && box.height()>26*unit) {
            p.setPen(QPen(color,2.6*unit,Qt::SolidLine,Qt::RoundCap));
            for(int sign:{-1,1}) {
                QPointF delta(6*unit,sign*6*unit);
                p.drawLine(box.center()-delta,box.center()+delta);
            }
        }
        if (i==active) {
            p.setPen(QPen(Qt::white,2*unit,Qt::SolidLine,Qt::SquareCap));
            const auto corners=box.adjusted(-3*unit,-3*unit,3*unit,3*unit);
            for(int dx:{-1,1}) for(int dy:{-1,1}) {
                QPointF pt(dx>0?corners.left():corners.right(),dy>0?corners.top():corners.bottom());
                p.drawLine(pt,pt+QPointF(dx*9*unit,0));p.drawLine(pt,pt+QPointF(0,dy*9*unit));
            }
        }
        if (box.height()<26*unit || box.width()<29*unit) continue;
        QString caption=item.key();
        if (!item.ok()) {
            QString suffix=item.missing()?"缺件":item.reasons.size()==1?item.reasons.first():"异常";
            QString full=caption+"  "+suffix;
            if (p.fontMetrics().horizontalAdvance(full)+10*unit<=box.width()+18*unit) caption=full;
        }
        const double w=p.fontMetrics().horizontalAdvance(caption)+10*unit,h=20*unit;
        if (w>box.width()+18*unit || frame.width()<w || frame.height()<h) continue;
        double x=qBound(frame.left(),box.center().x()-w/2,frame.right()-w);
        double y=qBound(frame.top(),box.bottom()-h*.5,frame.bottom()-h);
        QRectF tag(x,y,w,h);
        p.setPen(Qt::NoPen);p.setBrush(color);p.drawRoundedRect(tag,3*unit,3*unit);
        p.setPen(QColor("#1b252d"));p.drawText(tag,Qt::AlignCenter,caption);
    }
    p.restore();
}
QImage annotated(const QImage &image,const Result &r,const Settings &cfg) {
    if (image.isNull() || r.size!=image.size() || !r.error.isEmpty()) return {};
    QImage result=image.convertToFormat(QImage::Format_RGB32);
    if (result.isNull()) return {};
    QPainter p(&result);
    if (!p.isActive()) return {};
    annotate(p,result.rect(),r,cfg,-1,!cfg.grid,cfg.grid,true);
    return result;
}

Viewer::Viewer() {
    setMouseTracking(true);setAcceptDrops(true);
    setSizePolicy(QSizePolicy::Expanding,QSizePolicy::Expanding);
    setCursor(Qt::OpenHandCursor);
    setMinimumSize(205,180);
    setAccessibleName("检测图像，滚轮缩放，拖动平移，双击适应窗口");
}
void Viewer::setSource(const QImage &im) {
    source=im;if(source.devicePixelRatio()!=1.) source.setDevicePixelRatio(1.);
    invalidate();fit();
}
void Viewer::setResult(const Result &out,const Settings &settings) {
    result=out;cfg=settings;
    ready=result.error.isEmpty() && result.size==source.size() && !result.mask.isNull();
    selected=-1;update();
}
void Viewer::invalidate() {ready=false;result={};selected=-1;update();}
void Viewer::select(int index) {selected=index;update();}
void Viewer::focus(int index) {
    if (!ready || index<0 || index>=result.items.size()) return;
    auto b=result.items[index].box;
    double scale=.55*std::min(double(width())/b.width(),double(height())/b.height());
    magnify=qBound(1.,scale*magnify/zoom(),128.);
    offset=(QPointF(source.width(),source.height())*.5-QRectF(b).center())*zoom();
    clamp();select(index);emit zoomed(zoom());
}
void Viewer::setLayer(int mode) {layer=mode;update();}
void Viewer::setRuler(bool on) {
    ruler=on;drawing=panning=false;
    setCursor((ruler || boxTool)?Qt::CrossCursor:Qt::OpenHandCursor);update();
}
void Viewer::setDrawRoi(bool on) {
    boxTool=on;drawing=panning=false;setCursor((ruler || boxTool)?Qt::CrossCursor:Qt::OpenHandCursor);update();
}
void Viewer::setExtras(bool ok,bool grid) {showOk=ok;showCells=grid;update();}
void Viewer::fit() {magnify=1;offset={};emit zoomed(zoom());update();}
double Viewer::zoom() const {
    if (source.isNull()) return 1;
    return magnify*std::min((width()-24.)/source.width(),(height()-24.)/source.height());
}
QRectF Viewer::frame() const {
    QSizeF s=QSizeF(source.size())*zoom();
    return {QPointF((width()-s.width())*.5,(height()-s.height())*.5)+offset,s};
}
QPointF Viewer::toImage(QPointF pos) const { return (pos-frame().topLeft())/zoom(); }
QPointF Viewer::bounded(QPointF pos) const {
    auto im=toImage(pos);
    return {qBound(0.,im.x(),double(source.width())),qBound(0.,im.y(),double(source.height()))};
}
void Viewer::zoomBy(double k,QPointF at) {
    if (source.isNull() || drawing) return;
    const auto point=bounded(at);
    magnify=qBound(1.,magnify*k,128.);
    offset+=at-(frame().topLeft()+point*zoom());
    clamp();emit zoomed(zoom());update();
}
void Viewer::clamp() {
    auto f=frame();
    double dx=std::max(0.,(f.width()-width()+24.)*.5);
    double dy=std::max(0.,(f.height()-height()+24.)*.5);
    offset={qBound(-dx,offset.x(),dx),qBound(-dy,offset.y(),dy)};
}
void Viewer::resizeEvent(QResizeEvent *) {clamp();emit zoomed(zoom());}
void Viewer::paintEvent(QPaintEvent *) {
    QPainter p(this);
    p.fillRect(rect(),ui::canvas());
    if (source.isNull()) return;
    auto f=frame();
    p.setRenderHint(QPainter::SmoothPixmapTransform,zoom()<1 && layer!=1);
    if (layer==1 && ready) {
        p.fillRect(f,Qt::black);
        p.drawImage(mapBox(result.roi,f,result.size),result.mask);
    } else p.drawImage(f,source);
    if(drawing && ruler) {
        const auto a=f.topLeft()+anchor*zoom(),b=f.topLeft()+tip*zoom();
        p.setRenderHint(QPainter::Antialiasing);
        p.setPen(QPen(QColor("#172636"),4,Qt::SolidLine,Qt::RoundCap));
        p.drawLine(a,b);
        p.setPen(QPen(QColor("#85ffdc"),2,Qt::SolidLine,Qt::RoundCap));
        p.drawLine(a,b);
        for(auto point:{a,b}) {
            p.drawLine(point-QPointF(6,0),point+QPointF(6,0));
            p.drawLine(point-QPointF(0,6),point+QPointF(0,6));
        }
        const auto label=QString("%1 px").arg(QLineF(anchor,tip).length(),0,'f',2);
        const double w=p.fontMetrics().horizontalAdvance(label)+18.;
        QRectF badge(qBound(3.,b.x()+12,width()-w-3),qBound(3.,b.y()-35,height()-31.),w,28.);
        p.setBrush(QColor("#172636"));p.setPen(Qt::NoPen);p.drawRoundedRect(badge,5,5);
        p.setPen(Qt::white);p.drawText(badge,Qt::AlignCenter,label);
    } else if (drawing) {
        auto roi=QRectF(anchor,tip).normalized();
        shade(p,f,mapBox(roi,f,source.size()));
    } else if (ready && layer==0) {
        annotate(p,f,result,cfg,selected,showOk,showCells);
    }
}
void Viewer::mousePressEvent(QMouseEvent *e) {
    if (source.isNull()) return;
    down=last=position(e);
    if(e->button()==Qt::LeftButton && (boxTool || ruler)) {
        drawing=true;anchor=tip=bounded(down);update();
    } else if (!drawing && (e->button()==Qt::LeftButton || e->button()==Qt::MiddleButton ||
                            e->button()==Qt::RightButton)) {
        panning=true;setCursor(Qt::ClosedHandCursor);
    }
}
void Viewer::mouseMoveEvent(QMouseEvent *e) {
    const auto pos=position(e);
    if (drawing) {tip=bounded(pos);update();}
    if (panning) {offset+=pos-last;clamp();last=pos;update();}
    auto at=toImage(pos);
    int x=int(std::floor(at.x())),y=int(std::floor(at.y()));
    if (!source.rect().contains(x,y)) {emit pixel({});return;}
    QColor c=source.pixelColor(x,y);
    emit pixel(QString("X %1   Y %2     RGB %3, %4, %5").arg(x).arg(y).arg(c.red()).arg(c.green()).arg(c.blue()));
}
void Viewer::mouseReleaseEvent(QMouseEvent *e) {
    const auto pos=position(e);
    if (drawing && e->button()==Qt::LeftButton) {
        drawing=false;tip=bounded(pos);
        auto box=QRectF(anchor,tip).normalized();
        if (ruler) {
            const double length=QLineF(anchor,tip).length();
            if(length>=1) emit measured(length);
        } else if (box.width()>=2 && box.height()>=2)
            emit roiDrawn({box.x()/source.width(),box.y()/source.height(),box.width()/source.width(),box.height()/source.height()});
        update();
    } else if (panning) {
        panning=false;setCursor((boxTool || ruler)?Qt::CrossCursor:Qt::OpenHandCursor);
        if ((pos-down).manhattanLength()>4 || !ready || layer==2 || e->button()!=Qt::LeftButton) return;
        auto ref=toImage(pos);
        int best=-1;
        double dist=1.e12;
        for(int i=0;i<result.items.size();++i) {
            auto &item=result.items.at(i);
            if (!QRectF(item.box).contains(ref)) continue;
            double d=(item.center-ref).manhattanLength();
            if (d<dist) {best=i;dist=d;}
        }
        emit picked(best);
    }
}
void Viewer::mouseDoubleClickEvent(QMouseEvent *e) {if(!boxTool && !ruler && e->button()==Qt::LeftButton) fit();}
void Viewer::wheelEvent(QWheelEvent *e) {
    zoomBy(std::pow(1.18,e->angleDelta().y()/120.),e->position());
    e->accept();
}
void Viewer::dragEnterEvent(QDragEnterEvent *e) {
    if (e->mimeData()->hasUrls() && e->mimeData()->urls().value(0).isLocalFile()) e->acceptProposedAction();
}
void Viewer::dropEvent(QDropEvent *e) {
    const auto path=e->mimeData()->urls().value(0).toLocalFile();
    if (!path.isEmpty()) {e->acceptProposedAction();emit dropped(path);}
}

Distribution::Distribution() {
    setMouseTracking(true);setCursor(Qt::PointingHandCursor);setFixedHeight(100);
    setAccessibleName("逐件测量分布，单击选择对应位置");
}
void Distribution::setData(const Result &out,const Settings &cfg) {
    data=out;limits=cfg;active=-1;update();
}
void Distribution::setMetric(int index) {metric=index;update();}
void Distribution::select(int index) {active=index;update();}
QRectF Distribution::plot() const {return QRectF(rect()).adjusted(44,10,-8,-19);}
double Distribution::value(const Item &p) const {
    if(metric==1) return p.area;
    if(metric==2) return p.holes;
    if(metric==3) return p.mean;
    return 100*p.roundness;
}
QString Distribution::formatted(double n) const {
    if(n>=1000000) return QString::number(n/1.e6,'f',1)+"M";
    if(n>=10000) return QString::number(n/1000,'f',1)+"k";
    return QString::number(n,'f',0)+(metric==0?"%":"");
}
int Distribution::itemAt(QPointF pos) const {
    const auto r=plot();
    if (data.items.isEmpty() || !r.adjusted(-2,-4,2,9).contains(pos)) return -1;
    return qBound(0,int((pos.x()-r.left())/r.width()*data.items.size()),int(data.items.size())-1);
}
void Distribution::mouseMoveEvent(QMouseEvent *e) {
    const auto i=itemAt(position(e));
    if (i<0) {QToolTip::hideText();return;}
    const auto &part=data.items.at(i);
    QString units=metric==0?" %":metric==1?" px²":"";
    auto val=part.missing()?QString{}:QString::number(value(part),'f',metric==0 || metric==3?1:0)+units+"   ";
    QToolTip::showText(mapToGlobal(e->pos()),part.key()+"   "+val+part.reason(),this);
}
void Distribution::mousePressEvent(QMouseEvent *e) {
    const int i=itemAt(position(e));
    if(i>=0 && e->button()==Qt::LeftButton) emit picked(i);
}
void Distribution::paintEvent(QPaintEvent *) {
    QPainter p(this);p.setRenderHint(QPainter::Antialiasing);
    auto area=plot();
    if(data.items.isEmpty() || area.isEmpty()) return;
    double low=0,high=metric==0?100:metric==3?255:1;
    int min=-1,max=-1;
    if(metric==0 && limits.minRoundness>0) min=limits.minRoundness;
    if(metric==1) {
        if (limits.minArea>0) min=limits.minArea;
        if (limits.maxArea>0) max=limits.maxArea;
    }
    if(metric==2) min=max=limits.holes;
    if(metric==1 || metric==2) {
        double smallest=1.e12;
        for(const auto &part:data.items) if(!part.missing()) {
            high=std::max(high,value(part));smallest=std::min(smallest,value(part));
        }
        for(int n:{min,max}) if(n>=0) {
            smallest=std::min(smallest,double(n));high=std::max(high,double(n));
        }
        double gap=std::max(1.,(high-std::min(high,smallest))*.13);
        low=metric==2 || smallest>high?0.:std::max(0.,std::floor(smallest-gap));
        high=std::ceil(high+gap);
    }
    const auto y=[&](double val){return area.bottom()-(val-low)*area.height()/(high-low);};
    const auto x=[&](int i){return area.left()+(i+.5)*area.width()/data.items.size();};
    p.setFont(ui::mono(11));
    for(double value:{low,high}) {
        p.setPen(ui::line());
        p.drawLine(QPointF(area.left(),y(value)),QPointF(area.right(),y(value)));
        p.setPen(ui::muted());
        p.drawText(QRectF(0,y(value)-8,area.left()-5,16),Qt::AlignRight|Qt::AlignVCenter,formatted(value));
    }
    for(int n:{min,max}) if(n>=0) {
        p.setPen(QPen(ui::muted(),1,Qt::DashLine));
        p.drawLine(QPointF(area.left(),y(n)),QPointF(area.right(),y(n)));
    }
    for(int pass=0;pass<2;++pass) for(int i=0;i<data.items.size();++i) {
        const auto &part=data.items.at(i);
        if((part.ok() && i!=active)!=(pass==0)) continue;
        QPointF pos(x(i),part.missing()?area.bottom():y(value(part)));
        QColor ink=part.ok()?ui::accent():(ui::light()?QColor("#bd4d39"):QColor("#ffab94"));
        if (i==active) {
            p.setPen(QPen(ink,1,Qt::DotLine));
            p.drawLine(QPointF(pos.x(),area.top()),QPointF(pos.x(),area.bottom()));
            p.setBrush(ui::surface());p.setPen(QPen(ink,1.6));p.drawEllipse(pos,5.3,5.3);
        }
        if (part.missing()) {
            p.setPen(QPen(ink,1.6,Qt::SolidLine,Qt::RoundCap));
            p.drawLine(pos-QPointF(2,2),pos+QPointF(2,2));p.drawLine(pos-QPointF(2,-2),pos+QPointF(2,-2));
        } else {
            const double radius=part.ok()?qBound(1.,area.width()/data.items.size()*.34,2.8):2.8;
            p.setPen(Qt::NoPen);p.setBrush(ink);p.drawEllipse(pos,radius,radius);
        }
    }
    p.setPen(ui::muted());
    p.drawText(QRectF(area.left(),area.bottom()+4,80,16),Qt::AlignLeft,data.items.first().key());
    if(data.items.size()>1)
        p.drawText(QRectF(area.right()-80,area.bottom()+4,80,16),Qt::AlignRight,data.items.last().key());
}

Histogram::Histogram() {
    setFixedHeight(64);setCursor(Qt::CrossCursor);
    setToolTip("灰度直方图（对数高度）· 单击或拖动切换到手动阈值");
}
void Histogram::setData(const Result &out) {
    bins=out.histogram;threshold=out.threshold;update();
}
void Histogram::paintEvent(QPaintEvent *) {
    QPainter p(this);
    p.setRenderHint(QPainter::Antialiasing);
    p.setPen(Qt::NoPen);p.setBrush(ui::canvas());p.drawRoundedRect(rect(),5,5);
    double max=std::log1p(*std::max_element(bins.begin(),bins.end()));
    if (max<=0) return;
    double dx=(width()-14.)/256.;
    p.setRenderHint(QPainter::Antialiasing,false);
    QColor bars=ui::accent();bars.setAlpha(150);
    for(int i=0;i<256;++i) {
        double h=(height()-17.)*std::log1p(bins[size_t(i)])/max;
        p.fillRect(QRectF(7+i*dx,height()-10-h,std::max(1.,dx),h),bars);
    }
    QLinearGradient ramp(7,0,width()-7,0);
    ramp.setColorAt(0,Qt::black);ramp.setColorAt(1,Qt::white);
    p.fillRect(7,height()-8,width()-14,4,ramp);
    const int x=qRound(7+dx*(threshold+.5));
    p.setPen(QPen(ui::text(),1.5));
    p.drawLine(x,5,x,height()-4);p.drawLine(x-3,5,x+3,5);
}
void Histogram::change(int x) {
    threshold=qBound(0,int((x-7)*256./std::max(1,width()-14)),255);
    emit thresholdChanged(threshold);update();
}
void Histogram::mousePressEvent(QMouseEvent *e) {if(e->button()==Qt::LeftButton) change(e->pos().x());}
void Histogram::mouseMoveEvent(QMouseEvent *e) {if(e->buttons()&Qt::LeftButton) change(e->pos().x());}
}
