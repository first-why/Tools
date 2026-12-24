#pragma once
#include "inspection.h"
#include <atomic>

namespace inspect {
struct Progress {
    std::atomic_bool cancel{false};
    std::atomic_int completed{0};
};
struct Export {
    QString directory,error;
    bool canceled=false;
    int ok=0,ng=0,errors=0;
    QString message() const;
};
QStringList columns(const Settings &s);
QStringList measurements(const Item &part,const Settings &s);
QString saveBytes(const QString &path,const QByteArray &data);
Export report(const QString &parent,const QString &title,const QImage &image,const Settings &s,const Result &out);
Export batch(const QString &parent,const QStringList &paths,const Settings &s,Progress &progress);
}
