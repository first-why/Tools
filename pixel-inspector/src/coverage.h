#pragma once
#include <QPolygon>
#include <algorithm>
#include <cmath>

namespace pi {
// Even-odd fill, sampling at (x+0.5, y+0.5) prevents counting a shared edge twice.
template<class Fn>
inline void spans(const QPolygon &poly, int y, const QRect &box, Fn visit) {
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
}
