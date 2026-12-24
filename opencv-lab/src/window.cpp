#include "window.h"
#include "floweditor.h"
#include <QButtonGroup>
#include <QClipboard>
#include <QDateTime>
#include <QDir>
#include <QFileDialog>
#include <QMessageBox>
#include <QProgressDialog>
#include <QSaveFile>
#include <QScrollBar>
#include <QShortcut>
#include <QSignalBlocker>
#include <QSlider>
#include <QSpinBox>
#include <QSplitter>
#include <QSyntaxHighlighter>
#include <QRegularExpression>
#include <QtConcurrent/QtConcurrentRun>
#include <atomic>
#include <memory>

using namespace ui;

namespace {
class Highlighter final : public QSyntaxHighlighter {
public:
    explicit Highlighter(QTextDocument *doc) : QSyntaxHighlighter(doc) {}
protected:
    void highlightBlock(const QString &s) override {
        static const QRegularExpression pattern(R"(//.*|\b(cv|std)::\w+|\b(const|auto|int|return|double|if|else|for|float)\b|\b\d+(\.\d+)?\b)");
        auto it=pattern.globalMatch(s);
        while (it.hasNext()) {
            const auto m=it.next();
            const auto t=m.captured();
            QColor color=t.startsWith("//")?muted():t.at(0).isNumber()?(light()?QColor("#925225"):QColor("#e9b17b")):accent();
            setFormat(int(m.capturedStart()),int(m.capturedLength()),color);
        }
    }
};
bool writeFile(const QString &path,const QByteArray &data) {
    QSaveFile f(path);
    return !data.isEmpty() && f.open(QIODevice::WriteOnly) && f.write(data)==data.size() && f.commit();
}
}

Window::Window() {
    setWindowTitle("OpenCVLab  ·  图像算法实验室");
    resize(1480,910);
    pages=new QStackedLayout(this);
    station=new inspect::Page;
    experiment=new QWidget;
    experiment->setObjectName("experiment");
    pages->addWidget(station);pages->addWidget(experiment);
    auto *outer=col(experiment,0,0);
    auto *top=header(outer,{});
    auto *other=workspaces(top,false);
    connect(other,&QPushButton::clicked,this,[this]{showInspection(true);});
    connect(station,&inspect::Page::labRequested,this,[this]{showInspection(false);});
    connect(station,&inspect::Page::loadPath,this,[this](const QString &path){open(path);});
    connect(station,&inspect::Page::sendImage,this,[this](QImage im,QString caption){
        load(im,caption);showInspection(false);
    });
    auto *samples=button("示例图","demo","plain");
    auto *menu=new QMenu(samples);
    QStringList names={"精密齿轮","缺损垫圈","噪声样本","合格垫圈"};
    for(int i=0;i<names.size();i++)
        menu->addAction(names[i],this,[this,i,caption=names[i]]{load(lab::example(i),caption);});
    samples->setMenu(menu);
    auto *setup=button("流程预设","open","plain");
    auto *files=new QMenu(setup);
    files->addAction("打开流程…",this,&Window::loadPreset);
    files->addAction("保存流程…",this,&Window::savePreset);
    files->addAction("导出 C++ 函数…",this,&Window::writeCode);
    files->addSeparator();
    auto *builtIn=files->addMenu("内置流程");
    for (const auto &choice : lab::recipes()) {
        builtIn->addAction(choice.first,this,[this,choice]{
            setSteps(choice.second);
            notify("已载入  "+choice.first+"   ·   可逐步调试");
        });
    }
    setup->setMenu(files);
    auto *openBtn=button("打开图像","open","primary","打开文件   Ctrl+O");
    exportBtn=button("保存结果","save",{},"按原始分辨率重新处理并保存   Ctrl+S");
    batchBtn=button("批量处理","grid","plain","按当前流程批量生成 PNG");
    for (auto *b : {samples,setup,batchBtn,exportBtn,openBtn}) top->addWidget(b);
    finishHeader(top,experiment,false);
    auto *body=row(nullptr,12,12);
    outer->addLayout(body,1);
    body->addWidget(library());
    body->addWidget(view(),1);
    body->addWidget(parameters());
    footer=label({},"tiny"); footer->setContentsMargins(18,0,14,9);
    footer->setSizePolicy(QSizePolicy::Ignored,QSizePolicy::Preferred);
    outer->addWidget(footer);
    connect(openBtn,&QPushButton::clicked,this,[this]{
        auto path=QFileDialog::getOpenFileName(this,"打开图像",{},imageFilter());
        if(!path.isEmpty()) open(path);
    });
    connect(exportBtn,&QPushButton::clicked,this,&Window::exportImage);
    connect(batchBtn,&QPushButton::clicked,this,&Window::batch);
    connect(preview,&Preview::dropped,this,[this](const QString &path){open(path);});
    openBtn->setShortcut(QKeySequence::Open);
    exportBtn->setShortcut(QKeySequence::Save);
    connect(new QShortcut(QKeySequence::Paste,experiment),&QShortcut::activated,this,[this]{
        if (auto *edit=qobject_cast<QLineEdit *>(focusWidget())) {edit->paste();return;}
        auto im=qApp->clipboard()->image();
        if (!im.isNull()) {im.setDevicePixelRatio(1);load(im,"剪贴板");}
        else notify("剪贴板里没有图像");
    });
    timer.setInterval(75);
    timer.setSingleShot(true);
    connect(&timer,&QTimer::timeout,this,&Window::schedule);
    load(lab::example(),"精密齿轮");
    choose(lab::defaults("canny"));
    preview->setFocusPolicy(Qt::StrongFocus);
    showInspection(true);
}

