#include "session.h"
#include "monitorwindow.h"
#include "widgets.h"
#include <QGridLayout>
#include <QDateTime>
#include <QFileDialog>
#include <QFormLayout>
#include <QInputDialog>
#include <QMessageBox>
#include <QSaveFile>
#include <QSerialPortInfo>
#include <QSignalBlocker>
#include <QSplitter>
#include <QScrollBar>
#include <QShortcut>
#include <QTextBlock>
#include <QIntValidator>
#include <QRegularExpression>
#include <QTextStream>
#include <algorithm>

using namespace ui;
using wire::Encoding;
using wire::Format;
using wire::Check;

namespace {
QComboBox *combo(const QStringList &items,int current=0) {
    auto *box=new QComboBox;
    box->addItems(items);
    box->setCurrentIndex(current);
    box->setSizePolicy(QSizePolicy::Expanding,QSizePolicy::Fixed);
    return box;
}
QSpinBox *number(int min,int max,int value) {
    auto *n=new QSpinBox;
    n->setRange(min,max);n->setValue(value);
    n->setSizePolicy(QSizePolicy::Expanding,QSizePolicy::Fixed);
    return n;
}
QFormLayout *form(QWidget *parent) {
    auto *f=new QFormLayout(parent);
    f->setContentsMargins(0,0,0,0);
    f->setVerticalSpacing(8); f->setHorizontalSpacing(10);
    f->setFieldGrowthPolicy(QFormLayout::AllNonFixedFieldsGrow);
    return f;
}
const QStringList checkNames={"无校验","CRC-16/MODBUS","SUM8","XOR8"};
const QList<QByteArray> ends={{},"\r\n","\n","\r"};
bool save(const QString &path,const QByteArray &content) {
    QSaveFile file(path);
    return file.open(QIODevice::WriteOnly) && file.write(content)==content.size() && file.commit();
}
QString units(quint64 bytes) {
    if(bytes<1024) return QString::number(bytes)+" B";
    if(bytes<1024*1024) return QString::number(bytes/1024.,'f',1)+" KiB";
    return QString::number(bytes/1048576.,'f',2)+" MiB";
}
}

