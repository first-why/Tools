#pragma once
#include <QTableWidget>
#include <QHeaderView>
#include <QSaveFile>
#include "ui.h"

namespace ui {
inline QTableWidget *table(const QStringList &names) {
    auto *view=new QTableWidget(0,int(names.size()));
    view->setHorizontalHeaderLabels(names);
    view->setEditTriggers(QAbstractItemView::NoEditTriggers);
    view->setSelectionBehavior(QAbstractItemView::SelectRows);
    view->setSelectionMode(QAbstractItemView::SingleSelection);
    view->setAlternatingRowColors(true);
    view->setShowGrid(false);
    view->setHorizontalScrollMode(QAbstractItemView::ScrollPerPixel);
    view->verticalHeader()->hide();
    view->verticalHeader()->setDefaultSectionSize(32);
    view->horizontalHeader()->setSectionResizeMode(QHeaderView::Stretch);
    view->horizontalHeader()->setMinimumSectionSize(76);
    return view;
}
inline void cell(QTableWidget *view,int row,int col,const QString &str,QColor color={}) {
    auto *item=view->item(row,col);
    if (!item) {
        item=new QTableWidgetItem;
        item->setTextAlignment(Qt::AlignCenter);
        view->setItem(row,col,item);
    }
    if(item->text()!=str) {item->setText(str);item->setToolTip(str.toHtmlEscaped());}
    const auto brush=color.isValid()?QBrush(color):QBrush();
    if(item->foreground()!=brush) item->setForeground(brush);
}
inline bool writeFile(const QString &path,const QByteArray &bytes) {
    QSaveFile file(path);
    return file.open(QIODevice::WriteOnly) && file.write(bytes)==bytes.size() && file.commit();
}
inline QString numeric(double n,int digits=3) {
    if (qAbs(n)>=1e9 || (n!=0 && qAbs(n)<1e-4)) return QString::number(n,'g',6);
    return QString::number(n,'f',digits);
}
}
