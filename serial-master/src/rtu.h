#pragma once
#include "protocol.h"
#include <optional>

namespace rtu {
// Protocol addresses are zero-based. Only read function codes are accepted.
struct Query {
    int unit=1, function=3, start=0, count=12;
    bool bits() const { return function==1 || function==2; }
    int payloadSize() const { return bits() ? (count+7)/8 : count*2; }
    QString error() const;
    QByteArray frame() const;
};
struct Reply {
    QByteArray frame;
    QVector<quint16> values;
    int exception=0;
    QString error() const;
};
class Reader {
public:
    void begin(Query q);
    std::optional<Reply> feed(const QByteArray &part);
    bool crcFailure() const { return badCrc; }
    bool unexpected() const { return mismatch; }
private:
    Query expected;
    QByteArray buffer;
    bool active=false,badCrc=false,mismatch=false;
};

enum class Type { UInt16, Int16, UInt32, Int32, Float32 };
enum class Order { ABCD, BADC, CDAB, DCBA };
struct Format {
    Type type=Type::UInt16;
    Order order=Order::ABCD;
    double gain=1.0, bias=0.0;
    int decimals=2;
    int width() const { return type==Type::Int16 || type==Type::UInt16 ? 1 : 2; }
};
struct Row {
    int address=0;
    QString hex, binary;
    std::optional<double> value;
};
QVector<Row> decode(const Query &q,const Reply &r,const Format &format);
QByteArray table(const Query &q,const QVector<Row> &rows,const Format &format,qint64 time);
QByteArray simulate(const Query &q,int tick,int exception=0);
QString hex(const QByteArray &frame);
int quietMs(int baud,bool parity,int stops);
}