Session::Session(bool demo,QWidget *parent):QWidget(parent) {
    uptime.start();startMs=QDateTime::currentMSecsSinceEpoch();
    auto *base=col(this,0,8);
    auto *body=row(nullptr,0,12);
    base->addLayout(body,1);
    body->addWidget(options());
    auto *work=col(nullptr,0,10);
    body->addLayout(work,1);
    auto *mid=new QSplitter(Qt::Vertical);
    mid->setHandleWidth(10);mid->setChildrenCollapsible(false);
    mid->addWidget(scopePanel()); mid->addWidget(logPanel());
    mid->setSizes({335,230});
    work->addWidget(mid,1);
    work->addWidget(sender());
    auto *bottom=row(nullptr,0,16);
    bottom->setContentsMargins(5,0,6,0);
    notice=label("串口未连接","tiny");
    notice->setSizePolicy(QSizePolicy::Ignored,QSizePolicy::Preferred);
    bottom->addWidget(notice,1);
    rxCount=label({},"mono");txCount=label({},"mono");errors=label({},"tiny");
    bottom->addWidget(rxCount);bottom->addWidget(txCount);bottom->addWidget(errors);
    base->addLayout(bottom);
    connect(&serial,&QSerialPort::readyRead,this,&Session::readPort);
    connect(&serial,&QSerialPort::errorOccurred,this,[this](QSerialPort::SerialPortError e){
        if(mode!=State::Connected || e==QSerialPort::NoError) return;
        QString problem=serial.errorString();
        if(e==QSerialPort::ResourceError || e==QSerialPort::ReadError || e==QSerialPort::WriteError ||
           e==QSerialPort::DeviceNotFoundError || e==QSerialPort::PermissionError) disconnectPort();
        message("串口异常  ·  "+problem);
    });
    connect(&demoTimer,&QTimer::timeout,this,[this]{generate();updateCounters();});
    connect(&cycleTimer,&QTimer::timeout,this,&Session::sendOnce);
    connect(&uiTimer,&QTimer::timeout,this,[this]{updateCounters(); if(repaintLog && isVisible() && !hold->isChecked()) renderLog();});
    replayTimer.setSingleShot(true);
    connect(&replayTimer,&QTimer::timeout,this,&Session::replayTick);
    uiTimer.start(120);
    refreshPorts();updateCommands();updatePreview();
    entered(State::Idle);
    if(demo) toggle();
    updateCounters();
}
Session::~Session() {
    mode=State::Idle;
    if (serial.isOpen()) serial.close();
}
QWidget *Session::options() {
    auto *pane=panel();
    auto *outer=col(pane,15,11);
    auto *title=row();
    title->addWidget(label("串口设置","title")); title->addStretch();
    linkState=label("未连接","badge");title->addWidget(linkState);
    outer->addLayout(title);
    auto *portLine=row();
    port=combo({});port->setObjectName("port");
    port->setEditable(true);
    port->setInsertPolicy(QComboBox::NoInsert);
    port->setMinimumContentsLength(8);
    port->setSizeAdjustPolicy(QComboBox::AdjustToMinimumContentsLengthWithIcon);
    rescan=button({},"reset","plain","重新扫描串口");
    portLine->addWidget(port,1);portLine->addWidget(rescan);outer->addLayout(portLine);
    connect(rescan,&QPushButton::clicked,this,&Session::refreshPorts);
    portForm=new QWidget;
    auto *f=form(portForm);
    baud=combo({"1200","2400","4800","9600","19200","38400","57600","115200","230400","460800","921600","1000000","2000000"},7);
    baud->setEditable(true);
    baud->lineEdit()->setValidator(new QIntValidator(1,12000000,baud));
    bits=combo({"5","6","7","8"},3);
    parity=combo({"无","偶校验","奇校验","空格校验","标记校验"});
    stop=combo({"1","1.5","2"});
    flow=combo({"无","硬件 RTS/CTS","软件 XON/XOFF"});
    f->addRow("波特率",baud);f->addRow("数据位",bits);f->addRow("校验位",parity);
    f->addRow("停止位",stop);f->addRow("流控",flow);
    outer->addWidget(portForm);
    connectBtn=button("打开串口","play","primary");
    connectBtn->setObjectName("connectPort");
    connect(connectBtn,&QPushButton::clicked,this,&Session::toggle);
    outer->addWidget(connectBtn);
    playBar=new QWidget;
    auto *replay=col(playBar,0,6);
    auto *tools=row();
    replayPause=button("暂停","pause","compact");
    replayPause->setCheckable(true);
    speed=combo({"0.5 ×","1 ×","2 ×","5 ×","10 ×"},1);
    tools->addWidget(replayPause);tools->addWidget(speed);replay->addLayout(tools);
    replayStatus=label({},"tiny");replay->addWidget(replayStatus);
    connect(replayPause,&QPushButton::toggled,this,[this](bool on){
        replayPause->setText(on?"继续":"暂停");
        if(on) replayTimer.stop();else if (mode==State::Playback) replayTimer.start(0);
    });
    outer->addWidget(playBar);
    outer->addWidget(divider());
    outer->addWidget(label("数据解析","title"));
    format=combo({"文本数字  ·  CSV","定长二进制帧","仅记录原始数据"});
    format->setObjectName("decoderMode");
    outer->addWidget(format);

    custom=new QWidget;
    auto *cfg=form(custom);
    headerText=new QLineEdit("AA 55");headerText->setMaxLength(96);
    headerText->setPlaceholderText("可留空");
    length=number(1,4096,10);offset=number(0,4095,2);channels=number(1,8,3);
    field=combo({"Int16","UInt16","UInt8","Int32","UInt32","Float32"});
    endian=combo({"小端 LE","大端 BE"});
    check=combo(checkNames,1);
    gain=new QDoubleSpinBox;
    gain->setDecimals(6);gain->setRange(-1000000,1000000);
    gain->setValue(.01);gain->setSingleStep(.01);
    gain->setSizePolicy(QSizePolicy::Ignored,QSizePolicy::Fixed);
    cfg->addRow("帧头 HEX",headerText);cfg->addRow("总字节数",length);cfg->addRow("起始偏移",offset);
    cfg->addRow("通道数",channels);cfg->addRow("字段类型",field);cfg->addRow("字节序",endian);
    cfg->addRow("比例系数",gain);cfg->addRow("尾部校验",check);
    apply=button("应用解析参数",{},"compact");cfg->addRow(apply);
    outer->addWidget(custom);
    custom->hide();
    connect(apply,&QPushButton::clicked,this,[this]{if (applyDecoder()) message("解析参数已更新，波形已重置");});
    connect(format,qOverload<int>(&QComboBox::currentIndexChanged),this,[this](int i){
        custom->setVisible(i==1);

        if (!applyDecoder()) {
            QSignalBlocker lock(format);
            format->setCurrentIndex(int(config.format));
            custom->setVisible(config.format==Format::Fixed);
            if (config.format!=Format::Fixed) {
                headerText->setText("AA 55");length->setValue(10);offset->setValue(2);
                channels->setValue(3);field->setCurrentIndex(0);check->setCurrentIndex(1);
                endian->setCurrentIndex(0);gain->setValue(.01);

            }
        }
        else if (mode==State::Simulation) viewAs->setCurrentIndex(i==1?1:0);
    });
    outer->addWidget(divider());
    auto *heading=row();
    heading->addWidget(label("通道概览","title"));heading->addStretch();
    alarmCount=label({},"badge");heading->addWidget(alarmCount);
    outer->addLayout(heading);
    auto *grid=new QGridLayout;
    grid->setContentsMargins(0,0,0,0);grid->setVerticalSpacing(7);
    grid->addWidget(label("通道","tiny"),0,0);
    grid->addWidget(label("当前值","tiny"),0,1,Qt::AlignRight);
    grid->addWidget(label("平均值","tiny"),0,2,Qt::AlignRight);
    for (int j=0;j<3;++j) {
        const auto i=size_t(j);
        channelNames[i]=label({},"strong");channelNames[i]->setTextFormat(Qt::PlainText);
        latest[i]=label({},"mono");averages[i]=label({},"mono");
        int column=0;
        for (auto *item:{channelNames[i],latest[i],averages[i]}) {
            item->setSizePolicy(QSizePolicy::Ignored,QSizePolicy::Preferred);
            if (column) item->setAlignment(Qt::AlignRight|Qt::AlignVCenter);
            grid->addWidget(item,j+1,column++);
        }
    }
    for (int j=0;j<3;++j) grid->setColumnStretch(j,1);
    outer->addLayout(grid);
    outer->addStretch();
    status=label({},"tiny");status->setWordWrap(true);
    outer->addWidget(status);
    auto *area=ui::scroll(pane);area->setFixedWidth(275);
    return area;
}
QWidget *Session::scopePanel() {
    auto *pane=panel();auto *outer=col(pane,12,4);
    auto *head=row();
    head->addWidget(label("实时波形","title"));
    windowLabel=label("最近 180 点","tiny");head->addWidget(windowLabel);
    head->addStretch();
    pausePlot=button("暂停波形","pause","compact");
    pausePlot->setCheckable(true);pausePlot->setObjectName("pausePlot");
    auto *fitBtn=button({},"fit","plain","重置时间窗口");
    auto *csv=button("数据表","save","compact","导出当前会话的采样数据 CSV");
    auto *monitorBtn=button("通道监测","wave","compact","通道统计与越限报警");
    monitorBtn->setObjectName("monitor");
    connect(monitorBtn,&QPushButton::clicked,this,[this]{
        if(!monitorWindow) monitorWindow=new MonitorWindow(this,stats);
        monitorWindow->setWindowTitle("SerialMaster  ·  通道监测  /  "+caption());
        monitorWindow->refresh();monitorWindow->show();monitorWindow->raise();monitorWindow->activateWindow();
    });
    head->addWidget(fitBtn);head->addWidget(pausePlot);head->addWidget(monitorBtn);head->addWidget(csv);
    outer->addLayout(head);
    plot=new Plot;
    outer->addWidget(plot,1);
    connect(plot,&Plot::scaleChanged,this,[this](int n){windowLabel->setText(QString("最近 %1 点").arg(n));});
    connect(fitBtn,&QPushButton::clicked,this,[this]{plot->setWindow(180);});
    connect(pausePlot,&QPushButton::toggled,this,[this](bool on){
        pausePlot->setText(on?"恢复波形":"暂停波形");plot->pause(on);
    });
    connect(csv,&QPushButton::clicked,this,&Session::exportSamples);
    return pane;
}
QWidget *Session::logPanel() {
    auto *pane=panel();auto *outer=col(pane,12,6);
    auto *bar=row();
    bar->addWidget(label("收发日志","title"));
    viewAs=combo({"UTF-8","HEX","ASCII"});
    direction=combo({"全部","接收","发送"});
    for(auto *box : {viewAs,direction}) { box->setSizePolicy(QSizePolicy::Preferred,QSizePolicy::Fixed);bar->addWidget(box); }
    viewAs->setObjectName("displayMode");
    search=new QLineEdit;
    search->setClearButtonEnabled(true);search->setPlaceholderText("筛选内容");
    search->setMinimumWidth(68);search->setMaximumWidth(210);
    bar->addWidget(search,1);bar->addStretch();
    timestamp=new QCheckBox("时间");timestamp->setChecked(true);
    automatic=new QCheckBox("跟随");automatic->setChecked(true);
    bar->addWidget(timestamp);bar->addWidget(automatic);
    hold=button({},"pause","plain","暂停刷新日志，继续接收");
    hold->setCheckable(true);
    auto *wipe=button({},"trash","plain","清空当前会话的收发记录、统计和曲线");
    wipe->setObjectName("clear");
    bar->addWidget(hold);bar->addWidget(wipe);
    outer->addLayout(bar);
    log=new QPlainTextEdit;log->setReadOnly(true);
    log->setObjectName("console");
    log->setFont(mono(14));
    log->setPlaceholderText("等待收发数据");
    log->setLineWrapMode(QPlainTextEdit::NoWrap);
    log->setStyleSheet("QPlainTextEdit { border: 0; padding: 0; background: transparent; }");
    outer->addWidget(log,1);
    for (auto *box : {viewAs,direction}) connect(box,qOverload<int>(&QComboBox::currentIndexChanged),this,&Session::renderLog);
    connect(search,&QLineEdit::textChanged,this,&Session::renderLog);
    connect(timestamp,&QCheckBox::toggled,this,&Session::renderLog);
    connect(automatic,&QCheckBox::toggled,this,&Session::renderLog);
    connect(hold,&QPushButton::toggled,this,[this](bool on){if(!on)renderLog();});
    connect(wipe,&QPushButton::clicked,this,[this]{
        if (records.entries().empty() || QMessageBox::question(this,"清空会话","清除当前会话的记录、曲线和计数？",QMessageBox::Yes|QMessageBox::No,QMessageBox::No)==QMessageBox::Yes) clear();
    });
    return pane;
}

