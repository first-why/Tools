#pragma once
#include "canvas.h"
#include "comparison.h"
#include <QPainter>

namespace pi {
void annotate(QPainter &p,const QRectF &frame,const Comparison &result,const Recipe &recipe,
              int active,int zone,bool showZones,bool full);
QImage marked(const Comparison &result,const Recipe &recipe);
class DiffView : public Canvas {
    Q_OBJECT
public:
    DiffView();
    void setPair(const QImage &first,const QImage &second);
    void showResult(const Comparison &out,const Recipe &r);
    void clearResult();
    void layer(int mode);
    void showAreas(bool on);
    void select(int spot,int area,bool magnify);
    void tool(Mode mode);
signals:
    void spotChosen(int index);
protected:
    void paintEvent(QPaintEvent *) override;
    void mousePressEvent(QMouseEvent *) override;
    void mouseMoveEvent(QMouseEvent *) override;
    void mouseReleaseEvent(QMouseEvent *) override;
private:
    void updateLayer();
    QImage a,b,aligned;
    Comparison result;
    Recipe recipe;
    int display=0,active=-1,zone=-1;
    bool zones=true,sliding=false;
    Mode currentTool=Pan;
    double split=.5;
    QPoint down;
};
}
