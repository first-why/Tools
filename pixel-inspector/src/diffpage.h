#pragma once
#include "diffview.h"
#include "ui.h"
#include <QListWidget>
#include <QSpinBox>
#include <QTableWidget>
#include <QTimer>

namespace pi {
class DiffPage : public QWidget {
    Q_OBJECT
public:
    DiffPage();
    ~DiffPage() override;
    void setSources(QImage a,QString nameA,QImage b,QString nameB,bool demo=false);
    void setRecipe(const Recipe &r);
    Recipe recipe() const;
    Comparison result() const {return out;}
    bool busy() const {return timer.isActive() || running || pending || aligning;}
    bool openRecipe(const QString &path);
signals:
    void analyzePage();
    void loadFile(QString path,int index);
    void loadPair(QString first,QString second);
    void demoPair(bool identical);
    void inspectAt(QPoint a,QPoint b);
private:
    QWidget *settingsPanel();
    QWidget *imagePanel();
    QWidget *measurements();
    void schedule();
    void compute();
    void present();
    void setTool(int index);
    void addZone(const Selection &s);
    void refreshZones();
    void editZone();
    void removeZone();
    void saveRecipe();
    void smartShift();
    void focus(int index,bool zoom);
    void details();
    void report(bool batch);
    void readPoint(QPoint point);
    void message(const QString &text);
    QImage a,b;
    QString nameA,nameB;
    QVector<Zone> regions;
    Comparison out;
    QTimer timer;
    bool editing=true,running=false,pending=false,aligning=false;
    quint64 serial=0;
    Cancel stop;
    DiffView *view;
    QComboBox *metric,*layerMode;
    QSpinBox *threshold,*minimum,*allowed,*dx,*dy;
    QPushButton *save,*batchBtn,*autoShift,*reportBtn,*zoneEdit,*zoneRemove,*areas,*go,*probe;
    QVector<QPushButton *> modes;
    QLabel *info,*status,*changeCount,*area,*percent,*peak,*mae,*rmse,*psnr,*elapsed;
    QLabel *point,*footer,*zoomLabel,*sampleA,*sampleB,*position,*empty,*regionStats;
    QListWidget *zones;
    QTableWidget *spots;
};
}
