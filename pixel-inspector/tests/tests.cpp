#include "window.h"
#include <QtTest>
#include <QTemporaryDir>
#include <QImageWriter>
#include <QDialog>
#include <QDoubleSpinBox>
#include <numeric>

class Tests : public QObject {
    Q_OBJECT
private slots:
    void initTestCase() {
        QSettings::setDefaultFormat(QSettings::IniFormat);
        QSettings::setPath(QSettings::IniFormat,QSettings::UserScope,dir.path());
        ui::init("PixelInspectorTests");
        ui::theme(true);
    }
    void nativeGray() {
        QImage im(3,2,QImage::Format_Grayscale16);
        for (int y=0;y<2;++y) for(int x=0;x<3;++x)
            reinterpret_cast<quint16 *>(im.scanLine(y))[x]=quint16((y*3+x)*13107);
        QCOMPARE(pi::pixel(im,{1,1}).gray,52428);
        auto result=pi::analyze(im);
        QCOMPARE(result.count,6LL);
        QCOMPARE(result.high,65535);
        QCOMPARE(result.mean,32767.5);
        QCOMPARE(result.bins[255],1LL);
        auto stretch=pi::stretch16(im,13107,52428);
        QCOMPARE(pi::pixel(stretch,{0,0}).gray,0);
        QCOMPARE(pi::pixel(stretch,{2,1}).gray,255);
        QVERIFY(im.save(dir.filePath("灰度.png")));
        QString error;
        auto loaded=ui::read(dir.filePath("灰度.png"),&error);
        QCOMPARE(pi::pixel(loaded,{2,1}).gray,65535);
    }
    void levels() {
        auto image=pi::steps16();
        const auto result=pi::analyze(image);
        QCOMPARE(result.low,28000);
        QCOMPARE(result.high,29920);
        QCOMPARE(result.mean,28960.);
        QCOMPARE(pi::pixel(image,{64,0}).gray,28128);
        auto out=pi::crop(image,{64,0,64,512},{});
        QCOMPARE(pi::analyze(out).mean,28128.);
        auto file=dir.filePath("steps16.tiff");
        if (QImageWriter::supportedImageFormats().contains("tiff")) {
            QVERIFY(image.save(file,"TIFF"));
            QImage reload(file);
            QVERIFY(pi::deep(reload));
            QCOMPARE(pi::pixel(reload,{725,127}).gray,29408);
        }
    }
    void stats() {
        QImage im(10,10,QImage::Format_RGB888);
        im.fill(Qt::white);
        im.setPixelColor(1,1,Qt::black);
        auto s=pi::analyze(im,{-2,-2,4,4});
        QCOMPARE(s.count,4LL);
        QCOMPARE(s.mean,191.25);
        QVERIFY(std::abs(s.deviation-110.41824)<.001);
        QCOMPARE(pi::analyze(im,{22,22,3,3}).count,0LL);
        auto stop=std::make_shared<std::atomic_bool>(true);
        QCOMPARE(pi::analyze(im,{},{},stop).count,0LL);
    }
    void polygon() {
        QImage im(32,32,QImage::Format_RGB32);
        im.fill(Qt::cyan);
        QPolygon poly;
        poly<<QPoint(0,0)<<QPoint(10,0)<<QPoint(10,4)<<QPoint(4,4)<<QPoint(4,10)<<QPoint(0,10);
        auto s=pi::analyze(im,{},poly);
        QCOMPARE(s.count,64LL);
        auto cut=pi::crop(im,{},poly);
        QCOMPARE(cut.size(),QSize(10,10));
        QCOMPARE(cut.pixelColor(1,9).alpha(),255);
        QCOMPARE(cut.pixelColor(8,8).alpha(),0);
        QCOMPARE(std::accumulate(s.bins.begin(),s.bins.end(),0LL),64LL);
    }
    void geometry() {
        auto path=pi::raster({10,3},{1,7});
        QCOMPARE(path.size(),10);
        QCOMPARE(path.first(),QPoint(10,3));
        QCOMPARE(path.last(),QPoint(1,7));
        QCOMPARE(pi::raster({3,7},{3,7}).size(),1);
        QCOMPARE(pi::angle({1,0},{0,0},{0,-4}),90.);
        QCOMPARE(pi::angle({1,0},{0,0},{0,0}),-1.);
    }
    void zoomAndDraw() {
        Canvas c;
        c.resize(600,480);
        c.setImage(pi::board(),"A");
        c.show();
        c.fit();
        QPointF target(650,450);
        QPointF pointer=c.screen(target);
        c.zoomAt(1.2,pointer);
        QVERIFY(QLineF(c.screen(target),pointer).length()<.01);
        Selection drawn;
        connect(&c,&Canvas::selection,&c,[&](Selection s){drawn=s;});
        c.setMode(Canvas::Rect);
        QTest::mousePress(&c,Qt::LeftButton,{},QPoint(360,260));
        QTest::mouseRelease(&c,Qt::LeftButton,{},QPoint(190,165));
        QVERIFY(drawn.rect.width()>300 && drawn.rect.height()>200);
        c.setMode(Canvas::Polygon);
        for (const auto &pt : {QPoint(100,100),QPoint(290,260),QPoint(400,290)})
            QTest::mouseClick(&c,Qt::LeftButton,{},pt);
        QTest::mouseClick(&c,Qt::RightButton);
        QCOMPARE(drawn.poly.size(),3);
    }
    void workbench() {
        Window win;
        win.show();
        QImage im(48,18,QImage::Format_Grayscale16);
        im.fill(Qt::white);
        win.load(im,"test",0);
        QTRY_VERIFY_WITH_TIMEOUT(!win.busy(),10000);
        QCOMPARE(win.results().count,864LL);
        QCOMPARE(win.results().mean,65535.);
        auto *c=win.findChild<Canvas *>("view0");
        QVERIFY(c);
        Selection s; s.rect=QRect(2,1,5,4);
        c->selection(s);
        QTRY_VERIFY(!win.busy());
        QCOMPARE(win.results().count,20LL);
        QVERIFY(win.saveData(dir.filePath("data.csv")));
        QFile f(dir.filePath("data.csv"));
        QVERIFY(f.open(QIODevice::ReadOnly));
        QVERIFY(f.readAll().contains("65535"));
        win.load(im,"B",1);
        QVERIFY(win.findChild<Canvas *>("view1")->isVisible());
    }
    void calibratedLine() {
        Window w;
        w.show();
        QImage image(50,50,QImage::Format_Grayscale8);
        image.fill(Qt::white);
        w.load(image,"calibrate",0);
        auto *view=w.findChild<Canvas *>("view0");
        Selection line;line.measure<<QPoint(1,1)<<QPoint(4,5);
        view->selection(line);
        QTRY_VERIFY(!w.busy());
        bool accepted=false;
        QTimer::singleShot(0,&w,[&]{
            auto *d=qobject_cast<QDialog *>(QApplication::activeModalWidget());
            if (!d) return;
            auto *ref=d->findChild<QDoubleSpinBox *>("reference");
            if (!ref) {d->reject();return;}
            ref->setValue(10);
            accepted=(d->findChild<QDoubleSpinBox *>("mmPerPx")->value()==2.);
            d->accept();
        });
        w.findChild<QPushButton *>("calibrate")->click();
        QVERIFY(accepted);
        auto *pin=w.findChild<QPushButton *>("freeze");
        pin->click();
        view->probe({17,19});
        QVERIFY(w.saveData(dir.filePath("length.csv")));
        QFile f(dir.filePath("length.csv"));
        QVERIFY(f.open(QIODevice::ReadOnly));
        auto csv=f.readAll();
        QVERIFY(csv.contains("25,25,255,5.00000,10.000000,"));
    }
    void snapshot() {
        QString folder=qEnvironmentVariable("SNAPSHOT_PATH");
        if (folder.isEmpty()) return;
        Window w;
        if (qEnvironmentVariable("TEST_EXTRA")=="dark") ui::theme(false);
        auto dims=qEnvironmentVariable("SNAPSHOT_SIZE","1440x900").split('x');
        if (dims.size()==2) w.resize(dims[0].toInt(),dims[1].toInt());
        w.show();
        QTRY_VERIFY(!w.busy());
        QTest::qWait(200);
        QVERIFY(w.grab().save(folder+"/home.png"));
        auto *pair=w.findChild<QPushButton *>("demoPair");
        if (pair) {
            pair->click(); QTRY_VERIFY(!w.busy()); QTest::qWait(200);
            QVERIFY(w.grab().save(folder+"/compare.png"));
        }
        QVERIFY(pi::steps16().save(folder+"/steps-16bit.png"));
        QVERIFY(pi::board().save(folder+"/pcb-a.png"));
        QVERIFY(pi::board(true).save(folder+"/pcb-b.png"));
        QVERIFY(ui::logo(256).save(folder+"/app-icon.png"));
    }
private:
    QTemporaryDir dir;
};
QTEST_MAIN(Tests)
#include "tests.moc"
