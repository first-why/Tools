#pragma once
#include "session.h"
#include <QTabWidget>

class Window : public QWidget {
    Q_OBJECT
public:
    Window();
    Session *addSession(bool demo=false);
    Session *current() const;
    bool playFile(const QString &path);
protected:
    void closeEvent(QCloseEvent *event) override;
private:
    void closeTab(int index);
    void checksumDialog();
    QTabWidget *tabs;
};
