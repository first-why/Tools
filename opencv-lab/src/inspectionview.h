#pragma once
#include "inspection.h"
#include <QWidget>
#include <QPainter>

namespace inspect {
// Draw the same overlay on the canvas and in exported images.
void annotate(QPainter &p,const QRectF &viewport,const Result &r,const Settings &cfg,
              int active,bool showPassed,bool showGrid,bool fullSize=false);
QImage annotated(const QImage &image,const Result &r,const Settings &cfg);

class Viewer : public QWidget {
    Q_OBJECT
public:
    Viewer();
    void setSource(const QImage &im);
    void setResult(const Result &out,const Settings &settings);
    void invalidate();
    void select(int index);
    void focus(int index);
    void setLayer(int mode);
    void setDrawRoi(bool on);
    void setRuler(bool on);
    void setExtras(bool showOk,bool grid);
    void fit();
    void zoomBy(double k,QPointF at);
    double zoom() const;
    QRectF frame() const;
signals:
    void roiDrawn(QRectF box);
    void measured(double length);
    void picked(int index);
    void dropped(QString path);
    void pixel(QString info);
    void zoomed(double value);
protected:
    void paintEvent(QPaintEvent *) override;
    void mousePressEvent(QMouseEvent *) override;
    void mouseMoveEvent(QMouseEvent *) override;
    void mouseReleaseEvent(QMouseEvent *) override;
    void mouseDoubleClickEvent(QMouseEvent *) override;
    void resizeEvent(QResizeEvent *) override;
    void wheelEvent(QWheelEvent *) override;
    void dragEnterEvent(QDragEnterEvent *) override;
    void dropEvent(QDropEvent *) override;
private:
    QPointF toImage(QPointF pos) const;
    QPointF bounded(QPointF pos) const;
    void clamp();
    QImage source;
    Result result;
    Settings cfg;
    int selected=-1,layer=0;
    double magnify=1;
    QPointF offset,anchor,tip,down,last;
    bool drawing=false,boxTool=false,ruler=false,panning=false,showOk=false,showCells=true,ready=false;
};

class Distribution final : public QWidget {
    Q_OBJECT
public:
    Distribution();
    void setData(const Result &output,const Settings &cfg);
    void select(int index);
    void setMetric(int index);
signals:
    void picked(int index);
protected:
    void paintEvent(QPaintEvent *) override;
    void mouseMoveEvent(QMouseEvent *) override;
    void mousePressEvent(QMouseEvent *) override;
private:
    int itemAt(QPointF pos) const;
    QRectF plot() const;
    double value(const Item &part) const;
    QString formatted(double value) const;
    Result data;
    Settings limits;
    int metric=0,active=-1;
};

class Histogram : public QWidget {
    Q_OBJECT
public:
    Histogram();
    void setData(const Result &out);
signals:
    void thresholdChanged(int value);
protected:
    void paintEvent(QPaintEvent *) override;
    void mousePressEvent(QMouseEvent *) override;
    void mouseMoveEvent(QMouseEvent *) override;
private:
    void change(int x);
    int threshold=0;
    std::array<quint32,256> bins{};
};
}
