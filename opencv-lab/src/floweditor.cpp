#include "floweditor.h"
#include "guide.h"
#include <QButtonGroup>
#include <QFutureWatcher>
#include <QSignalBlocker>
#include <QSlider>
#include <QSpinBox>
#include <QtConcurrent/QtConcurrentRun>

using namespace ui;
namespace {
struct Stage {
    QImage in,out;
    QString error;
    double ms=0;
};
Stage evaluate(const QImage &input,lab::Pipeline prefix) {
    Stage stage;
    auto last=prefix.takeLast();
    if(prefix.isEmpty()) stage.in=input;
    else {
        auto before=lab::run(input,prefix);
        if (!before.error.isEmpty()) {stage.error=before.error;return stage;}
        stage.in=before.image;
    }
    if (!last.enabled) stage.out=stage.in;
    else {
        auto output=lab::run(stage.in,{last});
        stage.out=output.image;stage.ms=output.ms;stage.error=output.error;
    }
    return stage;
}
}

FlowEditor::FlowEditor(QWidget *parent,const QImage &previewImage,const lab::Pipeline &pipeline)
    :QDialog(parent),input(previewImage),draft(pipeline) {
    setObjectName("flowEditor");
    setWindowTitle("OpenCVLab  ·  逐步调试");
    resize(1290,710);
    auto *outer=col(this,14,12);
    auto *line=row(nullptr,0,12);
    outer->addLayout(line,1);
    auto *left=panel();left->setFixedWidth(246);
    auto *l=col(left,12,10);
    auto *bar=row();
    bar->addWidget(label("处理流程","title"));bar->addStretch();
    count=label({},"tiny");bar->addWidget(count);l->addLayout(bar);
    list=new QListWidget;list->setObjectName("stageList");
    list->setHorizontalScrollBarPolicy(Qt::ScrollBarAlwaysOff);
    list->setVerticalScrollMode(QAbstractItemView::ScrollPerPixel);
    l->addWidget(list,1);
    auto *buttons=row();
    up=button("上移",{},"compact");up->setObjectName("stepUp");
    down=button("下移",{},"compact");down->setObjectName("stepDown");
    remove=button("删除","trash","compact");remove->setObjectName("deleteStep");
    for(auto *btn:{up,down,remove}) buttons->addWidget(btn,1);
    l->addLayout(buttons);l->addWidget(divider());
    catalog=new QComboBox;catalog->setObjectName("addOp");
    for (const auto &op:lab::all()) if(op.id!="identity") catalog->addItem(op.title,op.id);
    l->addWidget(catalog);
    append=button("插入下一步","plus");append->setObjectName("addStep");
    l->addWidget(append);
    line->addWidget(left);

    auto *center=panel();auto *c=col(center,10,8);
    display=new Preview;
    auto *toolbar=row(nullptr,0,4);
    auto *group=new QButtonGroup(this);
    const QStringList views={"并排","滑动","仅结果"};
    for(int i=0;i<views.size();++i) {
        auto *btn=button(views.at(i),{},"compact");
        btn->setCheckable(true);btn->setChecked(i==0);
        group->addButton(btn);toolbar->addWidget(btn);
        connect(btn,&QPushButton::clicked,this,[this,i]{display->setMode(i);});
    }
    toolbar->addStretch();
    auto *fit=button({},"fit","plain","适应窗口   F");
    fit->setShortcut(QKeySequence("F"));
    connect(fit,&QPushButton::clicked,display,&Preview::fit);
    toolbar->addWidget(fit);
    c->addLayout(toolbar);c->addWidget(display,1);
    auto *bottom=row();
    sizeText=label({},"tiny");sizeText->setSizePolicy(QSizePolicy::Ignored,QSizePolicy::Preferred);
    timing=label({},"accent");
    bottom->addWidget(sizeText,1);bottom->addWidget(timing);c->addLayout(bottom);
    line->addWidget(center,1);
    auto *right=panel();auto *rhs=col(right,14,12);
    auto *paramsTitle=row();
    paramsTitle->addWidget(label("步骤参数","title"));paramsTitle->addStretch();
    paramsTitle->addWidget(guideButton(this,Topic::Steps));rhs->addLayout(paramsTitle);rhs->addWidget(divider());
    title=label({},"strong");rhs->addWidget(title);
    params=col(nullptr,0,12);rhs->addLayout(params);rhs->addStretch();
    auto *reset=button("恢复默认参数","reset");
    rhs->addWidget(reset);
    auto *area=ui::scroll(right);area->setFixedWidth(252);line->addWidget(area);

    auto *actions=row();
    state=label({},"muted");
    state->setSizePolicy(QSizePolicy::Ignored,QSizePolicy::Preferred);
    actions->addWidget(state,1);
    next=button("下一步","play");
    next->setObjectName("nextStep");
    auto *cancel=button("取消");cancel->setObjectName("rejectFlow");
    apply=button("应用","", "primary");apply->setObjectName("acceptFlow");
    for (auto *b:{next,cancel,apply}) actions->addWidget(b);
    outer->addLayout(actions);
    connect(cancel,&QPushButton::clicked,this,&QDialog::reject);
    connect(apply,&QPushButton::clicked,this,&QDialog::accept);
    connect(next,&QPushButton::clicked,this,[this]{list->setCurrentRow(list->currentRow()+1);});
    connect(up,&QPushButton::clicked,this,[this]{moveStep(-1);});
    connect(down,&QPushButton::clicked,this,[this]{moveStep(1);});
    connect(remove,&QPushButton::clicked,this,[this]{
        int at=list->currentRow();
        if(at<0) return;
        draft.removeAt(at);
        if(draft.isEmpty()) draft<<lab::defaults("identity");
        rebuild(std::min(at,int(draft.size())-1));
    });
    connect(append,&QPushButton::clicked,this,[this]{
        int pos=list->currentRow()+1;
        if(draft.size()>=12 || pos<1) return;
        auto op=lab::defaults(catalog->currentData().toString());
        if (draft.size()==1 && draft.first().id=="identity") {draft[0]=op;pos=0;}
        else draft.insert(pos,op);
        rebuild(pos);
    });
    connect(reset,&QPushButton::clicked,this,[this]{
        int at=list->currentRow();
        if (at<0) return;
        draft[at].args=lab::defaults(draft.at(at).id).args;
        pick(at);
    });
    connect(list,&QListWidget::currentRowChanged,this,&FlowEditor::pick);
    connect(list,&QListWidget::itemChanged,this,[this](QListWidgetItem *item){
        const int at=list->row(item);
        if(at<0 || at>=draft.size()) return;
        draft[at].enabled=item->checkState()==Qt::Checked;
        if(list->currentRow()==at) schedule();else list->setCurrentRow(at);
    });
    timer.setSingleShot(true);timer.setInterval(70);
    connect(&timer,&QTimer::timeout,this,&FlowEditor::compute);
    rebuild(int(draft.size())-1);compact(this);
}

