#include "modbuspage.h"
#include "widgets.h"
#include "plot.h"
#include <QFormLayout>
#include <QGridLayout>
#include <QDoubleSpinBox>
#include <QSpinBox>
#include <QSplitter>
#include <QPlainTextEdit>
#include <QClipboard>
#include <QIntValidator>
#include <QLineEdit>

using namespace ui;

namespace {
QComboBox *choice(const char *id,const QStringList &names,int index=0) {
    auto *box=new QComboBox;
    box->setObjectName(id);
    box->addItems(names);box->setCurrentIndex(index);
    box->setSizePolicy(QSizePolicy::Ignored,QSizePolicy::Fixed);
    return box;
}
QSpinBox *integer(const char *id,int minimum,int maximum,int value) {
    auto *box=new QSpinBox;
    box->setRange(minimum,maximum);box->setValue(value);
    box->setObjectName(id);box->setKeyboardTracking(false);
    box->setSizePolicy(QSizePolicy::Ignored,QSizePolicy::Fixed);
    return box;
}
QDoubleSpinBox *decimal(const char *id,double value) {
    auto *box=new QDoubleSpinBox;
    box->setDecimals(6);box->setRange(-1e6,1e6);box->setSingleStep(.1);box->setValue(value);
    box->setKeyboardTracking(false);box->setObjectName(id);
    box->setSizePolicy(QSizePolicy::Ignored,QSizePolicy::Fixed);
    return box;
}
QFormLayout *form(QWidget *parent=nullptr) {
    auto *box=parent?new QFormLayout(parent):new QFormLayout;
    box->setContentsMargins(0,0,0,0);
    box->setVerticalSpacing(8);box->setHorizontalSpacing(10);
    box->setFieldGrowthPolicy(QFormLayout::AllNonFixedFieldsGrow);
    return box;
}
}
ModbusPage::ModbusPage(QWidget *parent):QWidget(parent) {
    setObjectName("modbusPage");
    auto *root=col(this,0,0);
    auto *head=header(root,{});
    auto *go=navigation(head,true);
    connect(go,&QPushButton::clicked,this,&ModbusPage::back);
    reset=button("重置统计","reset","plain");
    exportButton=button("导出","save");
    auto *menu=new QMenu(exportButton);
    menu->addAction("当前读数  ·  CSV",this,[this]{exportCsv(false);});
    menu->addAction("选中地址的趋势  ·  CSV",this,[this]{exportCsv(true);});
    exportButton->setMenu(menu);
    read=button("读取一次","target");
    poll=button("开始轮询","play","primary");
    read->setObjectName("readOnce");poll->setObjectName("rtuPoll");
    for (auto *btn:{reset,exportButton,read,poll}) head->addWidget(btn);
    finishHeader(head,this,Topic::Modbus);
    auto *body=row(nullptr,0,12);
    body->setContentsMargins(12,12,12,0);
    body->addWidget(controls());body->addWidget(values(),1);body->addWidget(diagnostics());
    root->addLayout(body,1);
    auto *foot=row();
    foot->setContentsMargins(18,8,18,10);
    message=label({},"tiny");message->setObjectName("rtuMessage");
    message->setSizePolicy(QSizePolicy::Ignored,QSizePolicy::Preferred);
    statusBar=label({},"tiny");
    foot->addWidget(message,1);foot->addWidget(statusBar);
    root->addLayout(foot);
    scan();
    wireControls();
    changeSource();
}

QWidget *ModbusPage::controls() {
    auto *pane=panel();
    auto *box=col(pane,15,11);
    auto *title=row();
    title->addWidget(label("通信设置","title"));title->addStretch();
    state=label({},"badge");title->addWidget(state);
    box->addLayout(title);
    auto *device=row();
    source=choice("rtuSource",{});
    scanButton=button({},"reset","plain","扫描可用串口");
    device->addWidget(source,1);device->addWidget(scanButton);
    box->addLayout(device);
    demoForm=new QWidget;
    auto *modes=form(demoForm);
    fault=choice("simResponse",{"正常应答","异常码 02","CRC 错误","无响应"});
    modes->addRow("模拟响应",fault);
    box->addWidget(demoForm);
    portForm=new QWidget;
    auto *serial=form(portForm);
    baud=choice("rtuBaud",{"1200","2400","4800","9600","19200","38400","57600","115200","230400","460800","921600"},4);
    baud->setEditable(true);baud->lineEdit()->setValidator(new QIntValidator(1,12000000,baud));
    parity=choice("rtuParity",{"无","偶校验","奇校验"},1);
    stopBits=choice("rtuStop",{"1","2"});
    openPort=button("打开串口","play","compact");
    openPort->setObjectName("rtuOpen");
    serial->addRow("波特率",baud);serial->addRow("校验位",parity);serial->addRow("停止位",stopBits);
    serial->addRow(openPort);box->addWidget(portForm);
    box->addWidget(divider());
    box->addWidget(label("读取范围","title"));
    function=choice("function",{"01    读线圈","02    读离散输入","03    读保持寄存器","04    读输入寄存器"},2);
    function->setSizePolicy(QSizePolicy::Expanding,QSizePolicy::Fixed);
    box->addWidget(function);
    auto *fields=form();
    unit=integer("slave",1,247,1);
    start=integer("startAddress",0,65535,0);
    count=integer("readCount",1,125,12);
    period=integer("pollInterval",100,60000,500);
    timeout=integer("readTimeout",100,30000,1000);
    period->setSuffix("  ms");timeout->setSuffix("  ms");
    fields->addRow("从站地址",unit);fields->addRow("起始地址",start);fields->addRow("读取数量",count);
    fields->addRow("轮询间隔",period);fields->addRow("超时时间",timeout);
    box->addLayout(fields);box->addWidget(divider());
    box->addWidget(label("数值解析","title"));
    interpretation=new QWidget;
    auto *params=form(interpretation);
    type=choice("valueType",{"UInt16  无符号","Int16  有符号","UInt32  无符号","Int32  有符号","Float32  浮点数"});
    order=choice("wordOrder",{"ABCD","BADC","CDAB","DCBA"});
    gain=decimal("rtuGain",1);bias=decimal("rtuBias",0);digits=integer("rtuDigits",0,9,2);
    params->addRow("数据类型",type);params->addRow("字节序",order);
    params->addRow("比例系数",gain);params->addRow("偏移量",bias);params->addRow("小数位",digits);
    box->addWidget(interpretation);box->addStretch();
    auto *area=ui::scroll(pane);area->setFixedWidth(268);
    return area;
}

