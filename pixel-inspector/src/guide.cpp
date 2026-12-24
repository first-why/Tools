#include "guide.h"
#include "ui.h"
#include <QDialog>
#include <QLineEdit>
#include <QListWidget>
#include <QShortcut>
#include <QTextBrowser>
#include <QTextCursor>

namespace ui {
namespace {
struct Chapter {QString title,description,body;};
QVector<Chapter> topics() {
    return {
        {"差异检测","用参考图 A 检查待测图 B，先从示例电路板开始。",R"help(
<h3>01　找到两处变化</h3><p>选择顶部「示例 → 电路板 · 两处差异」。程序会找出芯片表面的划痕和右侧缺少的引脚。点右侧变化记录查看 A、B 的局部图，双击记录或点「定位」放大。按 F 返回全图。</p>
<h3>02　判断差异是否真实</h3><p>切换「滑动对比」，拖动分界线看同一位置。切回「差异标注」，橙色表示 B 更亮或等亮，青色表示 B 更暗。颜色由灰度方向决定。选择「两图一致」对照零差异的结果。</p>
<h3>03　换成自己的图</h3><p>先点「参考 A」，再点「待测 B」。也可一次拖入两张图，或单独拖一张替换 B。更换 A 会清空 B 和原方案。两图需具有相同像素尺寸和通道位深。</p>
<h3>04　复核原始像素</h3><p>选中变化后点「在像素分析中查看」，两张图会放大到峰值附近。主画布探针按同一原始坐标读数。使用过平移时，请在差异页底部核对 A、B 各自的坐标及灰度。</p>)help"},
        {"差值与判定","把原始差值、阈值命中和过滤后变化分开查看。",R"help(
<h3>如何选择指标</h3><p>「灰度绝对差」按两像素灰度之差的绝对值比较。「RGB 最大通道差」在红、绿、蓝三个绝对差中取最大值，可发现亮度相近的色差。忽略透明通道。8 位阈值范围 1 至 255，16 位为 1 至 65535。</p>
<h3>判定过程</h3><p>差值大于或等于阈值即为命中。按八邻域把相连的命中像素合并，过滤面积小于「最小面积」的区域。保留像素总数不超过「容许变化」即为 OK。单独提高容许值只改变结论，保留变化明细。</p>
<h3>统计值</h3><p>MAE 是原始绝对差的均值，RMSE 是均方根误差，PSNR 使用当前位深峰值与 RMSE 之比计算，完全相同时为 ∞。RGB 模式按最大通道差计算上述指标。变化率为过滤后变化像素数除以有效像素数。</p>
<h3>图层</h3><p>「原始差值」保留阈值过滤前的数值。「二值掩膜」中白色代表保留的变化，其他位置为黑色。检测范围外的差值图填零。</p>)help"},
        {"多区域测量","在同一张图上检查多个部位，复用位置和参数。",R"help(
<h3>创建 ROI</h3><p>在「检测区域」选矩形，按住左键拖动。多边形逐点单击，右键或双击闭合。绘制完成自动回到漫游，按 Esc 可取消未完成的轮廓。最多 64 个检测区，每个多边形最多 256 个顶点。</p>
<h3>区域列表</h3><p>点名称查看有效像素、变化数量与峰值。双击可放大。可重命名、删除或点「全图」清空所有范围。画布上的「区域」按钮只控制轮廓显示。</p>
<h3>分区测量表</h3><p>双击表格中的自定义区域可返回图上放大查看。每个区域单独统计，重叠部分在整图汇总中只算一次。面积过滤在检测区的并集上执行，分区数据按最终掩膜统计。没有自定义区域时比较两幅图的重叠部分。</p>
<h3>方案</h3><p>从「方案」保存或装入 JSON。文件包含原始像素坐标、位深、平移量与判定参数。图像尺寸或位深不一致时会拒绝载入，原配置保留。</p>)help"},
        {"图像对齐","修正固定相机下的小范围整数平移。",R"help(
<h3>手动平移</h3><p>A 的 (x, y) 对应 B 的 (x + X, y + Y)。例如待测图向右偏了 4 像素，将 X 设置为 4。只比较共同覆盖的像素。回转箭头将两个偏移量同时归零。</p>
<h3>自动估计</h3><p>在两张原图的内部抽样，搜索水平和垂直各最多 ±16 px 的整数平移，采用平均绝对灰度差最小的偏移。估计基于整幅图，与当前检测区域无关。</p>
<h3>使用限制</h3><p>纯色、重复纹理、大面积遮挡或明显光照变化会干扰估计。结果请用滑动对比复核。旋转、比例变化、透视和镜头畸变需预先处理。批量复测沿用方案中的固定偏移。</p>)help"},
        {"报告与批量复测","保留对比依据和测量数据，支持离线复核。",R"help(
<h3>导出当前报告</h3><p>点击「导出报告」或 Ctrl+S，选择一个父目录。新建文件夹中的 report.html 支持离线打开及打印。分享时请将整个文件夹打包。</p>
<p><b>marked.png</b>　变化标注图<br><b>difference.png</b>　8 或 16 位绝对差值<br><b>mask.png</b>　最终变化掩膜<br><b>regions.csv</b>　分区统计和去重合计<br><b>changes.csv</b>　变化框、面积、峰值和坐标<br><b>comparison.json</b>　对比方案</p>
<h3>批量复测</h3><p>固定参考图 A 后，多选待测图片。结果在新目录中按编号存放，index.html 提供每张图的报告链接，summary.csv 包含汇总。读图失败、尺寸或位深不符均记为 ERROR。停止后会保留当前图片及已完成的结果。</p>
<h3>从命令行调用</h3>
<p>先保存方案，准备一个已有的输出目录。按参考图、方案、输出目录、待测图的顺序传入参数。路径含空格时请用双引号括起来。</p>
<p><b>PixelInspector.exe --batch A.png comparison.json out B1.png B2.png</b></p>
<p>任务在后台运行，在 out 内新建 Batch 子目录。等待进程退出后读取返回码。0 表示全部 OK，1 表示存在 NG，2 表示参数、参考图或方案有误，3 表示处理或写入出错。若同时存在 NG 和错误，优先返回 3。</p>)help"},
        {"像素分析","查看原始像素、选区统计、剖面与直方图。",R"help(
<h3>探针与局部放大</h3><p>移动指针查看坐标、原始灰度、RGB 与 HSV。按 L 锁定或解锁，Ctrl+G 可定位并锁定指定像素，C 复制读数。单击 A 或 B 画布切换统计对象。坐标以左上角 (0,0) 为原点。</p>
<h3>绘制选区</h3><p>选择矩形后按住左键拖动，范围包含首尾像素。多边形逐点绘制，右键或双击完成。统计和裁剪按像素中心及奇偶填充规则执行。按 Esc 清除。</p>
<h3>两图对照</h3><p>「添加对比」载入 B。开启「同步缩放」可共同移动和放大，关闭后可以分别居中。这里按原始图像坐标检查，不会改变原图或应用差异页的偏移。整图尺寸不同时，越界像素会标为不可用。</p>
<h3>保存</h3><p>导出菜单可另存当前图片、裁剪 PNG 或统计及剖面 CSV。多边形外的像素为透明。图像保留在本地内存，导出不会自动覆盖源文件。</p>)help"},
        {"剖面与 16 位图","观察微小灰度变化，区分显示范围与原始数值。",R"help(
<h3>剖面</h3><p>底栏可按当前探针显示水平或垂直灰度曲线。选择「剖线」后拖动两端形成自定义线，曲线按沿线像素顺序绘制。悬停读数，Ctrl+S 导出逐点坐标和灰度。</p>
<h3>16 位灰度阶梯</h3><p>选择「示例 → 16 位灰度阶梯」，每 64 列灰度增加 128。整图范围 28000 至 29920，均值 28960。点击「拉伸灰度」按当前统计范围增强显示。探针、统计与裁剪保留原值。</p>
<h3>直方图</h3><p>8 位图每个灰度值对应一组，16 位图每 256 个值一组，共 256 组。彩色图采用 Qt 的 qGray 加权。统计显示总体标准差，区域没有有效像素时不提供数值。</p>)help"},
        {"测距、角度与标定","以已知长度把像素换算为毫米。",R"help(
<h3>标定</h3><p>在「像素分析」中用剖线沿参考物拖出已知长度，点「标定」输入实际毫米数。也可直接填写每像素毫米数。例如 10 mm 对应 200 px，填写 0.05。填 0 恢复像素单位。</p>
<h3>测距与测角</h3><p>长度按两个像素中心的直线距离计算。选择角度后按起点、顶点、终点依次点击，读数为两条线之间的较小夹角。</p>
<h3>适用条件</h3><p>仅适用于横纵比例相同且没有透视变化的平面。换图 A 会重置标定。更换物距、镜头或采样分辨率后需要重新标定。</p>)help"},
        {"快捷键与限制","画布操作、图片格式与资源上限。",R"help(
<h3>查找操作</h3><p>在指南内按 Ctrl+F 输入关键词。左侧只显示匹配的章节，点章节可查看完整说明，按 Esc 关闭指南。</p>
<h3>两个工作区</h3><p><b>F1</b>　打开当前章节<br><b>Ctrl+O / Ctrl+Shift+O</b>　打开 A / B<br><b>Ctrl+S</b>　导出当前工作区数据<br><b>F / 漫游双击</b>　适应窗口<br><b>滚轮</b>　围绕指针缩放<br><b>右键或 Ctrl 加拖动</b>　平移</p>
<h3>像素分析</h3><p><b>1</b>　原始大小<br><b>Ctrl+V</b>　粘贴图片<br><b>L / C</b>　锁定探针 / 复制读数<br><b>Ctrl+G</b>　按坐标定位<br><b>Esc</b>　清除选区</p>
<h3>边界</h3><p>支持 Qt 解码器可读的 PNG、JPEG、TIFF 等图像。读取首帧，应用方向信息。差异检测限 2400 万像素，单边不超过 10 万像素，最多保留 5000 处变化。解码器与可用内存也会影响上限。示例条件仅供试用，实际阈值需要按现场图像验证。</p>)help"}
    };
}

class Guide final : public QDialog {
public:
    explicit Guide(QWidget *owner):QDialog(owner),book(topics()) {
        setObjectName("helpWindow");
        setAttribute(Qt::WA_DeleteOnClose);
        setWindowTitle("PixelInspector  ·  使用指南");resize(930,674);
        auto *v=col(this,16,12);
        auto *bar=row();
        bar->addWidget(label("使用指南","brand"));
        bar->addWidget(label("PixelInspector  "+QCoreApplication::applicationVersion(),"badge"));
        bar->addStretch();
        query=new QLineEdit;query->setObjectName("helpSearch");
        query->setClearButtonEnabled(true);
        query->setFixedWidth(266);query->setPlaceholderText("搜索功能、参数或快捷键");
        bar->addWidget(query);v->addLayout(bar);
        auto *body=row(nullptr,0,12);
        auto *side=panel();side->setFixedWidth(208);
        auto *sideLayout=col(side,9,5);
        nav=new QListWidget;nav->setObjectName("helpTopics");
        for(int i=0;i<book.size();++i) {
            auto *item=new QListWidgetItem(QString("%1    %2").arg(i+1,2,10,QChar('0')).arg(book[i].title),nav);
            item->setSizeHint(QSize(160,39));
            QTextDocument doc;
            doc.setHtml(book[i].body);
            searchIndex<<book[i].title+" "+book[i].description+" "+doc.toPlainText();
        }
        sideLayout->addWidget(nav);
        body->addWidget(side);
        auto *page=panel();auto *content=col(page,22,10);
        title=label({},"brand");intro=label({},"muted");intro->setWordWrap(true);
        content->addWidget(title);content->addWidget(intro);content->addWidget(divider());
        textPanel=new QTextBrowser;
        textPanel->setObjectName("helpContent");
        textPanel->setOpenExternalLinks(false);textPanel->setFrameShape(QFrame::NoFrame);
        textPanel->setStyleSheet("QTextBrowser{border:0;padding:0;background:transparent;}");
        textPanel->document()->setDocumentMargin(0);
        content->addWidget(textPanel,1);body->addWidget(page,1);v->addLayout(body,1);
        connect(nav,&QListWidget::currentRowChanged,this,[this](int i){display(i);});
        connect(query,&QLineEdit::textChanged,this,[this](const QString &term){
            int first=-1;
            for (int i=0;i<book.size();++i) {
                bool match=searchIndex[i].contains(term.trimmed(),Qt::CaseInsensitive);
                nav->item(i)->setHidden(!match);
                if (first<0 && match) first=i;
            }
            nav->setCurrentRow(first);display(first);
        });
        connect(new QShortcut(QKeySequence::Find,this),&QShortcut::activated,this,[this]{query->setFocus();query->selectAll();});
        compact(this);
    }
    void start(int section) {
        query->clear();nav->setCurrentRow(section);nav->scrollToTop();
        display(nav->currentRow());
        show();raise();activateWindow();
    }
private:
    void changeEvent(QEvent *event) override {
        QDialog::changeEvent(event);
        if (event->type()==QEvent::PaletteChange && textPanel && nav) display(nav->currentRow());
    }
    void display(int index) {
        if(index<0 || index>=book.size()) {
            title->setText("没有匹配的条目");intro->setText("试试「差异」「标定」「剖面」或其他关键词。");
            textPanel->clear();return;
        }
        const Chapter &topic=book.at(index);
        title->setText(topic.title);intro->setText(topic.description);
        textPanel->document()->setDefaultStyleSheet("h3 {font-size:16px;margin:14px 0 5px;color:"+ui::text().name()+
            ";}p {font-size:14px;line-height:155%;margin:0 8px 8px 0;color:"+ui::text().name()+
            ";}p.hint {font-size:13px;color:"+muted().name()+";} b {color:"+accent().name()+";}");
        textPanel->setHtml(topic.body);
        textPanel->moveCursor(QTextCursor::Start);
        if(!query->text().trimmed().isEmpty()) textPanel->find(query->text().trimmed());
    }
    QVector<Chapter> book;
    QStringList searchIndex;
    QLineEdit *query;
    QListWidget *nav=nullptr;
    QLabel *title,*intro;
    QTextBrowser *textPanel=nullptr;
};
}

static void showSection(QWidget *owner,int section) {
    auto *existing=owner->findChild<QDialog *>("helpWindow",Qt::FindDirectChildrenOnly);
    auto *guide=existing?static_cast<Guide *>(existing):new Guide(owner);
    guide->start(section);
}
QPushButton *guideButton(QWidget *owner,Topic section) {
    auto *about=button({},"help","plain","使用指南   F1");
    about->setObjectName("guide");
    about->setShortcut(QKeySequence(Qt::Key_F1));
    QObject::connect(about,&QPushButton::clicked,owner,[owner,section]{showSection(owner->window(),int(section));});
    return about;
}
}
