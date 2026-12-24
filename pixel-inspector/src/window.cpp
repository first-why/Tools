#include "window.h"
#include <QButtonGroup>
#include <QClipboard>
#include <QFileDialog>
#include <QFileInfo>
#include <QDialog>
#include <QDoubleSpinBox>
#include <QFormLayout>
#include <QSpinBox>
#include <QMessageBox>
#include <QSaveFile>
#include <QShortcut>
#include <QSignalBlocker>
#include <QtConcurrent/QtConcurrentRun>

using namespace ui;

Window::Window() {
    setWindowTitle("PixelInspector  ·  像素分析工作台");
    resize(1440,900);
    pages=new QStackedLayout(this);
    analyzer=new QWidget;analyzer->setObjectName("analyzer");
    comparison=new pi::DiffPage;
    pages->addWidget(analyzer);pages->addWidget(comparison);
    auto *outer=col(analyzer,0,0);
    auto *top=header(outer,{});
    connect(navigation(top,false),&QPushButton::clicked,this,[this]{showComparison(true);});
    connect(comparison,&pi::DiffPage::analyzePage,this,[this]{showComparison(false);});
    connect(comparison,&pi::DiffPage::demoPair,this,[this](bool same){demo(true,same);});
    connect(comparison,&pi::DiffPage::loadPair,this,[this](const QString &left,const QString &right){
        if(open(left,0)) open(right,1);
    });
    connect(comparison,&pi::DiffPage::loadFile,this,[this](const QString &path,int i){open(path,i);});
    connect(comparison,&pi::DiffPage::inspectAt,this,[this](QPoint a,QPoint b){
        showComparison(false);focusImage(0);select({});freeze->setChecked(true);
        sync->setChecked(a==b);
        inspect(a);
        for(int i=0;i<2;++i) src[i].view->setView(5,QPointF(i?b:a)+QPointF(.5,.5));
        zoom->setText("500%");
        if(a!=b) hint("已按各自坐标居中。两侧探针仍按同一原图坐标取值。");
    });
    auto *example=button("示例","demo","plain","重新载入电路板");
    auto *pair=button("缺陷对照","compare","plain","载入两张示例图，查找缺脚与划痕");
    example->setObjectName("sampleMenu");
    pair->setObjectName("demoPair");
    auto *openBtn=button("打开图像","open","primary","打开文件   Ctrl+O");
    auto *compare=button("添加对比","compare",{},"选择对照图 B   Ctrl+Shift+O");
    exportBtn=button("导出","save",{},"导出数据或选区");
    auto *menu=new QMenu(exportBtn);
    menu->addAction("统计与剖面数据  ·  CSV",this,[this]{exportAs(false);});
    menu->addAction("当前图像或选区  ·  PNG",this,[this]{exportAs(true);});
    menu->addAction("复制像素读数",this,[this]{
        qApp->clipboard()->setText(coordinates->text()+"   "+rgb->text()+"   "+hsv->text()+"   Gray "+gray->text());
        hint("已复制当前像素信息");
    });
    exportBtn->setMenu(menu);
    for (auto *b : {example,pair,compare,exportBtn,openBtn}) top->addWidget(b);
    finishHeader(top,analyzer,Topic::Analyzer);
    auto *body=row(nullptr,12,12);
    outer->addLayout(body,1);
    auto *work=col(nullptr,0,10);
    body->addLayout(work,1);
    for (int i=0;i<2;++i) {
        auto *c=src[i].view=new Canvas;
        c->setObjectName("view"+QString::number(i));
        connect(c,&Canvas::selected,this,[this,i]{focusImage(i);});
        connect(c,&Canvas::selection,this,&Window::select);
        connect(c,&Canvas::probe,this,[this,i](QPoint pt){
            if (!freeze->isChecked() && src[current].image.rect().contains(pt)) inspect(pt);
        });
        connect(c,&Canvas::viewChanged,this,[this,i](double z,QPointF center){
            if (linked && !src[1].image.isNull()) src[1-i].view->setView(z,center);
            if (i==current || linked) zoom->setText(QString::number(z*100,'f',z<1?1:0)+"%");
        });
        connect(c,&Canvas::dropped,this,[this,i](const QStringList &files){
            if (files.size()>1) { if (open(files[0])) open(files[1],1); }
            else open(files.first(),i);
        });
    }
    work->addWidget(toolbar());
    auto *vert=new QSplitter(Qt::Vertical);
    vert->setHandleWidth(10);
    vert->setChildrenCollapsible(false);
    work->addWidget(vert,1);
    auto *frame=panel();
    auto *fl=col(frame,1,0);
    images=new QSplitter;
    images->setHandleWidth(4);
    images->setChildrenCollapsible(false);
    fl->addWidget(images,1);
    for (const auto &s : src) images->addWidget(s.view);
    src[1].view->hide();
    auto *foot=row(nullptr,0,8);
    foot->setContentsMargins(10,7,10,7);
    chooseA=button("A",{},"compact"); chooseB=button("B",{},"compact");
    chooseA->setCheckable(true); chooseB->setCheckable(true);
    chooseA->setFixedWidth(32); chooseB->setFixedWidth(32);
    sync=button("同步缩放",{},"compact","两图使用相同的像素中心与缩放比例");
    sync->setCheckable(true); sync->setChecked(true);
    remove=button("关闭 B",{},"compact");
    stretch=button("拉伸灰度",{},"compact","按当前统计范围增强对比度，保留原值");
    stretch->setCheckable(true);
    meta=label({},"tiny");
    meta->setSizePolicy(QSizePolicy::Ignored,QSizePolicy::Preferred);
    foot->addWidget(chooseA); foot->addWidget(chooseB);
    foot->addWidget(meta,1);
    for (auto *b : {stretch,sync,remove}) foot->addWidget(b);
    fl->addLayout(foot);
    vert->addWidget(frame);
    auto *bottom=panel();
    auto *bl=col(bottom,12,5);
    auto *lineHeader=row();
    lineHeader->addWidget(label("灰度剖面","title"));
    axis=new QComboBox;
    axis->addItems({"水平线","垂直线","自定义线"});
    lineHeader->addWidget(axis);
    sampleCount=label({},"tiny");
    lineHeader->addWidget(sampleCount);
    lineHeader->addStretch();
    distance=label({},"accent");
    lineHeader->addWidget(distance);
    auto *cal=button("标定", "ruler","compact","设置每像素对应的毫米数");
    cal->setObjectName("calibrate");
    lineHeader->addWidget(cal);
    bl->addLayout(lineHeader);
    curve=new Chart;
    bl->addWidget(curve,1);
    vert->addWidget(bottom);
    vert->setSizes({530,180});
    vert->setStretchFactor(0,1);
    body->addWidget(inspector());
    message=label({},"tiny");
    message->setContentsMargins(17,0,10,8);
    message->setSizePolicy(QSizePolicy::Ignored,QSizePolicy::Preferred);
    outer->addWidget(message);
    auto *samplesMenu=new QMenu(example);
    samplesMenu->addAction("电路板",this,[this]{demo(false);});
    samplesMenu->addAction("16 位灰度阶梯",this,[this]{
        load(pi::steps16(),"steps-16bit.png",0);
        hint("16 位阶梯   ·   28000 – 29920");
    });
    example->setToolTip("选择示例图像");
    example->setMenu(samplesMenu);
    connect(pair,&QPushButton::clicked,this,[this]{demo(true);});
    connect(openBtn,&QPushButton::clicked,this,[this]{choose(0);});
    connect(compare,&QPushButton::clicked,this,[this]{choose(1);});
    connect(cal,&QPushButton::clicked,this,&Window::calibrate);
    connect(chooseA,&QPushButton::clicked,this,[this]{focusImage(0);refresh();});
    connect(chooseB,&QPushButton::clicked,this,[this]{focusImage(1);refresh();});
    connect(sync,&QPushButton::toggled,this,[this](bool on){
        linked=on;
        if (on) src[1-current].view->setView(src[current].view->zoom(),src[current].view->center());
    });
    connect(remove,&QPushButton::clicked,this,&Window::hidePair);
    connect(stretch,&QPushButton::clicked,this,&Window::changeDisplay);
    lineTimer.setSingleShot(true);
    lineTimer.setInterval(35);
    connect(&lineTimer,&QTimer::timeout,this,&Window::showLine);
    connect(axis,qOverload<int>(&QComboBox::currentIndexChanged),this,[this](int i){
        if (i==2 && section.size()!=2) {
            axis->setCurrentIndex(0);
            hint("尚无自定义剖线");
        }
        showLine();
    });
    openBtn->setShortcut(QKeySequence::Open);
    compare->setShortcut(QKeySequence("Ctrl+Shift+O"));
    auto shortcut=[this](const QKeySequence &key,auto action) {
        connect(new QShortcut(key,analyzer),&QShortcut::activated,this,action);
    };
    shortcut(QKeySequence::Save,[this]{exportAs(false);});
    shortcut(QKeySequence::Paste,[this]{
        auto im=qApp->clipboard()->image();
        if (!im.isNull()) { im.setDevicePixelRatio(1); load(im,"Clipboard",0); }
        else hint("剪贴板里没有图像");
    });
    shortcut(QKeySequence("C"),[menu]{menu->actions().last()->trigger();});
    shortcut(QKeySequence("Esc"),[this]{select({});});
    shortcut(QKeySequence("F"),[this]{fit();});
    shortcut(QKeySequence("1"),[this]{src[current].view->original();});
    demo(true);
    showComparison(true);
    src[0].view->setFocusPolicy(Qt::StrongFocus);

}
void Window::showComparison(bool second) {
    pages->setCurrentWidget(second?static_cast<QWidget *>(comparison):analyzer);
    if (second) comparison->findChild<pi::DiffView *>("diffView")->setFocus();
    else src[current].view->setFocus();
}
Window::~Window() { if (stop) stop->store(true); }