void Window::showInspection(bool activeMode) {
    pages->setCurrentWidget(activeMode?static_cast<QWidget *>(station):experiment);
    if (!activeMode) preview->setFocus();
}
QWidget *Window::library() {
    auto *panelWidget=panel();
    auto *left=col(panelWidget,12,10);
    auto *head=row();
    head->addWidget(label("算法库","title"));
    head->addStretch();
    count=label({},"tiny"); head->addWidget(count);
    left->addLayout(head);
    filter=new QLineEdit;
    filter->setObjectName("search");filter->setPlaceholderText("搜索算法或英文名");
    filter->setClearButtonEnabled(true);
    left->addWidget(filter);
    groups=new QComboBox;
    groups->addItem("全部分类");
    for (const auto &op : lab::all()) if(groups->findText(op.group)<0) groups->addItem(op.group);
    left->addWidget(groups);
    algorithms=new QListWidget;
    algorithms->setObjectName("algorithms");
    algorithms->setHorizontalScrollBarPolicy(Qt::ScrollBarAlwaysOff);
    algorithms->setVerticalScrollMode(QAbstractItemView::ScrollPerPixel);
    algorithms->setSpacing(0);
    left->addWidget(algorithms,1);
    connect(groups,qOverload<int>(&QComboBox::currentIndexChanged),this,[this]{updateList();});
    connect(filter,&QLineEdit::textChanged,this,[this]{updateList();});
    connect(algorithms,&QListWidget::currentItemChanged,this,[this](QListWidgetItem *item){
        if (!item || !item->data(Qt::UserRole).isValid()) return;
        QString id=item->data(Qt::UserRole).toString();
        if (active.id!=id) choose(lab::defaults(id));
    });
    updateList();
    panelWidget->setMinimumWidth(192);
    panelWidget->setMaximumWidth(255);
    panelWidget->setSizePolicy(QSizePolicy::Preferred,QSizePolicy::Expanding);
    return panelWidget;
}
void Window::updateList() {
    QSignalBlocker guard(algorithms);
    algorithms->clear();
    QString last;
    int n=0;
    for (const auto &op : lab::all()) {
        if (groups->currentIndex()>0 && op.group!=groups->currentText()) continue;
        if (!(op.id+" "+op.title+" "+op.group).contains(filter->text().trimmed(),Qt::CaseInsensitive)) continue;
        if (last!=op.group) {
            last=op.group;
            auto *group=new QListWidgetItem(algorithms);
            group->setFlags(Qt::NoItemFlags);
            group->setSizeHint(QSize(120,38));
            auto *l=label("  "+last,"tiny"); l->setContentsMargins(1,7,0,1);
            algorithms->setItemWidget(group,l);
        }
        auto *item=new QListWidgetItem(op.title,algorithms);
        item->setSizeHint(QSize(140,34));
        item->setData(Qt::UserRole,op.id);
        item->setToolTip(op.id);
        if (op.id==active.id) algorithms->setCurrentItem(item);
        ++n;
    }
    count->setText(QString("%1 项").arg(n));
    if (!n) {
        auto *item=new QListWidgetItem("没有匹配的算法",algorithms);
        item->setFlags(Qt::NoItemFlags);
    }
}
QWidget *Window::view() {
    auto *vert=new QSplitter(Qt::Vertical);
    vert->setHandleWidth(11);
    vert->setChildrenCollapsible(false);
    auto *wrap=panel();
    auto *work=col(wrap,9,9);
    auto *bar=row(nullptr,0,4);
    auto *group=new QButtonGroup(this);
    preview=new Preview;
    QStringList modes={"并排","滑动","仅结果"};
    for(int i=0;i<modes.size();++i) {
        auto *b=button(modes[i],{},"compact");
        b->setObjectName("compare"+QString::number(i));
        group->addButton(b); b->setCheckable(true); b->setChecked(i==0);
        connect(b,&QPushButton::clicked,this,[this,i]{preview->setMode(i);});
        bar->addWidget(b);
    }
    bar->addWidget(divider(true));
    pinButton=button("固定结果","pin","compact","锁定左侧参照图，切换右侧算法");
    pinButton->setObjectName("pin");
    pinButton->setCheckable(true);
    bar->addWidget(pinButton);
    connect(pinButton,&QPushButton::clicked,this,&Window::pin);
    bar->addStretch();
    mag=label("1.0×","tiny");
    auto *minus=button({},"minus","plain","缩小");
    auto *plus=button({},"plus","plain","放大");
    auto *fitBtn=button({},"fit","plain","恢复适应大小   F");
    bar->addWidget(minus); bar->addWidget(mag); bar->addWidget(plus); bar->addWidget(fitBtn);
    for (auto *b : {plus,minus}) connect(b,&QPushButton::clicked,this,[this,b,plus]{
        preview->step(b==plus?1.3:1/1.3,preview->rect().center());
    });
    connect(fitBtn,&QPushButton::clicked,preview,&Preview::fit);
    connect(preview,&Preview::magnified,this,[this](double z){mag->setText(QString::number(z,'f',1)+"×");});
    connect(new QShortcut(QKeySequence("F"),experiment),&QShortcut::activated,this,[this]{
        if(filter->hasFocus())filter->insert("f");else preview->fit();
    });
    work->addLayout(bar);
    work->addWidget(preview,1);
    auto *line=row();
    sizeInfo=label({},"tiny"); sizeInfo->setSizePolicy(QSizePolicy::Ignored,QSizePolicy::Preferred);
    stats=label({},"accent");
    line->addWidget(sizeInfo,1); line->addWidget(stats);
    work->addLayout(line);
    vert->addWidget(wrap);
    auto *codePanel=panel();
    auto *codeCol=col(codePanel,12,7);
    auto *ch=row();
    ch->addWidget(label("C++ 代码","title"));
    ch->addWidget(label("OpenCV "+QString(CV_VERSION),"tiny"));
    ch->addStretch();
    auto *copy=button("复制完整函数","copy","compact");
    copy->setObjectName("copyCode"); ch->addWidget(copy);
    auto *save=button({},"save","plain","保存 C++ 文件");
    ch->addWidget(save);
    connect(copy,&QPushButton::clicked,this,[this]{
        qApp->clipboard()->setText(lab::code(steps()));
        notify("已复制完整 processImage 函数，输入类型为 CV_8UC3");
    });
    connect(save,&QPushButton::clicked,this,&Window::writeCode);
    codeCol->addLayout(ch);
    source=new QPlainTextEdit;
    source->setReadOnly(true); source->setObjectName("source");
    source->setFont(mono(14));
    source->setLineWrapMode(QPlainTextEdit::NoWrap);
    source->setStyleSheet("QPlainTextEdit { border: 0; background: transparent; padding: 0; }");
    source->setMinimumHeight(80);
    new Highlighter(source->document());
    codeCol->addWidget(source,1);
    vert->addWidget(codePanel);
    vert->setSizes({525,245});
    return vert;
}

