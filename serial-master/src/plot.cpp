#include "plot.h"
#include "ui.h"
#include <QMouseEvent>
#include <QPainterPath>
#include <QWheelEvent>
#include <cmath>
#include <limits>

Plot::Plot() {
    setMinimumSize(240,150);
    setMouseTracking(true);
    setToolTip("滚轮调整显示点数，单击通道名显示或隐藏曲线");
}
void Plot::feed(const QVector<wire::Sample> &points) {
    if (points.isEmpty()) return;
    for(const auto &v:points) {
        ring.push_back(v);
        while(ring.size()>capacity) ring.pop_front();
    }
    if(!paused) update();
}
void Plot::setWindow(int n) {
    visible=qBound(30,n,4000);
    update();
    emit scaleChanged(visible);
}
void Plot::pause(bool on) {
    paused=on;
    held.clear();
    if(on) held=ring;
    update();
}
void Plot::reset() {
    ring.clear();held.clear();hide.fill(false);
    update();
}
void Plot::wheelEvent(QWheelEvent *e) {
    setWindow(qRound(visible*(e->angleDelta().y()>0?.8:1.25)));
    e->accept();
}
void Plot::mouseMoveEvent(QMouseEvent *e) {
    hover=e->pos().x();
    bool link=false;
    for (auto box : keys) if(box.contains(e->pos())) link=true;
    setCursor(link?Qt::PointingHandCursor:Qt::CrossCursor);
    update();
}
void Plot::mousePressEvent(QMouseEvent *e) {
    for(int i=0;i<8;++i) if (keys[i].contains(e->pos())) hide[i]=!hide[i];
    update();
}
void Plot::leaveEvent(QEvent *) {hover=-1;update();}
void Plot::paintEvent(QPaintEvent *) {
    QPainter p(this);
    p.setRenderHint(QPainter::Antialiasing);
    const auto &points=paused?held:ring;
    int n=qMin(visible,int(points.size()));
    int begin=int(points.size())-n;
    static const char *day[]={"#32639b","#af6a2c","#258477","#995978","#775cba","#3988ae","#637143","#a35449"};
    static const char *night[]={"#8fb9ed","#dfac78","#65bfb1","#d48aaf","#aea2ee","#90d5ee","#b3c48a","#db958c"};
    auto ink=[&](int i){return QColor(ui::light()?day[i]:night[i]);};
    keys.fill(QRectF());
    if (!n) {
        p.setPen(ui::muted());
        p.drawText(rect(),Qt::AlignCenter,"等待有效数据");
        return;
    }
    int channels=0;
    double lo=std::numeric_limits<double>::max(),hi=-lo;
    for(int i=begin;i<int(points.size());++i) {
        const auto &s=points[size_t(i)];
        channels=qMax(channels,int(s.y.size()));
        for(int k=0;k<s.y.size();k++) {
            if(hide[k]) continue;
            lo=qMin(lo,s.y[k]);hi=qMax(hi,s.y[k]);
        }
    }
    if (hi<lo) {lo=0;hi=1;}
    double pad=qMax((hi-lo)*.09,qMax(1e-12,qAbs(hi)*.000001));
    if (qFuzzyCompare(lo,hi)) pad=qMax(pad,1.);
    lo-=pad;hi+=pad;
    int columns=qBound(2,width()/110,8);
    int rows=(channels+columns-1)/columns;
    int top=rows*25+10;
    p.setFont(ui::mono(12));
    auto valueText=[](double v){return qAbs(v)>99999 || (v!=0 && qAbs(v)<.001)?QString::number(v,'g',3):QString::number(v,'f',2);};
    const int margin=qMax(49,qMax(p.fontMetrics().horizontalAdvance(valueText(hi)),p.fontMetrics().horizontalAdvance(valueText(lo)))+10);
    const QRectF chart(margin,top,width()-margin-15,qMax(14,height()-top-27));
    auto x=[&](int i){return chart.left()+chart.width()*i/qMax(1,n-1);};
    auto y=[&](double v){return chart.bottom()-chart.height()*(v-lo)/(hi-lo);};
    int selected=n-1;
    bool probe=(hover>=chart.left() && hover<=chart.right());
    if (probe) selected=qBound(0,qRound((hover-chart.left())/chart.width()*(n-1)),n-1);
    const auto &at=points[size_t(begin+selected)];
    for(int k=0;k<channels;k++) {
        int row=k/columns;
        const int itemWidth=qMin(legend.isEmpty()?148:260,width()/qMin(columns,channels));
        keys[k]=QRectF((k%columns)*itemWidth,row*25,itemWidth-3,24);
        auto box=keys[k];
        p.setPen(Qt::NoPen);
        p.setBrush(hide[k]?ui::line():ink(k));
        p.drawRoundedRect(QRectF(box.left()+3,box.center().y()-2,15,4),2,2);
        p.setPen(hide[k]?ui::muted():ui::text());
        p.setFont(ui::mono(13,true));
        const auto text=(legend.isEmpty()?QString("CH%1").arg(k+1):legend)+"  "+(k<at.y.size()?valueText(at.y[k]):"—");
        p.drawText(box.adjusted(24,0,0,0),Qt::AlignLeft|Qt::AlignVCenter,text);
    }
    p.setFont(ui::mono(11));
    const int ticks=chart.height()>120?4:2;
    for(int j=0;j<=ticks;++j) {
        const double yy=chart.top()+j*chart.height()/ticks;
        p.setPen(ui::line());
        p.drawLine(QLineF(chart.left(),yy,chart.right(),yy));
        p.setPen(ui::muted());
        p.drawText(QRectF(0,yy-9,margin-9,18),Qt::AlignRight|Qt::AlignVCenter,valueText(hi-(hi-lo)*j/ticks));
    }
    const int divisions=n>8?8:qMax(1,n-1);
    for(int j=0;j<=divisions;++j) {
        const auto xx=chart.left()+j*chart.width()/divisions;
        p.setPen(QPen(ui::line(),1,Qt::DashLine));
        p.drawLine(QLineF(xx,chart.top(),xx,chart.bottom()));
        p.setPen(ui::muted());
        p.drawText(QRectF(xx-25,chart.bottom()+4,50,19),Qt::AlignCenter,QString::number(qRound((n-1)*(j/double(divisions)-1))));
    }
    if(probe) {
        p.setPen(QPen(ui::muted(),1,Qt::DashLine));
        p.drawLine(QLineF(x(selected),chart.top(),x(selected),chart.bottom()));
    }
    for(int k=0;k<channels;++k) {
        if (hide[k]) continue;
        QPainterPath path;
        bool next=true;
        for(int i=0;i<n;i++) {
            const auto &s=points[size_t(begin+i)];
            if (k>=s.y.size()) {next=true;continue;}
            QPointF pt(x(i),y(s.y[k]));
            if (next) path.moveTo(pt);
            else path.lineTo(pt);
            next=false;
        }
        p.setBrush(Qt::NoBrush);p.setPen(QPen(ink(k),1.9,Qt::SolidLine,Qt::RoundCap,Qt::RoundJoin));
        p.drawPath(path);
        if(k<at.y.size()) {
            p.setBrush(ink(k));p.setPen(QPen(ui::surface(),1));
            p.drawEllipse(QPointF(x(selected),y(at.y[k])),3.7,3.7);
        }
    }
}
