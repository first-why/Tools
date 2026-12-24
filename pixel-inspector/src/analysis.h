#pragma once
#include <QColor>
#include <QImage>
#include <QLineF>
#include <QPolygon>
#include <QVector>
#include <array>
#include <atomic>
#include <memory>

namespace pi {
struct Pixel {
    int r = 0, g = 0, b = 0, gray = 0;
    QColor color;
};
struct Stats {
    qint64 count = 0;
    double mean = 0, deviation = 0;
    int low = 0, high = 0, maxValue = 255;
    std::array<qint64,256> bins{};
    QRect bounds;
};
using Cancel = std::shared_ptr<std::atomic_bool>;
bool deep(const QImage &im);
Pixel pixel(const QImage &im, QPoint point);
int intensity(const QImage &im,int x,int y); // Caller must check coordinates.
// Polygon vertices and line endpoints refer to zero-based pixel coordinates.
Stats analyze(const QImage &im, QRect roi = {}, const QPolygon &poly = {}, const Cancel &stop = {});
QVector<QPoint> raster(QPoint a, QPoint b);
QVector<int> profile(const QImage &im, const QVector<QPoint> &points);
double angle(QPoint a, QPoint vertex, QPoint b);
QImage crop(const QImage &im, QRect roi, const QPolygon &poly);
QImage stretch16(const QImage &im, int low, int high);
QImage board(bool second = false);
QImage steps16();
}
