#include "analysis.h"
#include <QPainter>
#include <algorithm>
#include <cmath>

namespace pi {
bool deep(const QImage &im) {
    return im.format() == QImage::Format_Grayscale16 || im.depth() == 64;
}

Pixel pixel(const QImage &im, QPoint pt) {
    if (!im.rect().contains(pt)) return {};
    QColor c = im.pixelColor(pt);
    if (deep(im)) {
        const auto q = c.rgba64();
        return {q.red(), q.green(), q.blue(), qGray(q.red(), q.green(), q.blue()), c};
    }
    return {c.red(), c.green(), c.blue(), qGray(c.rgb()), c};
}

static int intensity(const QImage &im, int x, int y) {
    const auto *row = im.constScanLine(y);
    switch (im.format()) {
    case QImage::Format_Grayscale16: return reinterpret_cast<const quint16 *>(row)[x];
    case QImage::Format_Grayscale8: return row[x];
    case QImage::Format_RGB32:
    case QImage::Format_ARGB32: return qGray(reinterpret_cast<const QRgb *>(row)[x]);
    case QImage::Format_RGB888: return qGray(row[3*x],row[3*x+1],row[3*x+2]);
    default: return pixel(im,{x,y}).gray;
    }
}

// Even-odd fill, sampling at (x+0.5, y+0.5) prevents counting a shared edge twice.
template<class Fn>
static void spans(const QPolygon &poly, int y, const QRect &box, Fn visit) {
    if (poly.isEmpty()) { visit(box.left(), box.right()); return; }
    QVector<double> edges;
    const double cy = y + 0.5;
    QPoint a = poly.last();
    for (const QPoint &b : poly) {
        if ((a.y() > cy) != (b.y() > cy))
            edges << a.x() + (cy-a.y()) * (b.x()-a.x()) / (b.y()-a.y());
        a = b;
    }
    std::sort(edges.begin(), edges.end());
    for (int j=1; j<edges.size(); j+=2) {
        const int left = std::max(box.left(), int(std::ceil(edges[j-1] - 0.5)));
        const int right = std::min(box.right(), int(std::ceil(edges[j] - 0.5)) - 1);
        if (left <= right) visit(left,right);
    }
}

Stats analyze(const QImage &im, QRect roi, const QPolygon &poly, const Cancel &stop) {
    Stats s;
    if (im.isNull() || (!poly.isEmpty() && poly.size() < 3)) return s;
    const int shift = deep(im) ? 8 : 0;
    s.maxValue = shift ? 65535 : 255;
    if (!poly.isEmpty()) roi = poly.boundingRect().adjusted(0,0,-1,-1);
    else if (roi.isNull()) roi = im.rect();
    s.bounds = roi.intersected(im.rect());
    quint64 sum = 0, sum2 = 0;
    s.low = s.maxValue;
    for (int y=s.bounds.top(); y<=s.bounds.bottom(); ++y) {
        if (stop && stop->load()) return {};
        spans(poly, y, s.bounds, [&](int left, int right){
            for (int x=left; x<=right; ++x) {
                const int v = intensity(im,x,y);
                s.low = std::min(s.low,v);
                s.high = std::max(s.high,v);
                ++s.bins[v >> shift];
                sum += v;
                sum2 += quint64(v)*v;
            }
            s.count += right-left+1;
        });
    }
    if (s.count) {
        s.mean = double(sum)/s.count;
        s.deviation = std::sqrt(std::max(0.,double(sum2)/s.count - s.mean*s.mean));
    } else s.low = 0;
    return s;
}

QVector<QPoint> raster(QPoint a, QPoint b) {
    QVector<QPoint> line;
    const int dx = std::abs(b.x()-a.x()), dy = -std::abs(b.y()-a.y());
    const int sx = a.x()<b.x() ? 1 : -1, sy = a.y()<b.y() ? 1 : -1;
    int err = dx+dy;
    for (;;) {
        line << a;
        if (a==b) break;
        int twice = 2*err;
        if (twice>=dy) { err+=dy; a.rx()+=sx; }
        if (twice<=dx) { err+=dx; a.ry()+=sy; }
    }
    return line;
}
QVector<int> profile(const QImage &im, const QVector<QPoint> &points) {
    QVector<int> values;
    values.reserve(points.size());
    for (const auto &pt : points)
        values << (im.rect().contains(pt) ? intensity(im,pt.x(),pt.y()) : -1);
    return values;
}
double angle(QPoint a, QPoint vertex, QPoint b) {
    QLineF first(vertex,a), second(vertex,b);
    if (first.isNull() || second.isNull()) return -1;
    auto v = first.angleTo(second);
    return std::min(v,360.-v);
}

QImage crop(const QImage &im, QRect roi, const QPolygon &poly) {
    if (poly.isEmpty()) {
        if (roi.isNull()) return im;
        QRect box = roi.intersected(im.rect());
        return box.isEmpty() ? QImage() : im.copy(box);
    }
    const QRect box = poly.boundingRect().adjusted(0,0,-1,-1).intersected(im.rect());
    if (box.isEmpty()) return {};
    QImage out(box.size(),deep(im) ? QImage::Format_RGBA64 : QImage::Format_ARGB32);
    if (out.isNull()) return out;
    out.fill(Qt::transparent);
    for (int y=box.top(); y<=box.bottom(); ++y)
        spans(poly,y,box,[&](int x0,int x1){
            for (int x=x0; x<=x1; ++x) out.setPixelColor(x-box.x(),y-box.y(),im.pixelColor(x,y));
        });
    return out;
}

QImage stretch16(const QImage &im, int low, int high) {
    if (im.format()!=QImage::Format_Grayscale16 || low>=high) return im;
    QImage out(im.size(),QImage::Format_Grayscale8);
    if (out.isNull()) return im;
    for (int y=0; y<im.height(); ++y) {
        const auto *src = reinterpret_cast<const quint16 *>(im.constScanLine(y));
        auto *dst = out.scanLine(y);
        for (int x=0; x<im.width(); ++x)
            dst[x] = quint8(qBound(0, (int(src[x])-low)*255/(high-low), 255));
    }
    return out;
}
}
