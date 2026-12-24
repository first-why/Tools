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
        {"串口调试入门","用内置模拟器完成第一次收发、观察波形和导出数据。",R"help(
<h3>先跑一遍模拟数据</h3>
<p><b>1　看数据。</b> 启动时会打开模拟会话，自动生成三路采样值。左侧显示当前值和平均值，中间是波形，下面是每次收发的原始记录。</p>
<p><b>2　发一条指令。</b> 保持 UTF-8 和 CRLF，在发送框输入 <b>STATUS?</b>，点「发送」或按 Ctrl+Enter。TX 是发出的内容，RX 是收到的数据。模拟器会返回一组新的采样值。</p>
<p><b>3　观察越限。</b> 进入「通道监测」，选择 CH1，勾选「启用越限报警」，设置上限 50、下限 0、回差 1，点「应用设置」。等待曲线跨过上限，查看事件和恢复时间。</p>
<p><b>4　保存结果。</b> 点右上角「导出」，用 CSV 分析采样值，用 JSON 留存收发过程。下次通过「回放记录」在独立标签中复现。</p>
<h3>要读 PLC 或仪表的寄存器？</h3>
<p>切换顶部 <b>Modbus RTU</b>，先用内置模拟设备试读。两个页面的连接和数据各自独立。点右上角问号或按 F1 可查当前页面的操作。</p>)help"},
        {"连接真实串口","每个标签页独立管理串口、数据解析和监测规则。",R"help(
<h3>准备连接</h3>
<p>按 <b>Ctrl+T</b> 新建会话，或在原会话点「停止模拟」。点端口旁的刷新图标重新扫描，选择对应的 COM 端口。普通串口页也可以填写系统串口名称。</p>
<p>按设备手册设置波特率、数据位、校验位、停止位和流控。两端都设为 115200、8 位、无校验、1 个停止位、无流控，是常见的 8N1 示例。确认接线和设备设置后点「打开端口」。</p>
<h3>有连接却没有数据</h3>
<p>先用 HEX 查看 RX 是否变化。若字节在增加但波形为空，检查分隔符、结束符或定长帧配置。仪表如果需要主站发起请求，切换到 Modbus 页前应先释放同一个端口。</p>
<p>端口被占用时，关闭使用该端口的其他会话或软件。普通串口页切到 Modbus 时会停止定时发送，已打开的普通串口仍然接收数据。</p>
<h3>结束调试</h3>
<p>先导出需要保留的记录，再断开或关闭标签。切换到另一台设备会要求确认清空当前标签的数据。重新连接会重新建立解析和采样统计。</p>)help"},
        {"文本与二进制解析","根据设备输出选择文本数字、定长二进制帧或仅记录原始数据。",R"help(
<h3>文本数字 · CSV</h3>
<p>每行 1 至 8 个有限数值，用逗号、分号或制表符分隔，CR 或 LF 结束。例如 <b>23.5,48.2,101.3</b> 分别成为 CH1、CH2、CH3。单位和标题请在「通道监测」里填写。单行最长 4096 字节。</p>
<h3>定长二进制帧</h3>
<p>模拟示例的帧头是 <b>AA 55</b>，总长 10 字节，起始偏移 2，3 路连续的小端 Int16，比例系数 0.01，最后 2 字节为 CRC-16/MODBUS。切换模式可直接试用，修改参数后点「应用解析参数」。</p>
<p>总长度包含帧头、字段、其他填充字节和尾部校验。起始偏移从帧首的第 0 字节算起，必须覆盖帧头。选择 UInt8、Int16、UInt16、Int32、UInt32 或 Float32，确定大端 BE 或小端 LE，再将原始值乘以比例系数。</p>
<p>帧长最多 4096 字节，帧头最多 32 字节。帧头留空时直接按长度分帧。解析器会缓存跨次接收的半帧，校验失败计入解析异常。</p>
<h3>仅记录原始数据</h3>
<p>适合未知格式。收发记录照常保留，暂停生成新的采样值。更换解析模式或应用参数会重建波形、通道统计和事件列表，已应用的监测规则保留。</p>)help"},
        {"发送、收藏与轮发","先核对发送框下方的字节预览，再执行单次发送或定时发送。",R"help(
<h3>选择编码和结束符</h3>
<p>UTF-8 适合中文，ASCII 仅接受 7 位字符，HEX 接受成对的十六进制数，可带 0x 前缀或空格。手动选 HEX 时默认无结束符。校验字节先追加，结束符随后追加。单次发送上限为 64 KiB。</p>
<p>点「发送」或按 <b>Ctrl+Enter</b>。发送框下拉列表保存最近 50 条手动指令。TX 统计表示程序已将字节提交给串口，实际执行结果要看设备应答。</p>
<h3>收藏和轮发</h3>
<p>输入内容，设好编码、结束符和校验后点「收藏」，为指令命名。各会话共享最多 60 条收藏。点击收藏项加载设置，右侧垃圾桶可删除所选指令。</p>
<p>设置间隔，勾选「定时」重复发送当前指令。先勾选「轮发」再开启定时，可依次发出所有收藏指令。最小间隔为 20 ms。取消定时、断开或切换到 Modbus 页会停止重复发送。</p>
<p class="hint">普通串口可发送任意字节。真实设备上开启定时前会要求确认。收藏以明文存于本机，请避免保存敏感内容。</p>)help"},
        {"通道监测与统计","当前值、极值、平均值、有效值与标准差都基于成功解码的接收样本。",R"help(
<h3>查看 8 路统计</h3>
<p>在「串口调试」的实时波形上方点 <b>通道监测</b>。单击统计表中的通道，或用左侧下拉框切换。为通道填入名称和单位，点「应用设置」。请在切换通道前先应用本次修改。</p>
<p>每一路独立累计样本数。平均值为算术平均，<b>有效值 RMS</b> 是平方均值开方，标准差按总体标准差计算。某行缺少后续通道时，那些通道的计数保持原值。</p>
<p>统计从本轮解析开始累计，包含已滚出波形缓存的旧样本。暂停波形、暂停日志或关闭监测窗口都不会暂停统计。重新应用解析参数、重新回放或清空会话会重新计数。</p>
<h3>导出和复用</h3>
<p>点「统计表」导出已有数据的通道快照。「保存规则」会把 8 路名称、单位和限值写入 JSON。在其他会话点「载入规则」即可复用。载入后从后续样本开始判定，已有事件保留原来的门限。</p>
<p class="hint">「规则」文件只存设置。「回放文件」存原始收发记录和解析参数，两种 JSON 用途不同。</p>)help"},
        {"越限报警与回差","只在状态切换时记一次事件，避免在阈值附近频繁报警。",R"help(
<h3>做一个可以复现的例子</h3>
<p>运行内置模拟器，打开「通道监测」。选 CH1，启用越限报警，填入上限 <b>50</b>、下限 <b>0</b>、回差 <b>1</b>，点「应用设置」。观察统计表中的状态，以及下方的越限记录。</p>
<h3>何时触发，何时恢复</h3>
<p>值大于 50 时记一次「高于上限」，回落到 49 或更低时恢复。值小于 0 时记一次「低于下限」，回到 1 或更高时恢复。若从一侧直接跳到另一侧的异常区，会直接记为新的越限。</p>
<p>回差为 0 时，回到正常区间即恢复。上限要大于下限，回差不能超过上下限差值的一半。更新规则将重置对应通道的判定状态，从下一条样本起生效。</p>
<h3>保存事件</h3>
<p>最近 1000 条状态变化按新到旧显示。「导出事件」按发生顺序保存 CSV，包含毫秒时间戳、触发值、上下限与回差。清空事件列表保留统计和当前报警状态。</p>
<p class="hint">报警只在界面和记录中提示，不向设备发送控制指令。需要留存记录时请在关闭会话前导出。</p>)help"},
        {"Modbus RTU 读取","使用内置设备验证地址、读数、报文和趋势，再手动连接真实设备。",R"help(
<h3>先试读一次</h3>
<p><b>1　设置请求。</b> 点顶部「Modbus RTU」。保留内置模拟设备和正常应答，选择 03 读保持寄存器，从站地址 1、起始地址 0、读取数量 12。右侧 TX 随设置生成请求帧。</p>
<p><b>2　观察变化。</b> 点「读取一次」，查看当前值、相对上次的变化量和右侧 RX 应答帧。点某一行，下方会显示该地址的历史趋势。首次进入的示例帧用于预览，不计入通信统计。</p>
<p><b>3　连续采样。</b> 设好轮询间隔和超时，点「开始轮询」。每次收到应答或超时后才计时发起下一次读取。单击「停止轮询」可取消待处理的请求。导出菜单可保存当前读数或选中地址的趋势 CSV。</p>
<h3>切换到真实设备</h3>
<p>先释放占用同一端口的普通会话。选择 COM 口，设置波特率、校验位和停止位，数据位固定为 8 位。点「打开串口」，核对站号和起始地址后手动读取。开启真实轮询会再确认。程序会检查发送队列和帧间隔，若快速单击提示「本次未发送」，请稍后重试。</p>
<p class="hint">Modbus 面板仅支持 01 至 04 读取功能。退出此页会停止轮询并关闭该页的端口。普通串口页的发送功能独立运行。</p>)help"},
        {"寄存器地址与字节序","先根据手册确认功能码和起始偏移，再解释原始字节。",R"help(
<h3>地址从 0 开始</h3>
<p>从站地址为 1 至 247。起始地址填写协议的十进制偏移，首项为 0，末项不能超过 65535。若手册用 40001 表示首个保持寄存器，选择 03 并填 0。若手册已给出偏移，直接使用该数值。</p>
<p><b>01 读线圈、02 读离散输入</b> 每次 1 至 2000 位，从低位开始解包。<b>03 读保持寄存器、04 读输入寄存器</b> 每次 1 至 125 个 16 位寄存器。</p>
<h3>把两个寄存器合成 32 位值</h3>
<p>UInt16 或 Int16 每个地址对应一个值。UInt32、Int32 或 Float32 每两个相邻寄存器合成一个值，表内显示首地址，读取数量必须是偶数。接收字节记作 A B C D，<b>字节序</b> 可选 ABCD、BADC、CDAB 或 DCBA，决定组合顺序。</p>
<p>例如接收 <b>3F 80 00 00</b>，按 Float32 和 ABCD 可读为 1.0。十六进制和二进制列保留原始顺序。非有限浮点值会标记并跳过趋势采样。</p>
<h3>比例、偏移与导出</h3>
<p>显示值等于解析结果乘以比例系数再加偏移量。原始值 253、比例 0.1、偏移 0，结果为 25.3。小数位只影响界面显示。每个地址保留最近 2000 次成功读数，改变读取范围或数据源会清空这组历史。</p>)help"},
        {"超时与异常排查","用模拟响应复现三类故障，对照原始请求帧和应答帧定位问题。",R"help(
<h3>验证故障提示</h3>
<p>先停止轮询，来源选「内置模拟设备」，在「模拟响应」里切换异常码 02、CRC 错误或无响应。分别点「读取一次」。观察原始报文和统计，测试结束后切回正常应答。</p>
<h3>如何判断原因</h3>
<p><b>异常码 02</b> 表示从站不接受所请求的数据地址。检查功能码、零起始偏移和读取范围。异常码 01 表示功能不支持，03 表示数据值无效，06 表示设备忙。</p>
<p><b>CRC 校验失败或应答不匹配</b> 时，程序会继续等候符合站号、功能码、字节数和校验的应答直到超时。检查波特率、校验位、数据线、总线上是否有其他主站。失败记录只显示本次收到的前 256 字节。</p>
<p><b>应答超时</b> 时检查站号、设备状态和发送间隔。低波特率或读取范围很大时适当延长超时。RTU 没有事务编号，相同请求的迟到应答难以区分，应保证设备响应时间充足。</p>
<h3>查看通信记录</h3>
<p>在「原始报文」右侧点「通信记录」，查看最近 500 次完成的读取，包括请求、应答、耗时和结果。勾选「仅看失败」可定位间歇故障。选中较早的一行会停止跟随，轮询可以继续。点「导出 CSV」保存筛选后的记录。</p>
<p>记录按当前设备保留，变更读取范围或重置统计仍可回查。换设备、重新连接或退出程序会清空。模拟预览、手动取消的读取和串口调试页的数据不计入。</p>
<h3>统计口径</h3>
<p>成功率等于成功次数除以已完成次数。设备异常、校验失败和应答不匹配计入异常。未收到完整应答计入超时。失败不会覆盖上一次的有效读数。「重置统计」保留表格和趋势。</p>)help"},
        {"校验计算","先用已知报文验证算法，再决定发送时是否自动追加校验。",R"help(
<h3>计算 CRC-16/MODBUS</h3>
<p>在串口调试页点右上角「校验计算」，输入不含校验的 HEX 字节。示例 <b>01 03 00 00 00 0A</b> 的 CRC 按低字节在前输出为 <b>C5 CD</b>。点「复制带 CRC 的完整帧」可粘贴到 HEX 发送框。</p>
<p>发送已包含校验的帧时，发送栏应设为「无校验」和「无结束符」。如需程序自动追加，请仅输入原始内容，发送栏选择 CRC-16/MODBUS。</p>
<h3>SUM8 与 XOR8</h3>
<p>SUM8 将所有字节相加后取低 8 位，XOR8 将字节逐一异或。选用设备规定的算法。定长帧的尾部校验覆盖校验字节之前的整段内容，包含帧头。</p>
<p class="hint">计算器只计算和复制字节。Modbus RTU 页会自动生成并检查 CRC。</p>)help"},
        {"波形、日志与回放","暂停显示、暂停回放和停止接收的作用不同。",R"help(
<h3>波形和日志</h3>
<p>单击图例中的 CH 名称隐藏或恢复某条曲线。移动鼠标读取采样值，滚轮缩放最近 30 至 4000 个点。横轴是相对最新点的采样序号。暂停波形会冻结视图，恢复后跟上最新数据。</p>
<p>日志可选 UTF-8、HEX 或 ASCII，按接收、发送或关键词筛选。时间开关控制时间戳，跟随开关控制自动滚动，暂停刷新仍会接收。垃圾桶清除本会话的日志、波形、统计与事件。</p>
<h3>选择导出格式</h3>
<p><b>TXT</b> 保存十六进制原始日志，<b>CSV</b> 保存最近 2 万个采样点。<b>JSON</b> 保留当前解析参数和原始收发记录。屏幕显示最近约 500 条或 192 KiB，原始记录最多保留 5000 条或 4 MiB。筛选不改变导出范围。</p>
<h3>离线复现</h3>
<p>点右上角「回放记录」，选本程序导出的 JSON，最大 12 MiB。新标签可暂停、调速或重新回放，单次等待最长 2 秒。回放不会向串口发送指令。要从头检查越限，可先设置规则，再点「重新回放」。</p>
<p class="hint">按 F1 打开本页帮助，Ctrl+F 搜索，Esc 关闭帮助。右上角明暗按钮切换外观。收发记录保留在本机内存中，导出文件前请确认其中没有敏感数据。</p>)help"}
    };
}

class Guide final : public QDialog {
public:
    explicit Guide(QWidget *owner):QDialog(owner),book(topics()) {
        setObjectName("helpWindow");
        setAttribute(Qt::WA_DeleteOnClose);
        setWindowTitle("SerialMaster  ·  使用指南");resize(930,674);
        auto *v=col(this,16,12);
        auto *bar=row();
        bar->addWidget(label("使用指南","brand"));
        bar->addWidget(label("SerialMaster  "+QCoreApplication::applicationVersion(),"badge"));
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
            title->setText("没有匹配的条目");intro->setText("试试「波特率」「越限」「寄存器」或其他关键词。");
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
