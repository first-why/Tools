#include "monitorwindow.h"
#include "widgets.h"
#include <QFileDialog>
#include <QDateTime>
#include <QCheckBox>
#include <QLineEdit>
#include <QDoubleSpinBox>
#include <QFormLayout>
#include <QSplitter>
#include <QSignalBlocker>

using namespace ui;
namespace {
QColor alarmColor(watch::State level) {
    return level==watch::State::Normal?accent():QColor(light()?"#b45229":"#ffa071");
}
QString channel(int i) {return QString("CH%1").arg(i+1);}
QDoubleSpinBox *limit(const char *id) {
    auto *box=new QDoubleSpinBox;
    box->setDecimals(6);
    box->setRange(-1e9,1e9);
    box->setSizePolicy(QSizePolicy::Ignored,QSizePolicy::Fixed);
    box->setObjectName(id);
    return box;
}
}
MonitorWindow::MonitorWindow(QWidget *parent,watch::Monitor &monitor):QDialog(parent),model(monitor) {
    setWindowTitle("SerialMaster  ·  通道监测");
    setObjectName("monitorWindow");
    setWindowFlag(Qt::WindowContextHelpButtonHint,false);
    resize(1190,728);
    auto *layout=col(this,14,12);
    auto *head=row();
    head->addWidget(label("通道监测","title"));
    state=label({},"badge");head->addWidget(state);head->addStretch();
    auto *open=button("载入规则","open","plain");
    auto *store=button("保存规则","save","plain");
    auto *statsCsv=button("统计表","save","compact","导出统计快照  ·  CSV");
    head->addWidget(open);head->addWidget(store);head->addWidget(statsCsv);
    head->addWidget(divider(true));head->addWidget(guideButton(this,Topic::Monitor));
    layout->addLayout(head);
    auto *body=row(nullptr,0,12);
    layout->addLayout(body,1);
    auto *options=panel();
    auto *box=col(options,16,13);
    box->addWidget(label("通道设置","title"));
    pick=new QComboBox;pick->setObjectName("ruleChannel");
    for (int i=0;i<watch::Monitor::Channels;++i) pick->addItem(channel(i));
    box->addWidget(pick);
    auto *form=new QFormLayout;
    form->setVerticalSpacing(10);
    form->setFieldGrowthPolicy(QFormLayout::AllNonFixedFieldsGrow);
    name=new QLineEdit;name->setMaxLength(20);name->setObjectName("ruleName");
    unit=new QLineEdit;unit->setMaxLength(10);
    form->addRow("名称",name);form->addRow("单位",unit);
    box->addLayout(form);box->addWidget(divider());
    enabled=new QCheckBox("启用越限报警");enabled->setObjectName("ruleEnabled");
    box->addWidget(enabled);
    auto *bounds=new QFormLayout;
    bounds->setVerticalSpacing(10);
    bounds->setFieldGrowthPolicy(QFormLayout::AllNonFixedFieldsGrow);
    high=limit("ruleHigh");low=limit("ruleLow");gap=limit("ruleGap");gap->setMinimum(0);
    bounds->addRow("上限",high);bounds->addRow("下限",low);bounds->addRow("回差",gap);
    box->addLayout(bounds);
    auto *apply=button("应用设置",{},"primary");
    apply->setObjectName("applyRule");
    box->addWidget(apply);
    info=label({},"tiny");info->setWordWrap(true);box->addWidget(info);
    box->addStretch();
    auto *pane=ui::scroll(options);
    pane->setFixedWidth(252);
    body->addWidget(pane);

    auto *split=new QSplitter(Qt::Vertical);split->setChildrenCollapsible(false);split->setHandleWidth(12);
    body->addWidget(split,1);
    auto *top=panel();
    auto *numbers=col(top,14,10);
    numbers->addWidget(label("实时统计","title"));
    meters=table({"通道","名称 / 单位","当前值","最小值","最大值","平均值","有效值","标准差","样本数","状态"});
    meters->setObjectName("meters");
    meters->setRowCount(watch::Monitor::Channels);
    meters->horizontalHeader()->setMinimumSectionSize(70);
    meters->horizontalHeader()->setSectionResizeMode(0,QHeaderView::Fixed);meters->setColumnWidth(0,70);
    meters->horizontalHeader()->setSectionResizeMode(1,QHeaderView::Fixed);meters->setColumnWidth(1,122);
    numbers->addWidget(meters,1);
    split->addWidget(top);
    auto *bottom=panel();
    auto *list=col(bottom,14,10);
    auto *heading=row();
    heading->addWidget(label("越限记录","title"));
    counter=label({},"tiny");heading->addWidget(counter);heading->addStretch();
    auto *clear=button("清空","trash","plain");
    auto *exportBtn=button("导出事件","save","compact");
    heading->addWidget(clear);heading->addWidget(exportBtn);
    list->addLayout(heading);
    history=table({"时间","通道","名称","事件","触发值","下限","上限","回差"});
    history->setObjectName("events");
    history->horizontalHeader()->setSectionResizeMode(0,QHeaderView::Fixed);history->setColumnWidth(0,127);
    list->addWidget(history);
    split->addWidget(bottom);split->setSizes({355,240});
    connect(pick,qOverload<int>(&QComboBox::currentIndexChanged),this,&MonitorWindow::edit);
    connect(meters,&QTableWidget::cellClicked,this,[this](int r,int){pick->setCurrentIndex(r);});
    connect(apply,&QPushButton::clicked,this,&MonitorWindow::applyRule);
    connect(enabled,&QCheckBox::toggled,this,[this](bool on){
        for (auto *v:{low,high,gap}) v->setEnabled(on);
    });
    connect(open,&QPushButton::clicked,this,&MonitorWindow::openProfile);
    connect(store,&QPushButton::clicked,this,[this]{exportFile(0);});
    connect(statsCsv,&QPushButton::clicked,this,[this]{exportFile(1);});
    connect(exportBtn,&QPushButton::clicked,this,[this]{exportFile(2);});
    connect(clear,&QPushButton::clicked,this,[this]{model.clearEvents();refresh();});
    for (auto *btn:findChildren<QPushButton *>()) btn->setAutoDefault(false);
    compact(this);
    edit(0);refresh();
}
void MonitorWindow::edit(int index) {
    const auto &r=model.rule(index);
    name->setText(r.name);unit->setText(r.unit);
    low->setValue(r.low);high->setValue(r.high);gap->setValue(r.gap);
    enabled->setChecked(r.enabled);
    for (auto *v:{low,high,gap}) v->setEnabled(r.enabled);
    meters->selectRow(index);
    info->clear();
}
void MonitorWindow::applyRule() {
    watch::Rule rule{name->text().trimmed(),unit->text().trimmed(),enabled->isChecked(),low->value(),high->value(),gap->value()};
    const int index=pick->currentIndex();
    if (!model.configure(index,rule)) {
        info->setText("上限须大于下限，回差不能超过两者间距的一半。");return;
    }
    info->setText(channel(index)+" 设置已生效");
    refresh();
}
void MonitorWindow::exportFile(int kind) {
    const auto path=QFileDialog::getSaveFileName(this,kind?"导出表格":"保存规则",
        kind==0?"monitor.json":kind==1?"statistics.csv":"alarms.csv",kind?"CSV (*.csv)":"JSON (*.json)");
    if (path.isEmpty()) return;
    const auto bytes=kind==0?model.save():kind==1?model.statistics():model.eventLog();
    info->setText(writeFile(path,bytes)?"已导出文件":"写入失败，请检查文件权限");
}
void MonitorWindow::openProfile() {
    const auto path=QFileDialog::getOpenFileName(this,"载入规则",{},"JSON (*.json)");
    if (path.isEmpty()) return;
    QFile f(path);
    if (!f.open(QIODevice::ReadOnly) || !model.load(f.read(65537))) {
        info->setText("规则文件无效，已保留当前设置");return;
    }
    edit(pick->currentIndex());refresh();info->setText("已载入全部通道设置");
}
void MonitorWindow::refresh() {
    const int n=model.alarms();
    state->setText(n?QString("%1 路越限").arg(n):"无越限");
    for (int i=0;i<watch::Monitor::Channels;++i) {
        const auto &s=model.stats(i);
        const auto &r=model.rule(i);
        cell(meters,i,0,channel(i));
        cell(meters,i,1,r.name.isEmpty()&&r.unit.isEmpty()?"—":r.name+(r.unit.isEmpty()?"":"  "+r.unit));
        int col=2;
        for (const double v:{s.current,s.minimum,s.maximum,s.mean,s.rms(),s.stddev()})
            cell(meters,i,col++,s.count?numeric(v):"—");
        cell(meters,i,8,QString::number(s.count));
        cell(meters,i,9,!r.enabled?"未启用":s.evaluated?watch::description(s.state):"待采样",r.enabled?alarmColor(s.state):muted());
    }
    counter->setText(QString("共 %1 条").arg(model.events().size()));
    if (seen!=model.eventNumber()) events();
}
void MonitorWindow::events() {
    const auto &list=model.events();
    const int n=int(list.size());
    // Retain existing cells on incremental updates. Catch up from the model
    // when the window reopens or more than a screen of events arrived.
    const quint64 delta=model.eventNumber()-seen;
    seen=model.eventNumber();
    const bool partial=delta<10 && n>=int(delta) && n==history->rowCount()+int(delta);
    history->setUpdatesEnabled(false);
    if (!partial) history->setRowCount(n);
    for (int i=0;i<(partial?int(delta):n);++i) {
        if (partial) history->insertRow(0);
        const int row=partial?0:i;
        const auto &e=list.at(size_t(partial?n-int(delta)+i:n-1-i));
        const auto t=QDateTime::fromMSecsSinceEpoch(e.ms);
        cell(history,row,0,t.toString("HH:mm:ss.zzz"));
        history->item(row,0)->setToolTip(t.toString("yyyy-MM-dd HH:mm:ss.zzz"));
        cell(history,row,1,channel(e.channel));
        cell(history,row,2,e.rule.name.isEmpty()?"—":e.rule.name);
        cell(history,row,3,e.state==watch::State::Normal?"恢复正常":watch::description(e.state),alarmColor(e.state));
        cell(history,row,4,numeric(e.value)+" "+e.rule.unit);
        cell(history,row,5,numeric(e.rule.low));
        cell(history,row,6,numeric(e.rule.high));
        cell(history,row,7,numeric(e.rule.gap));
    }
    history->setUpdatesEnabled(true);
}
