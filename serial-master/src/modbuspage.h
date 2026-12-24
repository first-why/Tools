#pragma once
#include "registers.h"
#include "traffic.h"
#include "ui.h"
#include <QSerialPort>
#include <QElapsedTimer>
#include <QTimer>

class QTableWidget;
class QPlainTextEdit;
class QSpinBox;
class QDoubleSpinBox;
class Plot;
class ModbusPage final:public QWidget {
    Q_OBJECT
public:
    explicit ModbusPage(QWidget *parent=nullptr);
    ~ModbusPage() override;
    void enter();
    void leave();
    bool connected() const { return port.isOpen(); }
    const rtu::Registers &dataSet() const {return bank;}
    int completed() const {return successes;}
    int failed() const {return timeouts+errors;}
signals:
    void back();
private:
    QWidget *controls();
    QWidget *values();
    QWidget *diagnostics();
    void wireControls();
    void scan();
    void togglePort();
    void closePort();
    bool simulated() const;
    rtu::Query query() const;
    rtu::Format format() const;
    QString problem() const;
    void updateButtons();
    void changeSource();
    void changeQuery();
    void changeFormat();
    void clearData();
    void clearHistory();
    void resetCounters();
    void updateCounters();
    void status(const QString &text,bool error=false);
    void fillExample();
    void startLoop();
    void stopLoop();
    void readOnce();
    void receive(const QByteArray &part);
    void expired();
    void complete(bool ok,const QString &text);
    void showTable(bool resetGraph);
    void showTrend(bool resetGraph);
    void exportCsv(bool trace);
    QComboBox *source,*baud,*parity,*stopBits,*fault,*function,*type,*order;
    QSpinBox *unit,*start,*count,*period,*timeout,*digits;
    QDoubleSpinBox *gain,*bias;
    QWidget *portForm,*demoForm,*interpretation;
    QPushButton *scanButton,*openPort,*read,*poll,*exportButton,*reset;
    QLabel *message,*state,*tableTitle,*latest,*selected,*stats,*latency,*total,*good,*bad,*missed,*quality,*replyStatus,*statusBar;
    QTableWidget *grid;
    QPlainTextEdit *tx,*rx;
    Plot *plot;
    QSerialPort port;
    rtu::Reader reader;
    rtu::Registers bank;
    rtu::Traffic traffic;
    TrafficWindow *logWindow=nullptr;
    QTimer deadline,again,delivery;
    QElapsedTimer elapsed,silence;
    qint64 completedMs=0;
    QByteArray received;
    bool waiting=false,running=false,firstVisit=true;
    int tick=0,successes=0,errors=0,timeouts=0;
};
