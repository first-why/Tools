#include "report.h"
#include "inspectionview.h"
#include "ui.h"
#include <QDateTime>
#include <QDir>
#include <QFileInfo>
#include <QSaveFile>

namespace inspect {
namespace {
QString number(double value,int digits=2) {return QString::number(value,'f',digits);}
QString num(int value) {return QString::number(value);}
QString range(int min,int max) {return num(min)+" – "+(max?num(max):"不限");}
QString csvLine(QStringList data) {
    for (auto &v:data) {
        auto plain=v.trimmed();
        if (!plain.isEmpty() && QString("=+-@").contains(plain.at(0))) v.prepend('\'');
        v='"'+v.replace("\"","\"\"")+'"';
    }
    return data.join(',')+"\r\n";
}
QString row(const QStringList &data,QString tag="td",QString style={}) {
    QString out="<tr class=\""+style+"\">";
    for (auto &v:data) out+="<"+tag+">"+v.toHtmlEscaped()+"</"+tag+">";
    return out+"</tr>\n";
}
QString start(const QString &title) {
    return QString::fromUtf8(R"html(<!doctype html>
<html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>)html")+title.toHtmlEscaped()+QString::fromUtf8(R"html( · OpenCVLab</title>
<style>
*{box-sizing:border-box}body{margin:0 auto;padding:32px 4%;max-width:1250px;font:15px/1.6 system-ui,"Microsoft YaHei",sans-serif;color:#202b3a}
header{font-weight:650;border-bottom:1px solid #dde3ea;padding-bottom:13px;letter-spacing:.03em}
small,footer{color:#647384;font-size:13px}h1{font-size:28px;margin-bottom:6px;overflow-wrap:anywhere}h2{font-size:18px;margin:24px 0 10px}
p{margin:6px 0 12px}img{max-width:100%;max-height:82vh;display:block;margin:auto;border-radius:6px}
a{color:#335f8e;text-underline-offset:3px}section{overflow-x:auto}
table{border-collapse:collapse;font-size:13px;text-align:left;width:100%;font-variant-numeric:tabular-nums}
td,th{padding:7px 9px;white-space:nowrap;border-bottom:1px solid #e8ecf1}th{background:#f1f4f8}
.ng{color:#a33a23;background:#fff4ee}.ok{color:#12735e;background:#edf9f5}
b{border-radius:6px;padding:3px 10px}footer{padding-top:22px}nav{margin:16px 0}
@media print{body{padding:0}nav{display:none}section{overflow:visible}table{font-size:8pt}
td,th{padding:2pt;white-space:normal}img{max-height:48vh}tr{break-inside:avoid}}
</style><body><header>OpenCVLab &nbsp; / &nbsp; 工业检测 &nbsp; &nbsp; <small>)html")
        +QDateTime::currentDateTime().toString("yyyy-MM-dd HH:mm:ss")+"</small></header><h1>"+title.toHtmlEscaped()+"</h1>\n";
}
const QString end="<footer>OpenCVLab 1.1.0 · 按当前规则自动判定，请结合原图复核。坐标从原图左上角 (0, 0) 起算。</footer></body></html>\n";
QByteArray bom(const QString &text) {return QByteArray("\xef\xbb\xbf")+text.toUtf8();}
QString folder(const QDir &parent,const QString &prefix) {
    const auto name=prefix+QDateTime::currentDateTime().toString("-yyyyMMdd-HHmmss-zzz");
    for (int i=0;i<99;++i) {
        auto candidate=name+(i?"-"+num(i):QString{});
        if (parent.mkdir(candidate)) return parent.absoluteFilePath(candidate);
        if (!parent.exists(candidate)) break;
    }
    return {};
}
QString png(const QDir &dir,const QString &name,const QImage &image) {
    QSaveFile file(dir.filePath(name));
    if (image.isNull()) return "生成 "+name+" 失败";
    if (!file.open(QIODevice::WriteOnly) || !image.save(&file,"PNG") || !file.commit())
        return "写入 "+name+" 失败，"+file.errorString();
    return {};
}
QString describe(const Settings &s,const Result &r) {
    QString segment=s.autoThreshold?"自动 Otsu":"手动";
    QString expected=s.grid?num(s.rows)+" 行 × "+num(s.cols)+" 列，每格 1 件":"允许数量 "+range(s.minCount,s.maxCount);
    return "<p>"+expected+" &nbsp; · &nbsp; 检出 "+num(r.count)+" &nbsp; · &nbsp; 合格 "+num(r.passed)+
        " &nbsp; · &nbsp; 不合格 "+num(r.failed())+" &nbsp; · &nbsp; 缺件 "+num(r.missing)+" &nbsp; · &nbsp; 多件 "+num(r.extra)+
        "</p><small>原图 "+dimensions(QRect(QPoint(),r.size))+" px &nbsp; · &nbsp; 检测区 ("+num(r.roi.x())+", "+num(r.roi.y())+
        ") "+dimensions(r.roi)+" px &nbsp; · &nbsp; "+(s.dark?"暗目标":"亮目标")+" / "+segment+" "+num(r.threshold)+
        " &nbsp; · &nbsp; 开 / 闭半径 "+num(s.openRadius)+" / "+num(s.closeRadius)+" px &nbsp; · &nbsp; 忽略小于 "+num(s.minPixels)+
        " px²"+(s.excludeBorder?" 及触边区域":"")+"<br>面积 "+range(s.minArea,s.maxArea)+" px² &nbsp; · &nbsp; 最低圆度 "+
        num(s.minRoundness)+"% &nbsp; · &nbsp; 孔数 "+(s.holes<0?"不限":num(s.holes))+"（轮廓面积 ≥ "+num(s.minHolePixels)+
        " px²） &nbsp; · &nbsp; "+(s.mmPerPixel>0?number(s.mmPerPixel,6)+" mm/px":"未标定")+
        " &nbsp; · &nbsp; 过滤 "+num(r.ignored)+" 个区域 &nbsp; · &nbsp; 检测 "+number(r.ms)+" ms</small>";
}
QString writeReport(const QDir &dir,const QString &name,const QImage &image,const Settings &s,const Result &r) {
    if (!r.error.isEmpty()) return r.error;
    if (image.isNull() || r.mask.isNull() || r.size!=image.size() || s.bounds(r.size)!=r.roi) return "检测结果与图像不匹配";
    auto error=saveBytes(dir.filePath("inspection.json"),serialize(s));
    if (error.isEmpty()) error=png(dir,"marked.png",annotated(image,r,s));
    if (error.isEmpty()) error=png(dir,"mask.png",maskImage(r));
    if (!error.isEmpty()) return error;
    auto csv=csvLine(columns(s));
    auto html=start(name)+"<p><b class=\""+(r.ok()?"ok":"ng")+"\">"+r.verdict()+"</b> &nbsp; "+r.summary(s)+"</p>"+
        describe(s,r)+R"html(
<nav><a href="marked.png">标注原图</a> &nbsp; <a href="mask.png">二值掩膜</a> &nbsp; <a href="measurements.csv">测量数据</a> &nbsp; <a href="inspection.json">检测方案</a></nav>
<a href="marked.png"><img src="marked.png" alt="检测标注"></a><h2>逐件测量</h2><section><table><thead>)html"+
        row(columns(s),"th")+"</thead><tbody>\n";
    for (auto &part:r.items) {
        auto cells=measurements(part,s);
        html+=row(cells,"td",part.ok()?"":"ng");
        csv+=csvLine(cells);
    }
    html+="</tbody></table></section>"+end;
    error=saveBytes(dir.filePath("measurements.csv"),bom(csv));
    if (error.isEmpty()) error=saveBytes(dir.filePath("report.html"),html.toUtf8());
    return error;
}
}

QStringList columns(const Settings &s) {
    QStringList c={"位置","结论","说明","中心 X","中心 Y","面积 px²","外周长 px","宽 px","高 px","圆度 %","孔数","平均灰度"};
    if (s.mmPerPixel>0) c<<"面积 mm²"<<"外周长 mm"<<"宽 mm"<<"高 mm";
    return c;
}
QStringList measurements(const Item &p,const Settings &s) {
    QStringList v={p.key(),p.ok()?"OK":"NG",p.reason()};
    if (!p.missing()) {
        v<<number(p.center.x())<<number(p.center.y())<<num(p.area)<<number(p.perimeter)<<num(p.box.width())
            <<num(p.box.height())<<number(p.roundness*100,1)<<num(p.holes)<<number(p.mean);
        double mm=s.mmPerPixel;
        if (mm>0) v<<number(p.area*mm*mm,6)<<number(p.perimeter*mm,6)<<number(p.box.width()*mm,6)<<number(p.box.height()*mm,6);
    } else while(v.size()<columns(s).size()) v<<QString{};
    return v;
}

QString saveBytes(const QString &path,const QByteArray &data) {
    QSaveFile file(path);
    if (data.isEmpty() || !file.open(QIODevice::WriteOnly) ||
        file.write(data)!=data.size() || !file.commit())
        return "无法写入 "+QFileInfo(path).fileName()+"，"+file.errorString();
    return {};
}
QString Export::message() const {
    if (!error.isEmpty()) return error;
    return (canceled?"已取消，保留已完成的结果。":"已完成。")+QString("合格 %1 张，不合格 %2 张，错误 %3 张。").arg(ok).arg(ng).arg(errors);
}
Export report(const QString &parent,const QString &name,const QImage &image,const Settings &s,const Result &r) {
    Export out;
    if (!r.error.isEmpty()) {out.error=r.error;return out;}
    out.directory=folder(QDir(parent),"Inspection");
    if (out.directory.isEmpty()) {out.error="无法创建报告目录";return out;}
    out.error=writeReport(QDir(out.directory),name,image,s,r);
    if (out.error.isEmpty()) r.ok()?++out.ok:++out.ng;
    return out;
}
Export batch(const QString &parent,const QStringList &paths,const Settings &s,Progress &progress) {
    Export out;
    out.error=s.error();
    if (!out.error.isEmpty()) return out;
    if (paths.isEmpty()) {out.error="未选择输入文件";return out;}
    out.directory=folder(QDir(parent),"Batch");
    if (out.directory.isEmpty()) {out.error="无法创建批次目录";return out;}
    const QDir root(out.directory);
    out.error=saveBytes(root.filePath("inspection.json"),serialize(s));
    if (!out.error.isEmpty()) return out;
    QStringList headings={"编号","图像","结论","检出","合格","不合格","缺件","多件","阈值","说明"};
    QString csv=csvLine(headings),table;
    for(int i=0;i<paths.size();++i) {
        if(progress.cancel.load()) {out.canceled=true;break;}
        const auto &path=paths.at(i);
        const auto name=QFileInfo(path).fileName();
        const auto key=QString("image-%1").arg(i+1,4,10,QLatin1Char('0'));
        QString error;
        auto image=ui::read(path,&error);
        Result r;
        if (error.isEmpty()) {
            r=analyze(image,s);error=r.error;
            if (error.isEmpty()) {
                if (root.mkdir(key)) error=writeReport(QDir(root.filePath(key)),name,image,s,r);
                else error="无法创建输出目录";
            }
        }
        QStringList fields={key,name};
        if (error.isEmpty()) {
            fields<<r.verdict()<<num(r.count)<<num(r.passed)<<num(r.failed())<<num(r.missing)
                <<num(r.extra)<<num(r.threshold)<<r.summary(s);
            r.ok()?++out.ok:++out.ng;
        } else {
            ++out.errors;
            fields<<"ERROR"<<""<<""<<""<<""<<""<<""<<error;
        }
        csv+=csvLine(fields);
        auto tr=row(fields,"td",error.isEmpty() && r.ok()?"":"ng");
        if (error.isEmpty()) {
            // Only the program-generated subdirectory may become a link.
            tr.replace(tr.indexOf(key),key.size(),"<a href=\""+key+"/report.html\">"+key+"</a>");
        }
        table+=tr;
        progress.completed.store(i+1);
    }
    QString html=start("批量检测汇总")+"<p>"+out.message()+"</p>"+
        "<nav><a href=\"summary.csv\">汇总 CSV</a> &nbsp; <a href=\"inspection.json\">检测方案</a></nav>"
        "<section><table><thead>"+row(headings,"th")+"</thead><tbody>"+table+"</tbody></table></section>"+end;
    out.error=saveBytes(root.filePath("summary.csv"),bom(csv));
    if(out.error.isEmpty()) out.error=saveBytes(root.filePath("index.html"),html.toUtf8());
    return out;
}
}
