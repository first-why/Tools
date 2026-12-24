#include "diffview.h"
#include "ui.h"
#include <QMouseEvent>
#include <algorithm>
#include <cmath>

namespace pi {
void annotate(QPainter &p,const QRectF &frame,const Comparison &result,const Recipe &r,
              int active,int zone,bool showZones,bool full) {
    if (r.size.isEmpty() || !result.error.isEmpty()) return;
    p.save();p.setRenderHint(QPainter::Antialiasing);p.setClipRect(frame,Qt::IntersectClip);
    const double k=frame.width()/r.size.width();
    const double unit=full?qBound(1.,std::min(frame.width(),frame.height())/760.,4.):1.;
    auto pos=[&](QPoint pt){return frame.topLeft()+QPointF(pt)*k;};
    auto map=[&](QRect b){return QRectF(pos(b.topLeft()),QSizeF(b.size())*k);};
    QFont font=p.font();font.setBold(true);font.setPixelSize(qRound(12*unit));p.setFont(font);
    auto tag=[&](QString text,QPointF at,QColor ink,QColor fill){
        double w=p.fontMetrics().horizontalAdvance(text)+12*unit,h=21*unit;
        if(frame.width()<w || frame.height()<h) return;
        QRectF box(qBound(frame.left(),at.x(),frame.right()-w),qBound(frame.top(),at.y(),frame.bottom()-h),w,h);
        p.setPen(Qt::NoPen);p.setBrush(fill);p.drawRoundedRect(box,3*unit,3*unit);
        p.setPen(ink);p.drawText(box,Qt::AlignCenter,text);
    };
    if(showZones) for(int i=0;i<r.zones.size();++i) {
        const auto &z=r.zones.at(i);
        auto b=map(z.bounds());
        QColor ink=i==zone?QColor("#ffffff"):QColor("#c9dfef");
        p.setPen(QPen(ink,(i==zone?2.:1.1)*unit,i==zone?Qt::SolidLine:Qt::DashLine));
        p.setBrush(Qt::NoBrush);
        if(z.poly.isEmpty()) p.drawRect(b);
        else {
            QPolygonF points;
            for(auto pt:z.poly) points<<pos(pt);
            p.drawPolygon(points);
        }
        if (b.width()>48*unit || i==zone) tag(p.fontMetrics().elidedText(z.name,Qt::ElideRight,int(126*unit)),
            b.topLeft()+QPointF(0,-22*unit),ink,QColor(25,39,55,224));
    }
    int badges=0;
    for(int pass=0;pass<2;++pass) for(int i=0;i<result.spots.size();++i) {
        if ((i==active)!=(pass==1)) continue;
        auto b=map(result.spots[i].rect).adjusted(-5*unit,-5*unit,5*unit,5*unit);
        if(!full && !b.adjusted(-36,-32,36,32).intersects(p.viewport())) continue;
        const auto ink=QColor("#ff9d68");
        p.setBrush(Qt::NoBrush);p.setPen(QPen(ink,(active==i?2.5:1.7)*unit));
        p.drawRoundedRect(b,4*unit,4*unit);
        if(i==active) {
            p.setPen(QPen(Qt::white,1.6*unit));
            auto outer=b.adjusted(-3*unit,-3*unit,3*unit,3*unit);
            for(int x:{-1,1}) for(int y:{-1,1}) {
                QPointF at(x==1?outer.left():outer.right(),y==1?outer.top():outer.bottom());
                p.drawLine(at,at+QPointF(8*unit*x,0));p.drawLine(at,at+QPointF(0,8*unit*y));
            }
        }
        if((badges++<60 && (std::max(b.width(),b.height())>23*unit || result.spots.size()<=12)) || i==active)
            tag(QString("#%1").arg(i+1,2,10,QChar('0')),b.topLeft()+QPointF(0,-23*unit),QColor("#2c241d"),ink);
    }
    p.restore();
}
QImage marked(const Comparison &out,const Recipe &r) {
    if(out.overlay.isNull() || !out.error.isEmpty()) return {};
    auto result=out.overlay.copy();
    if(result.isNull()) return {};
    QPainter p(&result);
    annotate(p,result.rect(),out,r,-1,-1,true,true);
    return result;
}
DiffView::DiffView() {setCross(false);setGrid(false);setObjectName("diffView");}
void DiffView::setPair(const QImage &first,const QImage &second) {
    a=first;b=second;aligned={};result={};recipe={};
    split=.5;active=zone=-1;sliding=false;setImage(a,"A");
}
void DiffView::showResult(const Comparison &out,const Recipe &r) {
    result=out;recipe=r;
    if(r.shift.isNull()) aligned=b;
    else {
        aligned=QImage(r.size,QImage::Format_RGB32);
        if(!aligned.isNull()) {
            aligned.fill(QColor("#16202a"));
            QPainter p(&aligned);p.drawImage(-r.shift,b);
        }
    }
    updateLayer();
}
void DiffView::clearResult() {
    result={};recipe={};active=zone=-1;sliding=false;setImage(a,"A",false);
}
void DiffView::layer(int mode) {display=mode;updateLayer();}
void DiffView::showAreas(bool on) {zones=on;update();}
void DiffView::tool(Mode mode) {currentTool=mode;sliding=false;setMode(mode);}
void DiffView::updateLayer() {
    if(result.mask.isNull()) {setImage(a,"A",false);return;}
    switch(display) {
    case 1: setImage(a,"A",false);break;
    case 2: setImage(aligned,"B",false);break;
    case 3: setImage(result.delta,"|A − B|",false);break;
    case 4: setImage(result.mask,"MASK",false);break;
    case 5: setImage(a,"A",false);break;
    default: setImage(result.overlay,"A / B",false);
    }
}
void DiffView::select(int spot,int area,bool magnify) {
    active=spot;zone=area;
    QRect box;
    if(active>=0 && active<result.spots.size()) box=result.spots[active].rect;
    if(zone>=0 && zone<recipe.zones.size()) box=recipe.zones[zone].bounds();
    if(magnify && !box.isEmpty()) {
        const double z=.58*std::min(double(width())/box.width(),double(height())/box.height());
        setView(std::min(80.,z),QRectF(box).center());
        emit viewChanged(zoom(),center());
    }
    update();
}
void DiffView::paintEvent(QPaintEvent *event) {
    Canvas::paintEvent(event);
    if(result.mask.isNull() || !result.error.isEmpty()) return;
    QPainter p(this);
    const QRectF frame(screen({0,0}),QSizeF(a.size())*zoom());
    if(display==5) {
        int x=qRound(width()*split);
        p.save();p.setClipRect(QRect(x,0,width()-x,height()));
        p.setRenderHint(QPainter::SmoothPixmapTransform,zoom()<1.);
        // Draw the visible part only, even when zoomed far into a large source.
        auto visible=frame.intersected(rect());
        if(!visible.isEmpty()) p.drawImage(visible,aligned,QRectF((visible.topLeft()-frame.topLeft())/zoom(),visible.size()/zoom()));
        p.restore();p.setRenderHint(QPainter::Antialiasing);
        p.setPen(QPen(Qt::white,2));p.drawLine(x,0,x,height());
        p.setBrush(QColor("#233345"));p.drawEllipse(QPoint(x,height()/2),15,15);
        p.drawText(QRect(x-12,height()/2-12,24,24),Qt::AlignCenter,"‹ ›");
        p.fillRect(width()-46,13,32,25,QColor(12,21,30,215));
        p.drawText(QRect(width()-46,13,32,25),Qt::AlignCenter,"B");
    }
    if (display==0) annotate(p,frame,result,recipe,active,zone,zones,false);
}
void DiffView::mousePressEvent(QMouseEvent *e) {
    down=e->pos();
    if(display==5 && !result.mask.isNull() && currentTool==Pan && e->button()==Qt::LeftButton &&
       std::abs(down.x()-width()*split)<18) {sliding=true;return;}
    Canvas::mousePressEvent(e);
}
void DiffView::mouseMoveEvent(QMouseEvent *e) {
    if(sliding) {split=qBound(.01,e->pos().x()/double(width()),.99);update();return;}
    if (display==5 && currentTool==Pan && !e->buttons()) setCursor(std::abs(e->pos().x()-width()*split)<18?Qt::SplitHCursor:Qt::OpenHandCursor);
    Canvas::mouseMoveEvent(e);
}
void DiffView::mouseReleaseEvent(QMouseEvent *e) {
    if(sliding) {sliding=false;return;}
    Canvas::mouseReleaseEvent(e);
    if(display!=0 || currentTool!=Pan || e->button()!=Qt::LeftButton || (e->pos()-down).manhattanLength()>4) return;
    double best=1e10;
    int chosen=-1;
    for(int i=0;i<result.spots.size();++i) {
        const auto &box=result.spots.at(i).rect;
        QRectF screenBox(screen(box.topLeft()),QSizeF(box.size())*zoom());
        if(!screenBox.adjusted(-6,-6,6,6).contains(down)) continue;
        double dist=(screenBox.center()-down).manhattanLength();
        if(dist<best) {best=dist;chosen=i;}
    }
    if(chosen>=0) emit spotChosen(chosen);
}
}