QWidget *Window::parameters() {
    auto *pane=panel();
    auto *right=col(pane,16,13);
    auto *head=row();
    head->addWidget(label("参数设置","title"));
    head->addStretch();
    reset=button("重置","reset","compact","恢复当前算法的默认参数");
    connect(reset,&QPushButton::clicked,this,[this]{choose(lab::defaults(active.id));});
    head->addWidget(reset);
    right->addLayout(head);
    right->addWidget(divider());
    title=label({},"strong");
    right->addWidget(title);
    params=col(nullptr,0,12);
    right->addLayout(params);
    right->addStretch();
    add=button("加入流程","plus","primary","保留当前步骤并继续选择下一个算法");
    add->setObjectName("apply");
    right->addWidget(add);
    connect(add,&QPushButton::clicked,this,&Window::commit);
    right->addWidget(divider());
    auto *flow=row();
    flow->addWidget(label("处理流程","title"));
    flow->addStretch();
    previous=button("撤回","reset","compact","撤回最后加入的步骤，恢复到参数编辑状态");
    previous->setObjectName("undo");
    connect(previous,&QPushButton::clicked,this,&Window::undo);
    flow->addWidget(previous);
    right->addLayout(flow);
    stepInfo=label({},"muted");
    stepInfo->setWordWrap(true);
    right->addWidget(stepInfo);
    auto *actions=row();
    auto *clear=button("清空",{},"compact");
    auto *save=button("存为预设","save","compact");
    connect(clear,&QPushButton::clicked,this,[this]{prefix.clear();choose(lab::defaults("identity"));});
    connect(save,&QPushButton::clicked,this,&Window::savePreset);
    actions->addWidget(clear); actions->addWidget(save,1);
    right->addLayout(actions);
    auto *debug=button("逐步调试","play");
    debug->setObjectName("debugFlow");right->addWidget(debug);
    connect(debug,&QPushButton::clicked,this,[this]{
        FlowEditor editor(this,input,steps());
        if(editor.exec()==QDialog::Accepted) setSteps(editor.steps());
    });
    auto *send=button("送入检测","target",{},"按原图尺寸处理，送入工位检测");
    send->setObjectName("sendToInspection");right->addWidget(send);
    connect(send,&QPushButton::clicked,this,&Window::toInspection);
    auto *area=ui::scroll(pane);
    area->setFixedWidth(288);
    return area;
}
void Window::buildParams() {
    while (auto *item=params->takeAt(0)) {
        delete item->widget();
        delete item;
    }
    const auto *op=lab::find(active.id);
    title->setText((active.enabled?"":"已跳过   ")+op->title);
    reset->setEnabled(!op->params.isEmpty() || !active.enabled);
    for (int i=0;i<op->params.size();++i) {
        const auto &spec=op->params[i];
        auto *section=new QWidget;
        auto *layout=col(section,0,5);
        auto *field=row();
        field->addWidget(label(spec.name));
        field->addStretch();
        layout->addLayout(field);
        if (spec.options.isEmpty()) {
            auto *value=new QSpinBox; value->setRange(spec.min,spec.max);
            value->setValue(active.args[i]);value->setFixedWidth(80);
            value->setObjectName("value"+QString::number(i));
            auto *slider=new QSlider(Qt::Horizontal);
            slider->setObjectName("slider"+QString::number(i));
            slider->setRange(spec.min,spec.max);slider->setValue(active.args[i]);
            slider->setAccessibleName(spec.name);value->setAccessibleName(spec.name);
            field->addWidget(value);
            layout->addWidget(slider);
            connect(slider,&QSlider::valueChanged,value,&QSpinBox::setValue);
            connect(value,qOverload<int>(&QSpinBox::valueChanged),this,[this,i,slider](int n){
                active.args[i]=n; slider->setValue(n); change();
            });
        } else {
            auto *box=new QComboBox;
            box->addItems(spec.options);box->setCurrentIndex(active.args[i]);
            box->setAccessibleName(spec.name);
            field->addWidget(box);
            connect(box,qOverload<int>(&QComboBox::currentIndexChanged),this,[this,i](int n){
                active.args[i]=n;change();
            });
        }
        params->addWidget(section);
    }
}
void Window::choose(lab::Step step) {
    active=step;
    QSignalBlocker guard(algorithms);
    algorithms->clearSelection();
    for (int i=0;i<algorithms->count();++i)
        if (algorithms->item(i)->data(Qt::UserRole).toString()==active.id) {
            algorithms->setCurrentRow(i,QItemSelectionModel::ClearAndSelect);
            algorithms->scrollToItem(algorithms->item(i),QAbstractItemView::EnsureVisible);
            break;
        }
    buildParams();
    change();
}
lab::Pipeline Window::steps() const {
    auto items=prefix;
    if (active.id!="identity" || items.isEmpty() || !active.enabled) items<<active;
    return items;
}
bool Window::setSteps(const lab::Pipeline &items) {
    if (!lab::valid(items)) return false;
    prefix=items;
    filter->clear(); groups->setCurrentIndex(0);
    choose(prefix.takeLast());
    return true;
}
void Window::commit() {
    if (active.id=="identity" || prefix.size()>=11 || running || timer.isActive() || waiting || latest.image.isNull()) return;
    prefix<<active;
    choose(lab::defaults("identity"));
}
void Window::undo() {
    if (!prefix.isEmpty()) choose(prefix.takeLast());
}
void Window::load(QImage im,QString caption) {
    original=im;
    name=caption;
    input=qMax(im.width(),im.height())>1600?im.scaled(1600,1600,Qt::KeepAspectRatio,Qt::SmoothTransformation):im;
    input=input.convertToFormat(QImage::Format_BGR888);
    fixed={};fixedName.clear();pinButton->setChecked(false);pinButton->setText("固定结果");
    latest={}; preview->fit();
    if (!active.id.isEmpty()) change();
}
bool Window::open(const QString &path) {
    if (path.endsWith(".json",Qt::CaseInsensitive)) {
        QFile file(path);
        inspect::Settings config;
        if (file.open(QIODevice::ReadOnly)) {
            if(file.size()<=65536 && inspect::parse(file.readAll(),&config)) {
                station->apply(config);showInspection(true);return true;
            }
            file.close();
        }
        lab::Pipeline flow;
        if (!file.open(QIODevice::ReadOnly) || file.size()>65536 ||
            !lab::parse(file.readAll(),&flow) || !setSteps(flow)) {
            QMessageBox::warning(this,"流程无效","请检查版本、算法名、参数范围和步骤数量。");
            return false;
        }
        showInspection(false);
        notify("已加载流程  "+QFileInfo(path).fileName());
        return true;
    }
    if(pages->currentWidget()==station) return station->open(path);
    QString error;
    auto im=ui::read(path,&error);
    if (im.isNull()) {QMessageBox::warning(this,"无法打开图像",error);return false;}
    load(im,QFileInfo(path).fileName());
    return true;
}
void Window::toInspection() {
    if (transferring || original.isNull()) return;
    transferring=true;
    auto *task=new QFutureWatcher<lab::Result>(this);
    auto *progress=new QProgressDialog("按原图尺寸处理…","取消",0,0,this);
    progress->setWindowModality(Qt::WindowModal);progress->setMinimumDuration(0);
    progress->setMinimumWidth(320);progress->show();
    connect(task,&QFutureWatcher<lab::Result>::finished,this,[this,task,progress,caption=name]{
        transferring=false;task->deleteLater();progress->deleteLater();
        if(progress->wasCanceled()) return;
        progress->hide();
        const auto out=task->result();
        if(!out.error.isEmpty()) {notify(out.error);return;}
        station->load(out.image,caption+"  ·  算法结果");
        station->apply(inspect::Settings{});
        showInspection(true);
    });
    task->setFuture(QtConcurrent::run([im=original,pipeline=steps()]{return lab::run(im,pipeline);}));
}

