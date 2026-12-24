#pragma once
#include "protocol.h"
#include <array>
#include <QWidget>

class Plot final : public QWidget {
    Q_OBJECT
public:
    Plot();
    void feed(const QVector<wire::Sample> &points);
    void reset();
    void setCapacity(size_t limit) { capacity=qBound(size_t(1),limit,size_t(20000)); }
    void setLegend(const QString &text) { legend=text; update(); }
    void pause(bool enabled);
    const wire::Samples &samples() const { return ring; }
    int windowSize() const { return visible; }
    void setWindow(int size);
signals:
    void scaleChanged(int size);
protected:
    void paintEvent(QPaintEvent *) override;
    void wheelEvent(QWheelEvent *) override;
    void mousePressEvent(QMouseEvent *) override;
    void mouseMoveEvent(QMouseEvent *) override;
    void leaveEvent(QEvent *) override;
private:
    wire::Samples ring,held;
    size_t capacity=20000;
    QString legend;
    std::array<bool,8> hide{};
    std::array<QRectF,8> keys{};
    bool paused=false;
    int visible=180, hover=-1;
};
