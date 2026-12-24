#include "algorithms.h"
#include "ui.h"
#include <QPainterPath>
#include <QRandomGenerator>
#include <QtMath>

namespace lab {
static void part(QPainter &p, QPoint at, double scale, double phase, bool brass) {
    p.save();
    p.translate(at);
    p.rotate(phase);
    p.scale(scale,scale);
    QPainterPath rim;
    auto polar=[](double a,double r){ return QPointF(r*std::cos(a),r*std::sin(a)); };
    const int n=brass ? 22 : 30;
    for(int tooth=0; tooth<n; ++tooth) {
        auto point=[&](double f,double r){ return polar(6.28318530718*(tooth+f)/n,r); };
        if (!tooth) rim.moveTo(point(0,291));
        rim.lineTo(point(.13,291));
        rim.lineTo(point(.28,326));
        rim.lineTo(point(.68,326));
        rim.lineTo(point(.84,291));
        rim.lineTo(point(1,291));
    }
    rim.closeSubpath();
    QPainterPath holes;
    holes.addEllipse(QPointF(0,0),90,90);
    holes.addRect(QRectF(-21,-117,42,27));
    for (int i=0;i<8;i++) holes.addEllipse(polar(6.28318530718*i/8,208),30,30);
    rim=rim.subtracted(holes);
    p.setBrush(QColor(14,23,35,135));
    for(int i=16;i>=0;i-=4) {
        p.setPen(QPen(QColor(18,22,32,25),i+1));
        p.drawPath(rim.translated(i*.65,i));
    }
    p.setPen(QPen(QColor("#1a2533"),7));
    p.setBrush(QColor(brass?"#997344":"#607185"));
    p.drawPath(rim.translated(6,7));
    QConicalGradient metal(0,0,18);
    QColor hi(brass?"#ffe2ac":"#f1f4f9"), mid(brass?"#ca9152":"#a4b2bf"), lo(brass?"#ac7436":"#7a899b");
    for(int i=0;i<=4;++i) {
        metal.setColorAt(i*.25,mid);
        if (i!=4) {metal.setColorAt(.07+i*.25,hi); metal.setColorAt(.18+i*.25,lo);}
    }
    p.setPen(QPen(hi,3)); p.setBrush(metal); p.drawPath(rim);
    p.setBrush(Qt::NoBrush);
    for (int r : {125,156,256,270}) {
        p.setPen(QPen(QColor(15,29,38,110),5)); p.drawEllipse(QPointF(0,0),r,r);
        p.setPen(QPen(QColor(255,255,255,172),2)); p.drawEllipse(QPointF(0,0),r+3,r+3);
    }
    for(int r=164;r<252;r+=3) {
        p.setPen(QPen(QColor(44,48,56,22),.65));
        p.save(); p.setClipPath(rim);
        p.drawEllipse(QPointF(0,0),r,r);
        p.restore();
    }
    p.setFont(ui::mono(18,true));
    p.setPen(QColor(42,51,64,145));
    p.drawText(QRectF(-55,130,110,25),Qt::AlignCenter,brass?"G-22":"G-30");
    p.restore();
}

QImage example(int kind) {
    QImage im(1100,960,QImage::Format_RGB32);
    QPainter p(&im);
    p.setRenderHint(QPainter::Antialiasing);
    QLinearGradient g(0,0,950,960);
    g.setColorAt(0,QColor("#444e5e")); g.setColorAt(1,QColor("#222c37"));
    p.fillRect(im.rect(),g);
    QRandomGenerator rng(831);
    for(int y=0;y<960;y+=3) {
        p.setPen(QColor(240,244,250,rng.bounded(10)));
        p.drawLine(0,y,1100,y);
    }
    if (kind==1 || kind==3) {
        for (int row=0;row<6;++row) for (int x=0;x<7;++x) {
            if (kind==1 && row==2 && x==4) continue;
            p.save(); p.translate(qRound((x+.5)*1100/7),80+row*160);
            p.setPen(Qt::NoPen);
            p.setBrush(QColor(10,18,30,130));
            p.drawEllipse(QPoint(6,8),54,54);
            QLinearGradient light(-35,-39,27,55);
            light.setColorAt(0,QColor("#ffffff"));light.setColorAt(1,QColor("#8d99a8"));
            p.setBrush(light); p.drawEllipse(QPoint(0,0),54,54);
            p.setBrush(QColor("#343d49")); p.drawEllipse(QPoint(0,0),26,26);
            if(kind==1 && row==3 && x==2) p.fillRect(0,-9,63,18,QColor("#2c3541"));
            p.restore();
        }
    } else {
        part(p,{431,413},1.17,-18,false);
        part(p,{894,739},.645,16,true);
        part(p,{1015,80},.79,-8,true);
        part(p,{9,977},.96,6,false);
    }
    p.end();
    for(int y=0;y<im.height();++y) {
        auto *row=reinterpret_cast<QRgb *>(im.scanLine(y));
        for(int x=0;x<im.width();++x) {
            QRgb c=row[x];
            int d=rng.bounded(13)-6;
            if (kind==2) d=rng.bounded(87)-43;
            row[x]=qRgb(qBound(0,qRed(c)+d,255),qBound(0,qGreen(c)+d,255),qBound(0,qBlue(c)+d,255));
        }
    }
    return im;
}
}
