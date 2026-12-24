#pragma once
class QWidget;
class QPushButton;
namespace ui {
enum class Topic { Compare=0, Regions=2, Analyzer=5, Calibration=7 };
QPushButton *guideButton(QWidget *owner,Topic section);
}