QWidget *ModbusPage::values() {
    auto *split=new QSplitter(Qt::Vertical);
    split->setChildrenCollapsible(false);split->setHandleWidth(12);
    auto *pane=panel();
    auto *list=col(pane,14,10);
    auto *head=row();
    tableTitle=label({},"title");
    latest=label({},"tiny");
    head->addWidget(tableTitle);head->addStretch();head->addWidget(latest);
    list->addLayout(head);
    grid=table({"地址","十六进制","二进制","当前值","变化量"});
    grid->setObjectName("registers");
    grid->setMinimumWidth(310);
    grid->horizontalHeader()->setMinimumSectionSize(73);
    grid->horizontalHeader()->setSectionResizeMode(2,QHeaderView::Fixed);
    grid->setColumnWidth(2,190);
    grid->verticalHeader()->setDefaultSectionSize(31);
    list->addWidget(grid,1);
    split->addWidget(pane);
    auto *graph=panel();
    auto *block=col(graph,14,6);
    auto *tools=row();
    tools->addWidget(label("地址趋势","title"));
    selected=label({},"badge");
    tools->addWidget(selected);tools->addStretch();
    stats=label({},"tiny");
    stats->setSizePolicy(QSizePolicy::Ignored,QSizePolicy::Preferred);
    stats->setAlignment(Qt::AlignRight|Qt::AlignVCenter);
    tools->addWidget(stats,1);
    auto *fit=button({},"fit","plain","重置趋势窗口");
    tools->addWidget(fit);
    block->addLayout(tools);
    plot=new Plot;plot->setWindow(120);plot->setCapacity(rtu::Registers::MaxReadings);
    block->addWidget(plot,1);
    split->addWidget(graph);split->setSizes({465,289});
    connect(fit,&QPushButton::clicked,this,[this]{plot->setWindow(120);});
    return split;
}

QWidget *ModbusPage::diagnostics() {
    auto *rail=new QWidget;
    rail->setFixedWidth(286);
    auto *box=col(rail,0,12);
    auto *summary=panel();
    auto *numbers=col(summary,15,16);
    auto *title=row();
    title->addWidget(label("通信统计","title"));title->addStretch();
    title->addWidget(label("只读","badge"));
    numbers->addLayout(title);
    auto *metrics=new QGridLayout;
    metrics->setVerticalSpacing(7);metrics->setHorizontalSpacing(12);
    auto field=[metrics](int r,int c,const QString &name){
        auto *value=label("—","value");
        metrics->addWidget(label(name,"tiny"),r*3,c);
        metrics->addWidget(value,r*3+1,c);
        metrics->setColumnStretch(c,1);
        if(r<2) metrics->setRowMinimumHeight(r*3+2,5);
        return value;
    };
    quality=field(0,0,"成功率");latency=field(0,1,"响应时间");
    total=field(1,0,"已完成");good=field(1,1,"成功");
    missed=field(2,0,"超时");bad=field(2,1,"异常");
    numbers->addLayout(metrics);box->addWidget(summary);

    auto *frames=panel();
    auto *content=col(frames,15,8);
    auto *caption=row();
    caption->addWidget(label("原始报文","title"));caption->addStretch();
    auto *history=button("通信记录","code","compact","查看成功、异常和超时的请求");
    history->setObjectName("traffic");
    connect(history,&QPushButton::clicked,this,[this]{
        if (!logWindow) logWindow=new TrafficWindow(this,traffic);
        logWindow->reload();logWindow->show();logWindow->raise();logWindow->activateWindow();
    });
    caption->addWidget(history);
    content->addLayout(caption);
    auto section=[this,content](const QString &name){
        auto *line=row();
        line->addWidget(label(name,"strong"));line->addStretch();
        auto *copy=button({},"copy","plain","复制 HEX 报文");
        auto *edit=new QPlainTextEdit;
        edit->setReadOnly(true);edit->setFont(mono(14));edit->setMinimumHeight(52);
        edit->setSizePolicy(QSizePolicy::Ignored,QSizePolicy::Expanding);
        line->addWidget(copy);content->addLayout(line);
        connect(copy,&QPushButton::clicked,this,[edit]{
            if(!edit->toPlainText().isEmpty()) qApp->clipboard()->setText(edit->toPlainText());
        });
        return edit;
    };
    tx=section("TX  ·  请求帧");tx->setObjectName("rtuTx");
    tx->setFixedHeight(65);content->addWidget(tx);
    rx=section("RX  ·  应答帧");rx->setObjectName("rtuRx");
    rx->setPlaceholderText("等待应答");content->addWidget(rx,1);
    replyStatus=label("—","tiny");replyStatus->setWordWrap(true);replyStatus->setObjectName("replyStatus");
    content->addWidget(replyStatus);
    box->addWidget(frames,1);
    return rail;
}
