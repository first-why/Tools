#pragma once
#include "analysis.h"
#include <QStringList>

namespace pi {
struct Zone {
    QString name;
    QRect rect;
    QPolygon poly;
    QRect bounds() const {return poly.isEmpty()?rect:poly.boundingRect().adjusted(0,0,-1,-1);}
};
struct Recipe {
    QSize size;
    int bits=8,threshold=24,minArea=10,allowed=0;
    bool color=false;
    QPoint shift;
    QVector<Zone> zones;
    QString error() const;
    static Recipe demo();
};
struct Metrics {
    int count=0,above=0,changed=0,peak=0;
    quint64 total=0,square=0;
    double mae() const;
    double rmse() const;
    double rate() const;
    QString psnr(int bits) const;
    void add(int delta,int threshold);
};
struct Spot {
    QRect rect;
    QPoint peakAt;
    int count=0,peak=0;
    quint64 sum=0;
};
struct Comparison {
    QString error;
    QImage delta,mask,overlay;
    Metrics all;
    QVector<Metrics> regions;
    QVector<Spot> spots;
    QRect overlap;
    double ms=0;
    bool ok(const Recipe &r) const {return error.isEmpty() && all.count && all.changed<=r.allowed;}
};
struct Alignment {
    QPoint shift;
    QString error;
    double before=0,after=0;
};
int difference(const QImage &a,QPoint pa,const QImage &b,QPoint pb,bool color);
Comparison compare(const QImage &a,const QImage &b,const Recipe &r,const Cancel &stop={},bool overlay=true);
Alignment align(const QImage &a,const QImage &b);
QByteArray encodeRecipe(const Recipe &r);
bool decodeRecipe(const QByteArray &data,Recipe *out);
}
