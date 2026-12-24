#pragma once
#include "monitor.h"
#include <QDialog>
class QDoubleSpinBox;
class QTableWidget;
class QLineEdit;
class QCheckBox;
class QLabel;
class QComboBox;

class MonitorWindow final:public QDialog {
    Q_OBJECT
public:
    MonitorWindow(QWidget *parent,watch::Monitor &monitor);
    void refresh();
private:
    void edit(int row);
    void applyRule();
    void exportFile(int kind);
    void openProfile();
    void events();
    watch::Monitor &model;
    QTableWidget *meters,*history;
    QComboBox *pick;
    QLineEdit *name,*unit;
    QCheckBox *enabled;
    QDoubleSpinBox *low,*high,*gap;
    QLabel *state,*info,*counter;
    quint64 seen=0;
};
