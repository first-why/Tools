#include "window.h"
#include "monitorwindow.h"
#include "widgets.h"
#include <QListWidget>
#include <QMessageBox>
#include <QTextBrowser>
#include <limits>
#include <QTemporaryDir>
#include <QtTest>
#include <cmath>

using namespace wire;
class Tests : public QObject {
    Q_OBJECT
private slots:
    void initTestCase() {
        QSettings::setDefaultFormat(QSettings::IniFormat);
        QSettings::setPath(QSettings::IniFormat,QSettings::UserScope,dir.path());
        ui::init("SerialMasterTests");
        ui::theme(true);
    }
    void encodings() {
        QByteArray raw;
        QVERIFY(parseHex(" 0x01 0x03, aa55 : ff",&raw));
        QCOMPARE(raw.toHex(),QByteArray("0103aa55ff"));
        for (QString bad : {"","A","0xG5","0x","01 33 ZZ","12 F FF"}) QVERIFY(!parseHex(bad,&raw));
        QString err;
        auto bytes=encode("中文",Encoding::Utf8,Check::None,"\r\n",&err);
        QCOMPARE(bytes,QString("中文\r\n").toUtf8());
        QVERIFY(encode("中文",Encoding::Ascii,Check::None,{},&err).isEmpty());
        QVERIFY(!err.isEmpty());
        QVERIFY(encode(QString(65537,'A'),Encoding::Ascii,Check::None,{},&err).isEmpty());
        QByteArray carry;
        QString decoded;
        for(char c:bytes) decoded+=readable(QByteArray(1,c),Encoding::Utf8,&carry);
        QCOMPARE(decoded,QString("中文\r\n"));
        QVERIFY(carry.isEmpty());
    }
    void checksums() {
        QCOMPARE(crc16("123456789"),quint16(0x4b37));
        QString err;
        auto frame=encode("01 03 00 00 00 0A",Encoding::Hex,Check::Crc16,{},&err);
        QCOMPARE(frame.toHex(),QByteArray("01030000000ac5cd"));
        QCOMPARE(checksum(QByteArray::fromHex("01ff"),Check::Sum8).toHex(),QByteArray("00"));
        QCOMPARE(checksum(QByteArray::fromHex("0f0a"),Check::Xor8).toHex(),QByteArray("05"));
    }
    void textSplit() {
        Decoder d;
        QVERIFY(d.feed("2.5,3.",90).isEmpty());
        auto list=d.feed("1\r\n-1; 2;0\n5\t6\n",100);
        QCOMPARE(list.size(),3);
        QCOMPARE(list[0].y,QVector<double>({2.5,3.1}));
        QCOMPARE(list[1].y[0],-1.);
        QCOMPARE(list[2].ms,100LL);
        QVERIFY(d.feed("bad\nNaN\n1,,2\n",120).isEmpty());
        QCOMPARE(d.errors(),3LL);
        d.feed(QByteArray(5000,'9'),122);
        QVERIFY(d.pending()==0);
        QCOMPARE(d.feed("2,3\n4,5\n",124).size(),1);
        QCOMPARE(d.errors(),4LL);
    }
    void fragments() {
        Config c;c.format=Format::Fixed;
        QByteArray a=simulate(1,c.format), b=simulate(2,c.format);
        QCOMPARE(a.size(),10);
        for(int i=0;i<10;++i) {
            Decoder d;d.configure(c);
            QVERIFY(d.feed("noise"+a.left(i),99).isEmpty());
            auto list=d.feed(a.mid(i)+b,100);
            QCOMPARE(list.size(),2);
            QCOMPARE(list.first().y.size(),3);
            QCOMPARE(d.pending(),0);
            QCOMPARE(d.errors(),0LL);
        }
        Decoder d;d.configure(c);
        auto bad=a;bad[4]=char(bad[4]^1);
        auto output=d.feed(bad+b,101);
        QCOMPARE(output.size(),1);
        QCOMPARE(d.errors(),1LL);
        QVERIFY(d.feed(QByteArray(50000,'!'),102).isEmpty());
        QVERIFY(d.pending()<c.length);
        QCOMPARE(d.feed(a,103).size(),1);
    }
    void customTypes() {
        Decoder d;
        Config c;c.format=Format::Fixed;c.header.clear();c.offset=0;c.check=Check::None;c.gain=1;
        c.channels=2;c.length=4;c.little=false;
        d.configure(c);
        QCOMPARE(d.feed(QByteArray::fromHex("fffe0102"),1)[0].y,QVector<double>({-2.,258.}));
        c.type=Type::U16;d.configure(c);
        QCOMPARE(d.feed(QByteArray::fromHex("fffe0102"),2)[0].y.first(),65534.);
        c.type=Type::Real32;c.channels=1;d.configure(c);
        QCOMPARE(d.feed(QByteArray::fromHex("3f800000"),3)[0].y.first(),1.);
        QVERIFY(d.feed(QByteArray::fromHex("7fc00000"),4).isEmpty());
        c.type=Type::I32;d.configure(c);
        QCOMPARE(d.feed(QByteArray::fromHex("fffffffd"),5)[0].y.first(),-3.);
        c.type=Type::U32;d.configure(c);
        QCOMPARE(d.feed(QByteArray::fromHex("ffffffff"),6)[0].y.first(),4294967295.);
        c.type=Type::U8;c.channels=4;c.gain=.5;d.configure(c);
        QCOMPARE(d.feed(QByteArray::fromHex("02fe0001"),7)[0].y,QVector<double>({1,127,0,.5}));
        c.channels=8;
        QVERIFY(!c.error().isEmpty());
        d.configure(c);QVERIFY(d.feed(QByteArray(200,1),8).isEmpty());
    }
    void roundTrip() {
        Records input={{12345,true,QByteArray::fromHex("0001ff")},{12678,false,"OK\r\n"}};
        Config cfg;cfg.format=Format::Fixed;cfg.little=false;
        auto data=capture(input,cfg);
        Records restored;
        Config dest;
        QVERIFY(loadCapture(data,&restored,&dest));
        QCOMPARE(restored.size(),input.size());QCOMPARE(restored[0].data,input[0].data);
        QCOMPARE(restored[1].tx,false);
        QCOMPARE(dest.little,false);QCOMPARE(dest.header,cfg.header);
        QVERIFY(!loadCapture("{}", &restored,&dest));
        auto broken=data;broken.replace("0001ff","zzzz");
        QVERIFY(!loadCapture(broken,&restored,&dest));
        input[1].ms=1;
        QVERIFY(!loadCapture(capture(input,cfg),&restored,&dest));
        QCOMPARE(restored[1].ms,12678LL);
        QCOMPARE(table({{123,{4.,5.}},{124,{7.}}}),QByteArray("unix_ms,CH1,CH2\r\n123,4,5\r\n124,7,\r\n"));
    }
    void bounded() {
        History history;
        for (int i=0;i<5050;i++) history.append({i,false,"ok"});
        QCOMPARE(history.entries().size(),size_t(5000));
        QCOMPARE(history.evicted(),quint64(50));
        for(int i=0;i<100;i++) history.append({6000+i,false,QByteArray(65536,'X')});
        QCOMPARE(history.entries().size(),size_t(64));
        auto blob=capture(history.entries(),{});
        Records restored;Config cfg;
        QVERIFY(loadCapture(blob,&restored,&cfg));
        QCOMPARE(restored.size(),size_t(64));
    }
    void simulator() {
        Session s(true);
        QCOMPARE(s.state(),Session::State::Simulation);
        QVERIFY(s.samples().size()>=180);
        auto *cmd=s.findChild<QComboBox *>("payload");
        cmd->setEditText("1,2,3");
        s.findChild<QPushButton *>("send")->click();
        auto &events=s.history().entries();
        QVERIFY(events[events.size()-2].tx);
        QCOMPARE(events.back().data,QByteArray("1,2,3\r\n"));
        QCOMPARE(s.samples().back().y.first(),1.);
        s.findChild<QComboBox *>("decoderMode")->setCurrentIndex(1);
        QVERIFY(!s.samples().empty());
        QCOMPARE(s.samples().back().y.size(),3);
        auto *cycle=s.findChild<QCheckBox *>("cycle");
        s.findChild<QSpinBox *>("period")->setValue(30);
        auto start=events.size();cycle->click();
        QTRY_VERIFY(events.size()>=start+2);
        s.disconnectPort();
        QVERIFY(!cycle->isChecked());
        auto count=events.size();QTest::qWait(100);
        QCOMPARE(events.size(),count);
        QVERIFY(!s.findChild<QPushButton *>("send")->isEnabled());
    }
    void replayAndTabs() {
        Window w;
        auto *first=w.current();
        auto *second=w.addSession();
        QVERIFY(first!=second);QCOMPARE(second->state(),Session::State::Idle);
        Records example={{11,false,"1,2,3\n"},{21,true,"NO TX"},{26,false,"3,2,1\n"}};
        auto file=dir.filePath("记录.json");
        QFile f(file);QVERIFY(f.open(QIODevice::WriteOnly));f.write(capture(example,{}));f.close();
        QVERIFY(w.playFile(file));
        auto *replay=w.current();
        QCOMPARE(replay->state(),Session::State::Playback);
        QVERIFY(!replay->findChild<QPushButton *>("send")->isEnabled());
        QTRY_COMPARE(replay->history().entries().size(),size_t(3));
        QCOMPARE(replay->samples().size(),size_t(2));
        QCOMPARE(second->history().entries().size(),size_t(0));
        QCOMPARE(first->state(),Session::State::Simulation);
    }
    void modbusRequests() {
        QCOMPARE(rtu::quietMs(9600,true,1),5);
        QCOMPARE(rtu::quietMs(19200,false,2),3);
        QCOMPARE(rtu::quietMs(115200,true,1),2);
        rtu::Query q{1,3,0,10};
        QCOMPARE(rtu::hex(q.frame()),QString("01 03 00 00 00 0A C5 CD"));
        for(const auto &bad:QVector<rtu::Query>{{0,3,0,1},{248,3,0,1},{1,0,0,1},{1,5,0,1},
            {1,6,0,1},{1,16,0,1},{1,3,-1,1},{1,2,65535,2},{1,1,0,2001},{1,3,0,126},{1,4,0,0}}) {
            QVERIFY(bad.frame().isEmpty());QVERIFY(!bad.error().isEmpty());
        }
        for(int fn=1;fn<=4;++fn) {
            q={247,fn,300,fn<3?2000:125};
            QVERIFY(q.error().isEmpty());
            rtu::Reader reader;reader.begin(q);
            const auto bytes=rtu::simulate(q,1);
            QCOMPARE(bytes.size(),255);
            for(int i=0;i<bytes.size()-1;++i) QVERIFY(!reader.feed(bytes.mid(i,1)).has_value());
            const auto r=reader.feed(bytes.right(1));
            QVERIFY(r.has_value());
            QCOMPARE(r->values.size(),q.count);QCOMPARE(r->frame,bytes);
            QVERIFY(!reader.feed(bytes).has_value());
        }
        q={1,1,65535,1};
        QCOMPARE(q.frame().size(),8);
    }
    void rtuFraming() {
        const rtu::Query q{1,3,0,2};
        auto check=[](QByteArray data){return data+wire::checksum(data,Check::Crc16);};
        const auto good=check(QByteArray::fromHex("0103041234abcd"));
        rtu::Reader reader;reader.begin(q);
        QVERIFY(!reader.feed(QByteArray::fromHex("020304")).has_value());
        QVERIFY(reader.unexpected());
        QVERIFY(!reader.feed(check(QByteArray::fromHex("01040401020304"))).has_value());
        QVERIFY(!reader.feed(check(QByteArray::fromHex("0103025555"))).has_value());
        QByteArray corrupt=good;
        corrupt[4]=char(corrupt.at(4)^1);
        QVERIFY(!reader.feed(corrupt));
        QVERIFY(reader.crcFailure());
        const auto r=reader.feed(QByteArray(250,'\0')+good+good);
        QVERIFY(r);QCOMPARE(r->values,QVector<quint16>({0x1234,0xabcd}));
        reader.begin(q);
        QVERIFY(!reader.crcFailure());
        const auto e=reader.feed(QByteArray::fromHex("010304")+rtu::simulate(q,0,2));
        QVERIFY(e);QCOMPARE(e->exception,2);QVERIFY(e->error().contains("地址"));
        QVERIFY(e->values.isEmpty());
        reader.begin({9,2,0,10});
        const auto bits=reader.feed(check(QByteArray::fromHex("0902029502")));
        QVERIFY(bits);QCOMPARE(bits->values,QVector<quint16>({1,0,1,0,1,0,0,1,0,1}));
        reader.begin({1,6,10,1});
        QVERIFY(!reader.feed(good));
    }
    void registerConversion() {
        rtu::Query q{7,4,101,2};
        rtu::Format f;
        rtu::Reply r{{},{0xfffe,0x1234}};
        auto one=[&](){return *rtu::decode(q,r,f).first().value;};
        QCOMPARE(one(),65534.);
        f.type=rtu::Type::Int16;QCOMPARE(one(),-2.);
        f.gain=.5;f.bias=10.;QCOMPARE(one(),9.);
        f.gain=1.;f.bias=0.;f.type=rtu::Type::UInt32;
        r.values={0x1234,0x5678};
        QCOMPARE(one(),double(0x12345678));
        f.order=rtu::Order::BADC;QCOMPARE(one(),double(0x34127856));
        f.order=rtu::Order::CDAB;QCOMPARE(one(),double(0x56781234));
        f.order=rtu::Order::DCBA;QCOMPARE(one(),double(0x78563412));
        r.values={0xffff,0xfffe};f.order=rtu::Order::ABCD;
        f.type=rtu::Type::Int32;QCOMPARE(one(),-2.);
        f.type=rtu::Type::Float32;
        r.values={0x3f80,0};QCOMPARE(one(),1.);
        r.values={0x7fc0,0};QVERIFY(!rtu::decode(q,r,f).first().value.has_value());
        r.values={0x7f80,0};QVERIFY(!rtu::decode(q,r,f).first().value.has_value());
        q.count=1;r.values={20};QVERIFY(rtu::decode(q,r,f).isEmpty());
        q.function=2;r.values={1};f.bias=8;
        QCOMPARE(one(),1.);
    }
    void registerCache() {
        rtu::Registers regs;
        const rtu::Query q{1,3,32,2};
        regs.reset(q);
        for(int i=0;i<rtu::Registers::MaxReadings+3;++i)
            QVERIFY(regs.push({{},{quint16(i),12}},100+i));
        QCOMPARE(regs.size(),rtu::Registers::MaxReadings);
        QVERIFY(!regs.push({{},{1}},5000));QVERIFY(!regs.push({{},{1,2},3},5000));
        QCOMPARE(regs.trend(0).first().ms,103LL);
        QCOMPARE(regs.rows()[1].address,33);
        QCOMPARE(*regs.previous()[0].value,2001.);
        QVERIFY(regs.exportTable().contains("2102,1,3,32,0x07D2"));
        rtu::Format f;f.type=rtu::Type::UInt32;
        regs.setFormat(f);
        QCOMPARE(regs.rows().size(),1);
        QCOMPARE(*regs.rows().first().value,2002.*65536+12);
        QVERIFY(regs.exportTrend(0).contains("103,1,3,32,196620"));
        QVERIFY(regs.trend(1).isEmpty());
        regs.reset({1,2,50,20});
        QCOMPARE(regs.size(),0);QVERIFY(regs.rows().isEmpty());
    }
    void communicationHistory() {
        rtu::Traffic log;
        const rtu::Query q{1,3,0,10};
        TrafficWindow view(nullptr,log);
        auto *box=view.findChild<QCheckBox *>("failuresOnly");
        auto *table=view.findChild<QTableWidget *>("transactions");
        box->setChecked(true);
        for(int i=0;i<508;++i) {
            const bool droppedError=log.size()==500 && !log.newest(499).ok;
            const auto ok=i%25!=0;
            log.append({10000+i,29,q,ok?rtu::simulate(q,i):QByteArray(),ok,ok?"CRC 正确":"应答超时"});
            view.append(droppedError);
        }
        QCOMPARE(log.size(),500);QCOMPARE(table->rowCount(),20);
        QCOMPARE(log.csv(false).count('\n'),501);QCOMPARE(log.csv(true).count('\n'),21);
        QVERIFY(log.csv(true).contains("01 03 00 00 00 0A C5 CD"));
        QCOMPARE(log.newest(499).time,10008LL);
        box->setChecked(false);QCOMPARE(table->rowCount(),500);
        QCOMPARE(view.findChild<QPlainTextEdit *>("trafficRx")->toPlainText(),rtu::hex(log.newest(0).received));
        log.clear();view.reload();
        QCOMPARE(table->rowCount(),0);QVERIFY(view.findChild<QPlainTextEdit *>("trafficTx")->toPlainText().isEmpty());
    }
    void channelMath() {
        watch::Monitor m;
        m.feed({{1,{1,4}},{2,{2}},{3,{3,6}}});
        const auto &s=m.stats(0);
        QCOMPARE(s.count,quint64(3));QCOMPARE(s.minimum,1.);QCOMPARE(s.maximum,3.);
        QCOMPARE(s.current,3.);QCOMPARE(s.mean,2.);
        QVERIFY(std::abs(s.stddev()-std::sqrt(2./3))<1e-12);
        QVERIFY(std::abs(s.rms()-std::sqrt(14./3))<1e-12);
        QCOMPARE(m.stats(1).count,quint64(2));QCOMPARE(m.stats(1).mean,5.);
        m.feed({{5,{std::numeric_limits<double>::infinity(),std::numeric_limits<double>::quiet_NaN()}}});
        QCOMPARE(m.stats(0).count,quint64(3));QCOMPARE(m.stats(1).count,quint64(2));
        QCOMPARE(m.statistics().count('\n'),3);
        m.reset();QCOMPARE(m.stats(0).count,quint64(0));
    }
    void monitorRules() {
        watch::Monitor m;
        watch::Rule r{"=A1,\"test\"","℃",true,10,20,2};
        QVERIFY(m.configure(0,r));QVERIFY(!m.configure(8,r));
        r.gap=6;QVERIFY(!m.configure(0,r));r.low=r.high;r.gap=0;QVERIFY(!m.configure(0,r));
        m.feed({{1,{20}},{2,{21}},{3,{19}},{4,{18}},{5,{9}},{6,{10}},{7,{12}}});
        QCOMPARE(m.events().size(),size_t(4));
        QCOMPARE(m.events()[0].state,watch::State::High);QCOMPARE(m.events()[1].ms,4LL);
        QCOMPARE(m.events()[2].state,watch::State::Low);QCOMPARE(m.events()[3].ms,7LL);
        QCOMPARE(m.alarms(),0);QCOMPARE(m.eventLog().count('\n'),5);
        QVERIFY(m.eventLog().contains("\"'=A1,\"\"test\"\"\""));
        QVERIFY(m.stats(0).evaluated);
        const auto bytes=m.save();
        QVERIFY(m.load(bytes));QVERIFY(!m.stats(0).evaluated);
        QVERIFY(m.statistics().contains("pending"));
        watch::Monitor copy;QVERIFY(copy.load(bytes));QCOMPARE(copy.save(),bytes);
        auto broken=bytes;broken.replace("\"high\": 20","\"high\": 0");
        QVERIFY(!copy.load(broken));QCOMPARE(copy.save(),bytes);
        QVERIFY(!copy.load("{}"));QVERIFY(!copy.load(QByteArray(65537,' ')));
        for (int i=0;i<1002;++i) copy.feed({{i,{i%2?21.:-4.}}});
        QCOMPARE(copy.alarms(),1);QCOMPARE(copy.events().size(),size_t(1000));
        QCOMPARE(copy.events().front().ms,2LL);
        copy.clearEvents();QVERIFY(copy.events().empty());QCOMPARE(copy.alarms(),1);
        copy.reset();QCOMPARE(copy.alarms(),0);QCOMPARE(copy.save(),bytes);
    }
    void monitoredReplay() {
        Window w;w.show();auto *session=w.current();
        session->findChild<QPushButton *>("monitor")->click();
        auto *dlg=session->findChild<MonitorWindow *>();QVERIFY(dlg);
        dlg->findChild<QCheckBox *>("ruleEnabled")->setChecked(true);
        dlg->findChild<QLineEdit *>("ruleName")->setText("温度");
        dlg->findChild<QPushButton *>("applyRule")->click();
        session->startReplay({{1,false,"49,55\n"},{2,false,"51,52\n"},{3,true,"123\n"},{4,false,"49,51\n"}},{});
        QCOMPARE(session->monitor().stats(0).count,quint64(3));
        QCOMPARE(session->monitor().stats(1).current,51.);
        QCOMPARE(session->monitor().events().size(),size_t(2));
        dlg->refresh();QCOMPARE(dlg->findChild<QTableWidget *>("events")->rowCount(),2);
        dlg->findChild<QPushButton *>("guide")->click();
        auto *help=dlg->findChild<QDialog *>("helpWindow");QVERIFY(help);
        QCOMPARE(help->findChild<QListWidget *>("helpTopics")->currentRow(),4);
        help->close();dlg->close();
        // Replay always reinitializes the decoder and clears measurements.
        session->startReplay({{5,true,"TX only"}},{});
        QCOMPARE(session->monitor().stats(0).count,quint64(0));
        QVERIFY(session->monitor().events().empty());
#if defined(Q_OS_WIN) && QT_VERSION < QT_VERSION_CHECK(6,0,0)
        // Qt 5.15.2 QMessageBox::showEvent assumes a Win32 native interface,
        // which the offscreen QPA plugin does not provide.
        if (QGuiApplication::platformName()=="offscreen" && !QGuiApplication::platformNativeInterface()) {
            QCOMPARE(session->monitor().rule(0).name,QString("温度"));
            return;
        }
#endif
        session->startReplay({{6,false,"51\n"}},{});
        QVERIFY(!session->monitor().events().empty());
        QTimer::singleShot(25,this,[]{
            auto *q=qobject_cast<QMessageBox *>(QApplication::activeModalWidget());
            if (q) q->button(QMessageBox::Yes)->click();
        });
        session->findChild<QPushButton *>("clear")->click();
        QCOMPARE(session->monitor().stats(0).count,quint64(0));
        QVERIFY(session->monitor().events().empty());
        QCOMPARE(session->monitor().rule(0).name,QString("温度"));
    }
    void modbusUi() {
        Window w;w.show();w.activateWindow();
        auto *terminal=w.findChild<QWidget *>("terminal");
        auto *cycle=w.current()->findChild<QCheckBox *>("cycle");
        cycle->click();QVERIFY(cycle->isChecked());
        terminal->findChild<QPushButton *>("secondPage")->click();
        auto *page=w.modbus();
        QVERIFY(page->isVisible());QVERIFY(!page->connected());QVERIFY(!cycle->isChecked());
        QVERIFY(page->dataSet().size()>=100);QCOMPARE(page->completed(),0);
        auto *read=page->findChild<QPushButton *>("readOnce");
        auto *poll=page->findChild<QPushButton *>("rtuPoll");
        auto *response=page->findChild<QComboBox *>("simResponse");
        auto *status=page->findChild<QLabel *>("replyStatus");
        auto *table=page->findChild<QTableWidget *>("registers");
        QCOMPARE(table->rowCount(),12);table->setCurrentCell(3,1);
        auto *amount=page->findChild<QSpinBox *>("readCount");
        auto *start=page->findChild<QSpinBox *>("startAddress");
        auto *format=page->findChild<QComboBox *>("valueType");
        page->findChild<QSpinBox *>("readTimeout")->setValue(120);
        page->findChild<QSpinBox *>("pollInterval")->setValue(100);
        read->click();QVERIFY(!read->isEnabled());QTRY_COMPARE(page->completed(),1);
        QVERIFY(status->text().contains("CRC 正确"));
        const int saved=page->dataSet().size();
        for (int i=1;i<=3;++i) {
            response->setCurrentIndex(i);read->click();QTRY_COMPARE(page->failed(),i);
            QVERIFY(status->text().contains(i==1?"异常 02":i==2?"CRC 校验失败":"超时"));
            QCOMPARE(page->dataSet().size(),saved);
            QVERIFY(read->isEnabled());
        }
        page->findChild<QPushButton *>("traffic")->click();
        auto *history=page->findChild<TrafficWindow *>();QVERIFY(history);
        auto *requests=history->findChild<QTableWidget *>("transactions");
        QCOMPARE(requests->rowCount(),4);
        history->findChild<QCheckBox *>("failuresOnly")->click();
        QCOMPARE(requests->rowCount(),3);QCOMPARE(requests->item(0,6)->text(),QString("应答超时"));
        history->findChild<QPushButton *>("guide")->click();
        auto *help=history->findChild<QDialog *>("helpWindow");QVERIFY(help);
        QCOMPARE(help->findChild<QListWidget *>("helpTopics")->currentRow(),8);
        help->close();history->close();
        response->setCurrentIndex(0);
        format->setCurrentIndex(2);QCOMPARE(table->rowCount(),6);
        amount->setValue(5);QVERIFY(!read->isEnabled());QCOMPARE(table->rowCount(),0);
        amount->setValue(6);QVERIFY(read->isEnabled());
        start->setValue(65532);QVERIFY(!read->isEnabled());start->setValue(0);
        page->findChild<QComboBox *>("function")->setCurrentIndex(0);
        amount->setValue(17);read->click();QTRY_COMPARE(table->rowCount(),17);
        poll->click();QTRY_VERIFY(page->completed()>=3);
        QVERIFY(!read->isEnabled() && !amount->isEnabled());
        page->findChild<QPushButton *>("firstPage")->click();
        QVERIFY(!page->isVisible());
        int finalCount=page->completed();QTest::qWait(190);QCOMPARE(page->completed(),finalCount);
        QVERIFY(terminal->isVisible());QVERIFY(!page->connected());
    }
    void contextHelp() {
        Window w;w.show();w.activateWindow();QTRY_VERIFY(w.isActiveWindow());
        QTest::keyClick(&w,Qt::Key_F1);
        QTRY_VERIFY(w.findChild<QDialog *>("helpWindow"));
        auto *help=w.findChild<QDialog *>("helpWindow");
        QCOMPARE(help->findChild<QListWidget *>("helpTopics")->currentRow(),0);
        help->close();QTRY_VERIFY(!w.findChild<QDialog *>("helpWindow"));
        w.showModbus(true);w.activateWindow();QTRY_VERIFY(w.isActiveWindow());
        QTest::keyClick(&w,Qt::Key_F1);
        QTRY_VERIFY(w.findChild<QDialog *>("helpWindow"));
        help=w.findChild<QDialog *>("helpWindow");
        QCOMPARE(help->findChild<QListWidget *>("helpTopics")->currentRow(),6);
        auto *search=help->findChild<QLineEdit *>("helpSearch");
        auto *body=help->findChild<QTextBrowser *>("helpContent");
        for (const auto &term:{"回差","字节序","CRC","轮发","有效值","波特率","字节","40001","超时","Ctrl+T"}) {
            search->setText(term);QVERIFY2(body->toPlainText().contains(term),term);
        }
        search->setText("不存在的搜索词");QVERIFY(body->toPlainText().isEmpty());
        help->close();
    }
    void snapshot() {
        QString folder=qEnvironmentVariable("SNAPSHOT_PATH");
        if (folder.isEmpty()) return;
        QVERIFY(QDir().mkpath(folder));
        Window w;
        if (qEnvironmentVariable("TEST_EXTRA")=="dark") ui::theme(false);
        auto dims=qEnvironmentVariable("SNAPSHOT_SIZE").split('x');
        if (dims.size()==2) w.resize(dims[0].toInt(),dims[1].toInt());
        w.show();QTest::qWait(350);
        QVERIFY(w.grab().save(folder+"/home.png"));
        auto *s=w.current();
        s->findChild<QComboBox *>("decoderMode")->setCurrentIndex(1);
        s->findChild<QComboBox *>("sendMode")->setCurrentIndex(1);
        s->findChild<QComboBox *>("end")->setCurrentIndex(0);
        s->findChild<QComboBox *>("checksum")->setCurrentIndex(1);
        s->findChild<QComboBox *>("payload")->setEditText("01 03 00 00 00 0A");
        s->findChild<QPushButton *>("send")->click();
        QTest::qWait(200);
        QVERIFY(w.grab().save(folder+"/frames.png"));
        s->disconnectPort();
        watch::Monitor demo;
        QVERIFY(demo.configure(0,{"温度","℃",true,34,50,1}));
        QVERIFY(demo.configure(1,{"压力","kPa",true,21,37,.5}));
        QVERIFY(demo.configure(2,{"流量","L/min",true,8,20,.5}));
        Decoder parser;parser.configure({});
        for(int i=0;i<180;++i) demo.feed(parser.feed(simulate(i,Format::Csv),1700000000000LL+100*i));
        MonitorWindow monitor(&w,demo);
        monitor.resize(1190,728);monitor.show();QTest::qWait(120);
        QVERIFY(monitor.grab().save(folder+"/monitor.png"));
        monitor.close();
        QVERIFY(ui::writeFile(folder+"/monitor.json",demo.save()));
        w.showModbus(true);
        auto *page=w.modbus();
        auto *loop=page->findChild<QPushButton *>("rtuPoll");
        page->findChild<QSpinBox *>("pollInterval")->setValue(100);
        loop->click();QTRY_VERIFY(page->completed()>=6);loop->click();
        page->findChild<QSpinBox *>("pollInterval")->setValue(500);
        QTest::qWait(80);
        QVERIFY(w.grab().save(folder+"/modbus.png"));
        page->findChild<QPushButton *>("guide")->click();
        auto *guide=w.findChild<QDialog *>("helpWindow");QVERIFY(guide);
        guide->resize(930,674);QTest::qWait(100);
        QVERIFY(guide->grab().save(folder+"/guide.png"));guide->close();
        page->findChild<QSpinBox *>("readTimeout")->setValue(150);
        for (int i:{1,3,2}) {
            page->findChild<QComboBox *>("simResponse")->setCurrentIndex(i);
            auto *single=page->findChild<QPushButton *>("readOnce");
            single->click();QTRY_VERIFY(single->isEnabled());
        }
        page->findChild<QPushButton *>("traffic")->click();
        auto *history=page->findChild<TrafficWindow *>();QVERIFY(history);
        history->resize(965,625);QTest::qWait(50);
        QVERIFY(history->grab().save(folder+"/traffic.png"));history->close();
        QVERIFY(ui::logo(256).save(folder+"/app-icon.png"));
        QFile sample(folder+"/recording.json");
        QVERIFY(sample.open(QIODevice::WriteOnly));
        Records r;
        for(int i=0;i<120;++i) r.push_back({1700000000000LL+80*i,false,simulate(i,Format::Csv)});
        sample.write(capture(r,{}));
    }
private:
    QTemporaryDir dir;
};
QTEST_MAIN(Tests)
#include "tests.moc"
