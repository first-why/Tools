#include "guide.h"
#include "algorithms.h"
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
    QVector<Chapter> book={
        {"工位检测","用一盘垫圈验证计数、缺件定位与形状判定。",R"(
<h3>01　先看异常样图</h3>
<p>在「示例图」中选「异常垫圈」。托盘有 6 行 7 列，应有 42 件。程序检出 41 件，其中 40 件合格。红框标出空位，橙框标出形状异常的垫圈。</p>
<h3>02　定位并复核</h3>
<p>点右侧的 <b>R3C5</b> 查看第 3 行第 5 列的缺件。双击 <b>R4C3</b> 放大开口垫圈，切换「掩膜」能看到内孔与背景连通，所以孔数为 0。按 F 恢复全图。</p>
<h3>03　对照合格样图</h3>
<p>在「示例图」中改选「合格垫圈」，同样的规则会得到 42 件全部合格。点「全部」可查看每个位置的面积、圆度与孔数。</p>
<h3>04　换成自己的图</h3>
<p>打开图像、从资源管理器拖到画布，或粘贴剪贴板图片。保留示例默认参数时，换图会自动切换到通用计数。调过参数或载入方案后，换图会保留当前设置。切换示例会重新装入垫圈方案。</p>)"},
        {"检测区与计数","决定从哪里找工件，以及哪些位置必须有工件。",R"(
<h3>框选 ROI</h3><p>点「框选 ROI」后，按住左键拖出矩形。Esc 取消框选或拉线，旁边的回转箭头恢复全图。检测区外的像素不参与阈值计算与计数。底栏显示检测框的原图坐标和宽高。</p>
<h3>自由计数</h3><p>把互相分离的前景连通区域视为独立目标，按最少、最多件数检查总量。「不限」表示不设置该项上限。</p>
<h3>网格查缺</h3><p>将检测区等分为指定行、列，按每件工件的质心分配格位。左上角为 R1C1。每格应有且仅有 1 件。空格记为缺件，同格多件会标出格内所有目标。即使总数刚好相等，也会逐格检查。</p>
<h3>适用范围</h3><p>网格适合位置固定、排布均匀的托盘。先校正拍摄角度，保证目标中心落入正确格位。程序不会自动配准、跟踪工件或拆分相互粘连的零件。每边最多 60 格，总计最多 1600 格。</p>)"},
        {"灰度分割与去噪","先看掩膜，白色应恰好覆盖待检目标。",R"(
<h3>亮目标还是暗目标</h3><p>亮底上的黑色零件选「暗目标」。深色背景上的金属件可先试「亮目标」。点击「掩膜」检查白色前景，原图和标注图可以随时切换。</p>
<h3>自动与手动阈值</h3><p>Otsu 根据检测区内灰度分布自动确定阈值。直方图横轴从黑到白，柱高经对数压缩。单击或拖动竖线切换到手动阈值。亮目标采用灰度大于阈值的像素，暗目标采用小于等于阈值的像素。</p>
<h3>先修掩膜，再过滤</h3><p>开运算移除细小亮点，闭运算连接小断口。半径以原图像素为单位，0 表示关闭。检查裂缝时谨慎使用闭运算，以免把缺陷填平。</p>
<h3>去噪面积与触边过滤</h3><p>低于去噪面积的区域直接忽略。勾选「忽略触碰检测区边缘的目标」会排除与图像或检测框边界相接的部分。掩膜保留过滤前的二值图，便于复核被忽略的区域。</p>)"},
        {"合格条件与标定","区分过滤、测量和合格判定，保留异常原因。",R"(
<h3>面积</h3><p>面积为前景像素个数，内孔不计入。例如去噪面积为 100、最小合格面积为 500 时，80 px² 的小点被排除，350 px² 的零件会保留并标记「面积偏小」。</p>
<h3>圆度与孔数</h3><p>圆度按 4π × 外轮廓面积 ÷ 外周长² 计算，显示为百分比。开口、毛刺和像素量化均会使圆度变化。孔数统计封闭内轮廓，按最小孔轮廓面积过滤微小孔洞。「要求孔数」为 0 表示不允许有孔。</p>
<h3>毫米标定</h3><p>点击画布右上方的直尺，在参考物两端拖一条线，输入实际毫米数。也可以直接填写「比例」，用同一拍摄平面内的已知长度除以对应像素数。设为 0 可取消标定。例如 20 mm 对应 400 px，比例填 <b>0.05</b>。测量表增加毫米及平方毫米列，筛选条件仍按像素设置。更换镜头、物距或分辨率后需要重新标定。</p>
<h3>读懂结果</h3><p>OK 表示数量与所有目标都通过。NG 包含总数越界、网格异常或目标不合格。缺件没有实际目标，不计入“不合格”件数。读图或计算失败单列为 ERROR。</p>)"},
        {"结果与报告","复核单件信息，保存可追溯的离线报告。",R"(
<h3>定位工件</h3><p>点击图中目标或右侧列表同步选中。切换「异常」与「全部」筛选记录。双击列表或点定位图标放大。点复制图标可将选中行连同表头粘贴到电子表格中。</p>
<h3>逐件分布</h3><p>可在测量表上方或主窗口右栏查看圆度、面积、孔数或平均灰度的分布图。横向按测量表顺序排列。虚线表示判定限，红点为异常目标，叉号表示空位。悬停读取数值，单击定位目标。</p>
<h3>逐件测量</h3><p>打开「测量表」查看质心、面积、外周长、外接框、圆度、孔数与平均灰度。双击一行返回图像定位。缺件只记录位置和原因，测量字段留空。</p>
<h3>导出报告</h3><p>点「导出报告」或按 Ctrl+S，选择父目录。软件创建新文件夹，report.html 可直接在浏览器中离线查看或打印。需要分享时，请连同图片和数据打包整个文件夹。</p>
<p><b>marked.png</b>　原分辨率标注图<br><b>mask.png</b>　检测区域的二值掩膜<br><b>measurements.csv</b>　逐件数据，可用 Excel 打开<br><b>inspection.json</b>　可重新载入的检测方案</p>)"},
        {"方案与批量检测","让同一组规则处理多张工位图片。",R"(
<h3>保存和恢复</h3><p>「检测方案」可保存阈值、形态学参数、合格条件、标定和相对检测区。恢复方案后，矩形按图像宽高等比例映射。面积、半径和毫米标定保持原值，建议批次使用同一工位、分辨率与光照。</p>
<h3>批量检测</h3><p>先在代表性样本上验证条件。点「批量检测」多选图像，再选输出目录。每张图独立进入编号子目录。批次首页 index.html 可按编号进入详细报告，summary.csv 用于汇总。</p>
<h3>错误与取消</h3><p>无法读取的文件被标为 ERROR，后续文件继续检测。取消后，程序在本张结束时停止，保留已完成的结果。输入文件不会被覆盖。</p>
<h3>两个工作区</h3><p>工位检测使用检测方案，算法实验使用流程预设，二者分别保存。可将实验结果送入工位单张检测。批量检测直接使用所选原图，如需前置处理，先在算法实验中批量处理，再检测输出图片。</p>)"},
        {"算法实验","从一个算子开始，比较前后效果并导出 C++。",R"(
<h3>选择与调参</h3><p>左侧按中文名、英文名或分类查找算法。右侧用滑块和数字框调整参数，预览与下方的 C++ 函数会同步更新。可在本指南中搜索算子名称查看用法。</p>
<h3>对比效果</h3><p>「并排」同步缩放两幅图像，「滑动」可拖动分界线，「仅结果」显示当前输出。先点「固定结果」，再切换参数或算法，即可比较两种处理结果。</p>
<h3>串联算法</h3><p>例如选择「高斯滤波」，点击「加入流程」，再选「Otsu 自动阈值」。本次预览使用上一步输出作为输入。「流程预设」中也提供常用组合。点「逐步调试」可以检查每一步。</p>
<h3>保存结果或代码</h3><p>预览最长边为 1600 px。保存与批量处理时按原分辨率重新运算，像素相关的效果可能改变。复制或保存生成的 processImage 函数即可在 OpenCV 项目中使用。函数输入为 CV_8UC3，代码只包含算法流程。</p>)"},
        {"逐步调试","检查中间结果，修改前置参数并保留后续步骤。",R"(
<h3>单步预览</h3><p>在「算法实验」中点「逐步调试」。选中左侧任意一步，中央显示该步输入和输出，右侧调整该步参数。预览只执行到当前选中步骤。</p>
<h3>调整流程</h3><p>可上移、下移或删除选中步骤。取消勾选可临时跳过该步，重新勾选即可恢复。可从左下角选择算法并插入到下一步。点「应用」更新主窗口的流程，点「取消」放弃本次编辑。最多保留 12 步。跳过状态会随预设保存，导出的 C++ 只执行已启用的步骤。</p>
<h3>转入检测</h3><p>选择「送入检测」，软件以原图尺寸重新运行整条流程，并将输出作为工位检测的输入。二值结果一般选择亮目标，先检查掩膜再设置面积和孔数。标记框或彩色特征点也会成为图像内容，转入检测前可先跳过这些步骤。</p>)"},
        {"快捷键与限制","画布操作、文件限制和排查建议。",R"(
<h3>常用快捷键</h3><p><b>F1</b>　打开当前工作区指南<br><b>Ctrl+O</b>　打开图片<br><b>Ctrl+V</b>　粘贴图片<br><b>Ctrl+S</b>　导出检测报告或保存算法结果<br><b>F / 双击画布</b>　适应窗口<br><b>Esc</b>　取消框选或关闭对话框</p>
<h3>查看图像</h3><p>滚轮以指针为中心缩放，按住拖动平移。检测画布底部显示原图坐标与 RGB 值。右上角半圆按钮切换明暗主题。</p>
<h3>处理限制</h3><p>读取后按 8 位 BGR 处理，忽略透明度。工位检测按原图计算，最高 2400 万像素，单边不超过 10 万像素，最多 4000 个候选目标。碎片过多时先调整曝光与阈值，缩小检测框或增加开运算半径。</p>
<h3>现场复核</h3><p>自带垫圈为程序生成的演示图。真实检测请先用已知合格和缺陷样本确认误检、漏检与重复性。图像、参数与报告保存在本地。</p>)"}
    };
    QString category;
    for (const auto &op:lab::all()) {
        if(op.group!=category) {
            category=op.group;
            book.push_back({category,"算法参考   /   "+category,{}});
        }
        book.last().body+="<h3>"+op.title.toHtmlEscaped()+"　"+op.id.toHtmlEscaped()+"</h3><p>"+op.about.toHtmlEscaped()+"</p>";
        QStringList params;
        for (const auto &field:op.params) {
            QString values=field.options.isEmpty()?QString("%1 – %2").arg(field.min).arg(field.max):field.options.join(" / ");
            params<<field.name.toHtmlEscaped()+"　"+values.toHtmlEscaped();
        }
        if(!params.isEmpty()) book.last().body+="<p class='hint'>"+params.join("<br>")+"</p>";
    }
    return book;
}

class Guide final : public QDialog {
public:
    explicit Guide(QWidget *owner):QDialog(owner),book(topics()) {
        setObjectName("helpWindow");
        setAttribute(Qt::WA_DeleteOnClose);
        setWindowTitle("OpenCVLab  ·  使用指南");resize(930,674);
        auto *v=col(this,16,12);
        auto *bar=row();
        bar->addWidget(label("使用指南","brand"));
        bar->addWidget(label("OpenCVLab  "+QCoreApplication::applicationVersion(),"badge"));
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
            title->setText("没有匹配的条目");intro->setText("试试「孔数」「掩膜」「批量」或其他关键词。");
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