QWidget *Window::toolbar() {
    auto *bar=panel();
    auto *tools=row(bar,7,4);
    auto *group=new QButtonGroup(this);
    QStringList names={"漫游","矩形","多边形","剖线","角度"};
    QStringList icons={"pan","rect","poly","ruler","angle"};
    QStringList tips={"滚轮缩放  ·  拖动平移  ·  双击适屏  ·  C 复制当前读数",
                      "拖动选取矩形区域  ·  Esc 清除","逐点单击绘制  ·  右键或双击闭合",
                      "拖动测量长度并生成灰度剖面","依次点选起点、顶点与终点"};
    normalHint="漫游";
    for (int i=0;i<names.size();++i) {
        auto *b=button(names[i],icons[i],"compact",tips[i]);
        group->addButton(b);
        b->setCheckable(true); b->setChecked(i==0);
        b->setObjectName("mode"+QString::number(i));
        tools->addWidget(b);
        connect(b,&QPushButton::clicked,this,[this,i,caption=names[i]]{
            normalHint=caption;
            message->setText(normalHint);
            for (auto &s : src) s.view->setMode(Canvas::Mode(i));
        });
    }
    auto *clear=button({},"trash","plain","清除选区   Esc");
    tools->addWidget(clear);
    tools->addStretch();
    connect(clear,&QPushButton::clicked,this,[this]{select({});});
    auto *grid=button({},"grid","plain","像素网格，放大至 900% 后显示");
    auto *cross=button({},"target","plain","十字光标");
    for (auto *b : {grid,cross}) {b->setCheckable(true); b->setChecked(true); tools->addWidget(b);}
    connect(grid,&QPushButton::toggled,this,[this](bool v){for(auto &s : src) s.view->setGrid(v);});
    connect(cross,&QPushButton::toggled,this,[this](bool v){for(auto &s : src) s.view->setCross(v);});
    tools->addWidget(divider(true));
    auto *minus=button({},"minus","plain","缩小");
    auto *plus=button({},"plus","plain","放大");
    auto *fitBtn=button({},"fit","plain","适应窗口   F");
    auto *one=button("1:1",{},"compact","实际尺寸   1");
    zoom=label({},"mono"); zoom->setAlignment(Qt::AlignCenter); zoom->setMinimumWidth(58);
    tools->addWidget(minus); tools->addWidget(zoom); tools->addWidget(plus);
    tools->addWidget(one); tools->addWidget(fitBtn);
    for(auto *b : {minus,plus}) connect(b,&QPushButton::clicked,this,[this,b,plus]{
        auto *v=src[current].view;
        v->zoomAt(b==plus ? 1.25 : .8,v->rect().center());
    });
    connect(fitBtn,&QPushButton::clicked,this,&Window::fit);
    connect(one,&QPushButton::clicked,this,[this]{src[current].view->original();});
    return bar;
}

