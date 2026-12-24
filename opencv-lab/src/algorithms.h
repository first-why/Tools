#pragma once
#include <QImage>
#include <QJsonObject>
#include <QStringList>
#include <QVector>
#include <opencv2/core.hpp>

namespace lab {
struct Param {
    QString name, variable;
    int min, max, initial;
    QStringList options = {};
};
using Fn = cv::Mat (*)(const cv::Mat &, const std::vector<int> &);
struct Op {
    QString id, group, title, about;
    QVector<Param> params;
    Fn evaluate;
};
struct Step {
    QString id;
    QVector<int> args;
    bool enabled=true;
    bool operator==(const Step &other) const { return id==other.id && args==other.args && enabled==other.enabled; }
};
using Pipeline = QVector<Step>;
struct Result {
    QImage image;
    QString error;
    double ms=0;
};
const QVector<Op> &all();
const QVector<QPair<QString,Pipeline>> &recipes();
const Op *find(const QString &id);
Step defaults(const QString &id);
bool valid(const Pipeline &steps);
QByteArray preset(const Pipeline &steps);
bool parse(const QByteArray &json, Pipeline *out);
QString code(const Pipeline &steps);
cv::Mat bgr(const QImage &src);
QImage toImage(const cv::Mat &m);
Result run(const QImage &input, const Pipeline &steps);
QImage example(int kind=0);
}
