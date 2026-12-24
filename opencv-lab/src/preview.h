#pragma once
#include <QImage>
#include <QWidget>

class Preview : public QWidget {
    Q_OBJECT
public:
    explicit Preview(QWidget *parent=nullptr);
    void updateImages(QImage before, QImage after, QString caption, QString result);
    void setMode(int index);
    void fit();
    void step(double factor,QPointF focus);
    double magnification() const { return factor; }
signals:
    void dropped(QString file);
    void magnified(double factor);
protected:
    void paintEvent(QPaintEvent *) override;
    void wheelEvent(QWheelEvent *) override;
    void mouseDoubleClickEvent(QMouseEvent *) override;
    void mousePressEvent(QMouseEvent *) override;
    void mouseMoveEvent(QMouseEvent *) override;
    void mouseReleaseEvent(QMouseEvent *) override;
    void dragEnterEvent(QDragEnterEvent *) override;
    void dropEvent(QDropEvent *) override;
private:
    QRectF panel(int index) const;
    QRectF imageRect(const QImage &im,int index) const;
    QImage left,right;
    QString first,second;
    double factor=1,split=.48;
    int mode=0;
    QPointF shift;
    QPoint last;
    bool dragging=false,wiping=false;
};
