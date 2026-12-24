#pragma once
#include <QByteArray>
#include <QString>
#include <QVector>
#include <deque>

namespace wire {
enum class Encoding { Utf8, Hex, Ascii };
enum class Check { None, Crc16, Sum8, Xor8 };
enum class Format { Csv, Fixed, Raw };
enum class Type { I16, U16, U8, I32, U32, Real32 };

struct Config {
    Format format=Format::Csv;
    int length=10;
    QByteArray header=QByteArray::fromHex("AA55");
    int offset=2;
    int channels=3;
    Type type=Type::I16;
    bool little=true;
    double gain=0.01;
    Check check=Check::Crc16;
    QString error() const;
};
struct Record {
    qint64 ms=0;
    bool tx=false;
    QByteArray data;
};
using Records=std::deque<Record>;
struct Sample {
    qint64 ms=0;
    QVector<double> y;
};
using Samples=std::deque<Sample>;

quint16 crc16(const QByteArray &data);
QByteArray checksum(const QByteArray &data,Check kind);
bool parseHex(QString text,QByteArray *out);
QByteArray encode(const QString &text,Encoding encoding,Check check,
                  const QByteArray &ending,QString *error);
QString readable(const QByteArray &bytes,Encoding mode,QByteArray *tail=nullptr);
QByteArray simulate(quint64 index,Format format);

class Decoder {
public:
    void configure(const Config &c);
    QVector<Sample> feed(const QByteArray &data,qint64 ms);
    qint64 errors() const { return invalid; }
    int pending() const { return int(buffer.size()); }
private:
    QVector<double> fields(const QByteArray &frame) const;
    Config cfg;
    QByteArray buffer;
    qint64 invalid=0;
    bool discard=false;
};

class History {
public:
    void append(const Record &row);
    void clear() { rows.clear(); bytes=0; dropped=0; }
    const Records &entries() const { return rows; }
    quint64 evicted() const { return dropped; }
    static constexpr int MaxChunk=65536;
    static constexpr int MaxRows=5000;
    static constexpr int MaxBytes=4*1024*1024;
private:
    Records rows;
    qint64 bytes=0;
    quint64 dropped=0;
};

QByteArray capture(const Records &rows,const Config &cfg);
bool loadCapture(const QByteArray &data,Records *rows,Config *cfg);
QByteArray table(const Samples &points);
}
