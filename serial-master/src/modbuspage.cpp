#include "modbuspage.h"
#include "widgets.h"
#include "plot.h"
#include <QPlainTextEdit>
#include <QSpinBox>
#include <QDoubleSpinBox>
#include <QFileDialog>
#include <QMessageBox>
#include <QSerialPortInfo>
#include <QSignalBlocker>
#include <QDateTime>

using namespace ui;
namespace {
QString address(int n) {return QString("%1").arg(n,4,10,QChar('0'));}
QString bits(QString s) {
    for(int i=int(s.size())-4;i>0;i-=4) s.insert(i,' ');
    return s;
}
}

void ModbusPage::wireControls() {
    auto comboChanged=qOverload<int>(&QComboBox::currentIndexChanged);
    connect(scanButton,&QPushButton::clicked,this,&ModbusPage::scan);
    connect(source,comboChanged,this,&ModbusPage::changeSource);
    connect(openPort,&QPushButton::clicked,this,&ModbusPage::togglePort);
    connect(function,comboChanged,this,&ModbusPage::changeQuery);
    for (auto *spin:{unit,start,count})
        connect(spin,qOverload<int>(&QSpinBox::valueChanged),this,&ModbusPage::changeQuery);
    for (auto *combo:{type,order}) connect(combo,comboChanged,this,&ModbusPage::changeFormat);
    for (auto *value:{gain,bias})
        connect(value,qOverload<double>(&QDoubleSpinBox::valueChanged),this,&ModbusPage::changeFormat);
    connect(digits,qOverload<int>(&QSpinBox::valueChanged),this,&ModbusPage::changeFormat);
    connect(read,&QPushButton::clicked,this,&ModbusPage::readOnce);
    connect(poll,&QPushButton::clicked,this,[this]{if(running)stopLoop();else startLoop();});
    connect(reset,&QPushButton::clicked,this,&ModbusPage::resetCounters);
    connect(grid,&QTableWidget::currentCellChanged,this,[this](int r,int,int old,int){
        if (r!=old) showTrend(true);
    });
    for (auto *timer:{&deadline,&again,&delivery}) {
        timer->setSingleShot(true);
        timer->setTimerType(Qt::PreciseTimer);
    }
    connect(&deadline,&QTimer::timeout,this,&ModbusPage::expired);
    connect(&again,&QTimer::timeout,this,&ModbusPage::readOnce);
    connect(&delivery,&QTimer::timeout,this,[this]{
        if (!waiting || !simulated()) return;
        auto bytes=rtu::simulate(query(),tick++,fault->currentIndex()==1?2:0);
        if (bytes.isEmpty()) return;
        if (fault->currentIndex()==2) bytes[bytes.size()-1]=char(bytes.back()^1);
        receive(bytes.left(2));receive(bytes.mid(2));
    });
    port.setReadBufferSize(8192);
    connect(&port,&QSerialPort::bytesWritten,this,[this](qint64 n){if(n>0)silence.start();});
    connect(&port,&QSerialPort::readyRead,this,[this]{
        const auto bytes=port.readAll();
        if(!bytes.isEmpty()) silence.start();
        if (waiting && !simulated()) receive(bytes);
    });
    connect(&port,&QSerialPort::errorOccurred,this,[this](QSerialPort::SerialPortError e){
        if (!port.isOpen() || e==QSerialPort::NoError) return;
        const auto error=port.errorString();
        closePort();
        status("串口异常  ·  "+error,true);
    });
}
ModbusPage::~ModbusPage() {
    port.blockSignals(true);
    if (port.isOpen()) port.close();
}
void ModbusPage::enter() {
    if (firstVisit) {
        firstVisit=false;
        if (simulated()) fillExample();
    }
}
void ModbusPage::leave() {
    if (logWindow) logWindow->close();
    closePort();
}
void ModbusPage::scan() {
    const auto old=source->currentData().toString();
    const QSignalBlocker guard(source);
    source->clear();
    source->addItem("内置模拟设备",QString());
    for (const auto &p:QSerialPortInfo::availablePorts()) source->addItem(p.portName(),p.portName());
    const int index=source->findData(old);
    source->setCurrentIndex(qMax(0,index));
    if (source->currentData().toString()!=old) changeSource();
}
bool ModbusPage::simulated() const {return source->currentIndex()==0;}
rtu::Query ModbusPage::query() const {
    return {unit->value(),function->currentIndex()+1,start->value(),count->value()};
}
rtu::Format ModbusPage::format() const {
    return {rtu::Type(type->currentIndex()),rtu::Order(order->currentIndex()),gain->value(),bias->value(),digits->value()};
}
QString ModbusPage::problem() const {
    const auto q=query();
    if (!q.error().isEmpty()) return q.error();
    if (!q.bits() && q.count%format().width()) return "32 位数值需要偶数个寄存器";
    if (!q.bits() && gain->value()==0) return "比例系数不能为零";
    return {};
}
void ModbusPage::changeSource() {
    closePort();clearHistory();
    demoForm->setVisible(simulated());portForm->setVisible(!simulated());
    changeQuery();
    if (!firstVisit && simulated()) fillExample();
}
void ModbusPage::changeQuery() {
    const QSignalBlocker guard(count);
    count->setMaximum(query().bits()?2000:125);
    clearData();
    tx->setPlainText(rtu::hex(query().frame()));
    resetCounters();
    changeFormat();
}
void ModbusPage::changeFormat() {
    const auto error=problem();
    bank.setFormat(format());
    showTable(true);
    if (!error.isEmpty()) status(error,true);
    else if (simulated()) status("内置模拟设备  ·  未连接物理串口");
    else if (connected()) status(port.portName()+" 已连接");
    else status("串口未连接");
    updateButtons();
}

