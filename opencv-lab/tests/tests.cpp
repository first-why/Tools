#include "window.h"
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
        Window w;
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
    void snapshot() {
        QString folder=qEnvironmentVariable("SNAPSHOT_PATH");
        if (folder.isEmpty()) return;
        Window w;
        if (qEnvironmentVariable("TEST_EXTRA")=="dark") ui::theme(false);
        auto dims=qEnvironmentVariable("SNAPSHOT_SIZE").split('x');
        if (dims.size()==2) w.resize(dims[0].toInt(),dims[1].toInt());
        w.show();
        QTRY_VERIFY_WITH_TIMEOUT(!w.busy(),10000);
        QTest::qWait(170);
        QVERIFY(w.grab().save(folder+"/home.png"));
        w.findChild<QPushButton *>("compare1")->click();
        QVERIFY(w.setSteps({lab::defaults("gaussian"),lab::defaults("contours")}));
        QTRY_VERIFY_WITH_TIMEOUT(!w.busy(),10000);
        QTest::qWait(170);
        QVERIFY(w.grab().save(folder+"/flow.png"));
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
