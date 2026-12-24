#pragma once
class QWidget;
class QPushButton;
namespace ui {
enum class Topic { Inspection=0, Reports=4, Lab=6, Steps=7 };
QPushButton *guideButton(QWidget *owner,Topic section);
}
