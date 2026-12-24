#include "window.h"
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
    void snapshot() {
        QString folder=qEnvironmentVariable("SNAPSHOT_PATH");
        if (folder.isEmpty()) return;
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
