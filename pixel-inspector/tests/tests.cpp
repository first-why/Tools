#include "window.h"
#include "diffexport.h"
#include <QTextBrowser>
#include <QLineEdit>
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
        win.showComparison(false);win.show();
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
        w.showComparison(false);w.show();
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
    void boardDiff() {
        const auto a=pi::board(),b=pi::board(true);
        const auto r=pi::Recipe::demo();
        const auto result=pi::compare(a,b,r);
        QVERIFY2(result.error.isEmpty(),qPrintable(result.error));QVERIFY(!result.ok(r));
        QCOMPARE(result.spots.size(),2);QCOMPARE(result.regions.size(),3);
        QVERIFY(result.regions[0].changed>500);QVERIFY(result.regions[1].changed>100);
        QCOMPARE(result.regions[2].changed,0);
        QCOMPARE(result.all.changed,result.spots[0].count+result.spots[1].count);
        QVERIFY(r.zones[0].rect.contains(result.spots[0].peakAt));
        QVERIFY(r.zones[1].rect.contains(result.spots[1].peakAt));
        auto same=pi::compare(a,a,r);
        QVERIFY(same.ok(r));QCOMPARE(same.all.peak,0);QCOMPARE(same.all.rmse(),0.);
        QCOMPARE(same.all.psnr(8),QString("∞"));
        auto invalid=r;invalid.size=QSize(1500,1200);
        QVERIFY(!pi::compare(a,b,invalid).error.isEmpty());
    }
    void overlapFilter() {
        QImage a(12,10,QImage::Format_Grayscale8);a.fill(0);
        QImage b=a.copy();
        b.scanLine(3)[3]=8;b.scanLine(4)[4]=12;b.scanLine(2)[7]=10;b.scanLine(7)[6]=7;
        pi::Recipe r;r.size=a.size();r.threshold=8;r.minArea=2;
        r.zones={{"left",{0,0,6,10},{}},{"right",{3,0,7,10},{}}};
        auto out=pi::compare(a,b,r);
        QCOMPARE(out.all.count,100);QCOMPARE(out.all.above,3);QCOMPARE(out.all.changed,2);
        QCOMPARE(out.regions[0].changed,2);QCOMPARE(out.regions[1].changed,2);
        QCOMPARE(out.spots.size(),1);QCOMPARE(out.spots[0].rect,QRect(3,3,2,2));
        QCOMPARE(out.all.peak,12);QCOMPARE(out.all.mae(),.37);
        QVERIFY(std::abs(out.all.rmse()-std::sqrt(357./100))<1.e-8);
        QCOMPARE(out.delta.constScanLine(2)[7],uchar(10));
        QCOMPARE(out.mask.constScanLine(2)[7],uchar(0));QVERIFY(!out.ok(r));
        r.allowed=2;QVERIFY(out.ok(r));
        QPolygon poly;poly<<QPoint(2,2)<<QPoint(9,2)<<QPoint(2,9);
        r.zones={{"polygon",{},poly}};
        auto bounded=pi::compare(a,b,r);
        QCOMPARE(qint64(bounded.all.count),pi::analyze(a,{},poly).count);
        r.shift={-4,1};auto shifted=pi::compare(a,b,r);QVERIFY(shifted.all.count<bounded.all.count);
        r.shift={10,0};QVERIFY(!pi::compare(a,b,r).error.isEmpty());
    }
    void native16Export() {
        QImage a(12,6,QImage::Format_Grayscale16);a.fill(0);
        QImage b=a.copy();auto *p=reinterpret_cast<quint16 *>(b.scanLine(1));p[2]=65535;p[3]=1;
        pi::Recipe r;r.size=a.size();r.bits=16;r.threshold=1;r.minArea=1;
        r.zones={{"<x&>",a.rect(),{}}};
        auto out=pi::compare(a,b,r);
        QCOMPARE(out.all.peak,65535);QCOMPARE(out.all.total,quint64(65536));QCOMPARE(out.all.changed,2);
        QCOMPARE(out.all.square,quint64(65535)*65535+1);
        auto result=pi::exportResult(dir.path(),"<x.png>","B",r,out);
        QVERIFY2(result.error.isEmpty(),qPrintable(result.error));
        QDir d(result.folder);
        QImage restored(d.filePath("difference.png"));
        QCOMPARE(restored.format(),QImage::Format_Grayscale16);
        QCOMPARE(pi::intensity(restored,2,1),65535);QCOMPARE(pi::intensity(restored,3,1),1);
        QVERIFY(d.exists("mask.png"));QVERIFY(d.exists("marked.png"));
        QFile file(d.filePath("report.html"));QVERIFY(file.open(QIODevice::ReadOnly));
        const auto html=file.readAll();QVERIFY(html.contains("&lt;x&amp;&gt;"));QVERIFY(html.contains("&lt;x.png&gt;"));
        QVERIFY(!pi::compare(a,b.convertToFormat(QImage::Format_Grayscale8),r).error.isEmpty());
    }
    void channelAndAlignment() {
        QImage a(90,85,QImage::Format_RGB32);a.fill(qRgb(16,0,0));
        QImage b=a.copy();b.fill(qRgb(0,11,0));
        pi::Recipe r;r.size=a.size();r.minArea=1;r.threshold=10;
        QCOMPARE(pi::compare(a,b,r).all.changed,0);
        r.color=true;auto channel=pi::compare(a,b,r);
        QCOMPARE(channel.all.peak,16);QCOMPARE(channel.all.changed,90*85);
        for(int y=0;y<a.height();++y) for(int x=0;x<a.width();++x)
            a.setPixel(x,y,qRgb(x*17+y*93+x*y,y*7+x*x,y*y+2*x));
        b.fill(Qt::black);QPainter painter(&b);painter.drawImage(5,-8,a);painter.end();
        const auto match=pi::align(a,b);
        QCOMPARE(match.shift,QPoint(5,-8));QCOMPARE(match.after,0.);
        r.shift=match.shift;auto aligned=pi::compare(a,b,r);
        QCOMPARE(aligned.all.count,85*77);QVERIFY(aligned.ok(r));
        QVERIFY(!pi::align(a,{}).error.isEmpty());
    }
    void recipeFilesAndBatch() {
        auto r=pi::Recipe::demo();r.zones[1].poly<<QPoint(1,1)<<QPoint(100,1)<<QPoint(100,80);
        r.shift={1,-1};r.color=true;
        const auto data=pi::encodeRecipe(r);
        pi::Recipe saved;QVERIFY(pi::decodeRecipe(data,&saved));QCOMPARE(pi::encodeRecipe(saved),data);
        QVERIFY(!pi::decodeRecipe(QByteArray(data).replace("\"bits\":8","\"bits\":32"),&saved));
        QVERIFY(!pi::decodeRecipe(QByteArray(data).replace("\"threshold\":24","\"threshold\":12.3"),&saved));
        QVERIFY(!pi::decodeRecipe(QByteArray(data).replace("\"dx\":1","\"dx\":9999999"),&saved));
        QCOMPARE(pi::encodeRecipe(saved),data);
        QImage a(80,48,QImage::Format_RGB32);a.fill(Qt::white);
        QImage b=a.copy();b.fill(Qt::black);
        auto aa=dir.filePath("=1+1.png"),bb=dir.filePath("变化.png");
        QVERIFY(a.save(aa));QVERIFY(b.save(bb));
        r=pi::Recipe{};r.size=a.size();pi::Job job;
        auto list=QStringList{aa,dir.filePath("absent.png"),bb};
        auto batch=pi::batchCompare(dir.path(),a,"A",list,r,job);
        QCOMPARE(job.done.load(),3);QCOMPARE(batch.passed,1);QCOMPARE(batch.failed,1);QCOMPARE(batch.errors,1);
        QFile csv(QDir(batch.folder).filePath("summary.csv"));QVERIFY(csv.open(QIODevice::ReadOnly));
        auto content=csv.readAll();QVERIFY(content.contains("'=1+1.png"));QVERIFY(content.contains("ERROR"));
        QVERIFY(QDir(batch.folder).exists("sample-0003/report.html"));
        const auto recipe=dir.filePath("示例方案.json");
        QVERIFY(pi::writeBytes(recipe,pi::encodeRecipe(r)).isEmpty());
        QString log;
        QCOMPARE(pi::runBatch({aa,recipe,dir.path(),aa},&log),0);QVERIFY(QFile::exists(log));
        QCOMPARE(pi::runBatch({aa,recipe,dir.path(),aa,bb},&log),1);QVERIFY(QFile::exists(log));
        QCOMPARE(pi::runBatch({aa,"",dir.path(),bb},&log),2);
        QCOMPARE(pi::runBatch({aa,recipe,dir.path()},&log),2);
        QCOMPARE(pi::runBatch({aa,recipe,dir.path(),bb,"missing.png"},&log),3);QVERIFY(QFile::exists(log));
        pi::Job halted;halted.stop=true;
        auto canceled=pi::batchCompare(dir.path(),a,"A",list,r,halted);
        QVERIFY(canceled.canceled);QCOMPARE(halted.done.load(),0);QVERIFY(canceled.folder!=batch.folder);
    }
    void differenceUiAndHelp() {
        Window w;w.show();w.activateWindow();QTRY_VERIFY(!w.busy());
        auto *page=w.diff();QVERIFY(page->isVisible());
        auto *curve=page->findChild<QTableWidget *>("spots");QCOMPARE(curve->rowCount(),2);
        auto *view=page->findChild<pi::DiffView *>("diffView");
        auto *mode=page->findChild<QComboBox *>("diffLayer");
        for(int i=0;i<mode->count();++i) {mode->setCurrentIndex(i);QVERIFY(!view->grab().isNull());}
        mode->setCurrentIndex(0);
        auto *shift=page->findChild<QPushButton *>("autoShift");QVERIFY(shift->isEnabled());
        shift->click();QVERIFY(page->busy());QVERIFY(!page->findChild<QPushButton *>("exportDiff")->isEnabled());
        QTRY_VERIFY(!w.busy());QCOMPARE(page->recipe().shift,QPoint());QCOMPARE(curve->rowCount(),2);
        auto *threshold=page->findChild<QSpinBox *>("threshold");
        threshold->setValue(226);threshold->setValue(36);threshold->setValue(24);
        QVERIFY(!page->findChild<QPushButton *>("exportDiff")->isEnabled());
        QTRY_VERIFY(!w.busy());QCOMPARE(curve->rowCount(),2);
        page->findChild<QPushButton *>("clearZones")->click();
        page->findChild<QPushButton *>("zoneTool1")->click();
        QTest::mousePress(view,Qt::LeftButton,{},view->screen({560,615}).toPoint());
        QTest::mouseRelease(view,Qt::LeftButton,{},view->screen({800,732}).toPoint());
        QTRY_VERIFY(!w.busy());QCOMPARE(page->recipe().zones.size(),1);
        QCOMPARE(curve->rowCount(),1);
        page->findChild<QPushButton *>("guide")->click();
        auto *help=w.findChild<QDialog *>("helpWindow");QVERIFY(help);
        auto *topics=help->findChild<QListWidget *>("helpTopics");
        QCOMPARE(topics->currentRow(),0);
        help->findChild<QLineEdit *>("helpSearch")->setText("PSNR");
        QVERIFY(help->findChild<QTextBrowser *>("helpContent")->toPlainText().contains("PSNR"));
        help->close();QTRY_VERIFY(!w.findChild<QDialog *>("helpWindow"));
        page->findChild<QPushButton *>("jumpToPixel")->click();QVERIFY(!page->isVisible());
        w.activateWindow();QTRY_VERIFY(w.isActiveWindow());QTest::keyClick(&w,Qt::Key_F1);
        QTRY_VERIFY(w.findChild<QDialog *>("helpWindow"));
        help=w.findChild<QDialog *>("helpWindow");
        QCOMPARE(help->findChild<QListWidget *>("helpTopics")->currentRow(),5);
        help->close();QTRY_VERIFY(!w.busy());
    }
    void snapshot() {
        QString folder=qEnvironmentVariable("SNAPSHOT_PATH");
        if (folder.isEmpty()) return;
        QVERIFY(QDir().mkpath(folder));
        Window w;
        if (qEnvironmentVariable("TEST_EXTRA")=="dark") ui::theme(false);
        auto dims=qEnvironmentVariable("SNAPSHOT_SIZE","1440x900").split('x');
        if (dims.size()==2) w.resize(dims[0].toInt(),dims[1].toInt());
        w.show();
        QTRY_VERIFY(!w.busy());
        QTest::qWait(200);
        QVERIFY(w.grab().save(folder+"/differences.png"));
        const auto result=w.diff()->result();
        QVERIFY(pi::writeBytes(folder+"/pcb.json",pi::encodeRecipe(w.diff()->recipe())).isEmpty());
        if (!QDir(folder).exists("report")) {
            auto sample=pi::exportResult(folder,"PCB-01.png","PCB-02.png",w.diff()->recipe(),result);
            QVERIFY2(sample.error.isEmpty(),qPrintable(sample.error));
            QVERIFY(QDir().rename(sample.folder,folder+"/report"));
        }
        w.diff()->findChild<QPushButton *>("guide")->click();
        QDialog *guide=w.findChild<QDialog *>("helpWindow");
        QVERIFY(guide);guide->resize(930,674);QTest::qWait(100);
        QVERIFY(guide->grab().save(folder+"/guide.png"));guide->close();
        w.showComparison(false);
        auto *samples=w.findChild<QPushButton *>("sampleMenu");
        QVERIFY(samples && samples->menu() && !samples->menu()->actions().isEmpty());
        samples->menu()->actions().first()->trigger();
        QTRY_VERIFY(!w.busy());
        QTest::qWait(150);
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
