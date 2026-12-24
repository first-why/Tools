#pragma once
#include "guide.h"
#include <QApplication>
#include <QComboBox>
#include <QFrame>
#include <QHBoxLayout>
#include <QLabel>
#include <QMenu>
#include <QPainter>
#include <QPushButton>
#include <QScrollArea>
#include <QSettings>
#include <QToolTip>
#include <QVBoxLayout>
#include <QWidget>

namespace ui {
QString product();
QColor accent();
QColor text();
QColor muted();
QColor surface();
QColor canvas();
QColor line();
bool light();
void theme(bool bright);
void init(const QString &name);
QFont mono(int pixels = 13, bool bold = false);
QPixmap logo(int size);
QIcon glyph(const QString &name, QColor color = {});
QPushButton *button(const QString &text, const QString &icon = {},
                    const QString &kind = {}, const QString &tip = {});
QLabel *label(const QString &text, const QString &kind = {});
QFrame *panel(const QString &kind = "panel");
QFrame *divider(bool vertical = false);
QHBoxLayout *row(QWidget *parent = nullptr, int margin = 0, int gap = 8);
QVBoxLayout *col(QWidget *parent = nullptr, int margin = 0, int gap = 8);
QScrollArea *scroll(QWidget *contents);
QHBoxLayout *header(QVBoxLayout *layout, const QString &tagline);
QPushButton *navigation(QHBoxLayout *layout,bool second);
void finishHeader(QHBoxLayout *layout,QWidget *owner,Topic topic);
void compact(QWidget *w);
QString imageFilter();
QImage read(const QString &path, QString *error);
}