QWidget *Session::sender() {
    auto *pane=panel();
    auto *outer=col(pane,12,8);
    auto *top=row();
    top->addWidget(label("发送","title"));
    encoding=combo({"UTF-8","HEX","ASCII"});encoding->setObjectName("sendMode");
    ending=combo({"无结束符","CRLF","LF","CR"},1);ending->setObjectName("end");
    txCheck=combo(checkNames);txCheck->setObjectName("checksum");
    for(auto *box : {encoding,ending,txCheck}) {
        box->setSizePolicy(QSizePolicy::Preferred,QSizePolicy::Fixed);
        top->addWidget(box);
    }
    top->addStretch();
    cycle=new QCheckBox("定时");cycle->setObjectName("cycle");
    rotate=new QCheckBox("轮发");rotate->setToolTip("依次轮发全部已收藏指令，开启定时后生效");
    period=number(20,3600000,1000);period->setSuffix(" ms");period->setMaximumWidth(122);
    period->setObjectName("period");
    top->addWidget(rotate);top->addWidget(cycle);top->addWidget(period);
    outer->addLayout(top);
    auto *line=row();
    payload=combo({});payload->setObjectName("payload");
    payload->setEditable(true);
    payload->setInsertPolicy(QComboBox::NoInsert);
    payload->lineEdit()->setMaxLength(196608);
    payload->lineEdit()->setPlaceholderText("发送内容");
    payload->lineEdit()->setFont(mono(14));
    payload->setMinimumContentsLength(12);
    payload->setSizeAdjustPolicy(QComboBox::AdjustToMinimumContentsLengthWithIcon);
    send=button("发送","send","primary","发送   Ctrl+Enter");send->setObjectName("send");
    send->setMinimumWidth(100);
    line->addWidget(payload,1);line->addWidget(send);
    outer->addLayout(line);
    auto *bottom=row();
    saved=combo({});saved->setMinimumContentsLength(9);
    saved->setMaximumWidth(180);
    saved->setSizeAdjustPolicy(QComboBox::AdjustToMinimumContentsLengthWithIcon);
    saveCmd=button("收藏","plus","compact","将当前内容和格式保存在本机");
    delCmd=button({},"trash","plain","删除所选收藏");
    bottom->addWidget(saved);bottom->addWidget(saveCmd);bottom->addWidget(delCmd);
    txInfo=label({},"tiny");txInfo->setAlignment(Qt::AlignRight|Qt::AlignVCenter);
    txInfo->setSizePolicy(QSizePolicy::Ignored,QSizePolicy::Preferred);
    bottom->addWidget(txInfo,1);
    outer->addLayout(bottom);
    connect(send,&QPushButton::clicked,this,&Session::sendOnce);
    auto *shortcut=new QShortcut(QKeySequence("Ctrl+Return"),this);
    shortcut->setContext(Qt::WidgetWithChildrenShortcut);
    connect(shortcut,&QShortcut::activated,send,&QPushButton::click);
    connect(encoding,qOverload<int>(&QComboBox::activated),this,[this](int i){if(i==1) ending->setCurrentIndex(0);});
    connect(saved,qOverload<int>(&QComboBox::activated),this,&Session::command);
    connect(saveCmd,&QPushButton::clicked,this,&Session::storeCommand);
    connect(delCmd,&QPushButton::clicked,this,&Session::removeCommand);
    connect(cycle,&QCheckBox::toggled,this,&Session::setCycle);
    for(auto *box : {encoding,ending,txCheck})
        connect(box,qOverload<int>(&QComboBox::currentIndexChanged),this,&Session::updatePreview);
    connect(payload,&QComboBox::editTextChanged,this,&Session::updatePreview);
    connect(payload,qOverload<int>(&QComboBox::activated),this,[this](int i){
        const auto spec=payload->itemData(i).toList();
        if(spec.size()!=3) return;
        encoding->setCurrentIndex(spec[0].toInt());ending->setCurrentIndex(spec[1].toInt());
        txCheck->setCurrentIndex(spec[2].toInt());
    });
    return pane;
}
qint64 Session::now() const {return startMs+uptime.elapsed();}
QString Session::caption() const {
    if(mode==State::Playback) return "记录回放";
    if(mode==State::Simulation) return "模拟设备";
    if(mode==State::Connected) return currentName;
    return "未连接";
}
void Session::message(const QString &msg) {notice->setText(msg);notice->setToolTip(msg);}
void Session::refreshPorts() {
    if(mode!=State::Idle) return;
    auto selected=port->currentText();
    port->clear();
    port->addItem("内置模拟器");
    for (const auto &p : QSerialPortInfo::availablePorts()) {
        port->addItem(p.portName());
        port->setItemData(port->count()-1,p.description(),Qt::ToolTipRole);
    }
    if (!selected.isEmpty()) port->setCurrentText(selected);
}
void Session::entered(State s) {
    mode=s;
    bool idle=s==State::Idle, play=s==State::Playback;
    bool live=s==State::Connected || s==State::Simulation;
    port->setEnabled(idle);rescan->setEnabled(idle);
    portForm->setVisible(!play);portForm->setEnabled(idle);
    playBar->setVisible(play);
    port->setVisible(!play);rescan->setVisible(!play);
    connectBtn->setText(idle?"打开端口":play?"重新回放":s==State::Simulation?"停止模拟":"断开串口");
    connectBtn->setProperty("symbol",idle||play?"play":"stop");
    connectBtn->setIcon(glyph(idle||play?"play":"stop",light()?QColor("#ffffff"):QColor("#0e1724")));
    linkState->setText(idle?"未连接":play?"回放模式":s==State::Simulation?"模拟中":"已连接");
    send->setEnabled(live);cycle->setEnabled(live);rotate->setEnabled(live && saved->count()>1);
    period->setEnabled(live);format->setEnabled(!play);custom->setEnabled(!play);
    if (!live) stopRepeating();
    if (play) { payload->setEnabled(false);saveCmd->setEnabled(false);delCmd->setEnabled(false); }
    emit changed();
}
void Session::toggle() {
    if (mode==State::Playback) {
        clear();nextEvent=0;
        replayPause->setChecked(false);replayPause->setEnabled(true);replayTimer.start(0);return;
    }
    if (mode!=State::Idle) { disconnectPort();return; }
    QString name=port->currentText().trimmed();
    if(name.isEmpty()) { message("请选择串口名称");return; }
    bool simulator=name==port->itemText(0);
    if(!records.entries().empty() && name!=currentName) {
        if (QMessageBox::question(this,"切换设备","切换端口将清除本标签的记录。也可以选择取消，使用「新建会话」保留本页。继续吗？",
                                  QMessageBox::Yes|QMessageBox::No,QMessageBox::No)!=QMessageBox::Yes) return;
        clear();
    }
    if (!applyDecoder()) return;
    if (simulator) {
        currentName=name;
        entered(State::Simulation);
        if (payload->currentText().isEmpty()) payload->setEditText("STATUS?");
        if(records.entries().empty()) {
            const auto base=now()-18000;
            for (int i=0;i<180;++i)
                accept({base+i*100,false,wire::simulate(index++,config.format)});
        }
        demoTimer.start(100);
        message("内置模拟器  ·  未连接物理串口");
        renderLog();
        return;
    }
    static const QSerialPort::Parity parityMap[]={QSerialPort::NoParity,QSerialPort::EvenParity,
        QSerialPort::OddParity,QSerialPort::SpaceParity,QSerialPort::MarkParity};
    static const QSerialPort::StopBits stopMap[]={QSerialPort::OneStop,QSerialPort::OneAndHalfStop,QSerialPort::TwoStop};
    static const QSerialPort::FlowControl flowMap[]={QSerialPort::NoFlowControl,QSerialPort::HardwareControl,QSerialPort::SoftwareControl};
    bool ok=false;
    int rateValue=baud->currentText().toInt(&ok);
    if (!ok || rateValue<=0 || rateValue>12000000) {message("请输入有效波特率");return;}
    serial.setPortName(name);
    serial.setReadBufferSize(1024*1024);
    if(!serial.setBaudRate(rateValue) ||
       !serial.setDataBits(QSerialPort::DataBits(bits->currentText().toInt())) ||
       !serial.setStopBits(stopMap[stop->currentIndex()]) ||
       !serial.setParity(parityMap[parity->currentIndex()]) ||
       !serial.setFlowControl(flowMap[flow->currentIndex()]) ||
       !serial.open(QIODevice::ReadWrite)) {
        message("打开失败  ·  "+serial.errorString());
        if(serial.isOpen()) serial.close();
        return;
    }
    if (currentName!=name) payload->clearEditText();
    currentName=name;
    entered(State::Connected);
    message(name+" 已连接   ·   "+baud->currentText()+" bps    发送计数为成功入队字节");
}
void Session::disconnectPort() {
    stopRepeating();
    demoTimer.stop();replayTimer.stop();
    mode=State::Idle;
    if (serial.isOpen()) serial.close();
    entered(State::Idle);
    message("连接已关闭，定时发送已停止");
}
void Session::generate() {
    if(mode==State::Simulation) accept({now(),false,wire::simulate(index++,config.format)});
}
void Session::readPort() {
    if (mode!=State::Connected) return;
    // Yield to painting and button events even with continuous traffic.
    for(int k=0;k<4 && serial.bytesAvailable()>0;k++) {
        auto content=serial.read(wire::History::MaxChunk);
        if(content.isEmpty()) return;
        accept({now(),false,content});
    }
    if(serial.bytesAvailable()>0) QTimer::singleShot(0,this,&Session::readPort);
}
void Session::accept(const wire::Record &r) {
    records.append(r);
    if(r.tx) sent+=r.data.size();
    else {
        received+=r.data.size();
        const auto samples=decoder.feed(r.data,r.ms);
        plot->feed(samples);
        stats.feed(samples);
    }
    repaintLog=true;
}
void Session::clear() {
    records.clear();
    received=sent=baseRx=0;lastRate=now();rate=0;
    decoder.configure(config);plot->reset();stats.reset();
    pausePlot->setChecked(false);hold->setChecked(false);
    log->clear();repaintLog=true;updateCounters();
}
bool Session::applyDecoder() {
    wire::Config c;
    c.format=Format(format->currentIndex());
    if (c.format==Format::Fixed) {
        auto hex=headerText->text().trimmed();
        if (hex.isEmpty()) c.header.clear();
        else if(!wire::parseHex(hex,&c.header)) {message("无效的帧头，请输入成对的十六进制数");return false;}
        c.length=length->value(); c.channels=channels->value(); c.offset=offset->value();
        c.little=endian->currentIndex()==0;c.gain=gain->value();
        c.type=wire::Type(field->currentIndex()); c.check=Check(check->currentIndex());
    }
    if(!c.error().isEmpty()) { message(c.error());return false; }
    config=c; decoder.configure(c);pausePlot->setChecked(false);plot->reset();stats.reset();
    if(mode==State::Simulation) {
        for (int i=0;i<20;i++) generate();
    }
    return true;
}
void Session::updatePreview() {
    QString error;
    auto bytes=wire::encode(payload->currentText(),Encoding(encoding->currentIndex()),Check(txCheck->currentIndex()),ends.at(ending->currentIndex()),&error);
    auto head=QString::fromLatin1(bytes.left(18).toHex(' ').toUpper());
    txInfo->setText(error.isEmpty()?QString("%1 B    %2%3").arg(bytes.size()).arg(head).arg(bytes.size()>18?" …":""):error);
    txInfo->setToolTip(error.isEmpty()?QString::fromLatin1(bytes.left(256).toHex(' ').toUpper()):error);
}
void Session::remember() {
    auto content=payload->currentText();
    if (content.isEmpty()) return;
    QSignalBlocker lock(payload);
    int pos=payload->findText(content);
    if (pos>=0) payload->removeItem(pos);
    payload->insertItem(0,content,QVariantList{encoding->currentIndex(),ending->currentIndex(),txCheck->currentIndex()});
    if (payload->count()>50) payload->removeItem(50);
    payload->setCurrentIndex(0);
}
void Session::sendOnce() {
    if (mode!=State::Connected && mode!=State::Simulation) {stopRepeating();return;}
    if (cycle->isChecked() && rotate->isChecked()) {
        if(saved->count()<=1) {stopRepeating();message("请先收藏指令");return;}
        command(1+(nextCommand++ % (saved->count()-1)));
    }
    QString error;
    auto bytes=wire::encode(payload->currentText(),Encoding(encoding->currentIndex()),Check(txCheck->currentIndex()),ends.at(ending->currentIndex()),&error);
    if(!error.isEmpty()) {message(error);stopRepeating();return;}
    if(!cycle->isChecked()) remember();
    transmit(bytes);
}
void Session::transmit(const QByteArray &bytes) {
    if (mode==State::Simulation) {
        accept({now(),true,bytes});
        if (config.format==Format::Fixed || bytes.trimmed()=="STATUS?") generate();
        else accept({now(),false,bytes});
    } else if (mode==State::Connected && serial.isOpen()) {
        if(serial.bytesToWrite()+bytes.size()>262144) {stopRepeating();message("串口写入积压，已停止定时发送");return;}
        const qint64 accepted=serial.write(bytes);
        if(accepted>0) accept({now(),true,bytes.left(int(accepted))});
        if(accepted!=bytes.size()) {stopRepeating();message("写入不完整，已停止发送   "+serial.errorString());}
    }
}
void Session::stopRepeating() {
    cycleTimer.stop();
    if(cycle->isChecked()) cycle->setChecked(false);
}
void Session::setCycle(bool on) {
    if(on && mode!=State::Simulation && mode!=State::Connected) { stopRepeating();return; }
    if (on && rotate->isChecked() && saved->count()<2) { stopRepeating();message("请先收藏指令");return; }
    if (on) {
        if (mode==State::Connected && QMessageBox::question(this,"确认定时发送",
            QString("将向 %1 每隔 %2 毫秒发送%3，直到取消「定时」或断开连接。继续吗？").arg(currentName)
            .arg(period->value()).arg(rotate->isChecked()?"全部收藏指令中的一条":"当前指令"),QMessageBox::Yes|QMessageBox::No,QMessageBox::No)!=QMessageBox::Yes) {
            stopRepeating();return;
        }
        if (mode!=State::Simulation && mode!=State::Connected) {stopRepeating();return;}
        nextCommand=0;cycleTimer.start(period->value());
        message("定时发送中");
    } else { cycleTimer.stop();message("定时发送已停止"); }
    bool live=mode==State::Simulation || mode==State::Connected;
    send->setEnabled(live && !on);rotate->setEnabled(live && !on && saved->count()>1);
    payload->setEnabled(!on);period->setEnabled(!on && live);
    for(auto *box : {encoding,saved,ending,txCheck}) box->setEnabled(!on);
    saveCmd->setEnabled(!on);delCmd->setEnabled(!on);
}

