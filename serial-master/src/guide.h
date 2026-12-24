#pragma once
class QWidget;
class QPushButton;
namespace ui {
enum class Topic { Terminal=0, Decoder=2, Monitor=4, Modbus=6, Traffic=8, Checksum=9 };
QPushButton *guideButton(QWidget *owner,Topic section);
}
