#include "ui.h"
#include "guide.h"
#include <QFileInfo>
#include <QProxyStyle>
#include <QStyleOption>
#include <QImageReader>
#include <QMessageBox>
#include <QPainterPath>
#include <QScreen>
#include <QStyleFactory>
#include <QWindow>

static void loadArtwork() { Q_INIT_RESOURCE(controls); }

namespace {
// Use vector chevrons so spin and combo boxes stay crisp at fractional DPI.
class ControlStyle : public QProxyStyle {
public:
    ControlStyle() : QProxyStyle(QStyleFactory::create("Fusion")) {}
    void drawPrimitive(PrimitiveElement what,const QStyleOption *option,QPainter *p,
                       const QWidget *widget=nullptr) const override {
        if (what==PE_IndicatorArrowDown || what==PE_IndicatorArrowUp ||
            what==PE_IndicatorSpinUp || what==PE_IndicatorSpinDown || what==PE_IndicatorTabClose) {
            if (option->rect.width()<5 || option->rect.height()<4) return;
            p->save();
            p->setRenderHint(QPainter::Antialiasing);
            p->translate(option->rect.center());
            p->setPen(QPen(option->palette.color(QPalette::PlaceholderText),1.5,Qt::SolidLine,Qt::RoundCap,Qt::RoundJoin));
            if (what==PE_IndicatorTabClose) {
                p->drawLine(-4,-4,4,4);
                p->drawLine(4,-4,-4,4);
            } else {
                int sign=(what==PE_IndicatorArrowUp || what==PE_IndicatorSpinUp) ? -1 : 1;
                p->drawLine(-3,-sign,0,2*sign);
                p->drawLine(0,2*sign,3,-sign);
            }
            p->restore();
            return;
        }
        QProxyStyle::drawPrimitive(what,option,p,widget);
    }
};
}
namespace ui {
static bool brightMode = false;
QString product() { return "OpenCVLab"; }
bool light() { return brightMode; }
QColor accent() { return light() ? QColor("#385f89") : QColor("#acc6e6"); }
QColor text() { return light() ? QColor("#222832") : QColor("#e5edf6"); }
QColor muted() { return light() ? QColor("#626f80") : QColor("#99abbe"); }
QColor surface() { return light() ? QColor("#ffffff") : QColor("#171e29"); }
QColor line() { return light() ? QColor("#e0e4e9") : QColor("#2b3646"); }
QColor canvas() { return light() ? QColor("#f4f5f7") : QColor("#0d121b"); }

QFont mono(int pixels, bool bold) {
    QFont f;
    f.setFamilies({"Cascadia Mono", "Consolas", "DejaVu Sans Mono", "Microsoft YaHei UI"});
    f.setStyleHint(QFont::Monospace);
    f.setPixelSize(pixels);
    f.setBold(bold);
    return f;
}

QPixmap logo(int size) {
    QPixmap pix(size, size);
    pix.fill(Qt::transparent);
    QPainter p(&pix);
    p.setRenderHint(QPainter::Antialiasing);
    p.scale(size / 48., size / 48.);
    QLinearGradient grad(0, 0, 48, 48);
    grad.setColorAt(0, QColor("#374252"));
    grad.setColorAt(1, QColor("#19212d"));
    p.setPen(Qt::NoPen);
    p.setBrush(grad);
    p.drawRoundedRect(QRectF(1, 1, 46, 46), 12, 12);
    const QColor ink("#ffffff");
    p.setPen(QPen(ink, 3, Qt::SolidLine, Qt::RoundCap, Qt::RoundJoin));
    p.setBrush(Qt::NoBrush);
    p.drawEllipse(QPoint(24,15),8,8);
    p.drawEllipse(QPoint(16,29),8,8);
    p.drawEllipse(QPoint(32,29),8,8);
    p.setPen(Qt::NoPen);
    p.setBrush(ink);
    p.drawEllipse(QPoint(24,24),3,3);
    return pix;
}

QIcon glyph(const QString &name, QColor color) {
    if (name.isEmpty()) return {};
    if (!color.isValid()) color = text();
    QPixmap pix(48, 48);
    pix.fill(Qt::transparent);
    QPainter p(&pix);
    p.setRenderHint(QPainter::Antialiasing);
    p.scale(2, 2);
    p.setPen(QPen(color, 1.75, Qt::SolidLine, Qt::RoundCap, Qt::RoundJoin));
    auto l = [&](int x, int y, int a, int b) { p.drawLine(x, y, a, b); };
    auto box = [&](int x, int y, int w, int h) { p.drawRoundedRect(QRectF(x, y, w, h), 2, 2); };
    auto poly = [&](std::initializer_list<QPointF> pts) { p.drawPolyline(pts.begin(), int(pts.size())); };
    if (name == "open") {
        poly({{3,18},{3,5},{9,5},{12,8},{20,8},{20,10}});
        poly({{3,19},{6,11},{22,11},{19,19},{3,19}});
    } else if (name == "save") {
        l(12,3,12,15); poly({{7,10},{12,15},{17,10}}); poly({{4,15},{4,20},{20,20},{20,15}});
    } else if (name == "demo") {
        box(3,4,18,16); poly({{4,17},{10,11},{14,15},{17,12},{21,16}}); p.drawEllipse(QPoint(15,9),1,1);
    } else if (name == "plus" || name == "minus") {
        l(5,12,19,12); if (name == "plus") l(12,5,12,19);
    } else if (name == "reset") {
        p.drawArc(QRectF(4,4,16,16), 135*16, -300*16); poly({{3,3},{3,9},{9,9}});
    } else if (name == "compare") {
        box(2,4,20,16); l(12,2,12,22); l(6,9,6,15); l(18,9,18,15);
    } else if (name == "fit") {
        for (int x : {4,20}) for (int y : {4,20}) {
            l(x,y,x + (x==4 ? 5:-5),y); l(x,y,x,y + (y==4 ? 5:-5));
        }
    } else if (name == "theme") {
        p.drawEllipse(QPointF(12,12),8.5,8.5); p.setBrush(color); p.drawPie(QRectF(4,4,16,16),90*16,180*16);
    } else if (name == "help") {
        p.drawEllipse(QPoint(12,12),9,9); p.drawArc(QRectF(9,7,6,5),0,180*16);
        poly({{15,10},{12,13},{12,14}}); p.drawPoint(12,17);
    } else if (name == "copy") {
        box(8,8,12,13); poly({{15,5},{15,3},{4,3},{4,16},{5,16}});
    } else if (name == "play") {
        poly({{6,4},{20,12},{6,20},{6,4}});
    } else if (name == "pause") {
        box(5,4,4,16); box(15,4,4,16);
    } else if (name == "stop") {
        box(5,5,14,14);
    } else if (name == "trash") {
        l(4,6,20,6); l(9,3,15,3); poly({{6,6},{7,20},{17,20},{18,6}}); l(10,10,10,16); l(14,10,14,16);
    } else if (name == "grid") {
        box(3,3,18,18); for (int i : {9,15}) { l(i,3,i,21); l(3,i,21,i); }
    } else if (name == "send") {
        poly({{2,10},{22,3},{15,22},{11,14},{2,10}}); l(11,14,21,4);
    } else if (name == "pin") {
        poly({{9,4},{19,4},{17,6},{17,11},{20,15},{5,15},{9,11},{9,6},{7,4},{10,4}}); l(12,15,12,21);
    } else if (name == "wave") {
        poly({{2,12},{6,12},{9,4},{14,20},{17,12},{22,12}});
    } else if (name == "pan") {
        l(3,12,21,12); l(12,3,12,21);
        poly({{6,9},{3,12},{6,15}}); poly({{18,9},{21,12},{18,15}});
        poly({{9,6},{12,3},{15,6}}); poly({{9,18},{12,21},{15,18}});
    } else if (name == "rect") {
        box(3,5,18,14); p.fillRect(2,4,4,4,color); p.fillRect(18,16,4,4,color);
    } else if (name == "poly") {
        poly({{4,7},{15,3},{21,14},{10,21},{4,7}});
        for (QPoint c : {QPoint(4,7), QPoint(15,3), QPoint(21,14), QPoint(10,21)}) p.drawEllipse(c,1,1);
    } else if (name == "ruler") {
        poly({{3,16},{16,3},{21,8},{8,21},{3,16}});
        l(7,13,10,16); l(10,10,12,12); l(13,7,16,10);
    } else if (name == "angle") {
        poly({{17,4},{4,19},{21,19}}); p.drawArc(QRectF(-6,9,20,20),0,48*16);
    } else if (name == "target") {
        p.drawEllipse(QPoint(12,12),7,7); l(12,2,12,8); l(12,16,12,22); l(2,12,8,12); l(16,12,22,12);
    } else if (name == "code") {
        poly({{7,7},{2,12},{7,17}}); poly({{17,7},{22,12},{17,17}}); l(14,4,10,20);
    } else {
        p.drawEllipse(QPoint(12,12),4,4);
    }
    p.end();
    pix.setDevicePixelRatio(2.);
    QIcon icon(pix);
    icon.addPixmap(pix, QIcon::Active);
    return icon;
}

static void reIcon(QPushButton *btn) {
    bool primary = btn->property("kind").toString() == "primary";
    QColor col = primary ? QColor(light() ? "#ffffff" : "#0e1724") :
                 btn->isChecked() ? accent() : text();
    btn->setIcon(glyph(btn->property("symbol").toString(), col));
}
QPushButton *button(const QString &text, const QString &icon, const QString &kind, const QString &tip) {
    auto *b = new QPushButton(text);
    b->setProperty("kind", kind);
    b->setProperty("symbol", icon);
    b->setCursor(Qt::PointingHandCursor);
    b->setToolTip(tip);
    b->setIconSize(QSize(18, 18));
    if (text.isEmpty()) {
        b->setProperty("square", true);
        b->setFixedSize(34, 34);
        b->setAccessibleName(tip);
    }
    reIcon(b);
    QObject::connect(b, &QPushButton::toggled, b, [b]{ reIcon(b); });
    return b;
}
QLabel *label(const QString &text, const QString &kind) {
    auto *l = new QLabel(text);
    l->setTextFormat(Qt::PlainText);
    l->setProperty("kind", kind);
    if (kind == "mono" || kind == "value") l->setFont(mono(kind == "value" ? 17 : 13, kind == "value"));
    return l;
}
QFrame *panel(const QString &kind) {
    auto *f = new QFrame;
    f->setProperty("kind", kind);
    return f;
}
QFrame *divider(bool vertical) {
    auto *l = panel("divider");
    if (vertical) { l->setFixedSize(1,22); } else l->setFixedHeight(1);
    return l;
}
QHBoxLayout *row(QWidget *w, int margin, int gap) {
    auto *l = w ? new QHBoxLayout(w) : new QHBoxLayout;
    l->setContentsMargins(margin,margin,margin,margin);
    l->setSpacing(gap);
    return l;
}
QVBoxLayout *col(QWidget *w, int margin, int gap) {
    auto *l = w ? new QVBoxLayout(w) : new QVBoxLayout;
    l->setContentsMargins(margin,margin,margin,margin);
    l->setSpacing(gap);
    return l;
}
QScrollArea *scroll(QWidget *contents) {
    auto *a = new QScrollArea;
    a->setFrameShape(QFrame::NoFrame);
    a->setHorizontalScrollBarPolicy(Qt::ScrollBarAlwaysOff);
    a->setWidgetResizable(true);
    a->setWidget(contents);
    return a;
}
QHBoxLayout *header(QVBoxLayout *layout, const QString &tagline) {
    auto *h = panel("header");
    h->setFixedHeight(72);
    auto *items = row(h,0,6);
    items->setContentsMargins(17,0,15,0);
    auto *badge = label({});
    auto px = logo(76);
    px.setDevicePixelRatio(2.);
    badge->setPixmap(px);
    items->addWidget(badge);
    items->addWidget(label(product(),"brand"));
    items->addSpacing(5);
    items->addWidget(divider(true));
    auto *sub = label(tagline, "muted");
    sub->setSizePolicy(QSizePolicy::Ignored, QSizePolicy::Preferred);
    items->addWidget(sub,1);
    layout->addWidget(h);
    return items;
}
QPushButton *workspaces(QHBoxLayout *items,bool inspection) {
    auto *nav=row(nullptr,0,4);
    auto *station=button("工位检测","target","plain");
    auto *lab=button("算法实验","code","plain");
    station->setObjectName("toInspection");
    lab->setObjectName("toLab");
    auto *current=inspection?station:lab;
    current->setCheckable(true);current->setChecked(true);
    QObject::connect(current,&QPushButton::clicked,current,[current]{current->setChecked(true);});
    nav->addWidget(station);nav->addWidget(lab);
    items->insertLayout(4,nav);
    return inspection?lab:station;
}
void finishHeader(QHBoxLayout *items, QWidget *owner, bool inspection) {
    items->addWidget(divider(true));
    auto *mode = button({},"theme","plain","切换明暗主题");
    auto *about = guideButton(owner,inspection?Topic::Inspection:Topic::Lab);
    items->addWidget(mode);
    items->addWidget(about);
    QObject::connect(mode, &QPushButton::clicked, owner, []{
        theme(!light());
        QSettings().setValue("ui/light", light());
    });
}
void compact(QWidget *w) {
    const auto area = QGuiApplication::primaryScreen()->availableGeometry().size() - QSize(22,52);
    w->resize(w->size().boundedTo(area));
}
QString imageFilter() { return "图像 (*.png *.jpg *.jpeg *.bmp *.tif *.tiff *.webp *.pgm *.ppm);;所有文件 (*)"; }
QImage read(const QString &path, QString *error) {
    QImageReader reader(path);
    reader.setAutoTransform(true);
    const QSize s = reader.size();
    if (s.isValid() && (qint64(s.width()) * s.height() > 120000000 || s.width() > 1000000 || s.height() > 1000000)) {
        *error = "图像尺寸超过本工具的处理上限。请先裁剪或缩小。";
        return {};
    }
    auto img = reader.read();
    if (img.isNull()) *error = reader.errorString();
    img.setDevicePixelRatio(1.);
    return img;
}

void theme(bool bright) {
    brightMode = bright;
    QColor raised = bright ? QColor("#f5f6f8") : QColor("#222d3c");
    QColor hover = bright ? QColor("#edf0f4") : QColor("#324359");
    QColor tint = bright ? QColor("#eaf0f7") : QColor("#24354a");
    QPalette pal;
    for (auto role : {QPalette::WindowText, QPalette::Text, QPalette::ButtonText, QPalette::ToolTipText})
        pal.setColor(role,text());
    pal.setColor(QPalette::Window, canvas());
    pal.setColor(QPalette::Base, surface());
    pal.setColor(QPalette::AlternateBase, raised);
    pal.setColor(QPalette::Button, raised);
    pal.setColor(QPalette::ToolTipBase, raised);
    pal.setColor(QPalette::Highlight, accent());
    pal.setColor(QPalette::HighlightedText, bright ? Qt::white : QColor("#101825"));
    pal.setColor(QPalette::PlaceholderText, muted());
    for (auto role : {QPalette::WindowText,QPalette::Text,QPalette::ButtonText})
        pal.setColor(QPalette::Disabled,role,muted());
    qApp->setPalette(pal);
    QString css = R"css(
QFrame[kind="header"] { background: $panel; border-bottom: 1px solid $line; }
QFrame[kind="panel"] { background: $panel; border-radius: 9px; border: 1px solid $line; }
QFrame[kind="flat"] { background: $panel; }
QFrame[kind="inset"] { background: $raised; border-radius: 7px; }
QFrame[kind="divider"] { background: $line; }
QLabel { color: $text; background: transparent; }
QLabel[kind="brand"] { font: 600 22px "Segoe UI"; }
QLabel[kind="muted"] { color: $muted; }
QLabel[kind="tiny"] { color: $muted; font-size: 13px; }
QLabel[kind="title"] { font-size: 15px; font-weight: 600; }
QLabel[kind="strong"] { font-weight: 600; }
QLabel[kind="accent"] { color: $acc; font-weight: 600; }
QLabel[kind="value"] { color: $text; }
QLabel#verdict { font: bold 23px "Segoe UI"; border-radius: 8px; }
QLabel#verdict[ok="true"] { color: $pass; background: $passFill; }
QLabel#verdict[ok="false"] { color: $reject; background: $rejectFill; }
QLabel[kind="badge"] { color: $acc; background: $tint; padding: 3px 8px; border-radius: 5px; font-size: 12px; font-weight: 600; }
QPushButton { background: $panel; color: $text; padding: 6px 12px; border: 1px solid $line; border-radius: 6px; min-height: 20px; }
QFrame[kind="header"] QPushButton { padding: 6px 8px; }
QFrame[kind="header"] QPushButton[square="true"] { padding: 0; }
QPushButton[kind="plain"] { background: transparent; border-color: transparent; }
QPushButton[square="true"] { padding: 0; }
QPushButton[kind="compact"] { padding: 3px 7px; }
QPushButton:hover { background: $hover; border-color: $line; }
QPushButton:pressed, QPushButton:checked { color: $acc; background: $tint; border-color: $tint; }
QPushButton:focus, QComboBox:focus, QLineEdit:focus, QSpinBox:focus, QDoubleSpinBox:focus, QPlainTextEdit:focus { border-color: $acc; }
QPushButton[kind="primary"] { background: $solid; color: $ink; border-color: $solid; font-weight: 600; }
QPushButton[kind="primary"]:hover { background: $hot; border-color: $hot; }
QPushButton:disabled { background: $panel; color: $muted; border-color: $line; }
QPushButton::menu-indicator { width: 0; }
QLineEdit, QComboBox, QSpinBox, QDoubleSpinBox, QPlainTextEdit, QTextEdit {
 border-radius: 5px; border: 1px solid $line; color: $text; background: $base; padding: 5px 7px; }
QComboBox, QLineEdit, QSpinBox, QDoubleSpinBox { min-height: 20px; }
QComboBox { padding-right: 23px; }
QComboBox::drop-down { subcontrol-origin: padding; subcontrol-position: top right; width: 22px; border: none; background: transparent; }
QSpinBox, QDoubleSpinBox { padding-right: 18px; }
QSpinBox::up-button, QDoubleSpinBox::up-button { subcontrol-position: top right; width: 19px; height: 14px; border: none; background: transparent; }
QSpinBox::down-button, QDoubleSpinBox::down-button { subcontrol-position: bottom right; width: 19px; height: 14px; border: none; background: transparent; }
QComboBox::down-arrow, QSpinBox::down-arrow, QDoubleSpinBox::down-arrow {
    image: url(:/widgets/down.png); width: 11px; height: 7px; }
QSpinBox::up-arrow, QDoubleSpinBox::up-arrow { image: url(:/widgets/up.png); width: 11px; height: 7px; }
QComboBox:disabled, QSpinBox:disabled, QLineEdit:disabled { color: $muted; background: $raised; }
QComboBox QAbstractItemView, QMenu { color: $text; background: $panel; border: 1px solid $line; selection-background-color: $tint; selection-color: $acc; outline: none; }
QMenu { padding: 5px; }
QMenu::item { padding: 7px 24px 7px 16px; }
QMenu::item:selected { background: $tint; color: $acc; }
QMenu::separator { background: $line; height: 1px; margin: 4px 0; }
QCheckBox, QRadioButton { spacing: 6px; }
QSlider::groove:horizontal { height: 4px; border-radius: 2px; background: $line; }
QSlider::sub-page:horizontal { background: $acc; border-radius: 2px; }
QSlider::handle:horizontal { width: 14px; margin: -5px 0; border-radius: 7px; background: $acc; }
QSlider::handle:horizontal:hover { background: $hot; }
QScrollArea { border: 0; background: transparent; }
QScrollBar:vertical { width: 9px; background: transparent; }
QScrollBar:horizontal { height: 9px; background: transparent; }
QScrollBar::handle { background: $line; min-height: 30px; min-width: 30px; border-radius: 4px; }
QScrollBar::handle:hover { background: $muted; }
QScrollBar::add-line, QScrollBar::sub-line { width: 0; height: 0; }
QScrollBar::add-page, QScrollBar::sub-page { background: transparent; }
QSplitter::handle { background: transparent; }
QSplitter::handle:hover { background: $line; }
QListWidget { background: transparent; border: 0; outline: none; }
QListWidget::item { color: $text; padding: 6px 7px; border-radius: 5px; }
QListWidget::item:hover { background: $raised; }
QListWidget::item:selected { background: $tint; color: $acc; }
QTabWidget::pane { border: none; }
QTabBar { qproperty-drawBase: 0; }
QTabBar::tab { padding: 8px 14px; background: transparent; color: $muted; border-bottom: 2px solid transparent; }
QTabBar::tab:hover { color: $text; }
QTabBar::tab:selected { color: $acc; border-color: $acc; font-weight: 600; }
QToolTip { background: $raised; color: $text; padding: 5px; border: 1px solid $line; }
)css";
    css.replace("$text",text().name()).replace("$muted",muted().name()).replace("$panel",surface().name())
        .replace("$line",line().name()).replace("$acc",accent().name()).replace("$base",canvas().name())
        .replace("$tint",tint.name()).replace("$raised",raised.name()).replace("$hover",hover.name())
        .replace("$solid", bright ? "#222b38" : "#d2deed")
        .replace("$ink",bright ? "#ffffff" : "#0e1724").replace("$hot",bright ? "#3d4b5f" : "#e2eaf5");
    css.replace("$passFill",bright?"#e7f5ef":"#16362f").replace("$pass",bright?"#137563":"#81d7be")
       .replace("$rejectFill",bright?"#fceee9":"#412a2c").replace("$reject",bright?"#b44934":"#ff9d88");
    qApp->setStyleSheet(css);
    for (QWidget *w : QApplication::allWidgets()) {
        if (auto *btn = qobject_cast<QPushButton *>(w); btn && btn->property("symbol").isValid()) reIcon(btn);
        w->update();
    }
}

void init(const QString &name) {
    loadArtwork();
    QCoreApplication::setOrganizationName("first-why");
    QCoreApplication::setApplicationName(name);
    QCoreApplication::setApplicationVersion("1.1.0");
    QApplication::setStyle(new ControlStyle);
    QFont f;
    f.setFamilies({"Microsoft YaHei UI","Noto Sans CJK SC","PingFang SC","Segoe UI","DejaVu Sans"});
    f.setPixelSize(14);
    qApp->setFont(f);
    QIcon icon;
    for (int size : {16,24,32,48,64,128,256}) icon.addPixmap(logo(size));
    qApp->setWindowIcon(icon);
    theme(QSettings().value("ui/light",true).toBool());
}
}
