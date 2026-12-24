#pragma once
#include "inspectionview.h"
#include "ui.h"
#include <QCheckBox>
#include <QDoubleSpinBox>
#include <QListWidget>
#include <QSpinBox>
#include <QTimer>

namespace inspect {
class Page final : public QWidget {
    Q_OBJECT
public:
    Page();
    bool open(const QString &path);
    void load(QImage image,const QString &name);
    void demo(bool intact);
    bool busy() const { return timer.isActive() || running || waiting; }
    Settings settings() const;
    void apply(const Settings &s);
    Result result() const {return last;}
signals:
    void labRequested();
    void sendImage(QImage source,QString name);
    void loadPath(QString path);
private:
    QWidget *editor();
    QWidget *canvasPanel();
    QWidget *resultsPanel();
    void schedule();
    void analyzeNow();
    void refresh();
    void choose(int i);
    void populate();
    void detail(int i);
    void table();
    void savePreset();
    void exportFiles(bool multiple);
    void resetRoi();
    void updateLimits();
    void resizeEvent(QResizeEvent *) override;
    Distribution *distribution=nullptr;
    QWidget *chartArea=nullptr;
    QPushButton *ruler;

    QImage image;
    QString name;
    Result last;
    QRectF roi{0,0,1,1};
    QTimer timer;
    quint64 revision=0;
    bool editing=true,running=false,waiting=false,untouchedDemo=false;
    int autoValue=125;
    int selected=-1;
    Viewer *viewer;
    Histogram *histogram;
    QComboBox *mode,*segmentation,*foreground;
    QSpinBox *rows,*cols,*minCount,*maxCount,*minPixels,*threshold,*openRadius,*closeRadius;
    QSpinBox *minArea,*maxArea,*holes,*minHolePixels,*minRoundness;
    QDoubleSpinBox *scale;
    QCheckBox *border;
    QWidget *gridOptions,*counts;
    QPushButton *draw,*resetBox,*good,*cells,*marked,*exportBtn,*batchBtn,*tableBtn;
    QPushButton *onlyBad,*everything,*locate,*copy;
    QLabel *sourceInfo,*pixelInfo,*zoomInfo,*roiInfo,*status,*title,*summary,*elapsed;
    QLabel *found,*passed,*missing,*failed,*note,*metrics,*partTitle,*thumb,*partInfo;
    QListWidget *list;
};
}
