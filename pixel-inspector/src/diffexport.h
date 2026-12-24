#pragma once
#include "comparison.h"

namespace pi {
struct Exported {
    QString folder,error;
    int passed=0,failed=0,errors=0;
    bool canceled=false;
};
struct Job {
    std::atomic_bool stop{false};
    std::atomic_int done{0};
};
QString writeBytes(const QString &path,const QByteArray &bytes);
int runBatch(const QStringList &args,QString *message);
Exported exportResult(const QString &parent,const QString &a,const QString &b,const Recipe &r,const Comparison &out);
Exported batchCompare(const QString &parent,const QImage &a,const QString &name,
                      const QStringList &paths,const Recipe &r,Job &progress);
}
