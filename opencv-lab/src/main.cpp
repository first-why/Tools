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
            bool ok=!w.result().image.isNull() && formats.contains("jpeg") && formats.contains("tiff");
            app.exit(ok && !w.grab().isNull() ? 0 : 2);
        });
        poll.start(180);
        QTimer::singleShot(30000,&app,[&]{app.exit(3);});
        return app.exec();
    }
    w.show();
    if (app.arguments().size() > 1) w.open(app.arguments().at(1));
    return app.exec();
}
