#pragma once
#include "analysis.h"
#include "canvas.h"
#include "charts.h"
#include "diffpage.h"
#include <QStackedLayout>
#include "ui.h"
#include <QFutureWatcher>
#include <QSplitter>
#include <QTimer>

class Window : public QWidget {
    Q_OBJECT
public:
    Window();
    ~Window() override;
    bool open(const QString &path, int index=0);
    void load(const QImage &im, QString name, int index);
    bool saveData(const QString &path) const;
    bool busy() const { return computing || comparison->busy(); }
    pi::DiffPage *diff() const {return comparison;}
    void showComparison(bool second);
    pi::Stats results() const { return stats; }
    Selection region() const { return selected; }
private:
    void demo(bool pair,bool identical=false);
    QStackedLayout *pages;
    QWidget *analyzer;
    pi::DiffPage *comparison;
    void choose(int index);
    void focusImage(int index);
    void hidePair();
    void fit();
    void refresh();
    void select(const Selection &s);
    void inspect(QPoint pt);
    void compute();
    void drawStats();
    void showLine();
    void exportAs(bool png);
    void calibrate();
    void locate();
    void changeDisplay();
    QWidget *inspector();
    QWidget *toolbar();
    void hint(const QString &msg);
    struct Source {
        QImage image,display;
        QString name;
        Canvas *view = nullptr;
    } src[2];
    int current=0;
    bool linked=true, computing=false;
    Selection selected;
    pi::Stats stats;
    QPoint pos;
    double pitch=0.;
    QPolygon section;
    QVector<QPoint> samples;
    QVector<int> values;
    quint64 generation=0;
    pi::Cancel stop;
    QSplitter *images;
    QPushButton *freeze,*sync,*remove,*stretch,*exportBtn,*chooseA,*chooseB;
    QLabel *meta,*message,*zoom,*coordinates,*rgb,*hsv,*gray,*swatch,*other;
    QLabel *summary,*low,*high,*mean,*dev,*distance,*target,*sampleCount;
    QComboBox *axis;
    Loupe *loupe;
    Chart *hist,*curve;
    QTimer lineTimer;
    QString normalHint;
};
