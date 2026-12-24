#pragma once
#include "rtu.h"
#include <QDialog>
class QCheckBox;
class QTableWidget;
class QPlainTextEdit;
class QLabel;

namespace rtu {
struct Transaction {
    qint64 time=0,ms=0;
    Query request;
    QByteArray received;
    bool ok=false;
    QString status;
};
class Traffic {
public:
    static constexpr int Limit=500;
    void append(const Transaction &entry);
    void clear() { entries.clear(); }
    int size() const { return int(entries.size()); }
    const Transaction &newest(int offset) const { return entries.at(entries.size()-1-size_t(offset)); }
    QByteArray csv(bool errorsOnly) const;
private:
    std::deque<Transaction> entries;
};
}

class TrafficWindow final:public QDialog {
    Q_OBJECT
public:
    TrafficWindow(QWidget *parent,rtu::Traffic &log);
    void reload();
    void append(bool droppedError);
private:
    void insert(int row,const rtu::Transaction &entry);
    void details();
    void stats();
    void exportRows();
    rtu::Traffic &records;
    QTableWidget *table;
    QCheckBox *failures,*follow;
    QPlainTextEdit *tx,*rx;
    QLabel *count,*info;
};
