#pragma once
#include "session.h"
#include <QTabWidget>
#include <QStackedLayout>
#include "modbuspage.h"

class Window : public QWidget {
    Q_OBJECT
public:
    Window();
    void showModbus(bool on);
    ModbusPage *modbus() const {return reader;}
    Session *addSession(bool demo=false);
    Session *current() const;
    bool playFile(const QString &path);
protected:
    void closeEvent(QCloseEvent *event) override;
private:
    void closeTab(int index);
    void checksumDialog();
    QTabWidget *tabs;
    QStackedLayout *stack;
    QWidget *terminal;
    ModbusPage *reader;
};
