#pragma once
#include "rtu.h"

namespace rtu {
// Store raw words for each successful response. Reinterpreting word order or
// choosing a new address never issues another read on the wire.
class Registers {
public:
    static constexpr int MaxReadings=2000;
    void reset(Query q);
    bool push(const Reply &reply,qint64 time);
    void setFormat(Format fmt);
    const QVector<Row> &rows() const { return current; }
    const QVector<Row> &previous() const { return prior; }
    qint64 when() const { return points.empty()?0:points.back().ms; }
    int size() const { return int(points.size()); }
    QVector<wire::Sample> trend(int row) const;
    QByteArray exportTrend(int row) const;
    QByteArray exportTable() const { return table(query,current,format,when()); }
private:
    struct Point {
        qint64 ms;
        QVector<quint16> words;
    };
    Query query;
    Format format;
    std::deque<Point> points;
    QVector<Row> current,prior;
};
}
