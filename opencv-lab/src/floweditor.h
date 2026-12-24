#pragma once
#include "algorithms.h"
#include "preview.h"
#include "ui.h"
#include <QDialog>
#include <QListWidget>
#include <QTimer>

class FlowEditor final : public QDialog {
    Q_OBJECT
public:
    FlowEditor(QWidget *parent,const QImage &previewImage,const lab::Pipeline &pipeline);
    lab::Pipeline steps() const {return draft;}
    bool busy() const {return timer.isActive() || running || waiting;}
private:
    void rebuild(int at);
    void pick(int at);
    void moveStep(int direction);
    void schedule();
    void compute();
    QImage input;
    lab::Pipeline draft;
    QListWidget *list;
    QPushButton *up,*down,*remove,*append,*apply,*next;
    QLabel *title,*timing,*sizeText,*state,*count;
    QVBoxLayout *params;
    Preview *display;
    QComboBox *catalog;
    QTimer timer;
    quint64 revision=0;
    bool running=false,waiting=false;
};
