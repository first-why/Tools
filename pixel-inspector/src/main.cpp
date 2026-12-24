#include "ui.h"
#include "window.h"
#include "diffexport.h"
#include <cstdio>
#include <QImageReader>
#include <QTimer>

int main(int argc, char **argv) {
#if QT_VERSION < QT_VERSION_CHECK(6,0,0)
    QApplication::setAttribute(Qt::AA_EnableHighDpiScaling);
    QApplication::setAttribute(Qt::AA_UseHighDpiPixmaps);
#endif
    QApplication app(argc, argv);
    ui::init(ui::product());
    const auto args=app.arguments().mid(1);
    if (args.value(0)=="--batch") {
        QString message;
        const int code=pi::runBatch(args.mid(1),&message);
        std::fprintf(code>1?stderr:stdout,"%s\n",message.toUtf8().constData());
        return code;
    }
    Window w;
    ui::compact(&w);
    if (app.arguments().contains("--self-test")) {
        w.setAttribute(Qt::WA_DontShowOnScreen);
        w.show();
        QTimer poll;
        QObject::connect(&poll,&QTimer::timeout,&w,[&]{
            if (w.busy()) return;
            auto formats=QImageReader::supportedImageFormats();
            bool ok=w.diff()->result().spots.size()==2 && w.results().count>0 && formats.contains("jpeg") && formats.contains("tiff");
            app.exit(ok && !w.grab().isNull() ? 0 : 2);
        });
        poll.start(180);
        QTimer::singleShot(30000,&app,[&]{app.exit(3);});
        return app.exec();
    }
    w.show();
    if(!args.isEmpty()) {
        if (args.size()==1 && args.first()=="--analyze") w.showComparison(false);
        else if (w.open(args.first(),0)) {
            if (args.size()>=2) w.open(args[1],1);
            else if(!args[0].endsWith(".json",Qt::CaseInsensitive)) w.showComparison(false);
            if(args.size()>2 && args[2].endsWith(".json",Qt::CaseInsensitive)) w.open(args[2]);
        }
    }
    return app.exec();
}