QWidget *Window::inspector() {
    auto *pane=panel();
    auto *details=col(pane,17,13);
    auto *head=row();
    head->addWidget(label("像素探针","title"));
    head->addStretch();
    auto *go=button({},"target","plain","定位到指定像素   Ctrl+G");
    go->setObjectName("goTo");
    go->setShortcut(QKeySequence("Ctrl+G"));
    connect(go,&QPushButton::clicked,this,&Window::locate);
    freeze=button({},"pin","plain","锁定或恢复探针跟随   L");
    freeze->setCheckable(true);
    freeze->setObjectName("freeze");
    freeze->setShortcut(QKeySequence("L"));
    connect(freeze,&QPushButton::toggled,this,[this](bool yes){
        hint(yes?"探针已锁定":"探针已恢复跟随");
    });
    head->addWidget(go);
    head->addWidget(freeze);
    target=label("A","badge"); head->addWidget(target);
    details->addLayout(head);
    auto *px=row(nullptr,0,14);
    loupe=new Loupe; px->addWidget(loupe);
    auto *fields=col(nullptr,0,6);
    coordinates=label({},"mono");
    fields->addWidget(coordinates);
    auto *colorRow=row();
    swatch=label({}); swatch->setFixedSize(16,16);
    gray=label({},"value");
    colorRow->addWidget(swatch);
    colorRow->addWidget(label("GRAY","tiny"));
    colorRow->addWidget(gray); colorRow->addStretch();
    fields->addLayout(colorRow);
    rgb=label({},"mono"); hsv=label({},"mono");
    fields->addWidget(rgb); fields->addWidget(hsv);
    px->addLayout(fields,1);
    details->addLayout(px);
    other=label({},"muted"); details->addWidget(other);
    details->addWidget(divider());
    details->addWidget(label("区域统计","title"));
    summary=label({},"muted");
    summary->setWordWrap(true);
    details->addWidget(summary);
    auto *metric=panel("inset");
    auto *cells=new QGridLayout(metric);
    cells->setContentsMargins(14,12,14,12);
    cells->setHorizontalSpacing(20); cells->setVerticalSpacing(4);
    auto add=[cells](int r,int c,QString title){
        cells->addWidget(label(title,"tiny"),r,c);
        auto *v=label("—","value"); cells->addWidget(v,r+1,c); return v;
    };
    low=add(0,0,"最小值"); high=add(0,1,"最大值");
    cells->setRowMinimumHeight(2,5);
    mean=add(3,0,"均值"); dev=add(3,1,"标准差");
    details->addWidget(metric);
    details->addWidget(divider());
    auto *hr=row();
    hr->addWidget(label("灰度直方图","title")); hr->addStretch();
    hr->addWidget(label("256 组","tiny")); details->addLayout(hr);
    hist=new Chart;
    hist->setMinimumHeight(126);
    details->addWidget(hist,1);
    auto *save=button("导出统计数据","save",{},"CSV   Ctrl+S");
    details->addWidget(save);
    connect(save,&QPushButton::clicked,this,[this]{exportAs(false);});
    auto *area=ui::scroll(pane);
    area->setFixedWidth(337);
    return area;
}

