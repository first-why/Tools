#include "protocol.h"
#include <QJsonArray>
#include <QJsonDocument>
#include <QJsonObject>
#include <QRegularExpression>
#include <QtEndian>
#include <cmath>
#include <cstring>
#include <limits>

namespace wire {
quint16 crc16(const QByteArray &data) {
    quint16 crc=0xffff;
    for (unsigned char byte : data) {
        crc^=byte;
        for (int i=0; i<8; ++i) crc=(crc&1) ? (crc>>1)^0xa001 : crc>>1;
    }
    return crc;
}
QByteArray checksum(const QByteArray &data,Check kind) {
    if (kind==Check::None) return {};
    if (kind==Check::Crc16) {
        const quint16 crc=crc16(data);
        QByteArray result(2,0);
        qToLittleEndian(crc,result.data());
        return result;
    }
    quint8 value=0;
    for (const unsigned char v : data) {
        if (kind==Check::Sum8) value=quint8(value+v);
        else value^=v;
    }
    return QByteArray(1,char(value));
}

bool parseHex(QString text,QByteArray *out) {
    if (!out || text.size()>512*1024) return false;
    static const QRegularExpression sep("[\\s,:;]+");
    static const QRegularExpression valid("^[a-fA-F0-9]+$");
    QByteArray raw;
    for (auto token : text.split(sep,Qt::SkipEmptyParts)) {
        if (token.startsWith("0x",Qt::CaseInsensitive)) token.remove(0,2);
        if (token.size()%2 || !valid.match(token).hasMatch()) return false;
        raw+=token.toLatin1();
    }
    if (raw.isEmpty()) return false;
    *out=QByteArray::fromHex(raw);
    return true;
}
QByteArray encode(const QString &text,Encoding encoding,Check check,const QByteArray &ending,QString *error) {
    error->clear();
    QByteArray bytes;
    if (encoding==Encoding::Hex) {
        if(!parseHex(text,&bytes)) *error="HEX 需要成对的十六进制数字，例如 01 03 00 10";
    } else if (encoding==Encoding::Ascii) {
        for (auto c : text) if (c.unicode()>127) { *error="内容超出 ASCII 范围，请切换到 UTF-8"; return {}; }
        bytes=text.toLatin1();
    } else bytes=text.toUtf8();
    if (!error->isEmpty()) return {};
    if (bytes.isEmpty()) { *error="请输入待发送的内容";return {}; }
    bytes+=checksum(bytes,check);
    bytes+=ending;
    if (bytes.size()>History::MaxChunk) { *error="单次发送最多 64 KiB（含校验和结束符）";return {}; }
    return bytes;
}

QString readable(const QByteArray &bytes,Encoding mode,QByteArray *tail) {
    if (mode==Encoding::Hex) return QString::fromLatin1(bytes.toHex(' ').toUpper());
    if (mode==Encoding::Ascii) {
        QByteArray printable=bytes;
        for(auto &c : printable)
            if ((quint8(c)<32 && c!='\r' && c!='\n' && c!='\t') || quint8(c)>126) c='.';
        return QString::fromLatin1(printable);
    }
    QByteArray current=bytes;
    if (tail) {
        current.prepend(*tail);
        tail->clear();
        // Serial reads need not end at a UTF-8 code point boundary.
        for(int i=int(current.size())-1; i>=0 && i>=current.size()-4; --i) {
            auto c=quint8(current.at(i));
            if ((c&0xc0)==0x80) continue;
            const int n=(c>=0xf0 && c<=0xf4)?4:(c>=0xe0 && c<=0xef)?3:(c>=0xc2 && c<=0xdf)?2:1;
            if (current.size()-i<n) { *tail=current.mid(i); current.truncate(i); }
            break;
        }
    }
    return QString::fromUtf8(current.constData(),int(current.size())).replace(QChar(0),QChar(0x2400));
}

static int width(Type t) {
    switch(t) {
    case Type::I16: case Type::U16: return 2;
    case Type::U8: return 1;
    default: return 4;
    }
}
QString Config::error() const {
    if (int(format)<0 || int(format)>2 || int(type)<0 || int(type)>5 ||
        int(check)<0 || int(check)>3) return "未知的解析格式";
    if (channels<1 || channels>8 || offset<0 || length<1 || length>4096 || offset>4096)
        return "请检查通道数、起始偏移和总帧长";
    if (!std::isfinite(gain) || std::abs(gain)>1000000 || gain==0) return "比例系数不能为零或超出范围";
    if (header.size()>32) return "帧头最长为 32 字节";
    if (format==Format::Fixed) {
        if (offset<header.size()) return "起始偏移不能小于帧头长度";
        if (offset+channels*width(type)+checksum({},check).size()>length) return "帧长不足以容纳字段和校验，请调整偏移或通道数";
    }
    return {};
}

QByteArray simulate(quint64 index,Format fmt) {
    const double t=double(index%60000)*0.10;
    const double a=46+9*std::sin(t*.69)+3.1*std::sin(t*2.1);
    const double b=30+6*std::cos(t*1.11)+2.2*std::sin(t*3.4);
    const double c=15+4*std::sin(t*.91+1.1)+2*std::cos(t*2.9);
    if (fmt==Format::Fixed) {
        QByteArray raw=QByteArray::fromHex("AA55");
        for (auto v : {a,b,c}) {
            QByteArray field(2,0);
            qToLittleEndian(qint16(qRound(v*100)),field.data());
            raw+=field;
        }
        return raw+checksum(raw,Check::Crc16);
    }
    return QString("%1,%2,%3\r\n").arg(a,0,'f',2).arg(b,0,'f',2).arg(c,0,'f',2).toLatin1();
}

void Decoder::configure(const Config &c) {
    cfg=c;
    buffer.clear();
    invalid=0;
    discard=false;
}
QVector<double> Decoder::fields(const QByteArray &frame) const {
    QVector<double> values;
    auto p=frame.constData()+cfg.offset;
    for (int i=0;i<cfg.channels;++i,p+=width(cfg.type)) {
        double v=0;
        switch(cfg.type) {
        case Type::U8: v=quint8(*p); break;
        case Type::U16: v=cfg.little?qFromLittleEndian<quint16>(p):qFromBigEndian<quint16>(p);break;
        case Type::I16: v=cfg.little?qFromLittleEndian<qint16>(p):qFromBigEndian<qint16>(p);break;
        case Type::U32: v=cfg.little?qFromLittleEndian<quint32>(p):qFromBigEndian<quint32>(p);break;
        case Type::I32: v=cfg.little?qFromLittleEndian<qint32>(p):qFromBigEndian<qint32>(p);break;
        case Type::Real32: {
            quint32 bits=cfg.little?qFromLittleEndian<quint32>(p):qFromBigEndian<quint32>(p);
            float f;
            static_assert(sizeof(f)==sizeof(bits),"32-bit float required");
            std::memcpy(&f,&bits,sizeof(f));
            v=f;
            break;
        }
        }
        if (!std::isfinite(v*cfg.gain)) return {};
        values<<v*cfg.gain;
    }
    return values;
}
QVector<Sample> Decoder::feed(const QByteArray &data,qint64 ms) {
    QVector<Sample> points;
    if (cfg.format==Format::Raw || !cfg.error().isEmpty()) return points;
    if (cfg.format==Format::Csv) {
        for(auto c : data) {
            if (c!='\r' && c!='\n') {
                if (!discard) buffer+=c;
                if (buffer.size()>4096) {discard=true;buffer.clear();++invalid;}
                continue;
            }
            if (discard) {discard=false;continue;}
            auto line=buffer.trimmed();buffer.clear();
            if (line.isEmpty()) continue;
            auto tokens=line.replace(';',',').replace('\t',',').split(',');
            QVector<double> values;
            if (tokens.size()<=8) for (const auto &token : tokens) {
                bool ok=false;
                double v=token.trimmed().toDouble(&ok);
                if (!ok || !std::isfinite(v) || std::abs(v)>1e100) { values.clear(); break; }
                values<<v;
            }
            if (!values.isEmpty()) points.push_back({ms,values});
            else ++invalid;
        }
        return points;
    }
    buffer+=data;
    int pos=0;
    const int checkSize=int(checksum({},cfg.check).size());
    while (buffer.size()-pos>=cfg.length) {
        if (!cfg.header.isEmpty()) {
            const int at=int(buffer.indexOf(cfg.header,pos));
            if (at<0) {pos=int(buffer.size()-cfg.header.size()+1);break;}
            pos=at;
            if (buffer.size()-pos<cfg.length) break;
        }
        const auto frame=buffer.mid(pos,cfg.length);
        if (checkSize && checksum(frame.left(cfg.length-checkSize),cfg.check)!=frame.right(checkSize)) {
            ++invalid;
            pos+=cfg.header.isEmpty()?cfg.length:1;
            continue;
        }
        auto values=fields(frame);
        if (values.isEmpty()) ++invalid;
        else points.push_back({ms,values});
        pos+=cfg.length;
    }
    buffer.remove(0,pos);
    return points;
}

void History::append(const Record &r) {
    if (r.data.isEmpty() || r.data.size()>MaxChunk) return;
    rows.push_back(r);
    bytes+=r.data.size();
    while (bytes>MaxBytes || rows.size()>MaxRows) {
        bytes-=rows.front().data.size();
        rows.pop_front();
        ++dropped;
    }
}
QByteArray capture(const Records &rows,const Config &cfg) {
    QJsonArray events;
    for (const auto &r : rows)
        events.append(QJsonArray{double(r.ms),r.tx,QString::fromLatin1(r.data.toHex())});
    QJsonObject decoder{{"format",int(cfg.format)},{"length",cfg.length},
                        {"offset",cfg.offset},{"channels",cfg.channels},
                        {"header",QString::fromLatin1(cfg.header.toHex())},
                        {"type",int(cfg.type)},{"little",cfg.little},
                        {"gain",cfg.gain},{"check",int(cfg.check)}};
    return QJsonDocument(QJsonObject{{"schema","SerialMaster/1"},{"decoder",decoder},{"events",events}}).toJson(QJsonDocument::Compact);
}

bool loadCapture(const QByteArray &data,Records *rows,Config *cfg) {
    if (!rows || !cfg || data.size()>12*1024*1024) return false;
    const auto doc=QJsonDocument::fromJson(data).object();
    if(doc.value("schema").toString()!="SerialMaster/1") return false;
    const auto decoder=doc.value("decoder").toObject();
    const auto events=doc.value("events").toArray();
    if (events.isEmpty() || events.size()>History::MaxRows) return false;
    Config c;
    c.format=Format(decoder.value("format").toInt(-1));
    c.length=decoder.value("length").toInt(-1);
    c.offset=decoder.value("offset").toInt(-1);
    c.channels=decoder.value("channels").toInt(-1);
    if (!decoder.value("header").isString() || !decoder.value("little").isBool()) return false;
    auto header=decoder.value("header").toString();
    if (header.size()>64) return false;
    if (header.isEmpty()) c.header.clear();
    else if (!parseHex(header,&c.header)) return false;
    c.type=Type(decoder.value("type").toInt(-1));
    c.little=decoder.value("little").toBool();
    c.gain=decoder.value("gain").toDouble();
    c.check=Check(decoder.value("check").toInt(-1));
    if (!c.error().isEmpty()) return false;
    Records parsed;
    qint64 bytes=0;
    for (const auto &event : events) {
        auto fields=event.toArray();
        if (fields.size()!=3 || !fields[0].isDouble() || !fields[1].isBool() || !fields[2].isString()) return false;
        double t=fields[0].toDouble(-1);
        if (t<0 || t>253402300799999. || t!=std::floor(t) || (!parsed.empty() && t<parsed.back().ms)) return false;
        auto hex=fields[2].toString().toLatin1();
        if (hex.isEmpty() || hex.size()%2 || hex.size()>2*History::MaxChunk) return false;
        auto payload=QByteArray::fromHex(hex);
        if (payload.size()*2!=hex.size()) return false;
        bytes+=payload.size();
        if (bytes>History::MaxBytes) return false;
        parsed.push_back({qint64(t),fields[1].toBool(),payload});
    }
    *rows=std::move(parsed);
    *cfg=c;
    return true;
}
QByteArray table(const Samples &points) {
    int fields=0;
    for (const auto &p : points) fields=qMax(fields,int(p.y.size()));
    QByteArray out="unix_ms";
    for (int i=1;i<=fields;i++) out+=",CH"+QByteArray::number(i);
    out+="\r\n";
    for (const auto &p : points) {
        out+=QByteArray::number(p.ms);
        for (int i=0;i<fields;i++) {
            out+=",";
            if (i<p.y.size()) out+=QByteArray::number(p.y[i],'g',15);
        }
        out+="\r\n";
    }
    return out;
}
}
