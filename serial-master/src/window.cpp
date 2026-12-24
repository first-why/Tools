#include "window.h"
#include <QClipboard>
#include <QCloseEvent>
#include <QDialog>
#include <QFileDialog>
#include <QFileInfo>
#include <QMessageBox>
#include <QTabBar>

using namespace ui;
Window::Window() {
    setWindowTitle("SerialMaster  ·  串口调试助手");
    resize(1440,920);
    stack=new QStackedLayout(this);
    stack->setContentsMargins(0,0,0,0);
    terminal=new QWidget;
    terminal->setObjectName("terminal");
    auto *outer=col(terminal,0,0);
    auto *top=header(outer,{});
    auto *rtu=navigation(top,false);
    connect(rtu,&QPushButton::clicked,this,[this]{showModbus(true);});
    auto *crc=button("校验计算","code","plain");crc->setObjectName("checksumTool");
    auto *play=button("回放记录","play","plain","在独立的离线标签页中回放 JSON");
    auto *exportBtn=button("导出","save");
    auto *menu=new QMenu(exportBtn);
    menu->addAction("回放文件  ·  JSON",this,[this]{current()->exportLog(true);});
    menu->addAction("十六进制日志  ·  TXT",this,[this]{current()->exportLog(false);});
    menu->addAction("采样数据  ·  CSV",this,[this]{current()->exportSamples();});
    exportBtn->setMenu(menu);
    auto *create=button("新建会话","plus","primary","新建独立串口会话   Ctrl+T");
    create->setObjectName("newSession");
    create->setShortcut(QKeySequence("Ctrl+T"));
    for(auto *btn : {crc,play,exportBtn,create}) top->addWidget(btn);
    finishHeader(top,terminal,Topic::Terminal);
    tabs=new QTabWidget;
    tabs->setMovable(true);tabs->setDocumentMode(true);
    tabs->setTabsClosable(true);
    tabs->setUsesScrollButtons(true);
    tabs->tabBar()->setExpanding(false);
    auto *box=col(nullptr,0,0);
    box->setContentsMargins(12,0,12,10);
    box->addWidget(tabs);
    outer->addLayout(box,1);
    connect(tabs,&QTabWidget::tabCloseRequested,this,&Window::closeTab);
    connect(create,&QPushButton::clicked,this,[this]{addSession();});
    connect(crc,&QPushButton::clicked,this,&Window::checksumDialog);
    connect(play,&QPushButton::clicked,this,[this]{
        auto path=QFileDialog::getOpenFileName(this,"回放收发记录",{},"SerialMaster (*.json)");
        if (!path.isEmpty() && !playFile(path)) QMessageBox::warning(this,"无法回放","文件无效或超过 12 MiB，请使用由 SerialMaster 导出的 JSON 记录。");
    });
    stack->addWidget(terminal);
    reader=new ModbusPage;
    stack->addWidget(reader);
    connect(reader,&ModbusPage::back,this,[this]{showModbus(false);});
    addSession(true);
    tabs->tabBar()->setDrawBase(false);
    tabs->tabBar()->setFocus();
}
void Window::showModbus(bool on) {
    if (on) {
        for(int i=0;i<tabs->count();++i) qobject_cast<Session *>(tabs->widget(i))->leaveTerminal();
        stack->setCurrentWidget(reader);
        reader->enter();
    } else {
        reader->leave();
        stack->setCurrentWidget(terminal);
    }
}
Session *Window::current() const { return qobject_cast<Session *>(tabs->currentWidget()); }
Session *Window::addSession(bool demo) {
    auto *s=new Session(demo);
    s->setContentsMargins(0,10,0,0);
    int n=tabs->addTab(s,s->caption());
    tabs->setCurrentIndex(n);
    connect(s,&Session::changed,this,[this,s]{
        const int index=tabs->indexOf(s);
        if (index>=0) tabs->setTabText(index,s->caption());
    });
    connect(s,&Session::commandsChanged,this,[this]{
        for (int i=0;i<tabs->count();i++) qobject_cast<Session *>(tabs->widget(i))->updateCommands();
    });
    return s;
}
bool Window::playFile(const QString &path) {
    QFile input(path);
    wire::Records rows;
    wire::Config cfg;
    if (!input.open(QIODevice::ReadOnly) || input.size()>12*1024*1024 ||
        !wire::loadCapture(input.readAll(),&rows,&cfg)) return false;
    auto *s=addSession();
    s->startReplay(std::move(rows),cfg);
    tabs->setTabToolTip(tabs->currentIndex(),QFileInfo(path).fileName());
    return true;
}
void Window::closeTab(int index) {
    auto *s=qobject_cast<Session *>(tabs->widget(index));
    if (!s) return;
    if (s->state()==Session::State::Connected &&
        QMessageBox::question(this,"关闭会话","停止发送并断开当前端口？",QMessageBox::Yes|QMessageBox::No,QMessageBox::No)!=QMessageBox::Yes) return;
    s->disconnectPort();
    tabs->removeTab(index);
    s->deleteLater();
    if (tabs->count()==0) addSession();
}
void Window::closeEvent(QCloseEvent *e) {
    bool connected=reader->connected();
    for(int i=0;i<tabs->count();++i)
        if(qobject_cast<Session *>(tabs->widget(i))->state()==Session::State::Connected) connected=true;
    if (connected && QMessageBox::question(this,"退出","关闭所有串口并退出？未导出的会话记录会丢失。",
        QMessageBox::Yes|QMessageBox::No,QMessageBox::No)!=QMessageBox::Yes) {e->ignore();return;}
    for(int i=0;i<tabs->count();++i) qobject_cast<Session *>(tabs->widget(i))->disconnectPort();
    reader->leave();
    e->accept();
}
void Window::checksumDialog() {
    QDialog dlg(this);
    dlg.setWindowTitle("校验计算");
    dlg.setMinimumWidth(415);
    auto *box=col(&dlg,20,14);
    dlg.setWindowFlag(Qt::WindowContextHelpButtonHint,false);
    auto *head=row();
    head->addWidget(label("待校验的字节  ·  HEX","title"));head->addStretch();
    head->addWidget(guideButton(&dlg,Topic::Checksum));box->addLayout(head);
    auto *value=new QLineEdit("01 03 00 00 00 0A");
    box->addWidget(value);
    auto *out=label({},"mono");
    out->setTextInteractionFlags(Qt::TextSelectableByMouse);
    box->addWidget(out);
    auto *copy=button("复制带 CRC 的完整帧","copy","primary");
    box->addWidget(copy);
    auto calculate=[=]{
        QByteArray raw;
        bool ok=wire::parseHex(value->text(),&raw);
        copy->setEnabled(ok);
        if(!ok) {out->setText("请输入完整的 HEX 字节");return;}
        auto sum=[&](wire::Check c){return QString::fromLatin1(wire::checksum(raw,c).toHex(' ').toUpper());};
        out->setText(QString("CRC-16/MODBUS (LE)    %1\nSUM8                  %2\nXOR8                  %3")
            .arg(sum(wire::Check::Crc16),sum(wire::Check::Sum8),sum(wire::Check::Xor8)));
        copy->setProperty("hex",QString::fromLatin1((raw+wire::checksum(raw,wire::Check::Crc16)).toHex(' ').toUpper()));
    };
    connect(value,&QLineEdit::textChanged,&dlg,calculate);
    connect(copy,&QPushButton::clicked,&dlg,[copy]{qApp->clipboard()->setText(copy->property("hex").toString());});
    calculate();dlg.exec();
}
