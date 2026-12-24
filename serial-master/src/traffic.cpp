#include "traffic.h"
#include "widgets.h"
#include <QDateTime>
#include <QFileDialog>
#include <QCheckBox>
#include <QClipboard>
#include <QSignalBlocker>
#include <QPlainTextEdit>

using namespace ui;
void rtu::Traffic::append(const Transaction &entry) {
    entries.push_back(entry);
    if (entries.size()>Limit) entries.pop_front();
}
QByteArray rtu::Traffic::csv(bool errorsOnly) const {
    QByteArray text="\xef\xbb\xbf" "timestamp_ms,duration_ms,unit,function,start,count,success,status,tx_hex,rx_hex\r\n";
    for (const auto &entry:entries) {
        if (errorsOnly && entry.ok) continue;
        const auto &q=entry.request;
        text+=QByteArray::number(entry.time)+','+QByteArray::number(entry.ms)+','+QByteArray::number(q.unit)+','
            +QByteArray::number(q.function)+','+QByteArray::number(q.start)+','+QByteArray::number(q.count)+','
            +(entry.ok?"1":"0")+",\""+entry.status.toUtf8().replace("\"","\"\"")+"\","
            +hex(q.frame()).toLatin1()+','+hex(entry.received).toLatin1()+"\r\n";
    }
    return text;
}

TrafficWindow::TrafficWindow(QWidget *parent,rtu::Traffic &log):QDialog(parent),records(log) {
    setObjectName("trafficWindow");setWindowTitle("SerialMaster  ·  通信记录");
    setWindowFlag(Qt::WindowContextHelpButtonHint,false);
    resize(965,625);
    auto *root=col(this,15,12);
    auto *header=row();
    header->addWidget(label("通信记录","title"));
    count=label({},"badge");header->addWidget(count);
    header->addStretch();
    failures=new QCheckBox("仅看失败");failures->setObjectName("failuresOnly");
    follow=new QCheckBox("跟随最新");follow->setChecked(true);
    header->addWidget(failures);header->addWidget(follow);header->addSpacing(12);
    auto *save=button("导出 CSV","save","compact");
    header->addWidget(save);header->addWidget(divider(true));header->addWidget(guideButton(this,Topic::Traffic));
    root->addLayout(header);
    auto *card=panel();
    auto *body=col(card,10,8);
    table=ui::table({"时间","站号","功能码","起始地址","数量","耗时 ms","结果"});
    table->setObjectName("transactions");
    auto *head=table->horizontalHeader();
    head->setSectionResizeMode(0,QHeaderView::Fixed);table->setColumnWidth(0,142);
    head->setSectionResizeMode(6,QHeaderView::Fixed);table->setColumnWidth(6,210);
    body->addWidget(table);
    root->addWidget(card,1);
    auto *pair=row(nullptr,0,12);
    auto packet=[this,pair](const QString &title) {
        auto *box=panel();auto *layout=col(box,13,9);
        auto *bar=row();
        bar->addWidget(label(title,"strong"));bar->addStretch();
        auto *copy=button({},"copy","plain","复制原始报文");
        bar->addWidget(copy);
        layout->addLayout(bar);
        auto *value=new QPlainTextEdit;
        value->setReadOnly(true);value->setFont(mono(14));
        value->setFixedHeight(100);
        layout->addWidget(value);
        pair->addWidget(box,1);
        connect(copy,&QPushButton::clicked,this,[value]{
            if(!value->toPlainText().isEmpty()) qApp->clipboard()->setText(value->toPlainText());
        });
        return value;
    };
    tx=packet("TX  ·  请求帧");rx=packet("RX  ·  应答帧");
    tx->setObjectName("trafficTx");rx->setObjectName("trafficRx");
    rx->setPlaceholderText("未收到应答");
    root->addLayout(pair);
    info=label({},"tiny");root->addWidget(info);
    connect(table,&QTableWidget::currentCellChanged,this,[this]{details();});
    connect(table,&QTableWidget::cellClicked,this,[this](int i,int){if(i>0)follow->setChecked(false);});
    connect(failures,&QCheckBox::toggled,this,&TrafficWindow::reload);
    connect(follow,&QCheckBox::toggled,this,[this](bool checked){
        if (checked && table->rowCount()) {table->setCurrentCell(0,0);table->scrollToTop();}
    });
    connect(save,&QPushButton::clicked,this,&TrafficWindow::exportRows);
    for(auto *b:findChildren<QPushButton *>()) b->setAutoDefault(false);
    compact(this);
}
void TrafficWindow::insert(int row,const rtu::Transaction &entry) {
    table->insertRow(row);
    const auto &q=entry.request;
    const auto time=QDateTime::fromMSecsSinceEpoch(entry.time);
    cell(table,row,0,time.toString("HH:mm:ss.zzz"));
    table->item(row,0)->setToolTip(time.toString("yyyy-MM-dd HH:mm:ss.zzz"));
    cell(table,row,1,QString::number(q.unit));
    cell(table,row,2,"0"+QString::number(q.function));
    cell(table,row,3,QString::number(q.start));cell(table,row,4,QString::number(q.count));
    cell(table,row,5,QString::number(entry.ms));
    cell(table,row,6,entry.status,entry.ok?accent():QColor(light()?"#ac4d20":"#ffa174"));
    table->item(row,0)->setData(Qt::UserRole,rtu::hex(q.frame()));
    table->item(row,0)->setData(Qt::UserRole+1,rtu::hex(entry.received));
}
void TrafficWindow::reload() {
    const QSignalBlocker guard(table);
    table->setUpdatesEnabled(false);table->setRowCount(0);
    for(int i=0;i<records.size();++i) {
        const auto &txEntry=records.newest(i);
        if (!failures->isChecked() || !txEntry.ok) insert(table->rowCount(),txEntry);
    }
    if(table->rowCount()) table->setCurrentCell(0,0);
    table->setUpdatesEnabled(true);
    stats();details();
}
void TrafficWindow::append(bool droppedError) {
    const QSignalBlocker guard(table);
    const bool filter=failures->isChecked();
    if ((filter && droppedError) || (!filter && table->rowCount()>=rtu::Traffic::Limit))
        table->removeRow(table->rowCount()-1);
    const auto &entry=records.newest(0);
    if (!filter || !entry.ok) insert(0,entry);
    if (table->rowCount() && (follow->isChecked() || table->currentRow()<0)) {
        table->setCurrentCell(0,0);table->scrollToTop();
    }
    stats();details();
}
void TrafficWindow::stats() {
    count->setText(QString("%1 / %2 条").arg(table->rowCount()).arg(records.size()));
}
void TrafficWindow::details() {
    const auto *item=table->item(table->currentRow(),0);
    const auto request=item?item->data(Qt::UserRole).toString():QString();
    const auto response=item?item->data(Qt::UserRole+1).toString():QString();
    if (request!=tx->toPlainText()) tx->setPlainText(request);
    if (response!=rx->toPlainText()) rx->setPlainText(response);
    info->setText(!item?"暂无符合条件的记录":item->toolTip()+"     ·     "+table->item(item->row(),6)->text());
}
void TrafficWindow::exportRows() {
    const auto bytes=records.csv(failures->isChecked());
    const auto path=QFileDialog::getSaveFileName(this,"导出通信记录","traffic.csv","CSV (*.csv)");
    if (!path.isEmpty()) info->setText(writeFile(path,bytes)?"已导出通信记录":"写入失败，请检查文件权限");
}
