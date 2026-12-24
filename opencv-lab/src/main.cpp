#include "ui.h"
#include "window.h"
#include <QImageReader>
#include <QTimer>

int main(int argc, char **argv) {
#if QT_VERSION < QT_VERSION_CHECK(6,0,0)
    QApplication::setAttribute(Qt::AA_EnableHighDpiScaling);
    QApplication::setAttribute(Qt::AA_UseHighDpiPixmaps);
#endif
    QApplication app(argc, argv);
    ui::init(ui::product());
    Window w;
    ui::compact(&w);
    if (app.arguments().contains("--self-test")) {
        w.setAttribute(Qt::WA_DontShowOnScreen);
        w.show();
        QTimer poll;
        QObject::connect(&poll,&QTimer::timeout,&w,[&]{
            if (w.busy()) return;
            auto formats=QImageReader::supportedImageFormats();
            const auto inspection=w.inspection()->result();
            bool ok=inspection.count==41 && inspection.passed==40 && inspection.missing==1 &&
                    !w.result().image.isNull() && formats.contains("jpeg") && formats.contains("tiff");
            app.exit(ok && !w.grab().isNull() ? 0 : 2);
        });
        poll.start(180);
        QTimer::singleShot(30000,&app,[&]{app.exit(3);});
        return app.exec();
    }
    w.show();
    for (const auto &arg:app.arguments().mid(1)) {
        if (arg=="--lab") w.showInspection(false);
        else if (arg=="--inspect") w.showInspection(true);
        else if (!arg.startsWith("--")) w.open(arg);
    }
    return app.exec();
}
