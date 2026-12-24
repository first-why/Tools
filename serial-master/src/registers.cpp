#include "registers.h"
namespace rtu {
void Registers::reset(Query q) {
    query=q;
    points.clear();
    prior.clear();
    current.clear();
}
bool Registers::push(const Reply &reply,qint64 time) {
    if (reply.exception || !query.error().isEmpty() || reply.values.size()!=query.count) return false;
    auto rows=decode(query,reply,format);
    if (rows.isEmpty()) return false;
    prior=std::move(current);
    current=std::move(rows);
    points.push_back({time,reply.values});
    if (points.size()>MaxReadings) points.pop_front();
    return true;
}
void Registers::setFormat(Format fmt) {
    format=fmt;
    current.clear();
    prior.clear();
    if (points.empty()) return;
    current=decode(query,{{},points.back().words},format);
    if (points.size()>1) prior=decode(query,{{},points[points.size()-2].words},format);
}
QVector<wire::Sample> Registers::trend(int row) const {
    QVector<wire::Sample> samples;
    if (row<0 || row>=current.size()) return samples;
    auto one=query;
    one.start=current.at(row).address;
    one.count=query.bits()?1:format.width();
    samples.reserve(size());
    for (const auto &p:points) {
        auto single=decode(one,{{},p.words.mid(row*one.count,one.count)},format);
        if (!single.isEmpty() && single.first().value) samples.append(wire::Sample{p.ms,{*single.first().value}});
    }
    return samples;
}
QByteArray Registers::exportTrend(int row) const {
    QByteArray data="timestamp_ms,unit,function,address,value\r\n";
    for (const auto &sample:trend(row))
        data+=QByteArray::number(sample.ms)+','+QByteArray::number(query.unit)+','+
            QByteArray::number(query.function)+','+QByteArray::number(current[row].address)+','+
            QByteArray::number(sample.y.first(),'g',17)+"\r\n";
    return data;
}
}
