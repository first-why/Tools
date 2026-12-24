#include "preview.h"
#include "ui.h"
#include <QMouseEvent>
#include <QMimeData>
#include <cmath>

Preview::Preview(QWidget *parent):QWidget(parent) {
    setMinimumSize(200,190);
    setMouseTracking(true);
    setAcceptDrops(true);
    setCursor(Qt::OpenHandCursor);
    setAttribute(Qt::WA_OpaquePaintEvent);
}
void Preview::updateImages(QImage before,QImage after,QString caption,QString result) {
    left=before; right=after; first=caption; second=result;
    update();
}
void Preview::setMode(int i) { mode=i; fit(); }
void Preview::fit() { factor=1; shift={}; split=.5; update(); emit magnified(factor); }
QRectF Preview::panel(int index) const {
    if (mode==0) {
        const double w=(width()-6)*.5;
        return {index*(w+6),0,w,double(height())};
    }
    return rect();
}
QRectF Preview::imageRect(const QImage &im,int index) const {
    auto vp=panel(index);
    if (im.isNull()) return {};
    auto size=QSizeF(im.size()).scaled(vp.size()-QSizeF(12,12),Qt::KeepAspectRatio)*factor;
    QPointF center=vp.center()+QPointF(shift.x()*size.width(),shift.y()*size.height());
    return {center-QPointF(size.width()/2,size.height()/2),size};
}
void Preview::step(double f,QPointF focus) {
    const double next=qBound(1.,factor*f,64.);
    const int pane=(mode==0 && panel(0).contains(focus))?0:1;
    auto r=imageRect(pane?right:left,pane);
    if (r.isEmpty()) return;
    const QPointF offset=focus-panel(pane).center();
    shift+=QPointF(offset.x()/r.width(),offset.y()/r.height())*(factor/next-1);
    const double maxShift=.5-.5/next;
    shift.setX(qBound(-maxShift,shift.x(),maxShift));
    shift.setY(qBound(-maxShift,shift.y(),maxShift));
    factor=next;
    emit magnified(factor);
    update();
}
void Preview::wheelEvent(QWheelEvent *e) {
    step(std::pow(1.25,e->angleDelta().y()/120.),e->position());
    e->accept();
}
void Preview::mouseDoubleClickEvent(QMouseEvent *) { fit(); }
void Preview::mousePressEvent(QMouseEvent *e) {
    last=e->pos();
    wiping=mode==1 && qAbs(split*width()-last.x())<25;
    dragging=!wiping;
    setCursor(wiping?Qt::SplitHCursor:Qt::ClosedHandCursor);
}
void Preview::mouseMoveEvent(QMouseEvent *e) {
    if (wiping) split=qBound(.01,double(e->pos().x())/width(),.99);
    else if (dragging) {
        int idx=(mode==0 && panel(0).contains(last))?0:1;
        auto box=imageRect(idx?right:left,idx);
        if (!box.isEmpty()) {
            auto d=e->pos()-last;
            const double m=.5-.5/factor;
            shift.setX(qBound(-m,shift.x()+d.x()/box.width(),m));
            shift.setY(qBound(-m,shift.y()+d.y()/box.height(),m));
        }
    } else setCursor(mode==1 && qAbs(split*width()-e->pos().x())<25?Qt::SplitHCursor:Qt::OpenHandCursor);
    last=e->pos();
    update();
}
void Preview::mouseReleaseEvent(QMouseEvent *) {
    dragging=wiping=false;
    setCursor(Qt::OpenHandCursor);
}
void Preview::dragEnterEvent(QDragEnterEvent *e) {
    if (e->mimeData()->hasUrls()) e->acceptProposedAction();
}
void Preview::dropEvent(QDropEvent *e) {
    for (auto &url : e->mimeData()->urls()) if (url.isLocalFile()) {
        emit dropped(url.toLocalFile()); e->acceptProposedAction(); return;
    }
}
void Preview::paintEvent(QPaintEvent *) {
    QPainter p(this);
    p.fillRect(rect(),ui::canvas());
    p.setRenderHint(QPainter::Antialiasing);
    for (int i=mode==2?1:0;i<2;++i) {
        const auto area=panel(i);
        auto r=area;
        if (mode==1) {
            if (i) r.setLeft(width()*split); else r.setRight(width()*split);
        }
        p.save(); p.setClipRect(r);
        const auto &image=i?right:left;
        if (image.isNull()) {
            p.fillRect(area,ui::canvas());
            p.setPen(ui::muted());
            p.drawText(area,Qt::AlignCenter,i?"等待处理结果":"拖入一张图像");
        } else {
            auto dst=imageRect(image,i);
            p.setRenderHint(QPainter::SmoothPixmapTransform,dst.width()<image.width());
            p.drawImage(dst,image);
        }
        auto f=font(); f.setPixelSize(13); f.setWeight(QFont::Medium); p.setFont(f);
        QString tag=p.fontMetrics().elidedText(i?second:first,Qt::ElideMiddle,int(area.width())-60);
        const int w=p.fontMetrics().horizontalAdvance(tag)+22;
        QRectF badge((mode==1 && i)?area.right()-w-13:area.left()+13,12,w,28);
        p.setPen(Qt::NoPen);
        p.setBrush(QColor(23,30,40,220)); p.drawRoundedRect(badge,5,5);
        p.setPen(Qt::white); p.drawText(badge,Qt::AlignCenter,tag);
        p.restore();
    }
    if (mode==1) {
        double x=split*width(),y=height()*.5;
        p.setPen(QPen(ui::text(),3)); p.drawLine(QLineF(x,0,x,height()));
        p.setPen(QPen(Qt::white,1.5)); p.drawLine(QLineF(x,0,x,height()));
        p.setBrush(QColor("#253043")); p.drawEllipse(QPointF(x,y),18,18);
        for(int k : {-1,1}) {
            p.drawLine(QLineF(x+k*8,y,x+k*4,y+4)); p.drawLine(QLineF(x+k*8,y,x+k*4,y-4));
        }
    }
}