void Window::hint(const QString &msg) {
    message->setText(msg);
    QTimer::singleShot(4300,this,[this,msg]{if(message->text()==msg)message->setText(normalHint);});
}
void Window::choose(int index) {
    QString path=QFileDialog::getOpenFileName(this,index?"选择对照图 B":"打开图像",{},imageFilter());
    if (!path.isEmpty()) open(path,index);
}
bool Window::open(const QString &path,int index) {
    if (path.endsWith(".json",Qt::CaseInsensitive)) {
        showComparison(true);return comparison->openRecipe(path);
    }
    QString error;
    auto image=ui::read(path,&error);
    if (image.isNull()) { QMessageBox::warning(this,"无法读取图像",error); return false; }
    load(image,QFileInfo(path).fileName(),index);
    return true;
}
void Window::load(const QImage &im,QString name,int index) {
    if (im.isNull() || index<0 || index>1) return;
    if (index==0) {
        hidePair();
        pitch=0;
        freeze->setChecked(false);
        selected={};
        section.clear();
        axis->setCurrentIndex(0);
        pos={im.width()/2,im.height()/2};
    }
    auto &s=src[index];
    s.image=im;
    s.display=im;
    s.name=name;
    s.view->setImage(im,(index?"B   ":"A   ")+name);
    s.view->setVisible(true);
    if (index==1) {
        images->setSizes({500,500});
        s.view->setSelection(selected);
        current=0;
    }
    refresh(); fit();
    inspect(pos); compute(); showLine();
    comparison->setSources(src[0].image,src[0].name,src[1].image,src[1].name);
    message->setText(normalHint);
}
void Window::demo(bool pair,bool identical) {
    load(pi::board(),"PCB-01.png",0);
    if (pair) {
        load(identical?src[0].image:pi::board(true),identical?"PCB-01.png":"PCB-02.png",1);
        comparison->setRecipe(pi::Recipe::demo());
    }
    inspect({1076,478});
    Selection s; s.rect=QRect(1015,428,219,224);
    select(s);
    if (pair) hint(identical?"同图对照":"缺陷对照");
}
void Window::hidePair() {
    auto &b=src[1];
    b.image={}; b.display={};
    b.view->hide();
    b.view->setImage({},{});b.name.clear();
    if(!src[0].image.isNull()) comparison->setSources(src[0].image,src[0].name,{},{});
    current=0;
    if (!src[0].image.isNull()) { refresh(); fit(); compute(); inspect(pos); }
}
void Window::focusImage(int index) {
    if (current==index || src[index].image.isNull()) return;
    current=index;
    refresh(); inspect(pos); compute();
}
void Window::fit() {
    if (!linked && !src[1].image.isNull()) src[1].view->fit();
    src[0].view->fit();
}
void Window::refresh() {
    bool pair=!src[1].image.isNull();
    for(auto *b : {chooseB,sync,remove}) b->setVisible(pair);
    other->setVisible(pair);
    chooseA->setChecked(!current); chooseB->setChecked(current);
    const auto &s=src[current];
    QString tag=current?"B":"A";
    target->setText("图像 "+tag);
    auto im=s.image;
    stretch->setVisible(im.format()==QImage::Format_Grayscale16);
    stretch->setChecked(s.display.cacheKey()!=im.cacheKey());
    QString dim=QString("%1 × %2  ·  %3 bit  ·  %4").arg(im.width()).arg(im.height()).arg(pi::deep(im)?16:8).arg((im.format()==QImage::Format_Grayscale8 || im.format()==QImage::Format_Grayscale16)?"Gray":"RGB");
    meta->setText(dim+"    "+s.name);
    meta->setToolTip(s.name);
    zoom->setText(QString::number(s.view->zoom()*100,'f',1)+"%");
}
void Window::select(const Selection &s) {
    selected=s;
    for(auto &item : src) item.view->setSelection(s);
    section=s.measure;
    if (section.size()==2) axis->setCurrentIndex(2);
    else if (axis->currentIndex()==2) axis->setCurrentIndex(0);
    compute(); showLine();
}
void Window::inspect(QPoint pt) {
    const auto &s=src[current];
    pos=QPoint(qBound(0,pt.x(),s.image.width()-1),qBound(0,pt.y(),s.image.height()-1));
    auto v=pi::pixel(s.image,pos);
    for(auto &item : src) item.view->setProbe(pos);
    loupe->inspect(s.display,pos);
    coordinates->setText(QString("X %1   Y %2").arg(pos.x()).arg(pos.y()));
    rgb->setText(QString("RGB %1 %2 %3").arg(v.r).arg(v.g).arg(v.b));
    hsv->setText(QString("HSV %1 %2 %3").arg(v.color.hue()<0?QString("-"):QString::number(v.color.hue())).arg(v.color.saturation()).arg(v.color.value()));
    gray->setText(QString::number(v.gray));
    QPixmap chip(16,16);
    chip.fill(v.color);
    swatch->setPixmap(chip);
    swatch->setToolTip(v.color.name());
    if (!src[1].image.isNull()) {
        const auto &otherImg=src[1-current].image;
        if (otherImg.rect().contains(pos)) {
            auto b=pi::pixel(otherImg,pos);
            other->setText(QString("%1 灰度  %2     |Δ|  %3").arg(current?"A":"B").arg(b.gray)
                .arg(pi::deep(otherImg)==pi::deep(s.image)?QString::number(qAbs(b.gray-v.gray)):"位深不同"));
        } else other->setText("坐标超出另一张图");
    }
    if (!lineTimer.isActive() && axis->currentIndex()!=2) lineTimer.start();
}
void Window::compute() {
    if (stop) stop->store(true);
    stop=std::make_shared<std::atomic_bool>(false);
    const auto token=++generation;
    computing=true;
    exportBtn->setEnabled(false);
    stretch->setEnabled(false);
    auto *watcher=new QFutureWatcher<pi::Stats>(this);
    connect(watcher,&QFutureWatcher<pi::Stats>::finished,this,[this,watcher,token]{
        watcher->deleteLater();
        if(token!=generation) return;
        stats=watcher->result();
        computing=false;
        stretch->setEnabled(stats.count>0);
        exportBtn->setEnabled(stats.count>0);
        drawStats();
    });
    auto image=src[current].image;
    auto sel=selected;
    watcher->setFuture(QtConcurrent::run([image,sel,cancel=stop]{return pi::analyze(image,sel.rect,sel.poly,cancel);}));
}
void Window::drawStats() {
    const bool has=stats.count>0;
    QString region=!selected.poly.isEmpty()?"多边形":selected.rect.isEmpty()?"整幅图像":"矩形 ROI";
    if (has) {
        summary->setText(QString("%1    %2 × %3    ·    %4 px").arg(region)
            .arg(stats.bounds.width()).arg(stats.bounds.height()).arg(QLocale(QLocale::English).toString(stats.count)));
    } else summary->setText("选区中没有可用像素");
    low->setText(has?QString::number(stats.low):"—"); high->setText(has?QString::number(stats.high):"—");
    mean->setText(has?QString::number(stats.mean,'f',2):"—");
    dev->setText(has?QString::number(stats.deviation,'f',2):"—");
    hist->histogram(stats);
}
void Window::showLine() {
    const auto &im=src[current].image;
    if (im.isNull()) return;
    QPoint a(0,pos.y()),b(im.width()-1,pos.y());
    if (axis->currentIndex()==1) { a={pos.x(),0}; b={pos.x(),im.height()-1}; }
    if (axis->currentIndex()==2 && section.size()==2) { a=section[0]; b=section[1]; }
    samples=pi::raster(a,b);
    values=pi::profile(im,samples);
    curve->line(values,pi::deep(im)?65535:255);
    sampleCount->setText(QString("%1 采样点").arg(values.size()));
    if (section.size()==3) {
        auto deg=pi::angle(section[0],section[1],section[2]);
        distance->setText(deg<0?"无效角度":QString("∠ %1°").arg(deg,0,'f',2));
    } else {
        const double length=QLineF(a,b).length();
        distance->setText(QString::number(length,'f',1)+" px"+(pitch>0?QString("  /  %1 mm").arg(length*pitch,0,'f',3):""));
    }
}
void Window::calibrate() {
    QDialog dialog(this);
    dialog.setWindowFlag(Qt::WindowContextHelpButtonHint,false);
    dialog.setWindowTitle("图像标定");
    auto *box=col(&dialog,20,12);
    auto *bar=row();bar->addWidget(label("长度标定","title"));bar->addStretch();bar->addWidget(guideButton(&dialog,Topic::Calibration));box->addLayout(bar);
    auto *ratio=new QDoubleSpinBox;
    ratio->setObjectName("mmPerPx");
    ratio->setDecimals(8); ratio->setRange(0,1e6); ratio->setSingleStep(.001);
    ratio->setSuffix("  mm / px"); ratio->setValue(pitch);
    const double length=section.size()==2?QLineF(section[0],section[1]).length():0.;
    if (length>0) {
        box->addWidget(label(QString("参考线  %1 px   ·   实际长度").arg(length,0,'f',2),"strong"));
        auto *reference=new QDoubleSpinBox;
        reference->setObjectName("reference");
        reference->setDecimals(6);reference->setRange(0.,1e6);reference->setSuffix("  mm");
        reference->setValue(length*pitch);
        connect(reference,qOverload<double>(&QDoubleSpinBox::valueChanged),&dialog,[=](double mm){
            QSignalBlocker guard(ratio);ratio->setValue(mm/length);
        });
        connect(ratio,qOverload<double>(&QDoubleSpinBox::valueChanged),&dialog,[=](double k){
            QSignalBlocker guard(reference);reference->setValue(k*length);
        });
        box->addWidget(reference);
    }
    box->addWidget(label("每像素长度","strong"));
    box->addWidget(ratio);
    auto *apply=button("应用标定",{},"primary");
    connect(apply,&QPushButton::clicked,&dialog,&QDialog::accept);
    box->addWidget(apply);
    if (dialog.exec()==QDialog::Accepted) { pitch=ratio->value(); showLine(); }
}
void Window::locate() {
    QDialog dialog(this);
    dialog.setWindowFlag(Qt::WindowContextHelpButtonHint,false);
    dialog.setWindowTitle("定位像素");
    dialog.setMinimumWidth(300);
    auto *box=col(&dialog,20,12);
    auto *form=new QFormLayout;
    auto *x=new QSpinBox,*y=new QSpinBox;
    x->setRange(0,src[current].image.width()-1);x->setValue(pos.x());
    y->setRange(0,src[current].image.height()-1);y->setValue(pos.y());
    form->addRow("X",x);form->addRow("Y",y);
    auto *bar=row();
    bar->addWidget(label("定位像素","title"));bar->addStretch();
    bar->addWidget(guideButton(&dialog,Topic::Analyzer));box->addLayout(bar);
    box->addLayout(form);
    auto *go=button("定位",{},"primary");
    box->addWidget(go);connect(go,&QPushButton::clicked,&dialog,&QDialog::accept);
    if(dialog.exec()!=QDialog::Accepted) return;
    freeze->setChecked(true);
    inspect({x->value(),y->value()});
    QPointF center=QPointF(pos)+QPointF(.5,.5);
    double s=qMax(2.,src[current].view->zoom());
    src[current].view->setView(s,center);
    if (linked) src[1-current].view->setView(s,center);
    refresh();
}
void Window::changeDisplay() {
    auto &s=src[current];
    if (stretch->isChecked() && stats.low==stats.high) { stretch->setChecked(false); hint("需要选取至少两个不同灰度的像素"); return; }
    s.display=stretch->isChecked()?pi::stretch16(s.image,stats.low,stats.high):s.image;
    s.view->setImage(s.display,(current?"B   ":"A   ")+s.name,false);
    inspect(pos);
}
bool Window::saveData(const QString &path) const {
    if (computing || !stats.count) return false;
    QSaveFile out(path);
    if (!out.open(QIODevice::WriteOnly)) return false;
    QByteArray bytes("width,height,pixels,min,max,mean,stddev,mm_per_px\r\n");
    bytes+=QString("%1,%2,%3,%4,%5,%6,%7,%8\r\n").arg(stats.bounds.width()).arg(stats.bounds.height())
           .arg(stats.count).arg(stats.low).arg(stats.high).arg(stats.mean,0,'f',6)
           .arg(stats.deviation,0,'f',6).arg(pitch,0,'g',10).toUtf8();
    bytes+="\r\nroi_x,roi_y,probe_x,probe_y,probe_gray,profile_px,profile_mm,angle_deg\r\n";
    double len=samples.isEmpty()?0:QLineF(samples.first(),samples.last()).length();
    bytes+=QString("%1,%2,%3,%4,%5,%6,%7,%8\r\n")
        .arg(stats.bounds.x()).arg(stats.bounds.y()).arg(pos.x()).arg(pos.y())
        .arg(pi::pixel(src[current].image,pos).gray).arg(len,0,'f',5)
        .arg(pitch>0?QString::number(len*pitch,'f',6):QString())
        .arg(section.size()==3?QString::number(pi::angle(section[0],section[1],section[2]),'f',4):QString()).toUtf8();
    if (!selected.poly.isEmpty() || !section.isEmpty()) {
        bytes+="\r\nvertex,x,y\r\n";
        const auto &points=section.isEmpty()?selected.poly:section;
        for(int i=0;i<points.size();++i)
            bytes+=QString("%1,%2,%3\r\n").arg(i).arg(points[i].x()).arg(points[i].y()).toUtf8();
    }
    bytes+="\r\nbin_from,bin_to,count\r\n";
    int step=stats.maxValue==255?1:256;
    for (int i=0;i<256;++i)
        bytes+=QString("%1,%2,%3\r\n").arg(i*step).arg((i+1)*step-1).arg(stats.bins[i]).toUtf8();
    bytes+="\r\nindex,x,y,gray\r\n";
    for (int i=0;i<values.size();++i)
        bytes+=QString("%1,%2,%3,%4\r\n").arg(i).arg(samples[i].x()).arg(samples[i].y()).arg(values[i]).toUtf8();
    return out.write(bytes)==bytes.size() && out.commit();
}
void Window::exportAs(bool png) {
    if (computing || !stats.count) {hint("请等待统计完成，或重新选择有效区域");return;}
    showLine();
    auto path=QFileDialog::getSaveFileName(this,"导出",png?"region.png":"pixels.csv",png?"PNG (*.png)":"CSV (*.csv)");
    if (path.isEmpty()) return;
    bool ok=false;
    if (png) {
        QSaveFile f(path);
        ok=f.open(QIODevice::WriteOnly) && pi::crop(src[current].image,selected.rect,selected.poly).save(&f,"PNG") && f.commit();
    } else ok=saveData(path);
    if (ok) hint("已导出  "+QFileInfo(path).fileName());
    else QMessageBox::warning(this,"导出失败","请检查选区、剩余空间及文件权限。");
}
