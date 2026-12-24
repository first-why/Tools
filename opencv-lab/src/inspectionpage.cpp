#include "inspectionpage.h"
#include "algorithms.h"
#include "report.h"
#include "guide.h"
#include <QButtonGroup>
#include <QClipboard>
#include <QDesktopServices>
#include <QDialog>
#include <QFileDialog>
#include <QFutureWatcher>
#include <QHeaderView>
#include <QInputDialog>
#include <QLineEdit>
#include <QMessageBox>
#include <QProgressDialog>
#include <QShortcut>
#include <QSignalBlocker>
#include <QStyledItemDelegate>
#include <QTableWidget>
#include <QUrl>
#include <QWheelEvent>
#include <QStyle>
#include <QtConcurrent/QtConcurrentRun>
#include <memory>

namespace inspect {
using namespace ui;
namespace {
QString integer(int n) {return QString::number(n);}
QString real(double n,int decimals=1) {return QString::number(n,'f',decimals);}
void flexible(QLabel *l) {l->setSizePolicy(QSizePolicy::Ignored,QSizePolicy::Preferred);}
QColor verdictColor(bool ok) {
    return ok?(light()?QColor("#137563"):QColor("#81d7be")):(light()?QColor("#b44934"):QColor("#ff9d88"));
}
// Scrolling through the controls should never change a threshold by accident.
template<class Control> class Field final : public Control {
public:
    Field() {this->setFocusPolicy(Qt::StrongFocus);}
protected:
    void wheelEvent(QWheelEvent *event) override {
        if (this->hasFocus()) Control::wheelEvent(event);
        else event->ignore();
    }
};
void styleVerdict(QLabel *label,const QVariant &value) {
    label->setProperty("ok",value);
    label->style()->unpolish(label);label->style()->polish(label);
}
class PartDelegate : public QStyledItemDelegate {
public:
    using QStyledItemDelegate::QStyledItemDelegate;
    QSize sizeHint(const QStyleOptionViewItem &,const QModelIndex &) const override {return {140,44};}
    void paint(QPainter *p,const QStyleOptionViewItem &opt,const QModelIndex &ix) const override {
        p->save();
        p->setRenderHint(QPainter::Antialiasing);
        QRect box=opt.rect.adjusted(0,1,0,-1);
        bool selected=opt.state&QStyle::State_Selected;
        bool ok=ix.data(Qt::UserRole+2).toBool();
        if (selected || opt.state&QStyle::State_MouseOver) {
            p->setPen(Qt::NoPen);
            p->setBrush(selected?(light()?QColor("#eaf0f7"):QColor("#24354a")):ui::canvas());
            p->drawRoundedRect(box,5,5);
        }
        QColor ink=verdictColor(ok);
        p->setBrush(ink);p->setPen(Qt::NoPen);
        p->drawEllipse(QPoint(12,box.center().y()),3,3);
        p->setPen(text());p->setFont(mono(14,true));
        p->drawText(box.adjusted(24,0,0,0),Qt::AlignVCenter|Qt::AlignLeft,ix.data(Qt::UserRole+1).toString());
        p->setFont(opt.font);p->setPen(ok?muted():text());
        QString desc=p->fontMetrics().elidedText(ix.data().toString(),Qt::ElideRight,box.width()-138);
        p->drawText(box.adjusted(93,0,-43,0),Qt::AlignVCenter|Qt::AlignLeft,desc);
        p->setFont(mono(13,true));p->setPen(ink);
        p->drawText(box.adjusted(0,0,-10,0),Qt::AlignVCenter|Qt::AlignRight,ok?"OK":"NG");
        p->restore();
    }
};
}

Page::Page() {
    setObjectName("station");
    auto *outer=col(this,0,0);
    auto *top=header(outer,{});
    auto *other=workspaces(top,true);
    connect(other,&QPushButton::clicked,this,&Page::labRequested);
    auto *examples=button("示例图","demo","plain");
    examples->setObjectName("inspectionExamples");
    auto *demos=new QMenu(examples);
    demos->addAction("异常垫圈  ·  缺件与开口",this,[this]{demo(false);});
    demos->addAction("合格垫圈  ·  42 件",this,[this]{demo(true);});
    examples->setMenu(demos);
    auto *preset=button("检测方案","open","plain");
    auto *menu=new QMenu(preset);
    menu->addAction("打开检测方案…",this,[this]{
        auto file=QFileDialog::getOpenFileName(this,"打开检测方案",{},"JSON (*.json)");
        if(!file.isEmpty()) open(file);
    });
    menu->addAction("保存检测方案…",this,&Page::savePreset);
    menu->addSeparator();
    menu->addAction("通用计数  ·  亮目标",this,[this]{apply(Settings{});});
    menu->addAction("通用计数  ·  暗目标",this,[this]{Settings s;s.dark=true;apply(s);});
    menu->addAction("垫圈检测  ·  6 行 7 列",this,[this]{apply(Settings::washers());});
    menu->addSeparator();
    menu->addAction("将原图送入算法实验",this,[this]{if(!image.isNull()) emit sendImage(image,name);});
    preset->setMenu(menu);
    batchBtn=button("批量检测","grid","plain");
    exportBtn=button("导出报告","save",{},"导出本次测量与标注图   Ctrl+S");
    exportBtn->setObjectName("exportReport");
    auto *openBtn=button("打开图像","open","primary","打开图像   Ctrl+O");
    for(auto *b:{examples,preset,batchBtn,exportBtn,openBtn}) top->addWidget(b);
    finishHeader(top,this,true);
    auto *body=row(nullptr,12,12);
    outer->addLayout(body,1);
    body->addWidget(editor());
    body->addWidget(canvasPanel(),1);
    body->addWidget(resultsPanel());
    auto *bottom=row(nullptr,0,14);
    bottom->setContentsMargins(18,0,18,9);
    sourceInfo=label({},"tiny");flexible(sourceInfo);
    pixelInfo=label({},"tiny");roiInfo=label({},"tiny");
    bottom->addWidget(sourceInfo,1);bottom->addWidget(pixelInfo);
    bottom->addStretch();bottom->addWidget(roiInfo);
    outer->addLayout(bottom);

    openBtn->setShortcut(QKeySequence::Open);
    exportBtn->setShortcut(QKeySequence::Save);
    connect(openBtn,&QPushButton::clicked,this,[this]{
        auto file=QFileDialog::getOpenFileName(this,"打开待检图像",{},imageFilter());
        if (!file.isEmpty()) open(file);
    });
    connect(exportBtn,&QPushButton::clicked,this,[this]{exportFiles(false);});
    connect(batchBtn,&QPushButton::clicked,this,[this]{exportFiles(true);});
    connect(new QShortcut(QKeySequence::Paste,this),&QShortcut::activated,this,[this]{
        auto *focus=focusWidget();
        if(auto *edit=qobject_cast<QLineEdit *>(focus)) {edit->paste();return;}
        auto im=qApp->clipboard()->image();
        if(!im.isNull()) load(im,"剪贴板");
        else QMessageBox::information(this,"粘贴图像","剪贴板里没有可用图像。");
    });
    timer.setSingleShot(true);timer.setInterval(80);
    connect(&timer,&QTimer::timeout,this,&Page::analyzeNow);
    demo(false);
}

QWidget *Page::editor() {
    auto *pane=panel();
    auto *v=col(pane,15,10);
    auto spin=[this](const QString &id,int min=0,int max=24000000,QString special={}) {
        auto *field=new Field<QSpinBox>;
        field->setObjectName(id);
        field->setRange(min,max);field->setSpecialValueText(special);
        field->setSizePolicy(QSizePolicy::Ignored,QSizePolicy::Fixed);
        field->setKeyboardTracking(false);
        connect(field,qOverload<int>(&QSpinBox::valueChanged),this,&Page::schedule);
        return field;
    };
    auto combo=[this](const QString &id,const QStringList &choices){
        auto *field=new Field<QComboBox>;
        field->setObjectName(id);field->addItems(choices);
        field->setSizePolicy(QSizePolicy::Ignored,QSizePolicy::Fixed);
        connect(field,qOverload<int>(&QComboBox::currentIndexChanged),this,&Page::schedule);
        return field;
    };
    auto single=[v](QString key,QWidget *field) {
        auto *line=row();
        auto *caption=label(key,"muted");caption->setMinimumWidth(91);
        field->setAccessibleName(key);
        line->addWidget(caption);line->addWidget(field,1);v->addLayout(line);
    };
    auto pair=[](QString left,QWidget *a,QString right,QWidget *b) {
        auto *wrap=new QWidget;
        auto *line=row(wrap,0,10);
        for(auto *field:{a,b}) {
            auto *side=col(nullptr,0,4);
            QString title=field==a?left:right;
            side->addWidget(label(title,"muted"));side->addWidget(field);
            field->setAccessibleName(title);line->addLayout(side,1);
        }
        return wrap;
    };
    mode=combo("detectionMode",{"自由计数","网格查缺"});
    mode->setAccessibleName("检测模式");
    auto *headline=row();
    headline->addWidget(label("检测模式","title"));headline->addStretch();
    mode->setSizePolicy(QSizePolicy::Fixed,QSizePolicy::Fixed);mode->setFixedWidth(118);headline->addWidget(mode);v->addLayout(headline);
    rows=spin("gridRows",1,60);cols=spin("gridCols",1,60);
    minCount=spin("minCount",0,4000);maxCount=spin("maxCount",0,4000,"不限");
    gridOptions=pair("行数",rows,"列数",cols);
    counts=pair("最少件数",minCount,"最多件数",maxCount);
    v->addWidget(gridOptions);v->addWidget(counts);
    v->addWidget(divider());
    v->addWidget(label("目标分割","title"));
    foreground=combo("foreground",{"亮目标","暗目标"});
    segmentation=combo("segmentation",{"自动 Otsu","手动阈值"});
    auto *how=row();
    foreground->setAccessibleName("目标亮度");segmentation->setAccessibleName("阈值模式");
    how->addWidget(foreground,1);how->addWidget(segmentation,1);v->addLayout(how);
    histogram=new Histogram;
    histogram->setObjectName("histogram");
    v->addWidget(histogram);
    threshold=spin("threshold",0,255);
    single("灰度阈值",threshold);
    connect(histogram,&Histogram::thresholdChanged,this,[this](int n){
        editing=true;segmentation->setCurrentIndex(1);threshold->setValue(n);editing=false;schedule();
    });
    openRadius=spin("openRadius",0,12,"关闭");closeRadius=spin("closeRadius",0,12,"关闭");
    v->addWidget(pair("开运算半径",openRadius,"闭运算半径",closeRadius));
    minPixels=spin("minPixels",1);
    single("去噪面积 px²",minPixels);
    border=new QCheckBox("忽略触碰检测区边缘的目标");
    border->setObjectName("excludeBorder");v->addWidget(border);
    connect(border,&QCheckBox::toggled,this,&Page::schedule);
    v->addWidget(divider());
    v->addWidget(label("合格条件","title"));
    minArea=spin("minArea",0,24000000,"不限");maxArea=spin("maxArea",0,24000000,"不限");
    v->addWidget(pair("最小面积 px²",minArea,"最大面积 px²",maxArea));
    minRoundness=spin("roundness",0,100,"不限");holes=spin("holes",-1,999,"不限");
    v->addWidget(pair("最低圆度 %",minRoundness,"要求孔数",holes));
    minHolePixels=spin("holePixels",1);
    single("最小孔面积 px²",minHolePixels);
    v->addWidget(divider());
    scale=new Field<QDoubleSpinBox>;
    scale->setDecimals(6);scale->setRange(0,10000);scale->setSingleStep(.01);
    scale->setSpecialValueText("未标定");scale->setKeyboardTracking(false);
    scale->setSizePolicy(QSizePolicy::Ignored,QSizePolicy::Fixed);scale->setObjectName("scale");
    connect(scale,qOverload<double>(&QDoubleSpinBox::valueChanged),this,&Page::schedule);
    single("比例 mm/px",scale);
    v->addStretch();
    auto *area=ui::scroll(pane);
    area->setFixedWidth(275);
    return area;
}

QWidget *Page::canvasPanel() {
    auto *wrap=panel();
    auto *v=col(wrap,10,8);
    auto *bar=row(nullptr,0,4);
    viewer=new Viewer;
    viewer->setObjectName("inspectionViewer");
    auto *switches=new QButtonGroup(this);
    const QStringList names={"标注","掩膜","原图"};
    for(int i=0;i<3;++i) {
        auto *b=button(names.at(i),{},"compact");
        b->setObjectName("layer"+integer(i));switches->addButton(b);
        b->setCheckable(true);b->setChecked(i==0);
        if (!i) marked=b;
        connect(b,&QPushButton::clicked,this,[this,i]{viewer->setLayer(i);});
        bar->addWidget(b);
    }
    bar->addStretch();
    draw=button("框选 ROI","rect","compact","框选检测区域");
    draw->setCheckable(true);draw->setObjectName("drawRoi");
    resetBox=button({},"reset","plain","恢复全图检测");
    resetBox->setObjectName("resetRoi");
    ruler=button({},"ruler","plain","拉线标定实际长度");
    ruler->setCheckable(true);ruler->setObjectName("ruler");
    connect(draw,&QPushButton::toggled,this,[this](bool on){
        if (on) ruler->setChecked(false);
        viewer->setDrawRoi(on);
    });
    connect(ruler,&QPushButton::toggled,this,[this](bool on){
        if (on) draw->setChecked(false);
        viewer->setRuler(on);
    });
    connect(viewer,&Viewer::measured,this,[this](double pixels){
        ruler->setChecked(false);
        bool accepted=false;
        const double initial=scale->value()>0?scale->value()*pixels:10.;
        const auto mm=QInputDialog::getDouble(this,"长度标定",
            "线段长度    "+real(pixels,2)+" px\n实际长度（mm）",initial,.000001,1.e9,6,&accepted);
        if(!accepted) return;
        const double ratio=mm/pixels;
        if (ratio<.000001 || ratio>10000.) {
            QMessageBox::warning(this,"无法标定","换算后每像素需在 0.000001 到 10000 毫米之间。");return;
        }
        scale->setValue(ratio);
    });
    connect(resetBox,&QPushButton::clicked,this,&Page::resetRoi);
    connect(viewer,&Viewer::roiDrawn,this,[this](QRectF box){
        roi=box;draw->setChecked(false);schedule();
    });
    bar->addWidget(ruler);bar->addWidget(draw);bar->addWidget(resetBox);
    v->addLayout(bar);
    v->addWidget(viewer,1);
    auto *bottom=row(nullptr,0,4);
    cells=button("网格","grid","compact","切换网格线");
    good=button("合格标注",{},"compact","显示合格目标的位置编号");
    cells->setCheckable(true);cells->setChecked(true);
    good->setCheckable(true);
    for (auto *b:{cells,good}) {
        connect(b,&QPushButton::toggled,this,[this]{viewer->setExtras(good->isChecked(),cells->isChecked());});
        bottom->addWidget(b);
    }
    bottom->addStretch();
    auto *minus=button({},"minus","plain","缩小");
    auto *plus=button({},"plus","plain","放大");
    auto *fitBtn=button({},"fit","plain","适应窗口   F");
    zoomInfo=label({},"tiny");zoomInfo->setAlignment(Qt::AlignCenter);
    bottom->addWidget(minus);bottom->addWidget(zoomInfo);bottom->addWidget(plus);bottom->addWidget(fitBtn);
    for(auto *btn:{minus,plus}) connect(btn,&QPushButton::clicked,this,[this,btn,plus]{
        viewer->zoomBy(btn==plus?1.25:.8,viewer->rect().center());
    });
    v->addLayout(bottom);
    connect(fitBtn,&QPushButton::clicked,viewer,&Viewer::fit);
    fitBtn->setShortcut(QKeySequence("F"));
    connect(new QShortcut(QKeySequence(Qt::Key_Escape),this),&QShortcut::activated,this,[this]{draw->setChecked(false);ruler->setChecked(false);});
    connect(viewer,&Viewer::zoomed,this,[this](double z){zoomInfo->setText(real(z*100,0)+"%");});
    connect(viewer,&Viewer::pixel,this,[this](const QString &s){pixelInfo->setText(s);});
    connect(viewer,&Viewer::picked,this,&Page::choose);
    connect(viewer,&Viewer::dropped,this,&Page::loadPath);
    return wrap;
}
QWidget *Page::resultsPanel() {
    auto *pane=panel();
    auto *v=col(pane,15,10);
    auto *head=row();
    head->addWidget(label("检测结果","title"));
    head->addStretch();
    elapsed=label({},"tiny");head->addWidget(elapsed);
    v->addLayout(head);

    auto *line=row(nullptr,0,12);
    status=label({});status->setAlignment(Qt::AlignCenter);
    status->setObjectName("verdict");status->setFixedSize(62,54);
    line->addWidget(status);
    auto *desc=col(nullptr,0,3);
    title=label({},"title");summary=label({},"tiny");
    flexible(title);flexible(summary);
    desc->addWidget(title);desc->addWidget(summary);
    line->addLayout(desc,1);
    v->addLayout(line);
    auto *stats=row(nullptr,0,3);
    auto metric=[stats](const QString &caption) {
        auto *group=col(nullptr,0,2);
        auto *value=label("–","value");value->setFont(mono(21,true));
        auto *name=label(caption,"tiny");
        for(auto *l:{value,name}) {l->setAlignment(Qt::AlignCenter);group->addWidget(l);}
        stats->addLayout(group,1);return value;
    };
    found=metric("检出");passed=metric("合格");failed=metric("不合格");missing=metric("缺件");
    v->addLayout(stats);
    v->addWidget(divider());
    auto *filters=row(nullptr,0,4);
    onlyBad=button("异常",{},"compact");everything=button("全部",{},"compact");
    onlyBad->setObjectName("onlyBad");everything->setObjectName("allParts");
    auto *group=new QButtonGroup(this);
    for (auto *b:{onlyBad,everything}) {
        b->setCheckable(true);group->addButton(b);
        filters->addWidget(b);connect(b,&QPushButton::clicked,this,&Page::populate);
    }
    onlyBad->setChecked(true);filters->addStretch();
    tableBtn=button("测量表","grid","compact");
    tableBtn->setObjectName("measurements");
    connect(tableBtn,&QPushButton::clicked,this,&Page::table);
    filters->addWidget(tableBtn);
    v->addLayout(filters);
    list=new QListWidget;list->setObjectName("parts");
    list->setItemDelegate(new PartDelegate(list));list->setUniformItemSizes(true);
    list->setMouseTracking(true);
    list->setHorizontalScrollBarPolicy(Qt::ScrollBarAlwaysOff);
    list->setVerticalScrollMode(QAbstractItemView::ScrollPerPixel);
    list->setMinimumHeight(90);
    list->setSizePolicy(QSizePolicy::Expanding,QSizePolicy::Ignored);
    v->addWidget(list,1);
    note=label({},"muted");note->setWordWrap(true);note->setAlignment(Qt::AlignCenter);
    note->setMinimumHeight(75);
    note->setSizePolicy(QSizePolicy::Preferred,QSizePolicy::Ignored);
    v->addWidget(note,1);
    connect(list,&QListWidget::currentItemChanged,this,[this](QListWidgetItem *current){
        if (current) detail(current->data(Qt::UserRole).toInt());
    });
    connect(list,&QListWidget::itemDoubleClicked,this,[this](QListWidgetItem *item){
        marked->click();viewer->focus(item->data(Qt::UserRole).toInt());
    });
    v->addWidget(divider());
    chartArea=new QWidget;
    auto *chart=col(chartArea,0,6);
    auto *tools=row();
    tools->addWidget(label("逐件分布","title"));tools->addStretch();
    auto *metricChoice=new Field<QComboBox>;
    metricChoice->setObjectName("chartMetric");
    metricChoice->addItems({"圆度 %","面积 px²","孔数","平均灰度"});
    metricChoice->setMinimumWidth(112);tools->addWidget(metricChoice);
    chart->addLayout(tools);
    distribution=new Distribution;
    distribution->setObjectName("distribution");
    chart->addWidget(distribution);chart->addWidget(divider());
    connect(metricChoice,qOverload<int>(&QComboBox::currentIndexChanged),distribution,&Distribution::setMetric);
    connect(distribution,&Distribution::picked,this,&Page::choose);
    v->addWidget(chartArea);
    auto *part=row(nullptr,0,6);
    partTitle=label({},"title");flexible(partTitle);
    locate=button({},"target","plain","放大所选位置");
    copy=button({},"copy","plain","复制此行测量数据");
    part->addWidget(partTitle,1);part->addWidget(locate);part->addWidget(copy);
    v->addLayout(part);
    connect(locate,&QPushButton::clicked,this,[this]{marked->click();viewer->focus(selected);});
    connect(copy,&QPushButton::clicked,this,[this]{
        if (selected<0 || selected>=last.items.size()) return;
        qApp->clipboard()->setText(columns(settings()).join('\t')+"\n"+measurements(last.items.at(selected),settings()).join('\t'));
    });
    auto *closeup=row(nullptr,0,12);
    thumb=label({});thumb->setFixedSize(108,108);thumb->setAlignment(Qt::AlignCenter);
    partInfo=label({},"muted");partInfo->setWordWrap(true);flexible(partInfo);
    closeup->addWidget(thumb);closeup->addWidget(partInfo,1);
    v->addLayout(closeup);
    metrics=label({},"tiny");metrics->setMinimumHeight(54);
    metrics->setWordWrap(true);
    v->addWidget(metrics);
    auto *area=ui::scroll(pane);
    area->setFixedWidth(322);
    return area;
}

Settings Page::settings() const {
    Settings s;
    s.roi=roi;s.grid=mode->currentIndex()==1;
    s.rows=rows->value();s.cols=cols->value();s.minCount=minCount->value();s.maxCount=maxCount->value();
    s.autoThreshold=segmentation->currentIndex()==0;s.dark=foreground->currentIndex()==1;
    s.threshold=s.autoThreshold?autoValue:threshold->value();s.openRadius=openRadius->value();s.closeRadius=closeRadius->value();
    s.minPixels=minPixels->value();s.excludeBorder=border->isChecked();
    s.minArea=minArea->value();s.maxArea=maxArea->value();s.minRoundness=minRoundness->value();
    s.holes=holes->value();s.minHolePixels=minHolePixels->value();s.mmPerPixel=scale->value();
    return s;
}
void Page::apply(const Settings &s) {
    editing=true;
    roi=s.roi;mode->setCurrentIndex(s.grid?1:0);
    rows->setValue(s.rows);cols->setValue(s.cols);
    minCount->setValue(s.minCount);maxCount->setValue(s.maxCount);
    segmentation->setCurrentIndex(s.autoThreshold?0:1);foreground->setCurrentIndex(s.dark?1:0);
    autoValue=s.threshold;threshold->setValue(s.threshold);openRadius->setValue(s.openRadius);closeRadius->setValue(s.closeRadius);
    minPixels->setValue(s.minPixels);border->setChecked(s.excludeBorder);
    minArea->setValue(s.minArea);maxArea->setValue(s.maxArea);
    minRoundness->setValue(s.minRoundness);holes->setValue(s.holes);
    minHolePixels->setValue(s.minHolePixels);scale->setValue(s.mmPerPixel);
    draw->setChecked(false);ruler->setChecked(false);good->setChecked(!s.grid);cells->setChecked(true);
    editing=false;
    schedule();
}
void Page::resetRoi() {
    roi={0,0,1,1};draw->setChecked(false);schedule();
}
void Page::demo(bool intact) {
    load(lab::example(intact?3:1),intact?"合格垫圈  ·  示例图":"异常垫圈  ·  示例图");
    apply(Settings::washers());
    onlyBad->setChecked(true);marked->click();untouchedDemo=true;
}
void Page::load(QImage im,const QString &caption) {
    im.setDevicePixelRatio(1.);
    image=im;name=caption;
    viewer->setSource(im);
    draw->setChecked(false);ruler->setChecked(false);
    selected=-1;
    sourceInfo->setText(name+"     "+dimensions(image.rect())+" px");
    sourceInfo->setToolTip(sourceInfo->text());pixelInfo->clear();
    if (untouchedDemo) apply(Settings{});else schedule();
}
bool Page::open(const QString &path) {
    if(path.endsWith(".json",Qt::CaseInsensitive)) {
        QFile file(path);Settings s;
        if (!file.open(QIODevice::ReadOnly) || file.size()>65536 || !parse(file.readAll(),&s)) {
            QMessageBox::warning(this,"检测方案无效","请检查文件类型、版本及参数范围。算法流程请在「算法实验」中打开。");return false;
        }
        apply(s);return true;
    }
    QString error;
    auto im=ui::read(path,&error);
    if (im.isNull()) {QMessageBox::warning(this,"读取失败",error);return false;}
    load(im,QFileInfo(path).fileName());return true;
}
void Page::savePreset() {
    auto cfg=settings();
    if (!cfg.error().isEmpty()) {QMessageBox::warning(this,"请检查参数",cfg.error());return;}
    auto file=QFileDialog::getSaveFileName(this,"保存检测方案","inspection.json","JSON (*.json)");
    if (file.isEmpty()) return;
    if (!file.endsWith(".json",Qt::CaseInsensitive)) file+=".json";
    auto error=saveBytes(file,serialize(cfg));
    if (!error.isEmpty()) QMessageBox::warning(this,"保存失败",error);
}

void Page::resizeEvent(QResizeEvent *) {
    if(chartArea) chartArea->setVisible(height()>=798);
}
void Page::updateLimits() {
    const bool grid=mode->currentIndex()==1;
    gridOptions->setVisible(grid);counts->setVisible(!grid);cells->setVisible(grid);
    threshold->setEnabled(segmentation->currentIndex()!=0);
    resetBox->setEnabled(roi!=QRectF(0,0,1,1));
    const auto region=settings().bounds(image.size());
    roiInfo->setText((scale->value()>0?real(scale->value(),6)+" mm/px     ·     ":"")+"ROI    ("+integer(region.x())+", "+integer(region.y())+")    "+dimensions(region)+" px");
}
void Page::schedule() {
    if (editing) return;
    untouchedDemo=false;
    updateLimits();
    ++revision;timer.start();waiting=false;
    viewer->invalidate();last={};distribution->setData({},{});
    exportBtn->setEnabled(false);tableBtn->setEnabled(false);
    batchBtn->setEnabled(settings().error().isEmpty());
    status->setText("···");styleVerdict(status,{});
    title->setText("正在检测");summary->clear();elapsed->clear();
    for (auto *m:{found,passed,failed,missing}) m->setText("–");
    list->clear();note->clear();copy->setEnabled(false);locate->setEnabled(false);
    partInfo->clear();metrics->clear();thumb->clear();partTitle->clear();
}
void Page::analyzeNow() {
    if (running) {waiting=true;return;}
    running=true;waiting=false;
    auto *job=new QFutureWatcher<Result>(this);
    connect(job,&QFutureWatcher<Result>::finished,this,[this,job,key=revision]{
        running=false;job->deleteLater();
        if (revision==key) {
            last=job->result();
            refresh();
        }
        if(waiting) analyzeNow();
    });
    job->setFuture(QtConcurrent::run([im=image,s=settings()]{return analyze(im,s);}));
}
void Page::refresh() {
    auto s=settings();
    const bool valid=last.error.isEmpty(),ok=last.ok();
    styleVerdict(status,ok);
    status->setText(valid?last.verdict():"!");
    title->setText(!valid?"无法检测":ok?"检测合格":"检测不合格");
    summary->setText(!valid?"请检查图像与参数":last.summary(s));
    summary->setToolTip(summary->text());
    elapsed->setText(real(last.ms,2)+" ms");
    exportBtn->setEnabled(valid);tableBtn->setEnabled(valid && !last.items.isEmpty());
    if(valid) {
        found->setText(integer(last.count));passed->setText(integer(last.passed));
        failed->setText(integer(last.failed()));missing->setText(integer(last.missing));
        if(s.autoThreshold) {
            QSignalBlocker guard(threshold);threshold->setValue(last.threshold);
        }
    }
    histogram->setData(last);distribution->setData(last,s);
    viewer->setResult(last,s);
    if (selected<0 && valid) {
        for(int i=0;i<last.items.size();++i) {
            const auto &part=last.items.at(i);
            if(!part.missing() && !part.ok()) { selected=i;break; }
        }
    }
    onlyBad->setText("异常 "+integer(last.failed()+last.missing));
    everything->setText("全部 "+integer(int(last.items.size())));
    populate();
}
void Page::populate() {
    QSignalBlocker block(list);
    list->clear();
    int rowToPick=0;
    for(int i=0;i<last.items.size();++i) {
        auto &part=last.items.at(i);
        if(onlyBad->isChecked() && part.ok()) continue;
        auto *entry=new QListWidgetItem(part.reason(),list);
        entry->setData(Qt::UserRole,i);entry->setData(Qt::UserRole+1,part.key());
        entry->setData(Qt::UserRole+2,part.ok());
        entry->setToolTip(part.key()+"    "+part.reason());
        if (i==selected) rowToPick=list->count()-1;
    }
    bool any=list->count()>0;
    note->setVisible(!any);list->setVisible(any);
    if (!any) {
        note->setText(!last.error.isEmpty()?last.error:last.ok()?"未发现异常":
                      !last.countOk?"数量不在设定范围内":"未检出目标");
        detail(-1);
    } else {
        list->setCurrentRow(rowToPick);
        detail(list->currentItem()->data(Qt::UserRole).toInt());
    }
}
void Page::choose(int index) {
    if (index<0 || index>=last.items.size()) {
        list->clearSelection();list->setCurrentRow(-1);detail(-1);return;
    }
    selected=index;
    if (last.items.at(index).ok() && onlyBad->isChecked()) {
        everything->setChecked(true);populate();
    } else {
        for (int i=0;i<list->count();++i) {
            auto *entry=list->item(i);
            if(entry->data(Qt::UserRole).toInt()==index) {
                list->setCurrentRow(i);list->scrollToItem(entry);break;
            }
        }
        detail(index);
    }
}
void Page::detail(int index) {
    selected=index;
    viewer->select(index);distribution->select(index);
    bool valid=index>=0 && index<last.items.size();
    locate->setEnabled(valid);copy->setEnabled(valid);
    thumb->setVisible(valid);partInfo->setVisible(valid);
    if (!valid) {
        partTitle->setText("位置详情");
        metrics->setText("未选中位置");
        return;
    }
    auto &p=last.items.at(index);
    partTitle->setText(p.key()+"    "+(p.ok()?"合格":p.missing()?"缺件":"不合格"));
    int pad=p.missing()?0:qRound(std::min(p.box.width(),p.box.height())*.14);
    auto crop=image.copy(image.rect().intersected(p.box.adjusted(-pad,-pad,pad,pad)));
    thumb->setPixmap(QPixmap::fromImage(crop.scaled(108,108,Qt::KeepAspectRatio,Qt::SmoothTransformation)));
    const QString center="("+real(p.center.x())+", "+real(p.center.y())+")";
    if (p.missing()) {
        partInfo->setText("第 "+integer(p.row+1)+" 行    第 "+integer(p.col+1)+" 列\n\n未找到目标");
        metrics->setText("格位中心    "+center+"\n格位尺寸    "+dimensions(p.box)+" px");
        return;
    }
    auto unit=settings().mmPerPixel;
    partInfo->setText("面积    "+integer(p.area)+" px²\n圆度    "+real(p.roundness*100)+" %\n孔数    "+integer(p.holes)+
                      "\n灰度    "+real(p.mean));
    QString line="质心  "+center+"    "+dimensions(p.box)+" px";
    if(unit>0) line+="\n"+real(p.area*unit*unit,4)+" mm²     "+real(p.perimeter*unit,4)+" mm";
    else line+="\n外周长  "+real(p.perimeter)+" px";
    if (!p.ok()) {
        auto s=settings();
        QStringList limits;
        if (p.area<s.minArea) limits<<"面积 ≥ "+integer(s.minArea);
        if (s.maxArea && p.area>s.maxArea) limits<<"面积 ≤ "+integer(s.maxArea);
        if (p.roundness*100<s.minRoundness) limits<<"圆度 ≥ "+integer(s.minRoundness)+"%";
        if (s.holes>=0 && p.holes!=s.holes) limits<<"孔数 = "+integer(s.holes);
        if (!limits.isEmpty()) line+="\n要求    "+limits.join("    ");
        else line+="\n"+p.reason();
    }
    metrics->setText(line);
}
void Page::table() {
    if (busy() || last.items.isEmpty()) return;
    QDialog dialog(this);
    dialog.setWindowTitle("逐件测量  ·  "+name);dialog.resize(1100,650);
    auto *v=col(&dialog,16,12);
    auto *bar=row();
    bar->addWidget(label("逐件测量","title"));
    bar->addWidget(label(last.summary(settings()),"muted"));bar->addStretch();
    auto *all=button("复制全部","copy");
    auto *choice=new QComboBox;
    choice->addItems({"圆度 %","面积 px²","孔数","平均灰度"});
    choice->setAccessibleName("分布图指标");choice->setFixedWidth(126);
    bar->addWidget(choice);bar->addWidget(all);bar->addWidget(guideButton(&dialog,Topic::Reports));v->addLayout(bar);
    auto *graph=new Distribution;
    graph->setData(last,settings());
    v->addWidget(graph);
    connect(choice,qOverload<int>(&QComboBox::currentIndexChanged),graph,&Distribution::setMetric);
    auto heads=columns(settings());
    auto *t=new QTableWidget(int(last.items.size()),int(heads.size()));
    t->setObjectName("resultsTable");
    t->setHorizontalHeaderLabels(heads);
    t->setSelectionBehavior(QAbstractItemView::SelectRows);
    t->setSelectionMode(QAbstractItemView::SingleSelection);
    t->setEditTriggers(QAbstractItemView::NoEditTriggers);
    t->setAlternatingRowColors(true);t->setShowGrid(false);
    t->setFrameShape(QFrame::NoFrame);
    t->verticalHeader()->hide();t->verticalHeader()->setDefaultSectionSize(32);
    v->addWidget(t,1);
    QString tsv=heads.join('\t');
    for(int i=0;i<last.items.size();++i) {
        const auto &part=last.items.at(i);
        auto values=measurements(part,settings());
        tsv+="\n"+values.join('\t');
        for(int j=0;j<values.size();++j) {
            auto *cell=new QTableWidgetItem(values[j]);
            cell->setData(Qt::UserRole,i);
            if(!part.ok()) cell->setForeground(verdictColor(false));
            t->setItem(i,j,cell);
        }
    }
    t->resizeColumnsToContents();
    connect(graph,&Distribution::picked,t,[t](int row){t->selectRow(row);t->scrollToItem(t->item(row,0));});
    connect(t,&QTableWidget::currentCellChanged,graph,[graph](int row,int,int,int){graph->select(row);});
    if(selected>=0) t->selectRow(selected);
    connect(all,&QPushButton::clicked,&dialog,[all,tsv]{qApp->clipboard()->setText(tsv);all->setText("已复制");});
    connect(t,&QTableWidget::cellDoubleClicked,&dialog,[this,t,&dialog](int row,int){
        choose(t->item(row,0)->data(Qt::UserRole).toInt());
        marked->click();viewer->focus(selected);dialog.accept();
    });
    compact(&dialog);dialog.exec();
}

void Page::exportFiles(bool multiple) {
    if (!multiple && (busy() || !last.error.isEmpty())) return;
    QStringList paths;
    if (multiple) {
        paths=QFileDialog::getOpenFileNames(this,"选择待检图像",{},imageFilter());
        if (paths.isEmpty()) return;
    }
    const auto parent=QFileDialog::getExistingDirectory(this,"选择输出目录，将自动创建新文件夹");
    if (parent.isEmpty()) return;
    auto progress=std::make_shared<Progress>();
    auto *dialog=new QProgressDialog(multiple?"正在逐张检测…":"正在写入报告…","取消",0,int(paths.size()),this);
    dialog->setWindowTitle(multiple?"批量检测":"导出报告");
    dialog->setMinimumWidth(380);
    dialog->setWindowModality(Qt::WindowModal);
    dialog->setAutoClose(false);dialog->setAutoReset(false);
    if(!multiple) dialog->setCancelButton(nullptr);
    dialog->setMinimumDuration(0);
    dialog->show();
    auto *tick=new QTimer(dialog);
    connect(tick,&QTimer::timeout,dialog,[dialog,progress]{
        if(!dialog->wasCanceled()) dialog->setValue(progress->completed.load());
    });
    if(multiple) tick->start(100);
    connect(dialog,&QProgressDialog::canceled,dialog,[progress]{progress->cancel.store(true);});
    auto *watcher=new QFutureWatcher<Export>(this);
    connect(watcher,&QFutureWatcher<Export>::finished,this,[this,dialog,tick,watcher,multiple]{
        tick->stop();dialog->hide();dialog->deleteLater();
        watcher->deleteLater();
        const auto out=watcher->result();
        if (!out.error.isEmpty()) {
            QMessageBox::warning(this,"导出失败",out.error+"\n"+QDir::toNativeSeparators(out.directory));return;
        }
        auto path=QDir(out.directory).filePath(multiple?"index.html":"report.html");
        QMessageBox done(QMessageBox::Information,multiple?"批量检测":"报告已导出",
                         out.message()+"\n\n"+QDir::toNativeSeparators(path),QMessageBox::Close,this);
        done.setTextFormat(Qt::PlainText);
        auto *view=done.addButton("查看报告",QMessageBox::ActionRole);
        auto *dir=done.addButton("打开目录",QMessageBox::ActionRole);
        done.exec();
        if (done.clickedButton()==view) QDesktopServices::openUrl(QUrl::fromLocalFile(path));
        if (done.clickedButton()==dir) QDesktopServices::openUrl(QUrl::fromLocalFile(out.directory));
    });
    watcher->setFuture(QtConcurrent::run([multiple,parent,paths,progress,im=image,caption=name,s=settings(),result=last]{
        return multiple?batch(parent,paths,s,*progress):report(parent,caption,im,s,result);
    }));
}
}
