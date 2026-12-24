#include "charts.h"
#include "ui.h"
#include <QMouseEvent>
#include <QPainterPath>
#include <cmath>

Loupe::Loupe() { setFixedSize(102,102); }
void Loupe::paintEvent(QPaintEvent *) {
    QPainter p(this);
    p.fillRect(rect(),ui::canvas());
    if (image.isNull()) return;
    QRect window(at-QPoint(8,8),QSize(17,17));
    QRect roi=window.intersected(image.rect());
    p.drawImage(QRect((roi.topLeft()-window.topLeft())*6,roi.size()*6),image,roi);
    p.setPen(QColor(250,255,255,38));
    for(int i=0; i<102; i+=6) {p.drawLine(i,0,i,102);p.drawLine(0,i,102,i);}
    p.setPen(QPen(QColor("#0c1217"),3));
    p.drawRect(47,47,8,8);
    p.setPen(QPen(QColor("#ffffff"),1));
    p.drawRect(47,47,8,8);
    for (int m : {0,62}) {p.drawLine(m,51,m+40,51);p.drawLine(51,m,51,m+40);}
}

Chart::Chart() {
    setMinimumHeight(102);
    setMouseTracking(true);
    setSizePolicy(QSizePolicy::Expanding,QSizePolicy::Expanding);
}
void Chart::histogram(const pi::Stats &s) {
    bins=true;
    domain=s.maxValue;
    data.clear();
    top=1.;
    for (const auto v : s.bins) { data<<double(v); top=qMax(top,double(v)); }
    update();
}
void Chart::line(const QVector<int> &seq,int maxVal) {
    bins=false;
    data.clear();
    data.reserve(seq.size());
    for (int v : seq) data<<v;
    top=maxVal;
    domain=qMax(0,int(seq.size())-1);
    update();
}
void Chart::mouseMoveEvent(QMouseEvent *e) { cursor=e->pos().x(); update(); }
void Chart::leaveEvent(QEvent *) { cursor=-1; update(); }
void Chart::paintEvent(QPaintEvent *) {
    QPainter p(this);
    p.setFont(ui::mono(11));
    const QRectF box=QRectF(rect()).adjusted(4,8,-5,-21);
    p.setPen(QPen(ui::line(),1,Qt::DashLine));
    for(int i=0;i<=4;++i) {
        double y=box.top()+box.height()*i/4;
        p.drawLine(QLineF(box.left(),y,box.right(),y));
        double x=box.left()+box.width()*i/4;
        p.drawLine(QLineF(x,box.top(),x,box.bottom()));
    }
    p.setPen(ui::muted());
    p.drawText(3,height()-4,"0");
    QString upper=QString::number(domain);
    p.drawText(width()-p.fontMetrics().horizontalAdvance(upper)-4,height()-4,upper);
    auto kind = bins ? QStringLiteral("GRAY") : QStringLiteral("SAMPLE");
    p.drawText(QRectF(0,height()-18,width(),18),Qt::AlignCenter,kind);
    if (data.isEmpty()) return;
    QColor c=bins ? ui::accent() : (ui::light()?QColor("#41678e"):QColor("#adc8e8"));
    p.setRenderHint(QPainter::Antialiasing);
    QPainterPath path;
    const int n=int(data.size());
    auto ordinate=[&](double v){return box.bottom()-v*box.height()/top;};
    const int samples=qMin(int(box.width()*2),n);
    for (int i=0;i<samples;++i) {
        const int from=int(qint64(i)*n/samples);
        const int to=int(qint64(i+1)*n/samples);
        const double x=box.left()+i*box.width()/qMax(1,samples-1);
        const auto ends=std::minmax_element(data.begin()+from,data.begin()+to);
        if (i==0) path.moveTo(x,ordinate(*ends.second));
        else path.lineTo(x,ordinate(*ends.second));
        if (!bins && *ends.first!=*ends.second) path.lineTo(x,ordinate(*ends.first));
    }
    p.setPen(QPen(c,1.4));
    p.drawPath(path);
    path.lineTo(box.bottomRight()); path.lineTo(box.bottomLeft()); path.closeSubpath();
    QLinearGradient grad(box.topLeft(),box.bottomLeft());
    c.setAlpha(117); grad.setColorAt(0,c); c.setAlpha(12); grad.setColorAt(1,c);
    p.fillPath(path,grad);
    if (cursor>=box.left() && cursor<=box.right()) {
        int index=qBound(0,qRound((cursor-box.left())*(n-1)/box.width()),n-1);
        p.setPen(ui::muted()); p.drawLine(cursor,6,cursor,height()-21);
        QString span=QString::number(index);
        if (bins && domain>255) span=QString("%1–%2").arg(index*256).arg(index*256+255);
        QString detail=span+"  /  "+QString::number(qint64(data[index]));
        int len=p.fontMetrics().horizontalAdvance(detail)+12;
        QRect r(qBound(1,cursor-len/2,qMax(1,width()-len)),0,len,19);
        p.fillRect(r,ui::canvas()); p.setPen(ui::text()); p.drawText(r,Qt::AlignCenter,detail);
    }
}