void Session::updateCommands() {
    QSignalBlocker guard(saved);
    if (cycle->isChecked() && rotate->isChecked()) {
        stopRepeating();message("收藏列表已变更，轮发已停止");
    }
    saved->clear();saved->addItem("快捷指令");
    for (const auto &item : QSettings().value("commands/v1").toList()) {
        const auto row=item.toMap();
        if(row.value("name").toString().isEmpty() || row.value("text").toString().isEmpty()) continue;
        if(row.value("encoding").toUInt()>2 || row.value("check").toUInt()>3 || row.value("end").toUInt()>3) continue;
        saved->addItem(row.value("name").toString(),row);
    }
    rotate->setEnabled(!cycle->isChecked() && (mode==State::Simulation || mode==State::Connected) && saved->count()>1);
    if (saved->count()<2) rotate->setChecked(false);
}
void Session::command(int i) {
    if(i<=0 || i>=saved->count()) return;
    auto choice=saved->itemData(i).toMap();
    encoding->setCurrentIndex(choice["encoding"].toInt());
    txCheck->setCurrentIndex(choice["check"].toInt());
    ending->setCurrentIndex(choice["end"].toInt());
    payload->setEditText(choice["text"].toString());
}
void Session::storeCommand() {
    QString error;
    wire::encode(payload->currentText(),Encoding(encoding->currentIndex()),Check(txCheck->currentIndex()),ends.at(ending->currentIndex()),&error);
    if (!error.isEmpty()) {message(error);return;}
    if(saved->count()>60 || payload->currentText().size()>4096) {message("最多收藏 60 条，每条不超过 4096 个字符");return;}
    auto name=QInputDialog::getText(this,"收藏快捷指令","名称（指令内容将以明文保存在本机）").trimmed();
    if (name.isEmpty()) return;
    if (saved->findText(name)>=0 || name.size()>50) {message("名称重复或超过 50 个字符");return;}
    auto savedRows=QSettings().value("commands/v1").toList();
    savedRows.append(QVariantMap{{"name",name},{"text",payload->currentText()},{"encoding",encoding->currentIndex()},
                                  {"check",txCheck->currentIndex()},{"end",ending->currentIndex()}});
    QSettings().setValue("commands/v1",savedRows);
    emit commandsChanged();
    saved->setCurrentIndex(saved->findText(name));
    message("指令已收藏");
}
void Session::removeCommand() {
    if (saved->currentIndex()<1) {message("请先选择要删除的收藏指令");return;}
    if (QMessageBox::question(this,"删除收藏","从所有会话的收藏中删除所选指令？",QMessageBox::Yes|QMessageBox::No,QMessageBox::No)!=QMessageBox::Yes) return;
    auto commands=QSettings().value("commands/v1").toList();
    commands.removeAll(saved->currentData());
    QSettings().setValue("commands/v1",commands);
    emit commandsChanged();
}
void Session::renderLog() {
    if (log->textCursor().hasSelection() && QObject::sender()==&uiTimer) return;
    repaintLog=false;
    const auto &rows=records.entries();
    const Encoding how=Encoding(viewAs->currentIndex());
    QString text;
    const QString keyword=search->text().trimmed();
    QByteArray rxTail,txTail;
    int begin=int(rows.size()),byteCount=0;
    while(begin>0 && int(rows.size())-begin<500 && byteCount<192*1024) byteCount+=int(rows[size_t(--begin)].data.size());
    for(int j=begin;j<int(rows.size());++j) {
        const auto &r=rows[size_t(j)];
        if ((direction->currentIndex()==1 && r.tx) || (direction->currentIndex()==2 && !r.tx)) continue;
        QString line=wire::readable(r.data,how,r.tx?&txTail:&rxTail);
        if(!keyword.isEmpty() && !line.contains(keyword,Qt::CaseInsensitive)) continue;
        line.replace("\r","\\r").replace("\n","\\n");
        if(!text.isEmpty()) text+='\n';
        if(timestamp->isChecked()) text+=QDateTime::fromMSecsSinceEpoch(r.ms).toString("HH:mm:ss.zzz   ");
        text+=r.tx?"TX   ":"RX   ";
        text+=line;
    }
    int y=log->verticalScrollBar()->value(),x=log->horizontalScrollBar()->value();
    log->setPlainText(text);
    log->verticalScrollBar()->setValue(automatic->isChecked()?log->verticalScrollBar()->maximum():y);
    log->horizontalScrollBar()->setValue(x);
}
void Session::leaveTerminal() {
    stopRepeating();
    if (monitorWindow) monitorWindow->close();
}
void Session::updateCounters() {
    if (monitorWindow && monitorWindow->isVisible()) monitorWindow->refresh();
    const auto alerts=stats.alarms();
    const auto alarmText=alerts?QString("%1 路越限").arg(alerts):QString("无越限");
    if (alarmCount->text()!=alarmText) {
        alarmCount->setText(alarmText);
        alarmCount->setStyleSheet(alerts?"background:#ffebda;color:#954516;":"");
    }
    for (int j=0;j<3;++j) {
        const auto &s=stats.stats(j);
        const auto &rule=stats.rule(j);
        const auto i=size_t(j);
        const auto name=rule.name.isEmpty()?QString("CH%1").arg(j+1):rule.name;
        auto *title=channelNames[i];
        title->setText(title->fontMetrics().elidedText(name,Qt::ElideRight,qMax(40,title->width())));
        title->setToolTip((name+"  "+rule.unit).toHtmlEscaped());
        latest[i]->setText(s.count?ui::numeric(s.current,2):"—");
        averages[i]->setText(s.count?ui::numeric(s.mean,2):"—");
    }
    const auto t=now();
    if (t-lastRate>=1000) {
        rate=qint64((received-baseRx)*1000/(t-lastRate));
        lastRate=t;baseRx=received;
    }
    rxCount->setText("RX  "+units(received)+"   "+units(rate)+"/s");
    txCount->setText("TX  "+units(sent));
    errors->setText(QString("解析异常  %1").arg(decoder.errors()));
    errors->setToolTip("文本格式错误、无效浮点数或校验不匹配的帧数");
    status->setText(QString("保留 %1 条记录  ·  %2 个采样点%3").arg(records.entries().size()).arg(plot->samples().size())
                    .arg(records.evicted()?QString("\n已滚动移除 %1 条旧记录").arg(records.evicted()):""));
}
void Session::exportLog(bool json) {
    if (records.entries().empty()) { message("当前会话还没有收发记录"); return; }
    auto path=QFileDialog::getSaveFileName(this,"导出收发记录",json?"session.json":"session.txt",json?"SerialMaster (*.json)":"文本 HEX (*.txt)");
    if(path.isEmpty()) return;
    QByteArray content;
    if(json) content=wire::capture(records.entries(),config);
    else for(const auto &r:records.entries()) {
        content+=QDateTime::fromMSecsSinceEpoch(r.ms).toString("yyyy-MM-dd HH:mm:ss.zzz").toUtf8();
        content+=r.tx?"  TX  ":"  RX  ";
        content+=r.data.toHex(' ').toUpper()+"\r\n";
    }
    message(save(path,content)?"已导出全部保留记录":"写入失败，请检查文件权限");
}
void Session::exportSamples() {
    if(plot->samples().empty()) {message("还没有解析出可导出的采样点");return;}
    auto path=QFileDialog::getSaveFileName(this,"导出采样数据","samples.csv","CSV (*.csv)");
    if (!path.isEmpty()) message(save(path,wire::table(plot->samples()))?"已导出保留的采样数据":"写入失败，请检查文件权限");
}
void Session::startReplay(wire::Records rows,const wire::Config &c) {
    if (rows.empty() || !c.error().isEmpty()) return;
    disconnectPort();
    clear();
    playback=std::move(rows);
    {
        QSignalBlocker guard(format);
        format->setCurrentIndex(int(c.format));
        custom->setVisible(c.format==Format::Fixed);

        headerText->setText(QString::fromLatin1(c.header.toHex(' ').toUpper()));
        length->setValue(c.length);offset->setValue(c.offset);channels->setValue(c.channels);
        field->setCurrentIndex(int(c.type));endian->setCurrentIndex(c.little?0:1);
        gain->setValue(c.gain);check->setCurrentIndex(int(c.check));
        viewAs->setCurrentIndex(c.format==Format::Fixed?1:0);
    }
    config=c;decoder.configure(c);
    entered(State::Playback);
    nextEvent=0;
    replayPause->setChecked(false);replayPause->setEnabled(true);
    message("离线回放   ·   不向设备发送数据   ·   超长间隔最多等待 2 秒");
    replayTick();
}
void Session::replayTick() {
    if(mode!=State::Playback || nextEvent>=playback.size() || replayPause->isChecked()) return;
    static const double factors[]={.5,1,2,5,10};
    const auto start=playback[nextEvent].ms;
    double speedup=factors[speed->currentIndex()];
    int burst=0;
    do {
        accept(playback[nextEvent++]);
    } while(nextEvent<playback.size() && (playback[nextEvent].ms-start)/speedup<8 && ++burst<128);
    replayStatus->setText(QString("%1 / %2 条记录").arg(nextEvent).arg(playback.size()));
    if (nextEvent<playback.size()) {
        const double ms=(playback[nextEvent].ms-start)/speedup;
        replayTimer.start(qMax(1,qRound(qMin(ms,2000.))));
    } else {
        replayPause->setEnabled(false);
        message("回放已完成");
        renderLog();
    }
}
