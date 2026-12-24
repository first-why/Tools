// Optional build-time verification. Generate a translation unit containing every
// exported function, then build it with the same OpenCV as the application.
#include "algorithms.h"
#include <QFile>
#include <QTextStream>

int main(int argc, char **argv) {
    if (argc!=2) return 1;
    QFile file(QString::fromLocal8Bit(argv[1]));
    if (!file.open(QIODevice::WriteOnly | QIODevice::Truncate)) return 2;
    QTextStream out(&file);
    QVector<lab::Pipeline> cases;
    for (const auto &op: lab::all()) cases.push_back({lab::defaults(op.id)});
    for (const auto &recipe : lab::recipes()) cases.push_back(recipe.second);
    cases.push_back({lab::defaults("gaussian"),lab::defaults("canny"),lab::defaults("morph_close"),lab::defaults("contours")});
    cases.push_back({{"adjust",{105,-20}},{"gamma",{85}},{"resize",{60,2}},{"sobel",{1,120}}});
    cases.push_back({{"binary",{110,0}},{"sobel",{1,120},false}});
    cases.push_back({{"invert",{},false}});
    cases.push_back({{"resize",{60,1},false},{"grayscale",{}},{"invert",{},false},{"median",{3}}});
    out << "#include \"algorithms.h\"\n#include <iostream>\n";
    for (int i=0;i<cases.size();++i)
        out<<lab::code(cases[i]).replace("processImage(",QString("test_%1(").arg(i));
    out<<R"check(
int main() {
    cv::setNumThreads(1);
    cv::Mat sample(177,219,CV_8UC3);
    cv::randu(sample,0,256);
    const cv::Mat backup = sample.clone();
    const auto image = lab::toImage(sample);
    auto matches = [&](const char *name, const QByteArray &recipe, cv::Mat (*fn)(const cv::Mat &)) {
        lab::Pipeline chain;
        if (!lab::parse(QByteArray::fromBase64(recipe),&chain)) return false;
        cv::setRNGSeed(77);
        const auto expected=lab::run(image,chain);
        cv::setRNGSeed(77);
        const auto result=fn(sample);
        const auto actual=lab::toImage(result);
        if (!expected.error.isEmpty() || actual!=expected.image || cv::norm(sample,backup,cv::NORM_INF)!=0) {
            std::cerr<<"Mismatch: "<<name<<"\n";
            return false;
        }
        return true;
    };
)check";
    for (int i=0;i<cases.size();++i)
        out<<"    if (!matches(\""<<cases[i].last().id<<"\", \""<<lab::preset(cases[i]).toBase64()<<"\", &test_"<<i<<")) return "<<i+1<<";\n";
    out<<"    std::cout<<\"Verified "<<cases.size()<<" generated C++ functions\\n\";\n    return 0;\n}\n";
    out.flush();
    return file.error()==QFile::NoError ? 0 : 3;
}
