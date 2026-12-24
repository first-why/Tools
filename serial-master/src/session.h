#pragma once
#include "plot.h"
#include "monitor.h"
class MonitorWindow;
#include "ui.h"
#include <QCheckBox>
#include <QDoubleSpinBox>
#include <QElapsedTimer>
#include <QLineEdit>
#include <QPlainTextEdit>
#include <QSerialPort>
#include <QSpinBox>
#include <QTimer>

class Session : public QWidget {
    Q_OBJECT
public:
    enum class State { Idle, Simulation, Connected, Playback };
    explicit Session(bool demo,QWidget *parent=nullptr);
    ~Session() override;
    void disconnectPort();
    void refreshPorts();
    void leaveTerminal();
    const watch::Monitor &monitor() const { return stats; }
    void exportLog(bool json);
    void exportSamples();
    void startReplay(wire::Records rows,const wire::Config &c);
    QString caption() const;
    State state() const { return mode; }
    const wire::History &history() const { return records; }
    const wire::Samples &samples() const { return plot->samples(); }
    void message(const QString &msg);
signals:
    void changed();
    void commandsChanged();
public slots:
    void updateCommands();
private:
    QWidget *options();
    QWidget *scopePanel();
    QWidget *logPanel();
    QWidget *sender();
    void toggle();
    void entered(State state);
    void stopRepeating();
    void setCycle(bool on);
    void sendOnce();
    void transmit(const QByteArray &data);
    void remember();
    void command(int index);
    void storeCommand();
    void removeCommand();
    void replayTick();
    void readPort();
    void accept(const wire::Record &r);
    void clear();
    void renderLog();
    void updateCounters();
    bool applyDecoder();
    void updatePreview();
    qint64 now() const;
    void generate();
    QComboBox *port,*baud,*bits,*parity,*stop,*flow,*format,*field,*endian,*check,*viewAs,*direction,*encoding,*ending,*txCheck,*saved,*speed;
    QSpinBox *length,*offset,*channels,*period;
    QDoubleSpinBox *gain;
    QLineEdit *headerText,*search;
    QCheckBox *automatic,*timestamp,*cycle,*rotate;
    QPlainTextEdit *log;
    QComboBox *payload;
    QPushButton *connectBtn,*rescan,*send,*saveCmd,*delCmd,*hold,*pausePlot,*apply,*replayPause;
    QLabel *notice,*rxCount,*txCount,*linkState,*errors,*windowLabel,*txInfo,*status,*replayStatus,*alarmCount;
    QWidget *custom,*playBar;
    Plot *plot;
    watch::Monitor stats;
    MonitorWindow *monitorWindow=nullptr;
    std::array<QLabel *,3> channelNames{},latest{},averages{};
    QWidget *portForm;
    QSerialPort serial;
    wire::Decoder decoder;
    wire::Config config;
    wire::History records;
    wire::Records playback;
    State mode=State::Idle;
    QElapsedTimer uptime;
    QTimer demoTimer,cycleTimer,uiTimer,replayTimer;
    quint64 index=0,received=0,sent=0,baseRx=0;
    qint64 startMs=0,lastRate=0,rate=0;
    size_t nextEvent=0;
    int nextCommand=0;
    bool repaintLog=false,replaying=false;
    QString currentName;
};