void FlowEditor::moveStep(int delta) {
    const int at=list->currentRow(),to=at+delta;
    if(at<0 || to<0 || to>=draft.size()) return;
    draft.swapItemsAt(at,to);
    rebuild(to);
}
void FlowEditor::rebuild(int at) {
    const QSignalBlocker block(list);
    list->clear();
    for(int i=0;i<draft.size();++i) {
        auto step=draft.at(i);
        auto *item=new QListWidgetItem(QString("%1   %2").arg(i+1,2,10,QChar('0')).arg(lab::find(step.id)->title),list);
        item->setCheckState(step.enabled?Qt::Checked:Qt::Unchecked);
        item->setSizeHint(QSize(160,41));
    }
    count->setText(QString("%1 / 12").arg(draft.size()));
    append->setEnabled(draft.size()<12);
    catalog->setEnabled(draft.size()<12);
    list->setCurrentRow(at);pick(at);
}
void FlowEditor::pick(int at) {
    if (at<0 || at>=draft.size()) return;
    up->setEnabled(at>0);down->setEnabled(at+1<draft.size());next->setEnabled(down->isEnabled());
    remove->setEnabled(draft.size()>1 || draft.first().id!="identity");
    while(!params->isEmpty()) {
        auto *item=params->takeAt(0);delete item->widget();delete item;
    }
    const auto *op=lab::find(draft.at(at).id);
    title->setText(op->title);
    if(op->params.isEmpty()) params->addWidget(label("无可调参数","muted"));
    for(int j=0;j<op->params.size();++j) {
        const auto &param=op->params.at(j);
        auto *field=new QWidget;
        auto *section=col(field,0,6);
        auto *bar=row();
        bar->addWidget(label(param.name));bar->addStretch();
        section->addLayout(bar);
        int current=draft.at(at).args.at(j);
        if(param.options.isEmpty()) {
            auto *spin=new QSpinBox;
            spin->setRange(param.min,param.max);spin->setValue(current);
            spin->setObjectName("stageParam"+QString::number(j));
            spin->setAccessibleName(param.name);
            auto *slider=new QSlider(Qt::Horizontal);
            slider->setRange(param.min,param.max);slider->setValue(current);
            slider->setAccessibleName(param.name);
            bar->addWidget(spin);section->addWidget(slider);
            connect(slider,&QSlider::valueChanged,spin,&QSpinBox::setValue);
            connect(spin,qOverload<int>(&QSpinBox::valueChanged),this,[this,at,j,slider](int value){
                draft[at].args[j]=value;slider->setValue(value);schedule();
            });
        } else {
            auto *choice=new QComboBox;
            choice->addItems(param.options);choice->setCurrentIndex(current);
            choice->setAccessibleName(param.name);
            section->addWidget(choice);
            connect(choice,qOverload<int>(&QComboBox::currentIndexChanged),this,[this,at,j](int value){
                draft[at].args[j]=value;schedule();
            });
        }
        params->addWidget(field);
    }
    schedule();
}
void FlowEditor::schedule() {
    ++revision;waiting=false;timer.start();
    timing->setText("计算中…");state->clear();
}
void FlowEditor::compute() {
    if(running) {waiting=true;return;}
    running=true;waiting=false;
    const int at=list->currentRow();
    const auto before=draft.mid(0,at+1);
    auto *job=new QFutureWatcher<Stage>(this);
    connect(job,&QFutureWatcher<Stage>::finished,this,[this,job,key=revision,at]{
        running=false;job->deleteLater();
        if(key==revision) {
            const auto stage=job->result();
            auto op=draft.at(at);
            QString step=QString("第 %1 步").arg(at+1);
            display->updateImages(stage.in,stage.out,step+"  ·  输入",op.enabled?lab::find(op.id)->title:"已跳过");
            auto dims=[](const QImage &im){return QString("%1 × %2").arg(im.width()).arg(im.height());};
            if(stage.error.isEmpty()) {
                sizeText->setText(dims(stage.in)+"    →    "+dims(stage.out)+" px");
                timing->setText(op.enabled?QString("本步  %1 ms").arg(stage.ms,0,'f',2):"已跳过");
                int enabled=0;
                for(const auto &s:draft) if(s.enabled) ++enabled;
                state->setText(QString("已启用 %1 步     ·     跳过 %2 步").arg(enabled).arg(draft.size()-enabled));
            } else {
                timing->setText("处理失败");sizeText->clear();state->setText(stage.error);
            }
        }
        if(waiting) compute();
    });
    job->setFuture(QtConcurrent::run([im=input,before]{return evaluate(im,before);}));
}
