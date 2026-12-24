#pragma once

#include <QImage>
#include <QRectF>
#include <QStringList>
#include <QVector>
#include <array>

namespace inspect {
// ROI is relative to the source. All area limits are in original pixels.
struct Settings {
    QRectF roi{0,0,1,1};
    bool autoThreshold=true, dark=false, excludeBorder=true;
    int threshold=125, openRadius=0, closeRadius=0;
    int minPixels=100, minArea=0, maxArea=0;
    int minRoundness=0, holes=-1, minHolePixels=12;
    int minCount=1, maxCount=0;
    bool grid=false;
    int rows=6, cols=7;
    double mmPerPixel=0;
    QString error() const;
    QRect bounds(QSize size) const;
    static Settings washers();
};

struct Item {
    QRect box;
    QPointF center;
    int area=0, holes=0, row=-1, col=-1, id=0;
    double mean=0, perimeter=0, roundness=0;
    QStringList reasons;
    bool missing() const { return area==0; }
    bool ok() const { return reasons.isEmpty(); }
    QString key() const;
    QString reason() const;
};

struct Result {
    QString error;
    QSize size;
    QRect roi;
    QImage mask; // Exactly the size of roi, including unfiltered foreground.
    QVector<Item> items;
    std::array<quint32,256> histogram{};
    int threshold=0, count=0, passed=0, missing=0, extra=0, ignored=0;
    bool countOk=false;
    double ms=0;
    int failed() const { return count-passed; }
    bool ok() const { return error.isEmpty() && countOk && !missing && !extra && !failed(); }
    QString verdict() const;
    QString summary(const Settings &cfg) const;
};

QByteArray serialize(const Settings &s);
bool parse(const QByteArray &data,Settings *out);
Result analyze(const QImage &image,const Settings &s);
QImage maskImage(const Result &output);
QString dimensions(const QRect &box);
}
