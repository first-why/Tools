#pragma once
#include <QImage>
#include <QPolygon>
#include <QWidget>

struct Selection {
    QRect rect;
    QPolygon poly;
    QPolygon measure;
    bool empty() const { return rect.isNull() && poly.isEmpty() && measure.isEmpty(); }
};

class Canvas : public QWidget {
    Q_OBJECT
public:
    enum Mode { Pan, Rect, Polygon, Line, Angle };
    explicit Canvas(QWidget *parent = nullptr);
    void setImage(const QImage &im, const QString &tag, bool reset = true);
    void setMode(Mode mode);
    void setSelection(const Selection &s);
    void setProbe(QPoint pt);
    void setView(double scale, QPointF center);
    double zoom() const { return scale_; }
    QPointF center() const { return center_; }
    QPointF screen(QPointF img) const;
    void zoomAt(double factor, QPointF where);
    void fit();
    void original();
    void setGrid(bool show) { grid_ = show; update(); }
    void setCross(bool show) { cross_ = show; update(); }
    void cancel();
signals:
    void probe(QPoint point);
    void selected();
    void selection(Selection item);
    void viewChanged(double scale, QPointF center);
    void dropped(const QStringList &files);
protected:
    void paintEvent(QPaintEvent *) override;
    void resizeEvent(QResizeEvent *) override;
    void mousePressEvent(QMouseEvent *) override;
    void mouseMoveEvent(QMouseEvent *) override;
    void mouseReleaseEvent(QMouseEvent *) override;
    void mouseDoubleClickEvent(QMouseEvent *) override;
    void wheelEvent(QWheelEvent *) override;
    void dragEnterEvent(QDragEnterEvent *) override;
    void dropEvent(QDropEvent *) override;
private:
    QPointF local(QPointF pt) const;
    QPoint pixel(QPointF pt) const;
    QPoint clamp(QPoint pt) const;
    void change(double scale, QPointF center);
    void finish();
    void updateDrag(QPoint pos);
    QImage image_;
    QString tag_;
    double scale_ = 1;
    QPointF center_;
    QPoint probe_{-1,-1}, anchor_, last_;
    Mode mode_ = Pan;
    bool fit_ = true, panning_ = false, dragging_ = false, grid_ = true, cross_ = true;
    Selection sel_;
    QPolygon draft_;
};
