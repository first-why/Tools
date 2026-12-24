#pragma once
#include "protocol.h"
#include <array>

namespace watch {
enum class State { Normal, Low, High };
struct Rule {
    QString name,unit;
    bool enabled=false;
    double low=0,high=50,gap=1;
    bool valid() const;
};
struct Stats {
    quint64 count=0;
    double current=0,minimum=0,maximum=0,mean=0,m2=0,squares=0;
    State state=State::Normal;
    bool evaluated=false;
    double stddev() const;
    double rms() const;
    void add(double sample);
};
struct Event {
    int channel=0;
    qint64 ms=0;
    double value=0;
    State state=State::Normal;
    Rule rule;
};

class Monitor {
public:
    static constexpr int Channels=8, MaxEvents=1000;
    bool configure(int index,const Rule &rule);
    const Rule &rule(int index) const { return rules.at(size_t(index)); }
    const Stats &stats(int index) const { return summary.at(size_t(index)); }
    const std::deque<Event> &events() const { return recent; }
    void feed(const QVector<wire::Sample> &samples);
    quint64 eventNumber() const { return serial; }
    void clearEvents() { recent.clear();++serial; }
    void reset();
    int alarms() const;
    QByteArray statistics() const;
    QByteArray eventLog() const;
    QByteArray save() const;
    bool load(const QByteArray &bytes);
private:
    std::array<Rule,Channels> rules;
    std::array<Stats,Channels> summary;
    std::deque<Event> recent;
    quint64 serial=0;
};
QString description(State state);
}