void ModbusPage::togglePort() {
    if (connected()) {closePort();return;}
    if (simulated() || source->currentData().toString().isEmpty()) return;
    bool ok=false;
    const auto rate=baud->currentText().trimmed().toInt(&ok);
    if (!ok || rate<1 || rate>12000000) {status("无效的波特率",true);return;}
    constexpr QSerialPort::Parity checks[]={QSerialPort::NoParity,QSerialPort::EvenParity,QSerialPort::OddParity};
    port.setPortName(source->currentData().toString());
    if (!port.setBaudRate(rate) || !port.setDataBits(QSerialPort::Data8) ||
        !port.setParity(checks[parity->currentIndex()]) ||
        !port.setStopBits(stopBits->currentIndex()?QSerialPort::TwoStop:QSerialPort::OneStop) ||
        !port.setFlowControl(QSerialPort::NoFlowControl) || !port.open(QIODevice::ReadWrite)) {
        const auto error=port.errorString();
        closePort();
        status("打开失败  ·  "+error,true);return;
    }
    silence.start();
    clearHistory();
    changeQuery();
}
void ModbusPage::clearHistory() {
    traffic.clear();
    if (logWindow) logWindow->reload();
}
void ModbusPage::closePort() {
    const bool opened=connected();
    stopLoop();
    if (opened) {
        const QSignalBlocker guard(port);
        port.close();
        status("串口已关闭");
    }
    updateButtons();
}
void ModbusPage::updateButtons() {
    const bool busy=running || waiting;
    const bool real=connected();
    const bool ready=(real || simulated()) && problem().isEmpty();
    read->setEnabled(ready && !busy);
    poll->setEnabled(running || (ready && !waiting));
    poll->setText(running?"停止轮询":"开始轮询");
    poll->setProperty("symbol",running?"stop":"play");
    poll->setIcon(glyph(running?"stop":"play",light()?QColor("#ffffff"):QColor("#0e1724")));
    state->setText(simulated()?"模拟中":real?"已连接":"未连接");
    openPort->setText(real?"关闭串口":"打开串口");
    openPort->setIcon(glyph(real?"stop":"play"));
    for (auto *v:{baud,parity,stopBits,source}) v->setEnabled(!real && !busy);
    scanButton->setEnabled(!real && !busy);
    for (auto *v:{function,fault,type}) v->setEnabled(!busy);
    for (auto *v:{unit,start,count,period,timeout}) v->setEnabled(!busy);
    gain->setEnabled(!busy);
    interpretation->setEnabled(!query().bits());
    order->setEnabled(format().width()==2);
    reset->setEnabled(!busy);
    exportButton->setEnabled(!bank.rows().isEmpty() && problem().isEmpty());
    statusBar->setText(QString("Modbus RTU   ·   从站 %1   ·   功能码 0%2   ·   %3")
        .arg(query().unit).arg(query().function).arg(running?"轮询中":waiting?"读取中":"只读"));
}
void ModbusPage::clearData() {
    bank.reset(query());
    bank.setFormat(format());
    rx->clear();replyStatus->setText("等待读取");
    plot->reset();
}
void ModbusPage::resetCounters() {
    successes=errors=timeouts=0;
    latency->setText("—");
    updateCounters();
}
void ModbusPage::updateCounters() {
    const int n=successes+errors+timeouts;
    total->setText(QString::number(n));good->setText(QString::number(successes));
    missed->setText(QString::number(timeouts));bad->setText(QString::number(errors));
    quality->setText(n?QString::number(100.*successes/n,'f',1)+" %":"—");
}
void ModbusPage::status(const QString &text,bool error) {
    message->setText(text);message->setToolTip(text.toHtmlEscaped());
    message->setStyleSheet(error?(light()?"color:#ac4d20":"color:#f8a375"):"");
}

