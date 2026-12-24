#include "monitor.h"
#include <QJsonArray>
#include <QJsonDocument>
#include <QJsonObject>
#include <cmath>
#include <limits>

namespace watch {
namespace {
QByteArray number(double v) {return QByteArray::number(v,'g',17);}
QByteArray quoted(QString s) {
    const auto trimmed=s.trimmed();
    if (!trimmed.isEmpty() && QString("=+-@").contains(trimmed.front())) s.prepend('\'');
    return '"'+s.replace("\"","\"\"").toUtf8()+'"';
}
QByteArray fields(int index,const Rule &r) {
    return "CH"+QByteArray::number(index+1)+','+quoted(r.name)+','+quoted(r.unit)+',';
}
QByteArray limits(const Rule &r) {
    if (!r.enabled) return ",,";
    return number(r.low)+','+number(r.high)+','+number(r.gap);
}
}
bool Rule::valid() const {
    auto ok=[](const QString &s,int max){
        if (s.size()>max) return false;
        for (const auto ch:s) if(ch.category()==QChar::Other_Control) return false;
        return true;
    };
    return ok(name,20) && ok(unit,10) && std::isfinite(low) && std::isfinite(high) &&
        std::isfinite(gap) && std::abs(low)<=1e9 && std::abs(high)<=1e9 && gap>=0 && gap<=1e9 &&
        low<high && gap<=(high-low)/2.;
}

void Stats::add(double v) {
    current=v;
    if (!count) minimum=maximum=v;
    minimum=qMin(minimum,v);
    maximum=qMax(maximum,v);
    ++count;
    const double delta=v-mean;
    mean+=delta/double(count);
    m2+=delta*(v-mean);
    squares+=v*v;
}
double Stats::stddev() const {return count?std::sqrt(qMax(0.,m2)/double(count)):0;}
double Stats::rms() const {return count?std::sqrt(squares/double(count)):0;}

bool Monitor::configure(int i,const Rule &r) {
    if (i<0 || i>=Channels || !r.valid()) return false;
    rules[size_t(i)]=r;
    summary[size_t(i)].state=State::Normal;
    summary[size_t(i)].evaluated=false;
    return true;
}
void Monitor::feed(const QVector<wire::Sample> &samples) {
    for (const auto &sample:samples) {
        const int n=qMin(Channels,int(sample.y.size()));
        for (int i=0;i<n;++i) {
            const double v=sample.y[i];
            if (!std::isfinite(v) || qAbs(v)>1e100) continue;
            auto &s=summary[size_t(i)];
            s.add(v);
            const auto &r=rules[size_t(i)];
            if (!r.enabled) continue;
            s.evaluated=true;
            State next=State::Normal;
            if (v<r.low) next=State::Low;
            else if (v>r.high) next=State::High;
            else if (s.state==State::High && v>r.high-r.gap) next=State::High;
            else if (s.state==State::Low && v<r.low+r.gap) next=State::Low;
            if (next==s.state) continue;
            s.state=next;
            recent.push_back({i,sample.ms,v,next,r});
            if (recent.size()>MaxEvents) recent.pop_front();
            ++serial;
        }
    }
}
void Monitor::reset() {
    summary.fill(Stats{});
    clearEvents();
}
int Monitor::alarms() const {
    int n=0;
    for (const auto &s:summary) if(s.state!=State::Normal) ++n;
    return n;
}
QString description(State s) {
    return s==State::High?"高于上限":s==State::Low?"低于下限":"正常";
}
QByteArray Monitor::statistics() const {
    QByteArray data="\xef\xbb\xbf" "channel,name,unit,count,last,min,max,mean,rms,stddev,low,high,hysteresis,state\r\n";
    for (int i=0;i<Channels;++i) {
        const auto &s=stats(i);
        const auto &r=rule(i);
        if(!s.count) continue;
        data+=fields(i,r)+QByteArray::number(s.count)+','+number(s.current)+','+number(s.minimum)+','
            +number(s.maximum)+','+number(s.mean)+','+number(s.rms())+','+number(s.stddev())+','
            +limits(r)+','+(r.enabled?(s.evaluated?description(s.state).toUtf8():QByteArray("pending")):QByteArray("off"))+"\r\n";
    }
    return data;
}
QByteArray Monitor::eventLog() const {
    QByteArray data="\xef\xbb\xbf" "timestamp_ms,channel,name,unit,event,value,low,high,hysteresis\r\n";
    for (const auto &e:recent) {
        data+=QByteArray::number(e.ms)+','+fields(e.channel,e.rule)
            +(e.state==State::Normal?QString("恢复正常"):description(e.state)).toUtf8()+','
            +number(e.value)+','+limits(e.rule)+"\r\n";
    }
    return data;
}
QByteArray Monitor::save() const {
    QJsonArray list;
    for (const auto &r:rules) list.append(QJsonObject{{"name",r.name},{"unit",r.unit},{"enabled",r.enabled},
        {"low",r.low},{"high",r.high},{"hysteresis",r.gap}});
    return QJsonDocument(QJsonObject{{"schema","SerialMaster.monitor/1"},{"channels",list}}).toJson();
}
bool Monitor::load(const QByteArray &bytes) {
    if (bytes.size()>65536) return false;
    const auto root=QJsonDocument::fromJson(bytes).object();
    const auto list=root["channels"].toArray();
    if (root["schema"].toString()!="SerialMaster.monitor/1" || list.size()!=Channels) return false;
    std::array<Rule,Channels> pending;
    const auto nan=std::numeric_limits<double>::quiet_NaN();
    for (int i=0;i<Channels;++i) {
        const auto obj=list.at(i).toObject();
        if (!obj["name"].isString() || !obj["unit"].isString() || !obj["enabled"].isBool()) return false;
        Rule r{obj["name"].toString(),obj["unit"].toString(),obj["enabled"].toBool(),obj["low"].toDouble(nan),
               obj["high"].toDouble(nan),obj["hysteresis"].toDouble(nan)};
        if (!r.valid()) return false;
        pending[size_t(i)]=r;
    }
    for (int i=0;i<Channels;++i) configure(i,pending[size_t(i)]);
    return true;
}
}
