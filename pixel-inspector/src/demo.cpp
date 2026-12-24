#include "analysis.h"
#include "ui.h"
#include <QLinearGradient>
#include <QRandomGenerator>

namespace pi {
// Sixteen low-contrast levels, each separated by exactly 128 counts.
// The native intensity at (x,y) is 28000 + floor(x / 64) * 128.
QImage steps16() {
    QImage im(1024,512,QImage::Format_Grayscale16);
    for (int y=0;y<im.height();++y) {
        auto *row=reinterpret_cast<quint16 *>(im.scanLine(y));
        for (int x=0;x<im.width();++x) row[x]=quint16(28000 + (x/64)*128);
    }
    return im;
}

// A repeatable inspection target, drawn locally. B contains two assembly defects.
QImage board(bool second) {
    QImage im(1600,1100,QImage::Format_RGB32);
    QPainter p(&im);
    p.setRenderHint(QPainter::Antialiasing);
    QRandomGenerator random(781);
    QLinearGradient mask(0,0,1400,1150);
    mask.setColorAt(0,QColor("#404a58"));
    mask.setColorAt(.55,QColor("#343e4b"));
    mask.setColorAt(1,QColor("#26303c"));
    p.fillRect(im.rect(),mask);
    auto metal = [&](QRectF r, bool gold = false) {
        p.setPen(Qt::NoPen);
        p.setBrush(QColor(0,12,14,165));
        p.drawRoundedRect(r.translated(3,5),3,3);
        QLinearGradient g(r.topLeft(),r.bottomLeft());
        g.setColorAt(0, QColor(gold?"#a2692d":"#889398"));
        g.setColorAt(.22, QColor(gold?"#c9ac79":"#c6cbc7"));
        g.setColorAt(.50, QColor(gold?"#f6deb0":"#faf9ed"));
        g.setColorAt(.87, QColor(gold?"#b79661":"#a2acac"));
        g.setColorAt(1, QColor(gold?"#92572d":"#6c7577"));
        p.setBrush(g);
        p.drawRoundedRect(r,3,3);
    };
    auto via = [&](int x, int y, int size) {
        QRadialGradient g(x-1,y-2,size+3);
        g.setColorAt(0,QColor("#e6d6b4")); g.setColorAt(.73,QColor("#cca96b"));
        g.setColorAt(.97,QColor("#624e30"));
        p.setPen(Qt::NoPen);
        p.setBrush(g); p.drawEllipse(QPoint(x,y),size,size);
        p.setBrush(QColor("#102526")); p.drawEllipse(QPoint(x,y),size/2,size/2);
    };
    for (int i=0;i<95;++i) {
        int x = int(random.bounded(80))*20, y = int(random.bounded(55))*20;
        p.setPen(QPen(QColor(147,173,207,47),random.bounded(3,9)));
        p.drawPolyline(QPolygon() << QPoint(x,y) << QPoint(x+80,y+80) << QPoint(x+80,y+310));
    }
    p.translate(800,550);
    for (int side = 0; side < 4; ++side) {
        p.rotate(90);
        for (int i = -9; i<=9; ++i) {
            const int x = i*24;
            const int end = 288 + (side%2==0 ? 125 : 46) + (i%4)*16;
            QPolygon path;
            path << QPoint(x,-230) << QPoint(x,-end) << QPoint(x+i*22,-end-std::abs(i)*22)
                 << QPoint(x+i*22,-820);
            p.setPen(QPen(QColor("#323a43"),16,Qt::SolidLine,Qt::RoundCap,Qt::RoundJoin));
            p.drawPolyline(path);
            p.setPen(QPen(QColor("#596372"),9,Qt::SolidLine,Qt::RoundCap,Qt::RoundJoin));
            p.drawPolyline(path);
            if (i%3==0) via(x,-end,9);
            metal(QRectF(x-8,-312,16,60),true);
            if (second && side==0 && i==-3) continue;
            metal(QRectF(x-5,-296,10,62));
        }
        for (int j=0; j<9; ++j) via(-383+j*25,-390,8);
        for (int j=0; j<4; ++j) {
            p.save();
            p.translate(337+j*48,-192);
            p.setPen(QPen(QColor("#a5adba"),2)); p.setBrush(Qt::NoBrush);
            p.drawRect(-19,-51,38,102);
            metal(QRectF(-15,-43,30,30)); metal(QRectF(-15,13,30,30));
            p.fillRect(-14,-26,28,52,QColor(j%2?"#986337":"#263334"));
            p.fillRect(-12,-24,4,48,QColor(255,240,207,48));
            p.restore();
        }
    }
    p.setPen(Qt::NoPen); p.setBrush(QColor(1,12,14,150));
    p.drawRoundedRect(QRectF(-252,-248,530,530),22,22);
    p.setBrush(QColor("#142126")); p.drawRoundedRect(QRectF(-258,-258,516,516),16,16);
    QLinearGradient ic(-250,-250,195,250);
    ic.setColorAt(0,QColor("#42494b")); ic.setColorAt(1,QColor("#252b30"));
    p.setBrush(ic); p.setPen(QPen(QColor("#51595a"),2));
    p.drawRoundedRect(QRectF(-249,-249,498,498),10,10);
    p.setPen(Qt::NoPen); p.setBrush(QColor("#1d272b")); p.drawEllipse(QPoint(-206,-202),17,17);
    p.setFont(ui::mono(48,true)); p.setPen(QColor("#c7cfc8"));
    p.drawText(-157,-43,"PXI  2048");
    p.setFont(ui::mono(27)); p.setPen(QColor("#a7b1b2"));
    p.drawText(-155,11,"04A   16-BIT");
    p.drawText(-155,54,"TL  8246  V3");
    for (int i=0;i<11;++i) for (int j=0;j<11;++j)
        if (i==0 || j==10 || random.bounded(2)) p.fillRect(130+i*7,119+j*7,6,6,QColor("#99aaa6"));
    if (second) {
        p.setPen(QPen(QColor("#b0a28b"),4)); p.drawLine(-212,145,-42,90);
        p.setPen(QPen(QColor("#ded4b1"),2)); p.drawLine(-173,144,-47,92);
    }
    p.resetTransform();
    for (int side : {0,1}) {
        p.save();
        if (side) { p.translate(1600,1100); p.rotate(180); }
        for (int x=55; x<1580; x+=50) metal(QRectF(x,0,33,62),true);
        for (int y=130;y<970;y+=60) { via(50,y,18); via(110,y,18); }
        for (int k=0;k<6;++k) {
            p.save(); p.translate(267,232+k*122);
            p.setBrush(Qt::NoBrush); p.setPen(QPen(QColor("#b8c0c9"),3)); p.drawRect(-76,-42,152,84);
            metal(QRectF(-69,-34,38,68)); metal(QRectF(31,-34,38,68));
            p.fillRect(-43,-31,86,62,QColor("#242d30")); p.setFont(ui::mono(25,true));
            p.setPen(QColor("#c8ccbd")); p.drawText(-22,8,k%2?"103":"472");
            p.restore();
        }
        p.setFont(ui::mono(25,true)); p.setPen(QColor("#bfc9d6"));
        p.drawText(199,150,"R24    A"); p.drawText(453,165,"C08");
        p.drawText(417,535,"U01"); p.drawText(680,136,"J02");
        via(355,953,42);
        p.restore();
    }
    p.end();
    for (int y=0;y<im.height();++y) {
        auto *row = reinterpret_cast<QRgb *>(im.scanLine(y));
        for (int x=0;x<im.width();++x) {
            QRgb c=row[x];
            int d=random.bounded(15)-7;
            row[x]=qRgb(qBound(0,qRed(c)+d,255),qBound(0,qGreen(c)+d,255),qBound(0,qBlue(c)+d,255));
        }
    }
    return im;
}
}
