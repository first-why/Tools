#pragma once
#include "analysis.h"
#include <QWidget>

class Loupe : public QWidget {
public:
    Loupe();
    void inspect(const QImage &im, QPoint pt) { image=im; at=pt; update(); }
protected:
    void paintEvent(QPaintEvent *) override;
private:
    QImage image;
    QPoint at;
};

class Chart : public QWidget {
public:
    Chart();
    void histogram(const pi::Stats &s);
    void line(const QVector<int> &seq, int maximum);
protected:
    void paintEvent(QPaintEvent *) override;
    void mouseMoveEvent(QMouseEvent *) override;
    void leaveEvent(QEvent *) override;
private:
    QVector<double> data;
    int domain = 255;
    double top = 255.;
    bool bins = false;
    int cursor = -1;
};