void Window::change() {
    ++revision;
    timer.start();
    waiting=false;
    previous->setEnabled(!prefix.isEmpty());
    add->setEnabled(false);
    pinButton->setEnabled(false);
    QStringList stages;
    for (int i=0;i<prefix.size();i++)
        stages<<QString("%1   %2%3").arg(i+1,2,10,QChar('0')).arg(prefix[i].enabled?"":"跳过   ").arg(lab::find(prefix[i].id)->title);
    if (active.id!="identity") stages<<(active.enabled?"预览    ":"跳过    ")+lab::find(active.id)->title;
    stepInfo->setText(stages.isEmpty()?"原始图像":stages.join("\n"));
    auto generated=lab::code(steps());
    source->setPlainText(generated);
    source->verticalScrollBar()->setValue(11);
    sizeInfo->setText(QString("%1  ·  %2 × %3%4").arg(name).arg(original.width()).arg(original.height())
                      .arg(input.size()==original.size()?"":QString("   预览 %1 × %2").arg(input.width()).arg(input.height())));
    sizeInfo->setToolTip(sizeInfo->text());
    stats->setText("正在计算…");
    footer->setText(QString("流程    %1 / 12 步         输入    8 位 BGR         OpenCV  %2").arg(steps().size()).arg(CV_VERSION));
}
void Window::schedule() {
    if (running) { waiting=true; return; }
    render();
}
void Window::render() {
    running=true;waiting=false;
    auto *watcher=new QFutureWatcher<lab::Result>(this);
    connect(watcher,&QFutureWatcher<lab::Result>::finished,this,[this,watcher,key=revision]{
        running=false;
        watcher->deleteLater();
        if (revision==key) {
            latest=watcher->result();
            if (latest.error.isEmpty()) {
                stats->setText(QString("%1 × %2    %3 ms").arg(latest.image.width()).arg(latest.image.height()).arg(latest.ms,0,'f',2));
                pinButton->setEnabled(true);
                add->setEnabled(active.id!="identity" && prefix.size()<11);
            } else {
                stats->setText("处理失败");
                notify(latest.error);
            }
            refreshImages();
        }
        if (waiting) render();
    });
    watcher->setFuture(QtConcurrent::run([im=input,pipeline=steps()]{return lab::run(im,pipeline);}));
}
void Window::refreshImages() {
    QString caption="原图";
    for (const auto &op:steps()) if (op.enabled) caption=lab::find(op.id)->title;
    preview->updateImages(fixed.isNull()?input:fixed,latest.image,fixed.isNull()?"原图":fixedName,caption);
}
void Window::pin() {
    if (pinButton->isChecked()) {
        fixed=latest.image;
        fixedName="已固定";
        for (const auto &op:steps()) if (op.enabled) fixedName="已固定  ·  "+lab::find(op.id)->title;
        pinButton->setText("取消固定");
    } else {
        fixed={}; fixedName.clear(); pinButton->setText("固定结果");
    }
    refreshImages();
}
void Window::notify(const QString &msg) {
    footer->setText(msg);
    footer->setToolTip(msg);
}
void Window::loadPreset() {
    QString path=QFileDialog::getOpenFileName(this,"加载流程",{},"OpenCVLab (*.json)");
    if (!path.isEmpty()) open(path);
}
void Window::savePreset() {
    auto path=QFileDialog::getSaveFileName(this,"保存流程","pipeline.json","OpenCVLab (*.json)");
    if (!path.isEmpty()) notify(writeFile(path,lab::preset(steps()))?"流程已保存":"保存失败，请检查文件权限");
}
void Window::writeCode() {
    auto path=QFileDialog::getSaveFileName(this,"保存 C++ 代码","process.cpp","C++ 源码 (*.cpp)");
    if (!path.isEmpty()) notify(writeFile(path,lab::code(steps()).toUtf8())?"C++ 函数已保存":"导出失败，请检查文件权限");
}
QString Window::saveOne(const QImage &im,const lab::Pipeline &pipeline,const QString &path) {
    auto result=lab::run(im,pipeline);
    if (!result.error.isEmpty()) return result.error;
    QSaveFile output(path);
    if (!output.open(QIODevice::WriteOnly) || !result.image.save(&output,"PNG") || !output.commit()) return "无法写入 PNG 文件";
    return {};
}
void Window::exportImage() {
    auto file=QFileDialog::getSaveFileName(this,"保存全尺寸结果","result.png","PNG (*.png)");
    if (file.isEmpty()) return;
    exportBtn->setEnabled(false);
    notify("正在处理全尺寸图像…");
    auto *watcher=new QFutureWatcher<QString>(this);
    connect(watcher,&QFutureWatcher<QString>::finished,this,[this,watcher,file]{
        auto err=watcher->result();
        watcher->deleteLater(); exportBtn->setEnabled(true);
        if (err.isEmpty()) notify("已保存  "+QFileInfo(file).fileName());
        else QMessageBox::warning(this,"保存失败",err);
    });
    watcher->setFuture(QtConcurrent::run([im=original,pipeline=steps(),file]{return saveOne(im,pipeline,file);}));
}
void Window::batch() {
    auto files=QFileDialog::getOpenFileNames(this,"选择待处理图像",{},imageFilter());
    if (files.isEmpty()) return;
    auto base=QFileDialog::getExistingDirectory(this,"选择输出目录，结果将保存到新建子目录");
    if (base.isEmpty()) return;
    QString dir=QDir(base).filePath("OpenCVLab_"+QDateTime::currentDateTime().toString("yyyyMMdd_HHmmss_zzz"));
    if (!QDir().mkdir(dir)) { QMessageBox::warning(this,"无法创建目录","请选择有写入权限的目录");return; }
    auto flow=steps();
    writeFile(dir+"/pipeline.json",lab::preset(flow));
    auto *dialog=new QProgressDialog("正在处理全尺寸图像…","停止",0,int(files.size()),this);
    dialog->setWindowModality(Qt::WindowModal);
    dialog->setMinimumDuration(0);
    auto *watcher=new QFutureWatcher<QStringList>(this);
    auto stop=std::make_shared<std::atomic_bool>(false);
    auto progress=std::make_shared<std::atomic_int>(0);
    auto *tick=new QTimer(dialog);
    connect(tick,&QTimer::timeout,dialog,[dialog,progress,stop]{if (!stop->load()) dialog->setValue(progress->load());});
    tick->start(100);
    connect(this,&QWidget::destroyed,dialog,[stop]{stop->store(true);});
    connect(dialog,&QProgressDialog::canceled,this,[stop]{stop->store(true);});
    connect(watcher,&QFutureWatcher<QStringList>::finished,this,[this,dialog,watcher,dir]{
        const auto info=watcher->result();
        watcher->deleteLater(); dialog->close();dialog->deleteLater();
        const QString report=info.join("\n");
        writeFile(dir+"/report.txt",report.toUtf8());
        QMessageBox::information(this,"批量处理",info.first()+"\n"+QDir::toNativeSeparators(dir)+"\n详情见 report.txt");
    });
    watcher->setFuture(QtConcurrent::run([files,flow,dir,stop,progress]{
        QStringList errors;
        int done=0,success=0;
        for(const auto &file : files) {
            if (stop->load()) break;
            QString err;
            auto im=ui::read(file,&err);
            auto path=dir+"/"+QString("%1_").arg(done+1,4,10,QChar('0'))+QFileInfo(file).completeBaseName()+".png";
            if (!im.isNull()) err=saveOne(im,flow,path);
            if (err.isEmpty()) ++success;
            else errors<<QFileInfo(file).fileName()+"   "+err;
            ++done;
            progress->store(done);
        }
        errors.prepend(QString("成功 %1 张，失败 %2 张，未处理 %3 张").arg(success).arg(errors.size()).arg(files.size()-done));
        return errors;
    }));
}