void ModbusPage::fillExample() {
    if (!simulated() || !problem().isEmpty() || fault->currentIndex()!=0) return;
    // Seed a trace with timestamped, synthetic frames. These points do not
    // contribute to live counters and never go through QSerialPort.
    const auto base=QDateTime::currentMSecsSinceEpoch();
    const int n=qMin(120,16000/query().count);
    for (int i=0;i<n;++i) {
        const auto frame=rtu::simulate(query(),tick++);
        rtu::Reader demo;
        demo.begin(query());
        demo.feed(frame.left(2));
        const auto reply=demo.feed(frame.mid(2));
        if (reply) bank.push(*reply,base-qint64(n-i-1)*period->value());
        if (i==n-1) rx->setPlainText(rtu::hex(frame));
    }
    replyStatus->setText("示例应答  ·  CRC 正确");
    showTable(true);updateButtons();
    status(QString("内置模拟设备  ·  %1 帧示例数据  ·  未连接物理串口").arg(n));
}
void ModbusPage::startLoop() {
    if (running || waiting || !problem().isEmpty()) return;
    if (!simulated()) {
        if (!connected()) return;
        if (QMessageBox::question(this,"开始轮询",
            QString("将从 %1 的从站 %2 重复读取地址 %3 至 %4，每次结束后间隔 %5 ms。确认开始？")
                .arg(port.portName()).arg(query().unit).arg(query().start)
                .arg(query().start+query().count-1).arg(period->value()),
            QMessageBox::Yes|QMessageBox::No,QMessageBox::No)!=QMessageBox::Yes || !connected()) return;
    }
    running=true;
    readOnce();
}
void ModbusPage::stopLoop() {
    const bool busy=running || waiting;
    again.stop();deadline.stop();delivery.stop();
    if (waiting) replyStatus->setText("已取消本次读取");
    running=waiting=false;
    if (busy) status("读取已停止");
    updateButtons();
}
void ModbusPage::readOnce() {
    if (waiting || (!simulated() && !connected()) || !problem().isEmpty()) {stopLoop();return;}
    const auto q=query();
    if (!simulated()) {
        const int gap=rtu::quietMs(port.baudRate(),port.parity()!=QSerialPort::NoParity,stopBits->currentIndex()+1);
        const auto left=gap-silence.elapsed();
        if (left>0 || port.bytesToWrite()>0) {
            status(running?"串口忙  ·  等待帧间隔":"串口忙  ·  本次未发送",!running);
            if (running) {updateButtons();again.start(qMax(10,int(left)));}
            return;
        }
    }
    if (!simulated() && (!port.clear(QSerialPort::Input) || !connected())) {
        closePort();status("无法清空串口接收缓冲区",true);return;
    }
    reader.begin(q);received.clear();waiting=true;
    updateButtons();
    status(simulated()?"模拟设备  ·  等待应答":"等待设备应答");
    replyStatus->setText("等待应答");
    const auto frame=q.frame();
    tx->setPlainText(rtu::hex(frame));rx->clear();
    elapsed.start();deadline.start(timeout->value());
    if (simulated()) {
        if (fault->currentIndex()!=3) delivery.start(24);
    } else if (port.write(frame)!=frame.size() && waiting) {
        closePort();status("发送请求失败，已关闭串口",true);
    }
}
void ModbusPage::receive(const QByteArray &part) {
    if (!waiting || part.isEmpty()) return;
    if (received.size()<256) received.append(part.left(256-received.size()));
    const auto response=reader.feed(part);
    if (!response) return;
    completedMs=elapsed.elapsed();
    received=response->frame;
    rx->setPlainText(rtu::hex(response->frame));
    latency->setText(QString::number(completedMs)+" ms");
    if (response->exception) {
        ++errors;complete(false,response->error());return;
    }
    if (!bank.push(*response,QDateTime::currentMSecsSinceEpoch())) {
        ++errors;complete(false,"应答内容无效");return;
    }
    ++successes;
    showTable(false);
    complete(true,QString("CRC 正确  ·  %1 字节").arg(response->frame.size()));
}
void ModbusPage::expired() {
    if (!waiting) return;
    completedMs=elapsed.elapsed();
    rx->setPlainText(rtu::hex(received));
    latency->setText("—");
    if (reader.crcFailure()) {++errors;complete(false,"CRC 校验失败");}
    else if (reader.unexpected()) {++errors;complete(false,"应答与请求不匹配");}
    else {
        ++timeouts;
        complete(false,received.isEmpty()?"应答超时":"应答不完整  ·  超时");
    }
}
void ModbusPage::complete(bool ok,const QString &text) {
    deadline.stop();delivery.stop();waiting=false;
    const bool droppedError=traffic.size()==rtu::Traffic::Limit && !traffic.newest(rtu::Traffic::Limit-1).ok;
    traffic.append({QDateTime::currentMSecsSinceEpoch(),completedMs,query(),received,ok,text});
    if (logWindow && logWindow->isVisible()) logWindow->append(droppedError);
    replyStatus->setText(text);
    const auto prefix=simulated()?QString("内置模拟设备"):port.portName();
    status(prefix+"  ·  "+text+(!ok && bank.size()?"  ·  表格保留上次成功读数":""),!ok);
    updateCounters();updateButtons();
    if (running) again.start(period->value());
}

