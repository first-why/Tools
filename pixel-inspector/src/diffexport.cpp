#include "diffexport.h"
#include "diffview.h"
#include "ui.h"
#include <QDateTime>
#include <QDir>
#include <QFileInfo>
#include <QSaveFile>
namespace pi {
namespace {
QString n(int value) {return QString::number(value);}
QString f(double value) {return QString::number(value,'f',4);}
QString csv(QStringList cells) {
    for(auto &s:cells) {
        const auto value=s.trimmed();
        if(!value.isEmpty() && QString("=+-@").contains(value.front())) s.prepend('\'');
        s='"'+s.replace("\"","\"\"")+'"';
    }
    return cells.join(',')+"\r\n";
}
QByteArray bom(const QString &s) {return QByteArray("\xef\xbb\xbf")+s.toUtf8();}
QString row(const QStringList &values,bool heading=false) {
    QString out="<tr>";
    for(auto &v:values) out+=heading?"<th>"+v.toHtmlEscaped()+"</th>":"<td>"+v.toHtmlEscaped()+"</td>";
    return out+"</tr>\n";
}
QString start(const QString &title) {
    return QString::fromUtf8(R"doc(<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>PixelInspector · 图像对比</title>
<style>body{font:15px/1.65 system-ui,"Microsoft YaHei",sans-serif;color:#222d3b;max-width:1180px;padding:2% 4%;margin:auto}
header{font-weight:600;color:#50637a;border-bottom:1px solid #dce4ec;padding-bottom:10px}h1{font-size:24px;overflow-wrap:anywhere}
h2{font-size:18px;margin:24px 0 8px}a{color:#355f8b;text-underline-offset:3px}img{max-width:100%;max-height:74vh;display:block;margin:14px auto}
table{border-collapse:collapse;font-size:14px;width:100%;text-align:left;font-variant-numeric:tabular-nums}
th,td{white-space:nowrap;border-bottom:1px solid #dde3ed;padding:7px 10px}th{background:#f2f5f8}
section{overflow:auto}small{color:#5c697a}b{padding:3px 10px;border-radius:5px}.ng{background:#fff0e7;color:#a34622}.ok{background:#e5f6ed;color:#176653}
@media print{table{font-size:8pt}section{overflow:visible}td,th{white-space:normal;padding:2pt}img{max-height:45vh}nav{display:none}tr{break-inside:avoid}}
</style><body><header>PixelInspector 1.1.0　/　差异检测　)doc")+
        QDateTime::currentDateTime().toString("yyyy-MM-dd HH:mm:ss")+"</header><h1>"+title.toHtmlEscaped()+"</h1>";
}
QString create(const QString &root,const QString &prefix) {
    QDir d(root);
    QString base=prefix+QDateTime::currentDateTime().toString("-yyyyMMdd-HHmmss-zzz");
    for(int i=0;i<80;++i) {
        auto key=i?base+"-"+n(i):base;
        if(d.mkdir(key)) return d.absoluteFilePath(key);
        if(!d.exists(key)) break;
    }
    return {};
}
QString savePng(const QDir &dir,const QString &file,const QImage &im) {
    QSaveFile output(dir.filePath(file));
    if(im.isNull() || !output.open(QIODevice::WriteOnly) || !im.save(&output,"PNG") || !output.commit())
        return file+" 写入失败，"+output.errorString();
    return {};
}
QString write(const QDir &dir,const QString &a,const QString &b,const Recipe &r,const Comparison &out) {
    if(!out.error.isEmpty()) return out.error;
    if(!out.all.count || out.regions.size()!=std::max(1,int(r.zones.size())) || out.mask.size()!=r.size)
        return "没有有效的差异检测结果";
    auto error=writeBytes(dir.filePath("comparison.json"),encodeRecipe(r));
    if(error.isEmpty()) error=savePng(dir,"difference.png",out.delta);
    if(error.isEmpty()) error=savePng(dir,"mask.png",out.mask);
    if(error.isEmpty()) error=savePng(dir,"marked.png",marked(out,r));
    if(!error.isEmpty()) return error;
    auto html=start("A　"+a+"　 /　B　"+b);
    html+=(out.ok(r)?"<p><b class='ok'>OK</b>":"<p><b class='ng'>NG</b>")+QString("　变化 %1 px　·　变化率 %2%　·　%3 处变化　·　最大差值 %4</p>")
        .arg(out.all.changed).arg(f(out.all.rate())).arg(out.spots.size()).arg(out.all.peak);
    html+=QString("<small>%1 × %2　·　%3 bit　·　%4　·　差值 ≥ %5　·　最小面积 %6 px²　·　容许 %7 px　·　偏移 (%8, %9)</small>")
        .arg(r.size.width()).arg(r.size.height()).arg(r.bits).arg(r.color?"最大通道差":"灰度绝对差")
        .arg(r.threshold).arg(r.minArea).arg(r.allowed).arg(r.shift.x()).arg(r.shift.y());
    html+=R"doc(<nav><a href="difference.png">原始差值</a>　<a href="mask.png">掩膜</a>　<a href="regions.csv">分区数据</a>　<a href="changes.csv">变化明细</a>　<a href="comparison.json">方案</a></nav>
<a href="marked.png"><img src="marked.png" alt="差异标注"></a><h2>区域测量</h2><section><table>)doc";
    const QStringList regionHead={"检测区","有效像素","阈值命中","过滤后变化","变化率 %","峰值","MAE","RMSE","PSNR dB"};
    QString regions=csv(regionHead);
    html+=row(regionHead,true);
    const auto region=[&](const QString &title,const Metrics &m){
        QStringList cells={title,n(m.count),n(m.above),n(m.changed),f(m.rate()),n(m.peak),f(m.mae()),f(m.rmse()),m.psnr(r.bits)};
        html+=row(cells);regions+=csv(cells);
    };
    region("合计（去重）",out.all);
    for(int i=0;i<r.zones.size();++i) region(r.zones[i].name,out.regions[i]);
    html+="</table></section><h2>变化明细</h2><section><table>";
    const QStringList changeHead={"编号","左上 X","左上 Y","宽","高","面积 px²","均值","峰值","峰值 X","峰值 Y"};
    QString changes=csv(changeHead);
    html+=row(changeHead,true);
    for(int i=0;i<out.spots.size();++i) {
        const auto &s=out.spots[i];
        QStringList cells={n(i+1),n(s.rect.x()),n(s.rect.y()),n(s.rect.width()),n(s.rect.height()),n(s.count),
            f(double(s.sum)/s.count),n(s.peak),n(s.peakAt.x()),n(s.peakAt.y())};
        changes+=csv(cells);html+=row(cells);
    }
    html+="</table></section><p><small>坐标以 A 左上角为原点。重叠区域在合计中只计算一次。误差指标按过滤前的有效像素计算。</small></p></body></html>\n";
    error=writeBytes(dir.filePath("regions.csv"),bom(regions));
    if(error.isEmpty()) error=writeBytes(dir.filePath("changes.csv"),bom(changes));
    if(error.isEmpty()) error=writeBytes(dir.filePath("report.html"),html.toUtf8());
    return error;
}
}
QString writeBytes(const QString &path,const QByteArray &bytes) {
    QSaveFile f(path);
    if(bytes.isEmpty() || !f.open(QIODevice::WriteOnly) || f.write(bytes)!=bytes.size() || !f.commit())
        return QFileInfo(path).fileName()+" 写入失败，"+f.errorString();
    return {};
}
Exported exportResult(const QString &parent,const QString &a,const QString &b,const Recipe &r,const Comparison &out) {
    Exported result;
    result.folder=create(parent,"Compare");
    result.error=result.folder.isEmpty()?"无法创建报告目录":write(QDir(result.folder),a,b,r,out);
    if(result.error.isEmpty()) out.ok(r)?++result.passed:++result.failed;
    return result;
}
// Command line contract: 0 all OK, 1 at least one NG, 2 invalid input,
// 3 one or more processing or write errors (takes precedence over NG).
int runBatch(const QStringList &args,QString *message) {
    if (!message) return 2;
    if (args.size()<4) {
        *message="PixelInspector --batch A.png comparison.json output-dir B1.png [B2.png ...]";
        return 2;
    }
    Recipe r;
    QFile plan(args[1]);
    if (!plan.open(QIODevice::ReadOnly) || !decodeRecipe(plan.read(512*1024+1),&r)) {
        *message="无法读取对比方案  "+args[1];return 2;
    }
    if (!QDir(args[2]).exists() || args[2].trimmed().isEmpty()) {
        *message="请选择已有的输出目录";return 2;
    }
    QString error;
    const auto a=ui::read(args[0],&error);
    if (a.isNull() || r.size!=a.size() || r.bits!=(deep(a)?16:8)) {
        *message=error.isEmpty()?"参考图尺寸或位深与方案不符":error;
        return 2;
    }
    Job job;
    const auto result=batchCompare(args[2],a,QFileInfo(args[0]).fileName(),args.mid(3),r,job);
    if (!result.error.isEmpty()) {*message=result.error;return 3;}
    *message=QDir(result.folder).absoluteFilePath("index.html");
    if (result.errors) return 3;
    return result.failed?1:0;
}
Exported batchCompare(const QString &parent,const QImage &a,const QString &name,
                      const QStringList &paths,const Recipe &r,Job &progress) {
    Exported result;
    if(paths.isEmpty() || a.isNull() || !r.error().isEmpty()) {result.error="请检查参考图、方案与输入列表";return result;}
    result.folder=create(parent,"Batch");
    if(result.folder.isEmpty()) {result.error="无法创建汇总目录";return result;}
    QDir dir(result.folder);
    result.error=writeBytes(dir.filePath("comparison.json"),encodeRecipe(r));
    if(!result.error.isEmpty()) return result;
    const QStringList heading={"报告","待测图","结论","变化像素","变化率 %","变化处数","最大差值","MAE","RMSE","错误"};
    QString data=csv(heading),body=row(heading,true);
    for(int i=0;i<paths.size();++i) {
        if(progress.stop.load()) {result.canceled=true;break;}
        const QString key=QString("sample-%1").arg(i+1,4,10,QChar('0'));
        auto title=QFileInfo(paths.at(i)).fileName();
        QString error;
        const auto image=ui::read(paths.at(i),&error);
        Comparison out;
        if(error.isEmpty()) {
            out=compare(a,image,r);error=out.error;
            if(error.isEmpty()) error=dir.mkdir(key)?write(QDir(dir.filePath(key)),name,title,r,out):"无法写入子目录";
        }
        QStringList fields={key,title};
        if(error.isEmpty()) {
            bool ok=out.ok(r);
            ok?++result.passed:++result.failed;
            fields<<(ok?"OK":"NG")<<n(out.all.changed)<<f(out.all.rate())<<n(int(out.spots.size()))
                <<n(out.all.peak)<<f(out.all.mae())<<f(out.all.rmse())<<"";
        } else {
            ++result.errors;
            fields<<"ERROR"<<""<<""<<""<<""<<""<<""<<error;
        }
        auto line=row(fields);
        if(error.isEmpty()) line.replace(line.indexOf(key),key.size(),"<a href='"+key+"/report.html'>"+key+"</a>");
        body+=line;data+=csv(fields);
        progress.done.store(i+1);
    }
    QString html=start("批量对比　·　"+name)+(result.canceled?"已取消　":"")+
        QString("合格 %1　·　不合格 %2　·　错误 %3").arg(result.passed).arg(result.failed).arg(result.errors)+
        "<p><a href='summary.csv'>汇总 CSV</a></p><section><table>"+body+"</table></section></body></html>\n";
    result.error=writeBytes(dir.filePath("summary.csv"),bom(data));
    if(result.error.isEmpty()) result.error=writeBytes(dir.filePath("index.html"),html.toUtf8());
    return result;
}
}
