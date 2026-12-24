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
        w.showModbus(true);
        QTimer poll;
        QObject::connect(&poll,&QTimer::timeout,&w,[&]{
            bool ok=w.current()->state()==Session::State::Simulation && !w.current()->samples().empty();
            ok=ok && !w.modbus()->connected() && w.modbus()->dataSet().rows().size()==12 &&
                !w.modbus()->dataSet().trend(0).isEmpty();
            app.exit(ok && !w.grab().isNull() ? 0 : 2);
        });
        poll.start(180);
        QTimer::singleShot(30000,&app,[&]{app.exit(3);});
        return app.exec();
    }
    w.show();
    return app.exec();
}
