#include "canvas.h"
#include "ui.h"
#include "analysis.h"
#include <QDragEnterEvent>
#include <QMimeData>
#include <QMouseEvent>
#include <QPainterPath>
#include <QWheelEvent>
#include <cmath>

Canvas::Canvas(QWidget *parent) : QWidget(parent) {
    setAcceptDrops(true);
    setMouseTracking(true);
    setMinimumSize(128,150);
    setAttribute(Qt::WA_OpaquePaintEvent);
    setMode(Pan);
}
QPointF Canvas::screen(QPointF img) const {
    return (img-center_)*scale_ + QPointF(width()*.5,height()*.5);
}
QPointF Canvas::local(QPointF pt) const {
    return (pt-QPointF(width()*.5,height()*.5))/scale_ + center_;
}
QPoint Canvas::pixel(QPointF pt) const {
    auto point = local(pt);
    return {int(std::floor(point.x())),int(std::floor(point.y()))};
}
QPoint Canvas::clamp(QPoint pt) const {
    return {qBound(0,pt.x(),image_.width()-1),qBound(0,pt.y(),image_.height()-1)};
}
void Canvas::setImage(const QImage &im, const QString &tag, bool reset) {
    image_ = im;
    tag_ = tag;
    if (reset) {
        cancel();
        sel_ = {};
        fit();
    }
    update();
}
void Canvas::setMode(Mode mode) {
    mode_ = mode;
    cancel();
}
void Canvas::cancel() {
    dragging_ = panning_ = false;
    draft_.clear();
    setCursor(mode_==Pan ? Qt::OpenHandCursor : Qt::CrossCursor);
    update();
}
void Canvas::setSelection(const Selection &s) { sel_ = s; cancel(); }
void Canvas::setProbe(QPoint pt) { probe_ = pt; update(); }
void Canvas::setView(double s, QPointF center) {
    fit_ = false;
    scale_ = qBound(.0001,s,160.);
    center_ = center;
    update();
}
void Canvas::change(double s, QPointF c) {
    if (image_.isNull()) return;
    c.setX(qBound(0.,c.x(),double(image_.width())));
    c.setY(qBound(0.,c.y(),double(image_.height())));
    setView(s,c);
    emit viewChanged(scale_,center_);
}
void Canvas::fit() {
    if (image_.isNull()) return;
    change(std::min((width()-28.)/image_.width(),(height()-28.)/image_.height()),
           QPointF(image_.width()*.5,image_.height()*.5));
    fit_ = true;
}
void Canvas::original() { change(1,center_); }
void Canvas::zoomAt(double factor, QPointF where) {
    const double z = qBound(.0001,scale_*factor,160.);
    auto focus = local(where);
    change(z,focus-(focus-center_)*scale_/z);
}
void Canvas::resizeEvent(QResizeEvent *) { if (fit_) fit(); }
void Canvas::wheelEvent(QWheelEvent *e) {
    const double delta = e->angleDelta().y() ? e->angleDelta().y()/120. : e->pixelDelta().y()/80.;
    zoomAt(std::pow(1.25,delta),e->position());
    e->accept();
}
void Canvas::dragEnterEvent(QDragEnterEvent *e) {
    if (e->mimeData()->hasUrls()) e->acceptProposedAction();
}
void Canvas::dropEvent(QDropEvent *e) {
    QStringList files;
    for (const auto &url : e->mimeData()->urls()) if (url.isLocalFile()) files<<url.toLocalFile();
    if (!files.isEmpty()) { emit dropped(files); e->acceptProposedAction(); }
}
static QRect endpoints(QPoint a,QPoint b) {
    return QRect(QPoint(qMin(a.x(),b.x()),qMin(a.y(),b.y())),
                 QPoint(qMax(a.x(),b.x()),qMax(a.y(),b.y())));
}
void Canvas::mousePressEvent(QMouseEvent *e) {
    if (image_.isNull()) return;
    emit selected();
    last_ = e->pos();
    if (image_.rect().contains(pixel(last_))) emit probe(pixel(last_));
    if (e->button() == Qt::RightButton && !draft_.isEmpty()) {
        if (mode_ == Polygon && draft_.size()>=3) finish(); else cancel();
        return;
    }
    if (mode_ == Pan || e->button()!=Qt::LeftButton || (e->modifiers() & Qt::ControlModifier)) {
        panning_ = true;
        setCursor(Qt::ClosedHandCursor);
        return;
    }
    QPoint pt=pixel(e->pos());
    if (!image_.rect().contains(pt)) return;
    if (mode_==Polygon || mode_==Angle) {
        if (draft_.isEmpty() || draft_.last()!=pt) draft_ << pt;
        if (mode_==Angle && draft_.size()==3) finish();
    } else {
        anchor_ = pt;
        dragging_ = true;
        updateDrag(e->pos());
    }
    update();
}
void Canvas::finish() {
    Selection s;
    if (mode_==Polygon) s.poly=draft_;
    else s.measure=draft_;
    draft_.clear();
    emit selection(s);
}
void Canvas::mouseDoubleClickEvent(QMouseEvent *e) {
    if (mode_==Polygon && draft_.size()>=3) finish();
    else if (mode_==Pan && e->button()==Qt::LeftButton) { cancel(); fit(); }
}
void Canvas::updateDrag(QPoint pos) {
    QPoint pt=clamp(pixel(pos));
    draft_.clear();
    draft_ << anchor_ << pt;
}
void Canvas::mouseMoveEvent(QMouseEvent *e) {
    if (image_.isNull()) return;
    QPoint pos=e->pos();
    if (panning_) change(scale_,center_-QPointF(pos-last_)/scale_);
    last_=pos;
    if (dragging_) updateDrag(pos);
    QPoint pt = pixel(pos);
    if (image_.rect().contains(pt)) emit probe(pt);
    update();
}
void Canvas::mouseReleaseEvent(QMouseEvent *e) {
    panning_=false;
    setCursor(mode_==Pan ? Qt::OpenHandCursor : Qt::CrossCursor);
    if (dragging_) {
        updateDrag(e->pos());
        dragging_=false;
        if (mode_==Rect) {
            Selection s;
            s.rect=endpoints(draft_.first(),draft_.last());
            draft_.clear();
            emit selection(s);
        } else finish();
    }
}
void Canvas::paintEvent(QPaintEvent *) {
    QPainter p(this);
    p.fillRect(rect(),ui::canvas());
    if (image_.isNull()) return;
    const QRectF target(screen({0,0}),QSizeF(image_.size())*scale_);
    const QRectF visible=target.intersected(rect());
    p.setPen(ui::line());
    for (int x=10;x<width();x+=20) for(int y=10;y<height();y+=20)
        if (!target.contains(x,y)) p.drawPoint(x,y);
    p.setRenderHint(QPainter::SmoothPixmapTransform,scale_<1);
    // Only paint the visible source. No allocation proportional to the zoom factor.
    QRect src=QRectF(local({0,0}),local({double(width()),double(height())})).toAlignedRect().intersected(image_.rect());
    if (!src.isEmpty()) {
        QRectF dst(screen(src.topLeft()),QSizeF(src.size())*scale_);
        p.drawImage(dst,image_,src);
        if (grid_ && scale_>=9.) {
            p.setPen(QColor(208,231,244,94));
            for (int x=src.x();x<=src.right()+1;++x)
                p.drawLine(QLineF(screen({double(x),double(src.y())}),screen({double(x),double(src.bottom()+1)})));
            for (int y=src.y();y<=src.bottom()+1;++y)
                p.drawLine(QLineF(screen({double(src.x()),double(y)}),screen({double(src.right()+1),double(y)})));
            if (scale_>=48.) {
                p.setFont(ui::mono(12));
                for (int y=src.y(); y<=src.bottom(); ++y) for (int x=src.x();x<=src.right();++x) {
                    auto sample = pi::pixel(image_,{x,y});
                    p.setPen(sample.color.lightness()>130?Qt::black:Qt::white);
                    p.drawText(QRectF(screen(QPoint(x,y)),QSizeF(scale_,scale_)), Qt::AlignCenter,QString::number(sample.gray));
                }
            }
        }
    }
    p.setRenderHint(QPainter::Antialiasing);
    QColor ink("#b5dbff");
    auto mid = [&](QPoint pt){return screen(QPointF(pt)+QPointF(.5,.5));};
    if (cross_ && image_.rect().contains(probe_)) {
        const auto pt=mid(probe_);
        p.save();
        p.setClipRect(visible);
        p.setPen(QPen(QColor(200,226,255,200),1,Qt::DashLine));
        p.drawLine(QLineF(0,pt.y(),width(),pt.y()));
        p.drawLine(QLineF(pt.x(),0,pt.x(),height()));
        p.setPen(QPen(ink,1.5)); p.drawEllipse(pt,5,5);
        p.restore();
    }
    QRect box=sel_.rect;
    QPolygon poly=sel_.poly, measure=sel_.measure;
    if (!draft_.isEmpty()) {
        box={}; poly.clear(); measure.clear();
        if (mode_==Rect) box=endpoints(draft_.first(),draft_.last());
        else if (mode_==Polygon) { poly=draft_; poly<<clamp(pixel(last_)); }
        else { measure=draft_; if (mode_==Angle) measure<<clamp(pixel(last_)); }
    }
    p.setPen(QPen(ink,1.6));
    p.setBrush(QColor(154,190,230,32));
    if (!box.isEmpty()) {
        QRectF r(screen(box.topLeft()),QSizeF(box.size())*scale_);
        p.drawRect(r);
        p.setBrush(ink);
        for (QPointF pt : {r.topLeft(),r.topRight(),r.bottomLeft(),r.bottomRight()}) p.drawRect(QRectF(pt-QPointF(2,2),QSizeF(4,4)));
    } else if (!poly.isEmpty()) {
        QPolygonF screenPoly;
        for (QPoint pt : poly) screenPoly<<screen(pt);
        p.drawPolygon(screenPoly); p.setBrush(ink);
        for (QPointF pt : screenPoly) p.drawEllipse(pt,3,3);
    } else if (!measure.isEmpty()) {
        QPolygonF line;
        for (QPoint pt : measure) line<<mid(pt);
        p.setPen(QPen(QColor("#ffcf7a"),2)); p.setBrush(QColor("#ffcf7a"));
        p.drawPolyline(line);
        for (QPointF pt : line) p.drawEllipse(pt,3.5,3.5);
    }
    p.setPen(Qt::NoPen);
    p.setBrush(QColor(12,21,30,215));
    p.setFont(ui::mono(12,true));
    QString caption=p.fontMetrics().elidedText(tag_,Qt::ElideMiddle,qMax(15,width()-70));
    QRectF badge(13,13,p.fontMetrics().horizontalAdvance(caption)+20,25);
    p.drawRoundedRect(badge,5,5);
    p.setPen(QColor("#f7f8fa"));
    p.drawText(badge,Qt::AlignCenter,caption);
}