void ModbusPage::showTable(bool resetGraph) {
    const QSignalBlocker guard(grid);
    const auto &rows=bank.rows();
    const auto &prior=bank.previous();
    const int n=problem().isEmpty()?int(rows.size()):0;
    const auto q=query();
    const int step=q.bits()?1:format().width();
    const int decimals=q.bits()?0:digits->value();
    const int oldRow=grid->currentRow();
    const auto title=QStringList{"线圈","离散输入","保持寄存器","输入寄存器"}.at(q.function-1);
    tableTitle->setText(title+QString("   ·   %1 项").arg(n));
    latest->setText(n?"上次成功  "+QDateTime::fromMSecsSinceEpoch(bank.when()).toString("HH:mm:ss.zzz"):"暂无数据");
    grid->setUpdatesEnabled(false);
    grid->setRowCount(n);
    grid->setColumnWidth(2,q.bits()?96:step==2?310:164);
    for (int i=0;i<n;++i) {
        const auto &row=rows[i];
        cell(grid,i,0,address(row.address));
        cell(grid,i,1,"0x"+row.hex);
        cell(grid,i,2,bits(row.binary));
        grid->item(i,2)->setFont(mono(12));
        cell(grid,i,3,row.value?numeric(*row.value,decimals):"非有限值",accent());
        QString change="—";
        if (i<prior.size() && prior[i].value && row.value) {
            const double d=*row.value-*prior[i].value;
            change=(d>0?"+":"")+numeric(d,decimals);
        }
        cell(grid,i,4,change);
    }
    if (n && (oldRow<0 || oldRow>=n)) grid->setCurrentCell(0,0);
    grid->setUpdatesEnabled(true);
    showTrend(resetGraph || oldRow<0);
}

void ModbusPage::showTrend(bool resetGraph) {
    const int i=grid->currentRow();
    if (resetGraph) plot->reset();
    if (i<0 || i>=bank.rows().size()) {
        selected->setText("—");stats->clear();return;
    }
    const auto &row=bank.rows()[i];
    selected->setText("地址 "+address(row.address));
    plot->setLegend("数值");
    if (resetGraph) plot->feed(bank.trend(i));
    else if (row.value) plot->feed({{bank.when(),{*row.value}}});
    const auto &samples=plot->samples();
    if (samples.empty()) {stats->setText("暂无有效数值");return;}
    double lo=samples.front().y.first(),hi=lo;
    for (const auto &point:samples) {
        lo=qMin(lo,point.y.first());hi=qMax(hi,point.y.first());
    }
    const int decimals=query().bits()?0:digits->value();
    stats->setText(QString("最小 %1     最大 %2     %3 点").arg(numeric(lo,decimals),numeric(hi,decimals)).arg(samples.size()));
    stats->setToolTip(stats->text());
}
void ModbusPage::exportCsv(bool trace) {
    const auto row=grid->currentRow();
    if (bank.rows().isEmpty() || (trace && row<0)) return;
    const auto content=trace?bank.exportTrend(row):bank.exportTable();
    const auto path=QFileDialog::getSaveFileName(this,"导出读数",trace?"trend.csv":"registers.csv","CSV (*.csv)");
    if (!path.isEmpty()) {
        const bool ok=writeFile(path,content);
        status(ok?"文件已导出":"写入失败，请检查文件权限",!ok);
    }
}
