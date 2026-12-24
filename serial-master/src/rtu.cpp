#include "rtu.h"
#include <cmath>
#include <cstring>
#include <QtEndian>

namespace rtu {
namespace {
void append16(QByteArray &data,int value) {
    data.append(char(value>>8));
    data.append(char(value&255));
}
QByteArray checked(QByteArray bytes) {
    return bytes+wire::checksum(bytes,wire::Check::Crc16);
}
}
QString hex(const QByteArray &frame) {
    return QString::fromLatin1(frame.toHex(' ').toUpper());
}
int quietMs(int baud,bool parity,int stops) {
    // Round the 3.5 character silent interval up to the event loop's
    // millisecond resolution. The serial-line guide recommends 1.75 ms above 19200.
    if (baud>19200) return 2;
    const int bits=1+8+int(parity)+stops;
    return int(std::ceil(3500.*bits/qMax(1,baud)));
}
QString Query::error() const {
    if (unit<1 || unit>247) return "从站地址须在 1 到 247 之间";
    if (function<1 || function>4) return "仅支持功能码 01 至 04";
    if (count<1 || count>(bits()?2000:125)) return bits()?"一次可读 1 至 2000 位":"一次可读 1 至 125 个寄存器";
    if (start<0 || start>65536-count) return "结束地址超过 65535";
    return {};
}
QByteArray Query::frame() const {
    if (!error().isEmpty()) return {};
    QByteArray bytes;
    bytes.append(char(unit));
    bytes.append(char(function));
    append16(bytes,start);
    append16(bytes,count);
    return checked(bytes);
}
QString Reply::error() const {
    if (!exception) return {};
    QString detail;
    switch (exception) {
    case 1: detail="不支持此功能码"; break;
    case 2: detail="数据地址无效"; break;
    case 3: detail="数据值无效"; break;
    case 4: detail="从站故障"; break;
    case 5: detail="从站已确认"; break;
    case 6: detail="从站忙"; break;
    case 8: detail="存储校验错误"; break;
    case 10: detail="网关路径不可用"; break;
    case 11: detail="目标设备未响应"; break;
    default: detail="未知异常"; break;
    }
    return QString("异常 %1").arg(exception,2,16,QChar('0')).toUpper()+"  ·  "+detail;
}

void Reader::begin(Query q) {
    expected=q;
    buffer.clear();
    badCrc=mismatch=false;
    active=q.error().isEmpty();
}
std::optional<Reply> Reader::feed(const QByteArray &part) {
    if (!active || part.isEmpty()) return {};
    // Keep at most one incomplete RTU response across calls. A false header may
    // precede a valid, shorter exception, so search all candidate offsets.
    buffer+=part;
    int keep=int(buffer.size());
    for(int i=0;i<int(buffer.size());++i) {
        if (quint8(buffer[i])!=expected.unit) {if (i==0) mismatch=true;continue;}
        const int left=int(buffer.size())-i;
        if (left<2) {keep=qMin(keep,i);break;}
        const quint8 code=quint8(buffer[i+1]);
        const bool fault=code==(expected.function|0x80);
        if (!fault && code!=expected.function) {if(i==0)mismatch=true;continue;}
        if (left<3) {keep=qMin(keep,i);break;}
        const int n=quint8(buffer[i+2]);
        if ((fault && !n) || (!fault && n!=expected.payloadSize())) {mismatch=true;continue;}
        const int size=fault ? 5 : n+5;
        if (left<size) {keep=qMin(keep,i);continue;}
        const auto data=buffer.mid(i,size);
        if (wire::crc16(data)!=0) {badCrc=true;continue;}
        Reply r;
        r.frame=data;
        if (fault) r.exception=n;
        else {
            r.values.reserve(expected.count);
            for (int j=0;j<expected.count;++j) {
                if (expected.bits()) r.values.push_back(quint16((quint8(data[3+j/8])>>(j%8))&1));
                else r.values.push_back(qFromBigEndian<quint16>(data.constData()+3+2*j));
            }
        }
        active=false;
        buffer.clear();
        return r;
    }
    buffer.remove(0,keep);
    return {};
}

QVector<Row> decode(const Query &q,const Reply &r,const Format &format) {
    QVector<Row> rows;
    if (!q.error().isEmpty() || r.exception || r.values.size()!=q.count) return rows;
    const int step=q.bits()?1:format.width();
    if (q.count%step!=0) return rows;
    rows.reserve(q.count/step);
    for (int i=0;i<q.count;i+=step) {
        Row row;
        row.address=q.start+i;
        const quint16 a=r.values[i];
        if (q.bits()) {
            row.value=a;
            row.hex=QString::number(a,16);
            row.binary=QString::number(a,2);
        } else {
            const quint16 b=step==2?r.values[i+1]:0;
            const quint32 raw=step==2 ? (quint32(a)<<16)|b : a;
            row.hex=QString("%1").arg(raw,step*4,16,QChar('0')).toUpper();
            row.binary=QString("%1").arg(raw,step*16,2,QChar('0'));
            quint32 word=raw;
            if (step==2) {
                if (format.order==Order::CDAB || format.order==Order::DCBA) word=(word<<16)|(word>>16);
                if (format.order==Order::BADC || format.order==Order::DCBA)
                    word=((word&0xff00ff00u)>>8)|((word&0x00ff00ffu)<<8);
            }
            double value=word;
            if (format.type==Type::Int16 && (word&0x8000)) value-=65536.;
            if (format.type==Type::Int32 && (word&0x80000000u)) value-=4294967296.;
            if (format.type==Type::Float32) {
                float f;
                static_assert(sizeof f==sizeof word,"32-bit float required");
                std::memcpy(&f,&word,sizeof f);
                value=f;
            }
            value=value*format.gain+format.bias;
            if (std::isfinite(value)) row.value=value;
        }
        rows.append(row);
    }
    return rows;
}

QByteArray table(const Query &q,const QVector<Row> &rows,const Format &fmt,qint64 time) {
    QByteArray data="timestamp_ms,unit,function,address,hex,binary,format,order,gain,bias,value\r\n";
    const char *types[]={"UInt16","Int16","UInt32","Int32","Float32"};
    const char *orders[]={"ABCD","BADC","CDAB","DCBA"};
    for(const auto &row:rows) {
        data+=QByteArray::number(time)+','+QByteArray::number(q.unit)+','+QByteArray::number(q.function)
            +','+QByteArray::number(row.address)+",0x"+row.hex.toLatin1()+",0b"+row.binary.toLatin1()+',';
        if (q.bits()) data+="Bit,,1,0,";
        else {
            data+=types[int(fmt.type)];
            data+=',';
            if (fmt.width()==2) data+=orders[int(fmt.order)];
            data+=','+QByteArray::number(fmt.gain,'g',15)+','+QByteArray::number(fmt.bias,'g',15)+',';
        }
        if (row.value) data+=QByteArray::number(*row.value,'g',17);
        data+="\r\n";
    }
    return data;
}

QByteArray simulate(const Query &q,int tick,int exception) {
    if (!q.error().isEmpty()) return {};
    QByteArray data;
    data.append(char(q.unit));
    data.append(char(q.function|(exception?0x80:0)));
    if (exception) return checked(data+char(exception));
    data.append(char(q.payloadSize()));
    if (q.bits()) {
        data.append(QByteArray(q.payloadSize(),0));
        for (int j=0;j<q.count;++j) {
            if (((q.start+j+tick/3)%5)<2)
                data[3+j/8]=char(quint8(data.at(3+j/8))|(1<<(j%8)));
        }
    } else {
        for (int j=0;j<q.count;++j) {
            const int addr=q.start+j;
            const double phase=tick*0.147+addr*0.825+q.unit*0.1;
            const int signal=qRound(49*std::sin(phase)+17*std::cos(phase*2.46)+7*std::sin(phase*4.9));
            append16(data, (q.function==3 ? 352 : 1180)+30*(addr%24)+signal);
        }
    }
    return checked(data);
}
}
