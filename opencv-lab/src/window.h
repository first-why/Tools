#pragma once
#include "algorithms.h"
#include "preview.h"
#include "inspectionpage.h"
#include <QStackedLayout>
#include "ui.h"
#include <QFutureWatcher>
#include <QListWidget>
#include <QLineEdit>
#include <QPlainTextEdit>
#include <QTimer>

class Window : public QWidget {
    Q_OBJECT
public:
    Window();
    bool open(const QString &path);
    void showInspection(bool active);
    inspect::Page *inspection() const {return station;}
    bool setSteps(const lab::Pipeline &steps);
    lab::Pipeline steps() const;
    lab::Result result() const { return latest; }
    bool busy() const { return timer.isActive() || running || waiting || station->busy() || transferring; }
    static QString saveOne(const QImage &input, const lab::Pipeline &steps, const QString &path);
private:
    QWidget *library();
    QWidget *parameters();
    QWidget *view();
    void load(QImage im,QString name);
    void updateList();
    void choose(lab::Step step);
    void buildParams();
    void change();
    void schedule();
    void render();
    void pin();
    void refreshImages();
    void commit();
    void undo();
    void savePreset();
    void loadPreset();
    void exportImage();
    void batch();
    void writeCode();
    void toInspection();
    QStackedLayout *pages;
    QWidget *experiment;
    inspect::Page *station;
    bool transferring=false;
    void notify(const QString &msg);

    QImage original,input,fixed;
    QString name,fixedName;
    lab::Result latest;
    lab::Step active;
    lab::Pipeline prefix;
    QTimer timer;
    quint64 revision=0;
    bool running=false,waiting=false;
    QLineEdit *filter;
    QComboBox *groups;
    QListWidget *algorithms;
    QVBoxLayout *params;
    QLabel *title,*stepInfo,*stats,*footer,*sizeInfo,*mag,*count;
    QPushButton *previous,*add,*pinButton,*exportBtn,*batchBtn,*reset;
    QPlainTextEdit *source;
    Preview *preview;
};
