#include "window.h"
#include "guide.h"
#include "floweditor.h"
#include "report.h"
#include <QTextBrowser>
#include <QInputDialog>
#include <QTableWidget>
#include <QDialog>
#include "inspection.h"
#include <QTemporaryDir>
#include <QSlider>
#include <QSpinBox>
#include <QtTest>

class Tests : public QObject {
    Q_OBJECT
private slots:
    void initTestCase() {
        QSettings::setDefaultFormat(QSettings::IniFormat);
        QSettings::setPath(QSettings::IniFormat,QSettings::UserScope,dir.path());
        ui::init("OpenCVLabTests");
        ui::theme(true);
        im=lab::example().scaled(244,210,Qt::IgnoreAspectRatio,Qt::SmoothTransformation);
    }
    void operations_data() {
        QTest::addColumn<QString>("id");
        for (const auto &op : lab::all()) QTest::newRow(qPrintable(op.id)) << op.id;
    }
    void operations() {
        QFETCH(QString,id);
        auto op=lab::find(id);
        QVERIFY(op);
        for (int limit : {-1,0,1}) {
            auto step=lab::defaults(id);
            for (int i=0;i<step.args.size();++i) {
                const auto &desc=op->params[i];
                if (limit==-1) step.args[i]=desc.min;
                if (limit==1) step.args[i]=desc.max;
            }
            lab::Pipeline plan={step};
            auto res=lab::run(im,plan);
            QVERIFY2(res.error.isEmpty(),qPrintable(res.error));
            QVERIFY(!res.image.isNull());
            lab::Pipeline copy;
            QVERIFY(lab::parse(lab::preset(plan),&copy));
            QVERIFY(copy==plan);
            auto generated=lab::code(copy);
            QVERIFY(generated.contains("cv::Mat processImage"));
            QVERIFY(!generated.contains("p["));
        }
    }
    void convertAndThreshold() {
        QImage image(3,2,QImage::Format_RGB888);
        image.fill(Qt::red);image.setPixelColor(1,0,Qt::blue);
        auto bgr=lab::bgr(image);
        QCOMPARE(bgr.at<cv::Vec3b>(0,0)[2],uchar(255));
        QCOMPARE(lab::toImage(bgr).pixelColor(1,0),QColor(Qt::blue));
        auto out=lab::run(image,{{"binary",{60,0}}});
        QCOMPARE(out.image.pixelColor(0,0),QColor(Qt::white));
        QCOMPARE(out.image.pixelColor(1,0),QColor(Qt::black));
        auto two=lab::run(image,{{"binary",{60,0}},{"invert",{}}});
        QCOMPARE(two.image.pixelColor(1,0),QColor(Qt::white));
    }
    void starterRecipes() {
        for (const auto &recipe:lab::recipes()) {
            lab::Pipeline steps;
            QVERIFY(lab::parse(lab::preset(recipe.second),&steps));
            QVERIFY(steps==recipe.second);
            QVERIFY(!lab::run(im,steps).image.isNull());
        }
    }
    void invalidRecipes() {
        lab::Pipeline p{lab::defaults("identity")};
        QVERIFY(!lab::parse("broken",&p));
        QVERIFY(!lab::parse(R"({"format":"OpenCVLab/1","steps":[{"id":"zzz","args":[]}]})",&p));
        QVERIFY(!lab::parse(R"({"format":"OpenCVLab/1","steps":[{"id":"gamma","args":[0]}]})",&p));
        QVERIFY(!lab::parse(R"({"format":"OpenCVLab/1","steps":[{"id":"gamma","args":[15.2]}]})",&p));
        QVERIFY(!lab::parse(R"({"format":"OpenCVLab/1","steps":[{"id":"invert"}]})",&p));
        QCOMPARE(p.first().id,QString("identity"));
        QVERIFY(!lab::valid(lab::Pipeline(13,p.first())));
        QVERIFY(!lab::run({},p).error.isEmpty());
        QVERIFY(!lab::run(im,{{"binary",{1}}}).error.isEmpty());
    }
    void sizeGuard() {
        QImage imLarge(3000,2800,QImage::Format_RGB888);
        imLarge.fill(Qt::black);
        auto tooBig=lab::run(imLarge,{lab::defaults("sift")});
        QVERIFY(tooBig.image.isNull());
        QVERIFY(tooBig.error.contains("800"));
        auto resized=lab::run(imLarge,{{"resize",{220,1}}});
        QVERIFY(resized.image.isNull());
        QVERIFY(resized.error.contains("2400"));
    }
    void saveFull() {
        QString file=dir.filePath("输出 结果.png");
        auto steps=lab::Pipeline{lab::defaults("gaussian"),lab::defaults("canny")};
        QVERIFY(Window::saveOne(im,steps,file).isEmpty());
        QCOMPARE(QImage(file).size(),im.size());
        QVERIFY(!Window::saveOne({},steps,file).isEmpty());
        QCOMPARE(QImage(file).size(),im.size());
    }
    void interactive() {
        Window w;w.showInspection(false);
        w.show();
        QTRY_VERIFY_WITH_TIMEOUT(!w.busy(),10000);
        auto *sl=w.findChild<QSlider *>("slider0");
        QVERIFY(sl);
        sl->setValue(130);sl->setValue(43);
        QCOMPARE(w.findChild<QSpinBox *>("value0")->value(),43);
        QTRY_VERIFY_WITH_TIMEOUT(!w.busy(),10000);
        QCOMPARE(w.steps().last().args.first(),43);
        w.findChild<QPushButton *>("apply")->click();
        QVERIFY(w.setSteps({lab::defaults("median"),lab::defaults("otsu")}));
        QTRY_VERIFY_WITH_TIMEOUT(!w.busy(),10000);
        QCOMPARE(w.steps().size(),2);
        QVERIFY(w.result().image.format()==QImage::Format_Grayscale8);
        w.findChild<QPushButton *>("undo")->click();
        QCOMPARE(w.steps().first().id,QString("median"));
        auto *q=w.findChild<QLineEdit *>("search");
        q->setText("Sobel");
        QCOMPARE(w.findChild<QListWidget *>("algorithms")->count(),2);
        QTRY_VERIFY(!w.busy());
    }
    void washerFixtures() {
        const auto cfg=inspect::Settings::washers();
        const auto ref=inspect::analyze(lab::example(3),cfg);
        QVERIFY2(ref.ok(),qPrintable(ref.summary(cfg)));
        QCOMPARE(ref.count,42);
        QCOMPARE(ref.passed,42);
        QCOMPARE(ref.missing,0);
        const auto out=inspect::analyze(lab::example(1),cfg);
        QVERIFY(!out.ok());
        QCOMPARE(out.count,41);
        QCOMPARE(out.passed,40);
        QCOMPARE(out.items.size(),42);
        QCOMPARE(out.missing,1);
        QCOMPARE(out.failed(),1);
        QCOMPARE(out.items[18].key(),QString("R3C5"));
        QVERIFY(out.items[18].missing());
        QCOMPARE(out.items[23].key(),QString("R4C3"));
        QCOMPARE(out.items[23].holes,0);
        QCOMPARE(out.items[23].ok(),false);
    }
    void segmentationAndLimits() {
        auto cfg=inspect::Settings{};
        cfg.minPixels=10;cfg.minArea=80;cfg.maxArea=200;cfg.minCount=2;
        cfg.autoThreshold=false;cfg.threshold=125;
        QImage src(140,80,QImage::Format_RGB32);src.fill(Qt::black);
        QPainter p(&src);
        p.fillRect(0,0,12,12,Qt::white);
        p.fillRect(30,20,10,10,Qt::white);
        p.fillRect(73,38,6,4,Qt::white);
        p.fillRect(101,16,2,2,Qt::white);
        p.end();
        auto out=inspect::analyze(src,cfg);
        QCOMPARE(out.count,2);QVERIFY(out.countOk);QVERIFY(!out.ok());
        QCOMPARE(out.ignored,2);QCOMPARE(out.passed,1);QCOMPARE(out.failed(),1);
        QCOMPARE(out.items.first().area,100);QCOMPARE(out.items.first().mean,255.);
        QCOMPARE(out.items.last().area,24);
        QVERIFY(out.items.last().reason().contains("面积偏小"));
        QCOMPARE(out.histogram[255],quint32(272));
        cfg.minArea=0;cfg.maxCount=2;
        QVERIFY(inspect::analyze(src,cfg).ok());
        cfg.excludeBorder=false;
        auto tooMany=inspect::analyze(src,cfg);
        QCOMPARE(tooMany.count,3);QVERIFY(!tooMany.countOk);
        cfg.roi={.125,.125,.65,.75};
        auto roi=inspect::analyze(src,cfg);
        QCOMPARE(roi.roi,cfg.bounds(src.size()));
        QCOMPARE(roi.count,2);
        QCOMPARE(roi.items.first().box,QRect(30,20,10,10));
        QCOMPARE(roi.items.first().center,QPointF(34.5,24.5));
        auto full=inspect::maskImage(roi);
        QCOMPARE(full.size(),src.size());
        QCOMPARE(full.pixelColor(1,1),QColor(Qt::black));
        QCOMPARE(full.pixelColor(31,21),QColor(Qt::white));
        src.invertPixels();cfg.dark=true;
        auto inverse=inspect::analyze(src,cfg);
        QCOMPARE(inverse.mask,roi.mask);QVERIFY(inverse.ok());
        cfg.excludeBorder=true;cfg.roi={30./140.,.2,.6,.6};
        QCOMPARE(inspect::analyze(src,cfg).count,1);
    }
    void gridWithEqualTotal() {
        QImage src(200,80,QImage::Format_RGB32);src.fill(Qt::black);
        QPainter p(&src);p.fillRect(15,18,16,18,Qt::white);p.fillRect(48,20,16,18,Qt::white);p.end();
        inspect::Settings cfg;cfg.grid=true;cfg.rows=1;cfg.cols=2;
        const auto out=inspect::analyze(src,cfg);
        QCOMPARE(out.count,2);QVERIFY(out.countOk);
        QCOMPARE(out.missing,1);QCOMPARE(out.extra,1);QCOMPARE(out.failed(),2);
        QVERIFY(!out.ok());
        QCOMPARE(out.items.size(),3);QVERIFY(out.items[2].missing());
        QCOMPARE(out.items[2].box,QRect(100,0,100,80));
        QCOMPARE(out.items[2].key(),QString("R1C2"));
        QCOMPARE(out.items[0].reason(),QString("同位多件"));
    }
    void inspectionConfig() {
        inspect::Settings cfg=inspect::Settings::washers();
        cfg.roi={.1,.15,.75,.6};cfg.mmPerPixel=.025;
        cfg.dark=true;cfg.autoThreshold=false;cfg.threshold=155;cfg.closeRadius=4;
        auto data=inspect::serialize(cfg);
        inspect::Settings copy;
        QVERIFY(inspect::parse(data,&copy));QCOMPARE(inspect::serialize(copy),data);
        QCOMPARE(copy.bounds({1000,800}),QRect(100,120,750,480));
        QCOMPARE(copy.bounds({2000,1600}),QRect(200,240,1500,960));
        QVERIFY(!inspect::parse("{}", &copy));
        QVERIFY(!inspect::parse(lab::preset({lab::defaults("identity")}),&copy));
        QVERIFY(!inspect::parse(QByteArray(data).replace("\"rows\": 6","\"rows\": 6.4"),&copy));
        QVERIFY(!inspect::parse(QByteArray(data).replace("\"dark\": true","\"dark\": \"on\""),&copy));
        QVERIFY(!inspect::parse(QByteArray(data).replace("\"threshold\": 155","\"threshold\": 499"),&copy));
        QCOMPARE(inspect::serialize(copy),data);
        cfg.rows=59;cfg.cols=60;QVERIFY(!cfg.error().isEmpty());
        cfg.rows=1;cfg.cols=1;cfg.roi={0,0,.001,.001};
        QVERIFY(!inspect::analyze(im,cfg).error.isEmpty());
        cfg=inspect::Settings{};cfg.roi={.12,0,1,1};
        QVERIFY(inspect::serialize(cfg).isEmpty());
        cfg=inspect::Settings{};cfg.minArea=100;cfg.maxArea=20;
        QVERIFY(!cfg.error().isEmpty());
        QVERIFY(!inspect::analyze({},{}).error.isEmpty());
    }
    void masksAndFeatures() {
        QImage src(110,84,QImage::Format_RGB32);src.fill(Qt::black);
        QPainter p(&src);p.fillRect(0,0,3,3,Qt::white);
        p.fillRect(24,24,52,42,Qt::white);p.fillRect(37,37,10,10,Qt::black);
        p.fillRect(44,55,1,1,Qt::black);p.fillRect(92,33,3,3,QColor(160,160,160));p.end();
        auto filled=lab::run(src,{{"fillHoles",{127,0}}}).image;
        QCOMPARE(filled.pixelColor(38,38),QColor(Qt::white));
        QCOMPARE(filled.pixelColor(10,13),QColor(Qt::black));
        auto holes=lab::run(src,{{"fillHoles",{127,1}}}).image;
        QCOMPARE(holes.pixelColor(44,55),QColor(Qt::white));
        QCOMPARE(holes.pixelColor(24,24),QColor(Qt::black));
        auto target=lab::run(src,{{"areaFilter",{127,10,0}}}).image;
        QCOMPARE(target.pixelColor(1,1),QColor(Qt::black));
        QCOMPARE(target.pixelColor(30,30),QColor(Qt::white));
        QCOMPARE(target.pixelColor(38,38),QColor(Qt::black));
        auto band=lab::run(src,{{"grayBand",{178,155}}}).image;
        QCOMPARE(band.pixelColor(93,34),QColor(Qt::white));
        QCOMPARE(band.pixelColor(30,30),QColor(Qt::black));
        auto distances=lab::run(filled,{{"distanceMap",{100,0}}}).image;
        QVERIFY(distances.pixelColor(48,46).red()>distances.pixelColor(24,24).red());
        inspect::Settings cfg;cfg.holes=1;
        auto r=inspect::analyze(src,cfg);
        QCOMPARE(r.count,1);QCOMPARE(r.items.first().holes,1);QVERIFY(r.ok());
        cfg.minHolePixels=1;r=inspect::analyze(src,cfg);
        QCOMPARE(r.items.first().holes,2);QVERIFY(!r.ok());
        cfg.minHolePixels=12;cfg.mmPerPixel=.05;
        auto vals=inspect::measurements(r.items.first(),cfg);
        QCOMPARE(vals.size(),inspect::columns(cfg).size());
        QCOMPARE(vals.last().toDouble(),2.1);
        const auto recipe=lab::recipes().at(4).second;
        auto extracted=lab::run(lab::example(1),recipe);
        QVERIFY(extracted.error.isEmpty());
        auto result=inspect::analyze(extracted.image,inspect::Settings{});
        QCOMPARE(result.count,40);
    }
    void skippedStages() {
        lab::Pipeline flow={{"invert",{},false},{"grayscale",{}},{"rotate",{80,75},false}};
        auto saved=lab::preset(flow);
        QVERIFY(saved.contains("OpenCVLab/2"));
        lab::Pipeline copy;
        QVERIFY(lab::parse(saved,&copy));QVERIFY(copy==flow);
        QVERIFY(!lab::parse(QByteArray(saved).replace("\"enabled\": false","\"enabled\": 0"),&copy));
        QVERIFY(!lab::parse(QByteArray(saved).replace("OpenCVLab/2","OpenCVLab/1"),&copy));
        QCOMPARE(lab::run(im,copy).image,lab::run(im,{lab::defaults("grayscale")}).image);
        QVERIFY(!lab::code(flow).contains("warpAffine"));
        flow[1].enabled=false;
        QCOMPARE(lab::run(im,flow).image,im.convertToFormat(QImage::Format_BGR888));
        QVERIFY(lab::code(flow).contains("clone()"));
        flow[0].enabled=true;flow[1].enabled=true;flow[2].enabled=true;
        QVERIFY(lab::preset(flow).contains("OpenCVLab/1"));
    }
    void reportFiles() {
        auto read=[](const QString &path){
            QFile f(path);
            return f.open(QIODevice::ReadOnly)?f.readAll():QByteArray{};
        };
        QTemporaryDir reports;QVERIFY(reports.isValid());
        auto s=inspect::Settings::washers();s.mmPerPixel=.025;
        auto src=lab::example(1);
        const QImage backup=src.copy();
        auto out=inspect::analyze(src,s);
        auto result=inspect::report(reports.path(),"<file&1>",src,s,out);
        QVERIFY2(result.error.isEmpty(),qPrintable(result.error));QCOMPARE(result.ng,1);
        const QDir d(result.directory);
        QCOMPARE(read(d.filePath("inspection.json")),inspect::serialize(s));
        auto html=read(d.filePath("report.html"));
        QVERIFY(html.contains("&lt;file&amp;1&gt;"));QVERIFY(!html.contains("<file&1>"));
        QVERIFY(html.contains("R4C3"));QVERIFY(html.contains("R3C5"));
        QByteArray csv=read(d.filePath("measurements.csv"));
        QVERIFY(csv.startsWith("\xef\xbb\xbf"));QCOMPARE(csv.count("\r\n"),43);
        QVERIFY(csv.contains("mm"));QVERIFY(csv.contains("R3C5"));
        QCOMPARE(QImage(d.filePath("marked.png")).size(),src.size());
        QCOMPARE(QImage(d.filePath("mask.png")).convertToFormat(QImage::Format_Grayscale8),out.mask);
        QCOMPARE(src,backup);
        auto fail=inspect::report(reports.path(),"wrong",im,s,out);
        QVERIFY(!fail.error.isEmpty());
        const QString a=reports.filePath("=12+3.png"),b=reports.filePath("合格垫圈.png");
        QVERIFY(src.save(a));QVERIFY(lab::example(3).save(b));
        QStringList inputs={a,reports.filePath("missing-file.png"),b};
        inspect::Progress progress;
        auto batch=inspect::batch(reports.path(),inputs,s,progress);
        QVERIFY2(batch.error.isEmpty(),qPrintable(batch.error));
        QCOMPARE(batch.errors,1);QCOMPARE(batch.ok,1);QCOMPARE(batch.ng,1);
        QCOMPARE(progress.completed.load(),3);
        const QDir dest(batch.directory);
        auto index=read(dest.filePath("index.html"));
        QVERIFY(index.contains("image-0001/report.html"));
        QVERIFY(index.contains("image-0003/report.html"));
        QVERIFY(!index.contains("image-0002/report.html"));
        auto summary=read(dest.filePath("summary.csv"));
        QVERIFY(summary.contains("'=12+3.png"));QVERIFY(summary.contains("ERROR"));
        QVERIFY(dest.exists("image-0003/marked.png"));
        inspect::Progress canceled;canceled.cancel.store(true);
        auto partial=inspect::batch(reports.path(),inputs,s,canceled);
        QVERIFY(partial.canceled);QCOMPARE(canceled.completed.load(),0);
        QVERIFY(QDir(partial.directory).exists("index.html"));
        QVERIFY(batch.directory!=partial.directory);QCOMPARE(QImage(a).size(),src.size());
    }
    void guideNavigation() {
        Window w;w.show();w.activateWindow();
        QTRY_VERIFY(!w.busy());
        auto *station=w.inspection();
        auto *btn=station->findChild<QPushButton *>("guide");
        QVERIFY(btn && btn->isVisible());
        QTest::mouseClick(btn,Qt::LeftButton);
        auto *guide=w.findChild<QDialog *>("helpWindow");QVERIFY(guide);
        auto *topics=guide->findChild<QListWidget *>("helpTopics");
        auto *text=guide->findChild<QTextBrowser *>("helpContent");
        auto *search=guide->findChild<QLineEdit *>("helpSearch");
        QVERIFY(topics && search && text);
        QCOMPARE(topics->currentRow(),0);QVERIFY(text->toPlainText().contains("R3C5"));
        search->setText("Canny");QVERIFY(text->toPlainText().contains("Canny"));
        search->setText("mm");QVERIFY(text->toPlainText().contains("mm"));
        search->setText("unusedterm404");QCOMPARE(topics->currentRow(),-1);
        guide->close();
        QTRY_VERIFY(!w.findChild<QDialog *>("helpWindow"));
        station->findChild<QPushButton *>("toLab")->click();w.activateWindow();
        auto *experiment=w.findChild<QWidget *>("experiment");QVERIFY(experiment->isVisible());
        QTRY_VERIFY(w.isActiveWindow());
        QTest::keyClick(&w,Qt::Key_F1);
        QTRY_VERIFY(w.findChild<QDialog *>("helpWindow"));
        auto *other=w.findChild<QDialog *>("helpWindow");
        QCOMPARE(other->findChild<QListWidget *>("helpTopics")->currentRow(),6);
        QVERIFY(other->findChild<QTextBrowser *>("helpContent")->toPlainText().contains("processImage"));
        other->close();
    }
    void stationInteraction() {
        Window w;w.resize(1120,730);w.show();QTRY_VERIFY(!w.busy());
        auto *page=w.inspection();QVERIFY(page->isVisible());
        auto *view=page->findChild<inspect::Viewer *>();
        auto *list=page->findChild<QListWidget *>("parts");
        auto *mode=page->findChild<QComboBox *>("detectionMode");
        QVERIFY(view && list && mode);
        QVERIFY(mode->visibleRegion().boundingRect().width()>=100);
        QCOMPARE(list->count(),2);
        const auto rect=view->frame();
        QTest::mouseClick(view,Qt::LeftButton,{},(rect.topLeft()+QPointF(rect.width()/14,rect.height()/12)).toPoint());
        QCOMPARE(list->count(),42);QCOMPARE(list->currentRow(),0);
        page->findChild<QPushButton *>("onlyBad")->click();
        QCOMPARE(list->count(),2);
        auto *draw=page->findChild<QPushButton *>("drawRoi");
        draw->click();
        auto start=(rect.topLeft()+QPointF(rect.width()*.2,rect.height()*.2)).toPoint();
        auto stop=(rect.topLeft()+QPointF(rect.width()*.8,rect.height()*.8)).toPoint();
        QTest::mousePress(view,Qt::LeftButton,{},start);
        QTest::mouseMove(view,stop);QTest::mouseRelease(view,Qt::LeftButton,{},stop);
        QVERIFY(!draw->isChecked());
        QVERIFY(std::abs(page->settings().roi.width()-.6)<.01);
        QVERIFY(!page->findChild<QPushButton *>("exportReport")->isEnabled());
        QTRY_VERIFY(!page->busy());QCOMPARE(page->result().roi,page->settings().bounds({1100,960}));
        page->findChild<QPushButton *>("resetRoi")->click();
        QCOMPARE(page->settings().roi,QRectF(0,0,1,1));
        auto *hist=page->findChild<inspect::Histogram *>();
        QTest::mouseClick(hist,Qt::LeftButton,{},QPoint(hist->width()/2,16));
        QVERIFY(!page->settings().autoThreshold);
        auto *value=page->findChild<QSpinBox *>("threshold");
        value->setValue(244);value->setValue(130);
        QTRY_VERIFY(!page->busy());QCOMPARE(page->result().threshold,130);
        QCOMPARE(page->result().count,41);
        page->demo(true);QTRY_VERIFY(!page->busy());QVERIFY(page->result().ok());
        page->load(im,"custom");QTRY_VERIFY(!page->busy());QVERIFY(!page->settings().grid);
        auto cfg=inspect::Settings::washers();
        auto file=dir.filePath("检测.json");QVERIFY(inspect::saveBytes(file,inspect::serialize(cfg)).isEmpty());
        QVERIFY(w.open(file));page->load(lab::example(1),"异常");
        QTRY_VERIFY(!page->busy());QVERIFY(page->settings().grid);QCOMPARE(page->result().count,41);
        w.showInspection(false);
        QVERIFY(w.setSteps({{"resize",{50,2}},{"grayscale",{}}}));
        w.findChild<QPushButton *>("sendToInspection")->click();
        QTRY_VERIFY_WITH_TIMEOUT(!w.busy(),15000);
        QVERIFY(page->isVisible());QCOMPARE(page->result().size,QSize(550,480));
        QVERIFY(!page->settings().grid);
    }
    void flowEditing() {
        auto pipeline=lab::recipes().at(0).second;
        FlowEditor dialog(nullptr,im,pipeline);
        dialog.show();QTRY_VERIFY(!dialog.busy());
        auto *list=dialog.findChild<QListWidget *>("stageList");QVERIFY(list);
        QCOMPARE(list->count(),3);list->setCurrentRow(0);
        auto *param=dialog.findChild<QSpinBox *>("stageParam0");QVERIFY(param);
        param->setValue(4);QCOMPARE(dialog.steps().at(0).args.first(),4);
        list->item(0)->setCheckState(Qt::Unchecked);
        dialog.findChild<QPushButton *>("stepDown")->click();
        QCOMPARE(dialog.steps().at(1).id,QString("gaussian"));
        QVERIFY(!dialog.steps().at(1).enabled);
        auto *catalog=dialog.findChild<QComboBox *>("addOp");
        catalog->setCurrentIndex(catalog->findData("grayBand"));
        dialog.findChild<QPushButton *>("addStep")->click();
        QCOMPARE(dialog.steps().at(2).id,QString("grayBand"));
        dialog.findChild<QPushButton *>("deleteStep")->click();
        QCOMPARE(dialog.steps().size(),3);
        QTRY_VERIFY(!dialog.busy());
        QVERIFY(lab::valid(dialog.steps()));
        dialog.reject();
        QVERIFY(pipeline.at(0).enabled);QCOMPARE(pipeline.at(0).args.first(),2);
    }
    void chartAndRuler() {
        Window w;w.resize(1480,910);w.show();
        auto *page=w.inspection();
        QTRY_VERIFY(!page->busy());
        auto *chart=page->findChild<inspect::Distribution *>();
        auto *metric=page->findChild<QComboBox *>("chartMetric");
        auto *list=page->findChild<QListWidget *>("parts");
        QVERIFY(chart && chart->isVisible() && metric);
        for(int i=0;i<4;++i) {
            metric->setCurrentIndex(i);
            QVERIFY(!chart->grab().isNull());
        }
        QTest::mouseClick(chart,Qt::LeftButton,{},QPoint(46,56));
        QCOMPARE(list->currentRow(),0);QCOMPARE(list->count(),42);
        auto *view=page->findChild<inspect::Viewer *>();
        auto *draw=page->findChild<QPushButton *>("drawRoi");
        auto *ruler=page->findChild<QPushButton *>("ruler");
        draw->click();ruler->click();QVERIFY(!draw->isChecked());
        bool opened=false;
        QTimer::singleShot(100,&w,[&]{
            auto *d=qobject_cast<QInputDialog *>(QApplication::activeModalWidget());
            if (!d) return;
            opened=true;
            d->setDoubleValue(20.);
            d->accept();
        });
        const auto start=view->frame().center().toPoint();
        const auto end=start+QPoint(150,0);
        const double pixels=150./view->zoom();
        QTest::mousePress(view,Qt::LeftButton,{},start);
        QTest::mouseMove(view,end);QTest::mouseRelease(view,Qt::LeftButton,{},end);
        QVERIFY(opened);QVERIFY(!ruler->isChecked());
        QVERIFY(std::abs(page->settings().mmPerPixel-20./pixels)<.000001);
        QTRY_VERIFY(!page->busy());
        QCOMPARE(inspect::columns(page->settings()).size(),16);
        QCOMPARE(page->result().count,41);
        bool clicked=false;
        QTimer::singleShot(100,&w,[&]{
            auto *dialog=qobject_cast<QDialog *>(QApplication::activeModalWidget());
            if (!dialog) return;
            auto *table=dialog->findChild<QTableWidget *>("resultsTable");
            if(table && table->columnCount()==16 && table->rowCount()==42) {
                clicked=true;
                table->cellDoubleClicked(23,1);
            }
            dialog->reject();
        });
        page->findChild<QPushButton *>("measurements")->click();QVERIFY(clicked);
        QCOMPARE(list->currentRow(),23);QVERIFY(view->zoom()>1.);
    }
    void snapshot() {
        QString folder=qEnvironmentVariable("SNAPSHOT_PATH");
        if (folder.isEmpty()) return;
        QVERIFY(QDir().mkpath(folder));
        Window w;
        if (qEnvironmentVariable("TEST_EXTRA")=="dark") ui::theme(false);
        auto dims=qEnvironmentVariable("SNAPSHOT_SIZE").split('x');
        if (dims.size()==2) w.resize(dims[0].toInt(),dims[1].toInt());
        w.show();
        QTRY_VERIFY_WITH_TIMEOUT(!w.busy(),10000);
        QTest::qWait(170);
        QVERIFY(w.grab().save(folder+"/inspection.png"));
        QVERIFY(inspect::saveBytes(folder+"/washers.json",inspect::serialize(inspect::Settings::washers())).isEmpty());
        QVERIFY(inspect::saveBytes(folder+"/count.json",inspect::serialize(inspect::Settings{})).isEmpty());
        QVERIFY(lab::example(1).save(folder+"/washers-ng.png"));
        QVERIFY(lab::example(3).save(folder+"/washers-ok.png"));
        if(!QDir(folder).exists("report")) {
            auto sample=inspect::report(folder,"垫圈样本 · 异常",lab::example(1),
                inspect::Settings::washers(),w.inspection()->result());
            QVERIFY2(sample.error.isEmpty(),qPrintable(sample.error));
            QVERIFY(QDir().rename(sample.directory,folder+"/report"));
        }
        w.inspection()->findChild<QPushButton *>("guide")->click();
        auto *guide=w.findChild<QDialog *>("helpWindow");
        QVERIFY(guide);
        guide->resize(925,674);
        QTest::qWait(80);
        QVERIFY(guide->grab().save(folder+"/guide.png"));
        guide->close();
        w.inspection()->demo(true);
        QTRY_VERIFY_WITH_TIMEOUT(!w.busy(),10000);
        QTest::qWait(90);
        QVERIFY(w.grab().save(folder+"/good.png"));
        w.showInspection(false);
        QTest::qWait(130);
        QVERIFY(w.grab().save(folder+"/home.png"));
        w.findChild<QPushButton *>("compare1")->click();
        QVERIFY(w.setSteps({lab::defaults("gaussian"),lab::defaults("contours")}));
        QTRY_VERIFY_WITH_TIMEOUT(!w.busy(),10000);
        QTest::qWait(170);
        QVERIFY(w.grab().save(folder+"/flow.png"));
        FlowEditor editor(&w,lab::example(1),lab::recipes().at(4).second);
        editor.resize(1290,710);
        editor.show();
        editor.findChild<QListWidget *>("stageList")->setCurrentRow(2);
        QTRY_VERIFY_WITH_TIMEOUT(!editor.busy(),10000);
        QTest::qWait(90);
        QVERIFY(editor.grab().save(folder+"/workflow.png"));
        editor.close();
        QVERIFY(ui::logo(256).save(folder+"/app-icon.png"));
        int index=1;
        for(const auto &recipe: lab::recipes()) {
            QFile file(folder+QString("/pipeline-%1.json").arg(index++));
            QVERIFY(file.open(QIODevice::WriteOnly));
            file.write(lab::preset(recipe.second));
        }
        QFile flow(folder+"/example.json");
        QVERIFY(flow.open(QIODevice::WriteOnly));
        flow.write(lab::preset(w.steps()));
    }
private:
    QTemporaryDir dir;
    QImage im;
};
QTEST_MAIN(Tests)
#include "tests.moc"
