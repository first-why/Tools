#include "diffpage.h"
#include "diffexport.h"
#include <QButtonGroup>
#include <QDesktopServices>
#include <QDialog>
#include <QDir>
#include <QFileDialog>
#include <QFileInfo>
#include <QFutureWatcher>
#include <QHeaderView>
#include <QInputDialog>
#include <QMessageBox>
#include <QProgressDialog>
#include <QShortcut>
#include <QSignalBlocker>
#include <QSlider>
#include <QUrl>
#include <QWheelEvent>
#include <QtConcurrent/QtConcurrentRun>

namespace pi {
using namespace ui;
namespace {
QString n(int v) {return QString::number(v);}
QString real(double v,int precision=2) {return QString::number(v,'f',precision);}
QString coords(QPoint pt) {return QString("(%1, %2)").arg(pt.x()).arg(pt.y());}
void flex(QLabel *l) {l->setSizePolicy(QSizePolicy::Ignored,QSizePolicy::Preferred);}
class Field final : public QSpinBox {
    void wheelEvent(QWheelEvent *e) override {
        if(hasFocus()) QSpinBox::wheelEvent(e);else e->ignore();
    }
};
QTableWidget *table(const QStringList &heads) {
    auto *t=new QTableWidget(0,int(heads.size()));
    t->setHorizontalHeaderLabels(heads);
    t->setSelectionBehavior(QAbstractItemView::SelectRows);
    t->setSelectionMode(QAbstractItemView::SingleSelection);
    t->setEditTriggers(QAbstractItemView::NoEditTriggers);
    t->setShowGrid(false);t->setAlternatingRowColors(true);t->verticalHeader()->hide();
    t->verticalHeader()->setDefaultSectionSize(36);t->horizontalHeader()->setHighlightSections(false);
    t->horizontalHeader()->setSectionResizeMode(QHeaderView::Stretch);
    t->setFrameShape(QFrame::NoFrame);
    return t;
}
void fill(QTableWidget *t,int row,const QStringList &cells) {
    for(int c=0;c<cells.size();++c) {
        auto *cell=new QTableWidgetItem(cells.at(c));
        cell->setToolTip(cells.at(c));cell->setTextAlignment(Qt::AlignCenter);
        t->setItem(row,c,cell);
    }
}
}
DiffPage::DiffPage() {
    setObjectName("differences");
    auto *outer=col(this,0,0);
    auto *top=header(outer,{});
    connect(navigation(top,true),&QPushButton::clicked,this,&DiffPage::analyzePage);
    auto *demo=button("示例","demo","plain");
    auto *menu=new QMenu(demo);
    menu->addAction("电路板  ·  两处差异",this,[this]{emit demoPair(false);});
    menu->addAction("电路板  ·  两图一致",this,[this]{emit demoPair(true);});
    demo->setMenu(menu);
    auto *files=button("方案","open","plain");
    auto *presets=new QMenu(files);
    presets->addAction("加载对比方案…",this,[this]{
        auto path=QFileDialog::getOpenFileName(this,"加载对比方案",{},"JSON (*.json)");
        if(!path.isEmpty()) openRecipe(path);
    });
    presets->addAction("保存对比方案…",this,&DiffPage::saveRecipe);
    presets->addSeparator();
    presets->addAction("重置为全图检测",this,[this]{
        Recipe fresh;fresh.size=a.size();fresh.bits=deep(a)?16:8;fresh.threshold=fresh.bits==16?128:24;setRecipe(fresh);
    });
    files->setMenu(presets);
    batchBtn=button("批量复测","grid","plain");
    save=button("导出报告","save",{},"保存完整对比结果   Ctrl+S");save->setObjectName("exportDiff");
    auto *openA=button("参考 A","open",{},"打开参考图 A   Ctrl+O");
    auto *openB=button("待测 B","open","primary","打开待测图 B   Ctrl+Shift+O");
    for(auto *action:{demo,files,batchBtn,save,openA,openB}) top->addWidget(action);
    finishHeader(top,this,Topic::Compare);
    auto *body=row(nullptr,12,12);outer->addLayout(body,1);
    body->addWidget(settingsPanel());
    body->addWidget(imagePanel(),1);
    body->addWidget(measurements());
    auto *bar=row();bar->setContentsMargins(18,0,18,9);
    footer=label({},"tiny");flex(footer);bar->addWidget(footer,1);
    point=label({},"tiny");bar->addWidget(point);
    outer->addLayout(bar);
    openA->setShortcut(QKeySequence::Open);openB->setShortcut(QKeySequence("Ctrl+Shift+O"));
    save->setShortcut(QKeySequence::Save);
    for (auto *btn:{openA,openB}) connect(btn,&QPushButton::clicked,this,[this,btn,openA]{
        const int index=btn==openA?0:1;
        const auto path=QFileDialog::getOpenFileName(this,index?"打开待测图 B":"打开参考图 A",{},imageFilter());
        if(!path.isEmpty()) emit loadFile(path,index);
    });
    connect(save,&QPushButton::clicked,this,[this]{report(false);});
    connect(batchBtn,&QPushButton::clicked,this,[this]{report(true);});
    view->setFocusPolicy(Qt::StrongFocus);
    view->setFocus();
    connect(new QShortcut(QKeySequence(Qt::Key_Escape),this),&QShortcut::activated,this,[this]{setTool(0);});
    timer.setSingleShot(true);timer.setInterval(90);
    connect(&timer,&QTimer::timeout,this,&DiffPage::compute);
}
DiffPage::~DiffPage() {if(stop) stop->store(true);}
QWidget *DiffPage::settingsPanel() {
    auto *pane=panel();auto *v=col(pane,15,11);
    auto spin=[this](QString id,int min,int max) {
        auto *f=new Field;
        f->setRange(min,max);f->setObjectName(id);
        f->setSizePolicy(QSizePolicy::Ignored,QSizePolicy::Fixed);
        f->setFocusPolicy(Qt::StrongFocus);f->setKeyboardTracking(false);
        connect(f,qOverload<int>(&QSpinBox::valueChanged),this,&DiffPage::schedule);
        return f;
    };
    auto field=[&](const QString &title,QWidget *w){
        auto *l=row();
        auto *key=label(title,"muted");key->setMinimumWidth(108);
        l->addWidget(key);l->addWidget(w,1);v->addLayout(l);w->setAccessibleName(title);
    };
    v->addWidget(label("差异判定","title"));
    metric=new QComboBox;metric->addItems({"灰度绝对差","RGB 最大通道差"});metric->setObjectName("metric");
    connect(metric,qOverload<int>(&QComboBox::currentIndexChanged),this,&DiffPage::schedule);
    v->addWidget(metric);
    threshold=spin("threshold",1,65535);field("差值阈值",threshold);
    auto *slider=new QSlider(Qt::Horizontal);slider->setObjectName("thresholdSlider");
    slider->setRange(1,65535);slider->setAccessibleName("差值阈值");
    connect(slider,&QSlider::valueChanged,threshold,&QSpinBox::setValue);
    connect(threshold,qOverload<int>(&QSpinBox::valueChanged),slider,&QSlider::setValue);
    v->addWidget(slider);
    minimum=spin("minArea",1,24000000);field("最小面积 px²",minimum);
    allowed=spin("allowed",0,24000000);field("容许变化 px",allowed);
    v->addWidget(divider());
    auto *alignBar=row();alignBar->addWidget(label("平移对齐","title"));alignBar->addStretch();
    autoShift=button("自动估计","target","compact");autoShift->setObjectName("autoShift");
    connect(autoShift,&QPushButton::clicked,this,&DiffPage::smartShift);
    alignBar->addWidget(autoShift);v->addLayout(alignBar);
    dx=spin("offsetX",-4096,4096);dy=spin("offsetY",-4096,4096);
    auto *xy=row();xy->addWidget(label("X","muted"));xy->addWidget(dx,1);
    xy->addWidget(label("Y","muted"));xy->addWidget(dy,1);
    auto *reset=button({},"reset","plain","将偏移归零");
    connect(reset,&QPushButton::clicked,this,[this]{dx->setValue(0);dy->setValue(0);});
    xy->addWidget(reset);v->addLayout(xy);
    v->addWidget(divider());
    auto *zoneBar=row();
    zoneBar->addWidget(label("检测区域","title"));zoneBar->addStretch();
    auto *clear=button("全图","reset","compact","清除所有区域，检测重叠范围");
    clear->setObjectName("clearZones");
    connect(clear,&QPushButton::clicked,this,[this]{
        regions.clear();refreshZones();schedule();
    });
    zoneBar->addWidget(clear);v->addLayout(zoneBar);
    auto *types=row(nullptr,0,4);
    auto *g=new QButtonGroup(this);
    const QStringList names={"漫游","矩形","多边形"};
    for(int i=0;i<3;++i) {
        auto *btn=button(names[i],{},"compact");
        btn->setObjectName("zoneTool"+n(i));modes<<btn;btn->setCheckable(true);btn->setChecked(!i);
        g->addButton(btn);types->addWidget(btn,1);
        connect(btn,&QPushButton::clicked,this,[this,i]{setTool(i);});
    }
    v->addLayout(types);
    zones=new QListWidget;zones->setObjectName("zones");
    zones->setMinimumHeight(102);zones->setSizePolicy(QSizePolicy::Preferred,QSizePolicy::Ignored);
    zones->setHorizontalScrollBarPolicy(Qt::ScrollBarAlwaysOff);
    zones->setVerticalScrollMode(QAbstractItemView::ScrollPerPixel);
    v->addWidget(zones,1);
    auto *actions=row();
    zoneEdit=button("重命名",{},"compact");zoneRemove=button("删除","trash","compact");
    zoneRemove->setObjectName("removeZone");
    connect(zoneEdit,&QPushButton::clicked,this,&DiffPage::editZone);
    connect(zoneRemove,&QPushButton::clicked,this,&DiffPage::removeZone);
    actions->addWidget(zoneEdit,1);actions->addWidget(zoneRemove,1);v->addLayout(actions);
    connect(zones,&QListWidget::currentRowChanged,this,[this](int i){
        const bool active=i>=0 && i<regions.size();
        zoneEdit->setEnabled(active);zoneRemove->setEnabled(active);
        if(!active) return;
        if(view && !busy()) view->select(-1,i,false);
        if(i<out.regions.size() && out.error.isEmpty()) {
            auto m=out.regions[i];
            regionStats->setText(QString("%1 px   ·   变化 %2 px\nMAE  %3    峰值  %4").arg(m.count).arg(m.changed).arg(real(m.mae(),3)).arg(m.peak));
        }
    });
    connect(zones,&QListWidget::itemDoubleClicked,this,[this](QListWidgetItem *){
        if (!busy()) {layerMode->setCurrentIndex(0);view->select(-1,zones->currentRow(),true);}
    });
    regionStats=label({},"tiny");regionStats->setMinimumHeight(43);regionStats->setWordWrap(true);
    v->addWidget(regionStats);
    reportBtn=button("分区测量表","grid");reportBtn->setObjectName("zoneTable");
    connect(reportBtn,&QPushButton::clicked,this,&DiffPage::details);
    v->addWidget(reportBtn);
    auto *leftPane=ui::scroll(pane);leftPane->setFixedWidth(266);
    return leftPane;
}

QWidget *DiffPage::imagePanel() {
    auto *panelWidget=panel();
    auto *v=col(panelWidget,10,7);
    auto *bar=row(nullptr,0,4);
    view=new DiffView;
    layerMode=new QComboBox;layerMode->setObjectName("diffLayer");
    layerMode->addItems({"差异标注","参考图 A","待测图 B","原始差值","二值掩膜","滑动对比"});
    layerMode->setMinimumWidth(117);
    connect(layerMode,qOverload<int>(&QComboBox::currentIndexChanged),view,&DiffView::layer);
    bar->addWidget(layerMode);
    areas=button("区域","rect","compact");areas->setCheckable(true);areas->setChecked(true);
    connect(areas,&QPushButton::toggled,view,&DiffView::showAreas);
    bar->addWidget(areas);
    bar->addStretch();
    auto *minus=button({},"minus","plain","缩小");
    auto *plus=button({},"plus","plain","放大");
    auto *fit=button({},"fit","plain","适应窗口   F");
    fit->setShortcut(QKeySequence("F"));
    zoomLabel=label({},"tiny");
    for(auto *btn:{minus,plus}) connect(btn,&QPushButton::clicked,this,[this,btn,plus]{
        view->zoomAt(btn==plus?1.25:.8,view->rect().center());
    });
    connect(view,&Canvas::viewChanged,this,[this](double z){zoomLabel->setText(real(z*100,0)+"%");});
    connect(fit,&QPushButton::clicked,view,&Canvas::fit);
    bar->addWidget(minus);bar->addWidget(zoomLabel);bar->addWidget(plus);bar->addWidget(fit);
    v->addLayout(bar);v->addWidget(view,1);
    auto *legend=row(nullptr,0,6);
    auto swatch=[legend](const QString &color,const QString &title){
        auto *dot=label({});dot->setFixedSize(10,10);dot->setStyleSheet("background:"+color+";border-radius:3px");
        legend->addWidget(dot);legend->addWidget(label(title,"tiny"));
    };
    swatch("#f6a256","B 较亮或等亮");legend->addSpacing(5);swatch("#40bfd6","B 较暗");
    legend->addStretch();
    info=label({},"tiny");legend->addWidget(info);v->addLayout(legend);
    connect(view,&Canvas::selection,this,&DiffPage::addZone);
    connect(view,&Canvas::probe,this,&DiffPage::readPoint);
    connect(view,&DiffView::spotChosen,this,[this](int index){spots->selectRow(index);focus(index,false);});
    connect(view,&Canvas::dropped,this,[this](const QStringList &list){
        if(list.isEmpty()) return;
        if(list.first().endsWith(".json",Qt::CaseInsensitive)) {openRecipe(list.first());return;}
        if(list.size()>1) emit loadPair(list[0],list[1]);
        else emit loadFile(list[0],a.isNull()?0:1);
    });
    return panelWidget;
}
QWidget *DiffPage::measurements() {
    auto *pane=panel();auto *v=col(pane,15,10);
    auto *title=row();title->addWidget(label("检测结果","title"));title->addStretch();
    elapsed=label({},"tiny");title->addWidget(elapsed);v->addLayout(title);
    auto *verdict=row(nullptr,0,10);
    status=label({},"value");status->setFixedSize(57,42);status->setAlignment(Qt::AlignCenter);
    status->setObjectName("verdict");changeCount=label({},"strong");flex(changeCount);
    verdict->addWidget(status);verdict->addWidget(changeCount,1);
    v->addLayout(verdict);
    auto *summaryPanel=panel("inset");
    auto *grid=new QGridLayout(summaryPanel);grid->setContentsMargins(12,10,12,10);
    grid->setVerticalSpacing(3);grid->setHorizontalSpacing(10);
    auto value=[&](int r,int c,QString name){
        auto *val=label("—","value");flex(val);
        grid->addWidget(label(name,"tiny"),r,c);grid->addWidget(val,r+1,c);
        return val;
    };
    area=value(0,0,"变化像素");percent=value(0,1,"变化率");
    grid->setRowMinimumHeight(2,5);
    peak=value(3,0,"最大差值");mae=value(3,1,"MAE");
    grid->setRowMinimumHeight(5,5);
    rmse=value(6,0,"RMSE");psnr=value(6,1,"PSNR  ·  dB");
    grid->setColumnStretch(0,1);grid->setColumnStretch(1,1);v->addWidget(summaryPanel);
    v->addWidget(divider());
    auto *bar=row();bar->addWidget(label("变化区域","title"));bar->addStretch();
    go=button("定位","target","compact");go->setObjectName("zoomSpot");
    bar->addWidget(go);v->addLayout(bar);
    spots=table({"编号","面积 px²","峰值"});
    spots->setObjectName("spots");spots->setMinimumHeight(114);
    spots->setSizePolicy(QSizePolicy::Preferred,QSizePolicy::Ignored);
    v->addWidget(spots,1);
    empty=label({},"muted");empty->setWordWrap(true);empty->setAlignment(Qt::AlignCenter);
    empty->setMinimumHeight(100);v->addWidget(empty,1);
    connect(spots,&QTableWidget::currentCellChanged,this,[this](int i,int,int,int){focus(i,false);});
    connect(spots,&QTableWidget::cellClicked,this,[this](int i,int){focus(i,false);});
    connect(spots,&QTableWidget::cellDoubleClicked,this,[this](int i,int){focus(i,true);});
    connect(go,&QPushButton::clicked,this,[this]{focus(spots->currentRow(),true);});
    v->addWidget(divider());
    auto *thumbs=row(nullptr,0,10);
    for(int i=0;i<2;++i) {
        auto *side=col(nullptr,0,4);
        auto *im=label({});im->setAlignment(Qt::AlignCenter);im->setFixedSize(129,90);
        if(i) sampleB=im;else sampleA=im;
        side->addWidget(label(i?"待测 B":"参考 A","tiny"));side->addWidget(im);
        thumbs->addLayout(side,1);
    }
    v->addLayout(thumbs);
    position=label({},"tiny");position->setMinimumHeight(40);position->setWordWrap(true);
    v->addWidget(position);
    probe=button("在像素分析中查看","target");
    probe->setObjectName("jumpToPixel");
    connect(probe,&QPushButton::clicked,this,[this]{
        int row=spots->currentRow();
        if(row<0 || row>=out.spots.size()) return;
        auto pt=out.spots.at(row).peakAt;emit inspectAt(pt,pt+recipe().shift);
    });
    v->addWidget(probe);
    auto *scrollArea=ui::scroll(pane);scrollArea->setFixedWidth(322);return scrollArea;
}
Recipe DiffPage::recipe() const {
    Recipe r;
    r.size=a.size();r.bits=deep(a)?16:8;
    r.shift={dx->value(),dy->value()};r.zones=regions;r.color=metric->currentIndex()==1;
    r.threshold=threshold->value();r.minArea=minimum->value();r.allowed=allowed->value();
    return r;
}
void DiffPage::setSources(QImage first,QString left,QImage second,QString right,bool demo) {
    bool keep=a.cacheKey()==first.cacheKey() && !a.isNull();
    a=first;b=second;nameA=left;nameB=right;
    view->setPair(a,b);point->clear();
    if(!keep || demo) {
        Recipe fresh;fresh.size=a.size();fresh.bits=deep(a)?16:8;
        if(fresh.bits==16) fresh.threshold=128;
        setRecipe(demo?Recipe::demo():fresh);
    } else schedule();
    info->setText(QString("%1 × %2   ·   %3 bit").arg(a.width()).arg(a.height()).arg(deep(a)?16:8));
}
void DiffPage::setRecipe(const Recipe &r) {
    editing=true;
    threshold->setMaximum((1<<r.bits)-1);
    findChild<QSlider *>("thresholdSlider")->setMaximum((1<<r.bits)-1);
    threshold->setValue(r.threshold);minimum->setValue(r.minArea);allowed->setValue(r.allowed);
    metric->setCurrentIndex(r.color?1:0);
    dx->setValue(r.shift.x());dy->setValue(r.shift.y());
    regions=r.zones;refreshZones();setTool(0);
    editing=false;schedule();
}
void DiffPage::setTool(int i) {
    modes.at(i)->setChecked(true);view->tool(Canvas::Mode(i));
    if(i) {areas->setChecked(true);layerMode->setCurrentIndex(0);}
}
void DiffPage::addZone(const Selection &s) {
    setTool(0);
    Zone z;z.rect=s.rect;z.poly=s.poly;
    z.name="区域 "+n(int(regions.size())+1);
    auto candidate=recipe();candidate.zones<<z;
    if(!candidate.error().isEmpty()) {message(candidate.error());return;}
    regions<<z;refreshZones();schedule();
}
void DiffPage::refreshZones() {
    QSignalBlocker block(zones);
    zones->clear();
    for(int i=0;i<regions.size();++i) {
        const auto &z=regions.at(i);
        auto *item=new QListWidgetItem(z.name,zones);
        item->setToolTip(z.name+"    "+n(z.bounds().width())+" × "+n(z.bounds().height()));
        item->setSizeHint(QSize(112,34));
    }
    if(regions.isEmpty()) {
        auto *item=new QListWidgetItem("全图重叠范围",zones);item->setFlags(Qt::NoItemFlags);
    }
    zoneEdit->setEnabled(false);zoneRemove->setEnabled(false);regionStats->clear();
}
void DiffPage::editZone() {
    int i=zones->currentRow();if(i<0 || i>=regions.size()) return;
    bool accepted=false;
    auto value=QInputDialog::getText(this,"重命名区域","名称",QLineEdit::Normal,regions.at(i).name,&accepted).trimmed();
    if(!accepted) return;
    if(value.isEmpty() || value.size()>48) {message("请输入 1 至 48 个字符");return;}
    regions[i].name=value;refreshZones();schedule();
}
void DiffPage::removeZone() {
    int i=zones->currentRow();if(i<0 || i>=regions.size()) return;
    regions.removeAt(i);refreshZones();schedule();
}

void DiffPage::schedule() {
    if(editing) return;
    if(stop) stop->store(true);
    ++serial;pending=false;aligning=false;timer.start();
    out={};view->clearResult();
    for(auto *btn:{save,probe,go,reportBtn}) btn->setEnabled(false);
    autoShift->setEnabled(false);
    batchBtn->setEnabled(!a.isNull() && recipe().error().isEmpty());
    status->setText("···");status->setStyleSheet({});
    changeCount->setText("正在比较");elapsed->clear();
    for (auto *l:{area,percent,peak,mae,rmse,psnr}) l->setText("—");
    spots->setRowCount(0);
    sampleA->clear();sampleB->clear();position->clear();regionStats->clear();empty->clear();
    message("A   "+nameA+"      /      B   "+(b.isNull()?"未载入":nameB));
}
void DiffPage::compute() {
    if(running) {pending=true;return;}
    pending=false;running=true;
    stop=std::make_shared<std::atomic_bool>(false);
    auto *job=new QFutureWatcher<Comparison>(this);
    connect(job,&QFutureWatcher<Comparison>::finished,this,[this,job,key=serial]{
        job->deleteLater();running=false;
        if(key==serial) {out=job->result();present();}
        if(pending) compute();
    });
    job->setFuture(QtConcurrent::run([left=a,right=b,r=recipe(),cancel=stop]{return compare(left,right,r,cancel);}));
}
void DiffPage::present() {
    const auto r=recipe();
    autoShift->setEnabled(!b.isNull() && a.size()==b.size() && deep(a)==deep(b));
    bool valid=out.error.isEmpty() && out.all.count>0;
    bool ok=valid && out.ok(r);
    status->setStyleSheet(QString("font: bold 21px 'Segoe UI'; border-radius:7px; color:%1; background:%2;")
        .arg(ok?"#126955":valid?"#ac4530":"#4c637d").arg(ok?"#e2f4ed":valid?"#fbeae4":"#e7eef5"));
    status->setText(!valid?"—":ok?"OK":"NG");
    changeCount->setText(!valid?"等待有效图像":QString("%1 处变化  ·  容许 %2 px").arg(out.spots.size()).arg(r.allowed));
    save->setEnabled(valid);reportBtn->setEnabled(valid);
    bool has=valid && !out.spots.isEmpty();
    empty->setVisible(!has);spots->setVisible(has);
    empty->setText(!valid?out.error:has?"":"未发现符合条件的变化");
    if(!valid) {
        refreshZones();
        if(!out.error.isEmpty()) message(out.error);
        return;
    }
    elapsed->setText(real(out.ms,1)+" ms");
    area->setText(n(out.all.changed));percent->setText(real(out.all.rate(),3)+"%");
    peak->setText(n(out.all.peak));mae->setText(real(out.all.mae(),3));
    rmse->setText(real(out.all.rmse(),3));psnr->setText(out.all.psnr(r.bits));
    view->showResult(out,r);
    regionStats->setText(QString("有效 %1 px    ·    命中 %2 px\n过滤 %3 px").arg(out.all.count).arg(out.all.above).arg(out.all.above-out.all.changed));
    zones->setCurrentRow(-1);
    for(int i=0;i<regions.size();++i) {
        auto *item=zones->item(i);
        item->setText(QString("%1     %2 px").arg(regions[i].name).arg(out.regions[i].changed));
    }
    if(!has) return;
    QSignalBlocker guard(spots);
    spots->setRowCount(int(out.spots.size()));
    for(int i=0;i<out.spots.size();++i) {
        const auto &s=out.spots.at(i);
        fill(spots,i,{QString("#%1").arg(i+1,2,10,QChar('0')),n(s.count),n(s.peak)});
    }
    spots->selectRow(0);focus(0,false);
}
void DiffPage::focus(int index,bool zoom) {
    if(index<0 || index>=out.spots.size() || !out.error.isEmpty()) return;
    auto s=out.spots.at(index);
    go->setEnabled(true);probe->setEnabled(true);
    if(zoom) layerMode->setCurrentIndex(0);
    view->select(index,-1,zoom);
    int pad=std::max(8,std::max(s.rect.width(),s.rect.height())/5);
    QRect box=s.rect.adjusted(-pad,-pad,pad,pad);
    int w=std::max(box.width(),int(box.height()*1.42));
    int h=std::max(box.height(),int(box.width()/1.42));
    auto center=box.center();box.setSize({w,h});box.moveCenter(center);box=box.intersected(out.overlap);
    auto thumb=[&](const QImage &im,QPoint offset,QLabel *dest){
        // Draw just the crop into a small buffer. Large connected regions never
        // require a second full-resolution copy on the GUI thread.
        QPixmap pix(129,90);pix.fill(ui::canvas());
        QPainter p(&pix);
        p.setRenderHint(QPainter::SmoothPixmapTransform,box.width()>129);
        QSizeF size=QSizeF(box.size()).scaled(129,90,Qt::KeepAspectRatio);
        p.drawImage(QRectF(QPointF((129-size.width())*.5,(90-size.height())*.5),size),im,box.translated(offset));
        p.end();dest->setPixmap(pix);
    };
    thumb(a,{},sampleA);thumb(b,recipe().shift,sampleB);
    position->setText(QString("峰值坐标  %1     均差  %2\n包围框  %3 × %4 px").arg(coords(s.peakAt))
        .arg(real(double(s.sum)/s.count)).arg(s.rect.width()).arg(s.rect.height()));
    readPoint(s.peakAt);
}
void DiffPage::readPoint(QPoint pt) {
    auto r=recipe();QPoint q=pt+r.shift;
    if(!a.rect().contains(pt) || !b.rect().contains(q) || deep(a)!=deep(b)) {point->clear();return;}
    point->setText(QString("A %1   %2      B %3   %4      Δ %5").arg(coords(pt)).arg(intensity(a,pt.x(),pt.y()))
        .arg(coords(q)).arg(intensity(b,q.x(),q.y())).arg(difference(a,pt,b,q,r.color)));
}
void DiffPage::message(const QString &text) {footer->setText(text);footer->setToolTip(text);}
void DiffPage::smartShift() {
    if(b.isNull() || busy()) return;
    aligning=true;
    for(auto *action:{autoShift,save,batchBtn,probe,reportBtn,go}) action->setEnabled(false);
    message("正在估计平移偏移…");
    const auto key=serial;
    auto *job=new QFutureWatcher<Alignment>(this);
    connect(job,&QFutureWatcher<Alignment>::finished,this,[this,job,key]{
        job->deleteLater();
        if(serial!=key) return;
        aligning=false;
        const auto match=job->result();
        if(!match.error.isEmpty()) {
            batchBtn->setEnabled(!a.isNull() && recipe().error().isEmpty());
            present();message(match.error);return;
        }
        editing=true;dx->setValue(match.shift.x());dy->setValue(match.shift.y());editing=false;
        schedule();
        message("估计偏移  "+coords(match.shift)+" px      采样灰度 MAE   "+real(match.before,3)+"  →  "+real(match.after,3));
    });
    job->setFuture(QtConcurrent::run([left=a,right=b]{return align(left,right);}));
}
void DiffPage::saveRecipe() {
    if (aligning) {message("正在估计平移偏移…");return;}
    const auto r=recipe();
    if(!r.error().isEmpty()) {message(r.error());return;}
    auto path=QFileDialog::getSaveFileName(this,"保存对比方案","comparison.json","JSON (*.json)");
    if(path.isEmpty()) return;
    auto error=writeBytes(path,encodeRecipe(r));message(error.isEmpty()?"已保存方案  "+path:error);
}
bool DiffPage::openRecipe(const QString &path) {
    QFile file(path);Recipe r;
    if(!file.open(QIODevice::ReadOnly) || file.size()>512*1024 || !decodeRecipe(file.readAll(),&r)) {
        message("方案无效，请检查文件版本、尺寸与参数");return false;
    }
    if(a.size()!=r.size || r.bits!=(deep(a)?16:8)) {
        message("方案与参考图的尺寸或位深不一致，当前参数保持不变");return false;
    }
    setRecipe(r);return true;
}
void DiffPage::details() {
    if(busy() || out.regions.isEmpty()) return;
    QDialog dialog(this);dialog.setWindowFlag(Qt::WindowContextHelpButtonHint,false);
    dialog.setWindowTitle("分区测量表");dialog.resize(1020,540);
    auto *v=col(&dialog,16,10);auto *head=row();
    head->addWidget(label("分区测量表","title"));head->addStretch();
    head->addWidget(guideButton(&dialog,Topic::Regions));v->addLayout(head);
    auto *t=table({"区域","有效像素","阈值命中","变化像素","变化率 %","峰值","MAE","RMSE","PSNR dB"});
    t->setRowCount(int(out.regions.size()));t->setObjectName("regionTable");
    t->horizontalHeader()->setSectionResizeMode(QHeaderView::Interactive);
    for(int i=0;i<out.regions.size();++i) {
        const auto &m=out.regions.at(i);
        fill(t,i,{regions.isEmpty()?"全图":regions.at(i).name,n(m.count),n(m.above),n(m.changed),
                  real(m.rate(),4),n(m.peak),real(m.mae(),4),real(m.rmse(),4),m.psnr(recipe().bits)});
    }
    t->resizeColumnsToContents();t->horizontalHeader()->setStretchLastSection(true);v->addWidget(t,1);
    connect(t,&QTableWidget::cellDoubleClicked,&dialog,[this,&dialog](int i,int){
        if(i>=regions.size()) return;
        dialog.accept();zones->setCurrentRow(i);layerMode->setCurrentIndex(0);areas->setChecked(true);view->select(-1,i,true);
    });
    compact(&dialog);dialog.exec();
}

void DiffPage::report(bool batch) {
    if(aligning) return;
    if(!batch && (busy() || !out.error.isEmpty() || !out.all.count)) return;
    QStringList paths;
    if(batch) {
        paths=QFileDialog::getOpenFileNames(this,"选择待测图片 B",{},imageFilter());
        if(paths.isEmpty()) return;
    }
    auto root=QFileDialog::getExistingDirectory(this,"选择输出目录，将自动创建子文件夹");
    if(root.isEmpty()) return;
    auto progress=std::make_shared<Job>();
    auto *popup=new QProgressDialog(batch?"正在逐张复测…":"正在保存报告…","停止",0,int(paths.size()),this);
    popup->setWindowModality(Qt::WindowModal);popup->setMinimumWidth(380);
    popup->setAutoReset(false);popup->setAutoClose(false);popup->setMinimumDuration(0);
    if(!batch) popup->setCancelButton(nullptr);
    popup->show();
    auto *tick=new QTimer(popup);
    connect(tick,&QTimer::timeout,popup,[progress,popup]{if(!popup->wasCanceled()) popup->setValue(progress->done.load());});
    connect(popup,&QProgressDialog::canceled,popup,[progress]{progress->stop.store(true);});
    connect(this,&QObject::destroyed,popup,[progress]{progress->stop.store(true);});
    if(batch) tick->start(100);
    auto *job=new QFutureWatcher<Exported>(this);
    connect(job,&QFutureWatcher<Exported>::finished,this,[this,batch,job,popup,tick]{
        tick->stop();popup->hide();popup->deleteLater();job->deleteLater();
        auto result=job->result();
        if(!result.error.isEmpty()) {QMessageBox::warning(this,"导出失败",result.error);return;}
        auto file=QDir(result.folder).filePath(batch?"index.html":"report.html");
        QString title=QString("合格 %1    不合格 %2    错误 %3").arg(result.passed).arg(result.failed).arg(result.errors);
        QMessageBox done(QMessageBox::Information,result.canceled?"已停止复测":"报告已保存",
                         title+"\n\n"+QDir::toNativeSeparators(file),QMessageBox::Close,this);
        done.setTextFormat(Qt::PlainText);
        auto *show=done.addButton("查看报告",QMessageBox::ActionRole);
        auto *dir=done.addButton("打开目录",QMessageBox::ActionRole);
        done.exec();
        if(done.clickedButton()==show) QDesktopServices::openUrl(QUrl::fromLocalFile(file));
        if(done.clickedButton()==dir) QDesktopServices::openUrl(QUrl::fromLocalFile(result.folder));
    });
    job->setFuture(QtConcurrent::run([batch,root,paths,left=a,first=nameA,second=nameB,r=recipe(),result=out,progress]{
        return batch?batchCompare(root,left,first,paths,r,*progress):exportResult(root,first,second,r,result);
    }));
}
}
