**审计结论**

`design/ui-v2/FEATURES.md` 的**数量对，内容不完整，也不能直接作为验收基线**。当前源码提交与清单标注的 `5e2629b` 一致；正文确有 22 个模块、388 个编号，另有 RM 12 个编号。问题不是版本没有对齐，而是清单多处把“源码中还留着”当成了“用户现在能用”。

| 核对项 | 结果 |
|---|---:|
| 可定位的用户可见遗漏 | **70 处**，包括漏写的入口、状态、快捷键和限制；不等于 70 个新模块 |
| 正文需要更正 | **66 个原编号**，占 388 条的 **17.0%** |
| “已移除或隐藏”分类错误 | **1 个：RM-11**；另有 RM-01 结论正确，但可以删掉“需核实” |
| 错误合计 | **67 个原编号**，同一编号的多个问题只计一次 |

最重要的结论：**SSH 隧道 TUN、批量命令 BAT 在当前主界面均无入口。** 同一抽屉中的旧服务器状态面板和文本对比也不可达；但左侧的**当前服务器监控卡及体检仍可用**，不能笼统写成“监控已下线”。

以下为只读静态审计，未修改文件、未启动应用。除 `../main.tsx` 外，源码位置均相对 `apps/extension/src/ui/`。判定入口时追到实际挂载、事件回调和显示条件，不以注释、组件定义或传入但未消费的 prop 为依据。`Mod` 表示 macOS 的 ⌘、其他平台的 Ctrl。

**一、工具抽屉与已移除项**

工具抽屉的可达性有一条完整证据链：

1. `showUtilityWorkspace` 初始为 `false`；整个 `App` 中对它的赋值均为 `false`，没有设为 `true` 的路径。见 `App.tsx:652`、`App.tsx:3114`、`App.tsx:4118`、`App.tsx:4124`、`App.tsx:4132`、`App.tsx:4148`、`App.tsx:4160`。
2. `availableUtilityPanels` 只枚举满足条件的面板，不打开抽屉；原打开函数是空实现，命令面板也没有工具命令。见 `App.tsx:3093`、`App.tsx:3162`、`App.tsx:3330`。
3. TUN、BAT、旧状态、对比的挂载共同受上述布尔值控制。独立窗口也不是替代入口：抽屉“弹出”按钮要求 `onPopout`，实际挂载未传。见 `App.tsx:4112`、`App.tsx:4121`、`App.tsx:4129`、`App.tsx:4137`、`App.tsx:4155`、`ToolDrawer.tsx:76`。这是**前端不可达**，不是说组件或后端能力已删除。

| RM 编号 | 判断 | 核对依据 |
|---|---|---|
| RM-01 | **下线判断正确；“TUN、BAT 主界面入口需核实”应改为“无入口”**。这也适用于旧状态和文本对比面板。 | `App.tsx:3162`、`App.tsx:3330`、`App.tsx:4112` |
| RM-02 | 正确。移除的是工具栏的命令面板按钮；侧栏按钮和 Mod+K 保留。 | `SearchToolbarActions.tsx:91`、`SidebarPanel.tsx:110`、`App.tsx:3338` |
| RM-03 | 正确。移除的是终端快捷命令浮层，不是命令历史。 | `TerminalWorkspace.tsx:82`、`TerminalHistoryPanel.tsx:108` |
| RM-04 | 正确。移除的是独立选服层及其共享空态，不是左栏服务器列表，也不是未选服务器的工作区引导。 | `App.tsx:4168`、`App.tsx:5624`、`SidebarPanel.tsx:204`、`App.tsx:2952` |
| RM-05 | 正确。移除日志区内重复的 LIVE 徽标；工具栏 LIVE 和实时状态说明仍在。 | `App.tsx:4955`、`App.tsx:4959`、`SearchToolbarActions.tsx:47` |
| RM-06 | 正确。终端选区浮层已移除，复制、粘贴等操作仍在右键菜单。 | `useTerminalSession.ts:456`、`TerminalMenus.tsx:276` |
| RM-07 | 正确。左下“连接概览”旧卡已移除。 | `SidebarPanel.tsx:225` |
| RM-08 | 正确。终端“日光”旧值迁移至跟随主题。 | `useUiTheme.ts:530` |
| RM-09 | 正确。移除 AI 顶部模型标签，不影响底部模型选择。 | `TerminalAI.tsx:1102`、`TerminalAI.tsx:1293` |
| RM-10 | 正确。移除的是悬浮进度气泡，不是传输抽屉、行内列或用户主动弹出的进度小窗。 | `FeedbackOverlays.tsx:58`、`TransferHistoryDrawer.tsx:297`、`App.tsx:5500` |
| RM-11 | **分类错误。**“流动极光”是外观设置里直接可选、且会被应用的选项。默认纯色不等于隐藏；保留 SET-09，删去 RM-11 即可。 | `ConnectionSettingsWorkspace.tsx:1855`、`ConnectionSettingsWorkspace.tsx:1865`、`App.tsx:3953` |
| RM-12 | 正确。移除的是“聚焦即弹历史”，不是历史功能；有历史时仍可 Alt+↓ 打开。 | `SearchQueryPanel.tsx:59`、`SearchQueryPanel.tsx:90`、`SearchQueryPanel.tsx:93` |

若 RM 还承担**完整变更史**的职责，至少还可补三项：侧栏“操作记录”区、检索栏旧独立执行按钮、连接失败常驻横幅改为对话框。依据分别是 `SidebarPanel.tsx:233`、`SearchQueryPanel.tsx:153`、`App.tsx:6010`。这三项**不计入**下列现有功能遗漏。

**二、正文错误**

以下按原编号计数。连续编号放在同一行仅表示根因相同，不表示只算一条。

| 原编号 | 问题与正确说法 | 源码依据 |
|---|---|---|
| TUN-01～04 | 隧道面板、创建表单、校验反馈和列表都在，但没有用户可达的前端入口。四条应转“代码保留、入口下线”。 | `App.tsx:652`、`App.tsx:4112`、`App.tsx:4121` |
| BAT-01～04 | 批量执行、命令输入、校验、结果同样只存在于已关闭的抽屉。不要与仍可用的**批量录制**混淆。 | `App.tsx:4129`、`MultiNodePanel.tsx:199` |
| MON-13～19 | 旧状态面板的头部、图表、详情、刷新、空态、阈值及读取异常均不应列为当前可操作 UI；其采集及定时器也受抽屉状态约束。 | `App.tsx:3135`、`App.tsx:3168`、`App.tsx:3188`、`App.tsx:4137` |
| PRV-24～27 | 文本对比、本地文件选择、相同提示、对比懒加载均在抽屉内，没有独立入口。 | `App.tsx:4112`、`App.tsx:4155`、`DiffComparePanel.tsx:79` |
| MON-01～04 | 左栏现在没有旧多服务器列表，因而也没有该列表的失败行重试、跨机概览、列表空态。实际挂载的是当前服务器 `ServerMonitorCard`；**MON-05～12 不随之删除**。 | `ServerMonitorList.tsx:40`、`SidebarPanel.tsx:174`、`ServerMonitorCard.tsx:411` |
| WS-15 | 最近列表不逐行显示“刚刚／N 分钟前”。按最近使用排序取前 6，未使用的服务器可补位；只有确有使用记录的首行标“上次使用”，行上是 `user@host:port` 和“连接”。相对时长的数字、单位在左侧数码屏。 | `App.tsx:2867`、`App.tsx:2936`、`App.tsx:2942`、`App.tsx:2963`、`App.tsx:2969` |
| WS-16 | 无内容时的 title 是“暂无日志结果”，不是“暂无日志”。 | `App.tsx:4284` |
| SRV-19、SRV-20 | 旧的独立“保存凭证”“读取明文”回调仍有定义和传参，但没有相应按钮消费者。当前入口是“编辑凭证”进入合并表单，回填后“保存连接”；应归到 SRV-12、SRV-22，不要另列旧流程。 | `App.tsx:5798`、`App.tsx:5823`、`ConnectionSettingsWorkspace.tsx:697`、`ConnectionSettingsWorkspace.tsx:995`、`ConnectionSettingsWorkspace.tsx:1331` |
| SRV-25 | 混合了两个分支。“这台服务器不需要 JumpServer 搜索规则”在可配置入口的分支；普通直连的折叠摘要才是“当前服务器按直连处理／展开配置堡垒机 ▾”。 | `ConnectionSettingsWorkspace.tsx:1555`、`ConnectionSettingsWorkspace.tsx:1608`、`ConnectionSettingsWorkspace.tsx:1618` |
| IMP-01 | 自动导入卡第三个按钮是“立即导入”，不是“导入 FinalShell”；服务非在线或忙时禁用。 | `ConnectionSettingsWorkspace.tsx:1231` |
| IMP-07、IMP-08、IMP-09 | 引的是旧直接导入函数的目录错误、私钥告警、成功 toast。正式入口改为变更预览：离线提示“连接服务不可用，无法读取导入变更。”；预览失败“无法读取变更”，私钥告警和应用摘要已分别列在 IMP-13、IMP-15。不要把两条流程都计为现有。 | `useImportSettings.ts:116`、`useImportSettings.ts:123`、`App.tsx:4533`、`App.tsx:5776`、`ImportPreviewDialog.tsx:92`、`ImportPreviewDialog.tsx:136`、`ImportPreviewDialog.tsx:221` |
| SIDE-09 | 五级优先级来自旧注释。实际行上的点：当前服按 `connected` 显示已连或待连，非当前服是 idle，不是独立的五态指示器。 | `SidebarPanel.tsx:91`、`SidepanelMobile.tsx:62` |
| FB-05 | 当前过滤框只显示“过滤当前目录”；另一个 placeholder 位于未挂载的旧组件。 | `FileBrowserActions.tsx:90`、`FileBrowserFilterBar.tsx:7`、`App.tsx:4342` |
| FB-14 | 表头是“传输进度”，不是“传输”。仅 modern 布局且**当前目录**有活动上传或下载时才显示，不是常驻列。 | `App.tsx:2169`、`App.tsx:5500`、`App.tsx:5527` |
| FB-24 | 没有用户可选的“网格／条带视图”。`FileBrowserGrid` 是容纳树和列表的布局，`FileBrowserStrip` 不是第二个已接入的视图。 | `FileBrowserGrid.tsx:3`、`App.tsx:5353`、`App.tsx:5389` |
| FOP-03 | 把目录确认文案套在了文件上。文件是“确定删除远程文件？此操作不可撤销。”；仅目录说“目录及其全部内容”。 | `useFileOperations.ts:106`、`useFileOperations.ts:108` |
| FOP-12 | 所引行只是“拖拽移动”提示，且不止能拖选中项。拖未选行只移动该项，拖已选行移动整个选集；可落到目录行或目录树。 | `FileBrowserTableRows.tsx:160`、`FileBrowserTableRows.tsx:176`、`App.tsx:3858` |
| XFER-21 | “复制远程路径”已计入 XFER-16；“复制本地路径”的回调传到覆盖层后没有菜单消费者。本地操作是“在 Finder 中显示”，不是复制本地路径。 | `App.tsx:6167`、`DialogOverlays.tsx:125`、`TransferHistoryDrawer.tsx:175`、`TransferHistoryDrawer.tsx:185` |
| PRV-01 | 普通文件的“打开 / 预览”和“编辑”不是同一条路径：前者进入主日志查看器，后者才走文件预览／编辑对话框；归档、class 等特殊文件另分流。 | `FileContextMenu.tsx:68`、`FileContextMenu.tsx:80`、`App.tsx:3843`、`App.tsx:5859` |
| LOG-18 | 不是任意日志行都可双击加书签。双击书签回调和书签数据接在搜索结果标签上，不在普通文件标签上。 | `App.tsx:4854`、`App.tsx:5140`、`App.tsx:5141` |
| LOG-22 | 复制后的完整反馈是“搜索命令已复制到剪贴板。” | `App.tsx:4867` |
| LOG-23 | 调试面板不是主日志区通用入口；按钮位于紧凑窗口头的非 `pip.isPip` 分支，即独立 viewer 窗口。 | `App.tsx:3005`、`App.tsx:4638`、`App.tsx:4693`、`App.tsx:4708` |
| LOG-24 | 不是裸按 ↑、↓、Home、End 导航。这段代码要求已有有效、未过期的行选区，按 **Shift** 配合这些键扩选。 | `VirtualLogViewer.tsx:596`、`VirtualLogViewer.tsx:607`、`VirtualLogViewer.tsx:613`、`VirtualLogViewer.tsx:621` |
| LOG-31 | “回到主窗口／关闭小窗”并非所有小窗都有的应用按钮。浏览器 Document PiP 隐藏自绘按钮，使用浏览器窗框。 | `App.tsx:4667` |
| SRCH-21 | `/` 除了要求非输入态，还要求 `activeLogView === "search"`。 | `useKeyboardShortcuts.ts:79` |
| SRCH-22 | `n` / `Shift+n` 除检索视图外，还要求非输入目标、有文件路径、有非空的规范化关键词。 | `useKeyboardShortcuts.ts:98`、`useKeyboardShortcuts.ts:134` |
| LIVE-01 | 混写了主窗口与小窗文案。主工具栏按钮文字是“LIVE”；“LIVE／重连中 ⟳／未开启”是小窗头的三态。 | `SearchToolbarActions.tsx:47`、`App.tsx:4663` |
| LIVE-12 | 多窗格实时对未连接会话是**直接尝试打开流**，失败在窗格内标错、重试；先为会话建立连接的流程属于批量录制。 | `App.tsx:3617`、`App.tsx:3644`、`MultiLivePanel.tsx:104` |
| LIVE-16 | 所引旧单节点 `startLogRecording` 没有被当前主入口调用。当前“单台录制”是在批量录制面板中只勾一台，不能承诺旧流程的自动预览。 | `App.tsx:3531`、`App.tsx:3707`、`MultiNodePanel.tsx:199` |
| LIVE-17 | “停止全部录制”是按钮提示，不能当成点击效果。批量录制运行时点工具栏是打开面板，再在面板内停止；旧单录会话才直接走停止分支。 | `SearchToolbarActions.tsx:63`、`App.tsx:3707`、`MultiNodePanel.tsx:59` |
| TERM-04 | 这一组快捷键仅在已有终端标签时注册。即使空态写着 Mod+T，也不能据此验收“无标签时靠它创建首个终端”。 | `TerminalWorkspace.tsx:730`、`TerminalWorkspace.tsx:989` |
| TERM-11 | 已连接时底栏不再显示主机或连接时长；断开、保留、空闲才出现相应状态文案。 | `TerminalStatusBar.tsx:100`、`TerminalStatusBar.tsx:128`、`TerminalStatusBar.tsx:147` |
| TERM-13 | 资源迷你条及“点击打开监控”不是现有终端底栏交互。旧辅助逻辑、注释还在，实际 JSX 以空白伸缩元素结束。 | `TerminalStatusBar.tsx:64`、`TerminalStatusBar.tsx:162`、`TerminalWorkspace.tsx:1183` |
| TERM-22 | 设置页虽写“默认开启”，实际选区监听只上报选区，不执行写剪贴板；右键打开菜单，不直接粘贴。应把**说明文案与实际行为不符**记为问题，而不是现有功能。 | `ConnectionSettingsWorkspace.tsx:2289`、`useTerminalSession.ts:462`、`TerminalWorkspace.tsx:433`、`TerminalWorkspace.tsx:442`、`TerminalMenus.tsx:276` |
| AI-04 | 可拖范围是 **320～720 px**，无有效存储值时默认 **420 px**，不是 280～560。 | `TerminalAI.tsx:587`、`TerminalAI.tsx:982` |
| MOB-04 | 行菜单挂在左栏服务器列表，不是窄屏另有选服层。“编辑（设置中心）”只打开连接设置，未传该行 ID；“删除”仅 `server.source` 存在时出现。 | `SidebarPanel.tsx:204`、`SidepanelMobile.tsx:104`、`SidepanelMobile.tsx:109` |
| SET-04 | Gateway 保存按钮的文案是“保存并重载”，不是“保存”；对验收而言，重载是按钮明示的后果。 | `ConnectionSettingsWorkspace.tsx:1722` |
| SET-11 | 密度选项是“紧凑／舒展”，不是“紧凑／舒适”。 | `ConnectionSettingsWorkspace.tsx:1944` |
| SET-12 | 动效选项是“标准／减少”，不是“减少动效”。 | `ConnectionSettingsWorkspace.tsx:1959` |
| SET-24 | 设置行可点击切换自动刷新，但文字按固定的 `10000` 毫秒属性计算，关闭后也仍显示“10s”；不是可选间隔或可靠的“关闭”状态展示。旧状态面板定时器还受抽屉门控。 | `App.tsx:174`、`App.tsx:5710`、`ConnectionSettingsWorkspace.tsx:2485`、`ConnectionSettingsWorkspace.tsx:2487`、`App.tsx:3188` |
| SET-26 | “预览／收起预览”浮球并非窄窗口专属，偏好页宽窄均挂载同一浮动预览。 | `ConnectionSettingsWorkspace.tsx:2496`、`ConnectionSettingsWorkspace.tsx:2739` |
| UPD-07 | 没有可用的“恢复内置更新源”动作。空地址既过不了按钮校验，也过不了提交校验；成功 toast 中的“已恢复内置更新源”不是入口。 | `UpdateCenterPanel.tsx:414`、`UpdateCenterPanel.tsx:420`、`UpdateCenterPanel.tsx:426`、`UpdateCenterPanel.tsx:658` |
| KEY-06、KEY-07 | Mod+Home/End 和 PageUp/PageDown 并非无条件全局翻片：输入目标或无文件路径都会提前返回。 | `useKeyboardShortcuts.ts:98`、`useKeyboardShortcuts.ts:102`、`useKeyboardShortcuts.ts:114` |
| UI-10 | `LazyFallback` 渲染调用方的具体 label，不是固定“正在加载…”。可达示例是“正在加载终端”；“正在加载对比工具”受已关闭抽屉限制。 | `App.tsx:264`、`App.tsx:4072`、`App.tsx:4155`、`App.tsx:4552` |

**三、遗漏的可见交互**

建议编号用于定位。若原条目已经描述主体功能，**应把限制或分支补进原条，而不是为了凑数新建一条**。例如 PRV-28 宜补入 PRV-02/03，TERM-24 宜补入 TERM-03。

**工作区、服务器、侧栏与命令面板**

| 建议编号 | 功能点、入口与文案 | 源码依据 |
|---|---|---|
| WS-19 | 无会话时，主窗口页签位置保留可拖动窗口的空条；独立小窗不渲染该条。 | `App.tsx:4245`、`App.tsx:4256` |
| WS-20 | 工作区页签除服务器名外，有分组时还显示分组 chip。 | `WorkspaceSessionTabs.tsx:81` |
| SRV-37 | 非当前服务器详情有“连接此服务器”；点击选中服务器并关闭设置中心。 | `ConnectionSettingsWorkspace.tsx:1642`、`App.tsx:5790` |
| SRV-38 | “连接失败”对话框除候选资产外还有“重连／稍后再说／去修改凭证”；忙时禁重连，点遮罩可关闭，不会自动跳设置。 | `App.tsx:5967`、`App.tsx:6014`、`App.tsx:6022`、`App.tsx:6031` |
| SRV-39 | 导入连接也可以就地编辑；表单明确“编辑导入连接 · 就地保存”，重导时默认保留本地修改。 | `ConnectionSettingsWorkspace.tsx:1308`、`ConnectionSettingsWorkspace.tsx:1532` |
| IMP-16 | 配置目录“浏览”依赖 Electron 本地选目录接口；选中后即保存，不必再点一次“保存目录”。 | `ConnectionSettingsWorkspace.tsx:1253`、`ConnectionSettingsWorkspace.tsx:1259`、`ConnectionSettingsWorkspace.tsx:1265` |
| IMP-17 | 变更预览中，参数修改也默认保留本地；页脚显示“删除 n · 覆盖 n · 新增 n”，应用期间“取消”禁用。 | `ImportPreviewDialog.tsx:46`、`ImportPreviewDialog.tsx:129`、`ImportPreviewDialog.tsx:236` |
| SIDE-14 | 服务器分组标题右侧显示当前组内的匹配条数，随过滤结果变化。 | `SidepanelMobile.tsx:49` |
| SIDE-15 | 左侧“监控”Tab 仅在已有纳入监控的条目时显示数量徽标，零条不显示。 | `SidebarPanel.tsx:153` |
| SIDE-16 | 左栏过滤零命中也会落到“还没有服务器”，并非仅首次无服务器才出现；不要和设置中心的“没有匹配的服务器”混为一谈。 | `SidepanelMobile.tsx:38`、`SidebarPanel.tsx:216` |
| KEY-09 | 主界面 Mod+F 显示检索栏并聚焦关键词；终端、编辑器内另有自己的查找处理。 | `useKeyboardShortcuts.ts:60`、`TerminalWorkspace.tsx:739`、`FilePreviewDialog.tsx:250` |
| KEY-10 | Mod+L 进入路径栏编辑模式并全选当前路径。 | `useKeyboardShortcuts.ts:67` |
| KEY-11 | Mod+K 是切换开关：已打开时再按会关闭，不只是“打开”。 | `App.tsx:3338` |
| KEY-12 | 命令面板支持点遮罩退出；实际只按标题和副标题作不区分大小写的包含匹配。虽写“搜索服务器、文件、命令…”，当前命令源没有文件条目。 | `CommandPalette.tsx:39`、`CommandPalette.tsx:56`、`App.tsx:3315` |
| MOB-06 | 窄屏底栏无选服时“日志／文件”禁用；“终端”先受能力条件控制是否渲染，出现后也受选服条件限制。 | `SidepanelMobile.tsx:213`、`SidepanelMobile.tsx:223`、`SidepanelMobile.tsx:228` |

**文件、预览与传输**

| 建议编号 | 功能点、入口与文案 | 源码依据 |
|---|---|---|
| FB-26 | 文件行无勾选时单击打开；已有选集时单击切换勾选，双击仍进入目录或打开文件。 | `FileBrowserTableRows.tsx:193`、`FileBrowserTableRows.tsx:211` |
| FB-27 | FB-23 只说有空白右键菜单，漏了五项：“返回上级／刷新目录／新建目录／上传文件／上传目录”。 | `App.tsx:5898`、`App.tsx:5913`、`App.tsx:5927` |
| FB-28 | 文件工具栏在已有服务器但忙时仍可点“刷新目录”；“上传文件／新建目录／上传目录”则禁用。 | `FileBrowserActions.tsx:94`、`FileBrowserActions.tsx:98`、`FileBrowserActions.tsx:125` |
| FB-29 | 文件模式支持鼠标侧键 XButton1/2 按目录历史后退、前进；不是浏览器页面前进后退。 | `App.tsx:2745`、`App.tsx:2755` |
| FB-30 | 工具栏“更多”内“最近访问的目录”“传输记录”是两个独立菜单项，打开其一会收起另一项。 | `FileBrowserActions.tsx:134`、`FileBrowserActions.tsx:138`、`App.tsx:4351` |
| FB-31 | 最近访问目录按服务器分开保存，每服最多 20 条。 | `storage.ts:158`、`storage.ts:179` |
| FOP-13 | 文件右键菜单按类型裁剪：仅文件有下载、编辑；仅归档有两种解压；仅目录有“新建子目录”。 | `FileContextMenu.tsx:71`、`FileContextMenu.tsx:79`、`FileContextMenu.tsx:97`、`FileContextMenu.tsx:110` |
| FOP-14 | 下载、重命名、删除旁分别显示 Mod+D、F2、⌫ 键帽。文件行实际只处理 Space、Enter，清单应记为**菜单提示**，不能当作已接通的文件快捷键。 | `FileContextMenu.tsx:74`、`FileContextMenu.tsx:89`、`FileContextMenu.tsx:119`、`FileBrowserTableRows.tsx:199` |
| PRV-28 | 普通文件 **大于 2 MiB、至多 10 MiB** 提示“继续编辑”；**大于 10 MiB** 提示“继续预览”且只读。特殊预览格式先分流，不经过这两个通用确认。 | `useFileOperations.ts:343`、`useFileOperations.ts:350`、`useFileOperations.ts:361` |
| PRV-29 | 文件内搜索除 Enter 下一处外，Shift+Enter 定位上一处。 | `FilePreviewDialog.tsx:433` |
| PRV-30 | 可编辑预览的“更多”菜单内有“下载到本地”，不只存在窗口头的下载图标。 | `FilePreviewDialog.tsx:384`、`FilePreviewDialog.tsx:408` |
| PRV-31 | 编辑器字号默认及复位值为 12.5 px，可调 10～22 px，到边界禁用对应按钮。 | `FilePreviewDialog.tsx:68`、`FilePreviewDialog.tsx:262`、`FilePreviewDialog.tsx:510` |
| XFER-22 | 传输抽屉“清空本服务器”仅有记录时可用；确认“确定清空当前服务器的 N 条传输记录？此操作不可撤销。”，完成提示“已清空 N 条传输记录”。 | `TransferHistoryDrawer.tsx:220`、`useTransferHistory.ts:85`、`useTransferHistory.ts:76` |
| XFER-23 | 抽屉页脚写“每服务器独立 · 保留最近 50 条”。**文案与实现不符**：界面确按服务器过滤，持久化却是所有服务器共享最近 80 条，不是每服 50。 | `TransferHistoryDrawer.tsx:214`、`App.tsx:1855`、`storage.ts:19`、`storage.ts:280`、`storage.ts:290` |
| XFER-24 | “取消”没有独立历史 Tab；取消项并入“失败”的条数和列表。 | `TransferHistoryDrawer.tsx:98`、`TransferHistoryDrawer.tsx:200` |
| XFER-25 | 历史行操作有单独错误反馈：“复制远程路径失败：…”和“定位本地文件失败：…”。 | `App.tsx:6166`、`useTransferHistory.ts:109`、`useTransferHistory.ts:133` |
| XFER-26 | 上传冲突页脚实时汇总“覆盖 n · 重命名 n · 跳过 n”，有“取消／继续上传”；任一项选覆盖，确认按钮采用危险样式。 | `UploadConflictDialog.tsx:179`、`UploadConflictDialog.tsx:184`、`UploadConflictDialog.tsx:187` |
| XFER-27 | “搜索文件名或路径…”实际还可匹配本地路径、记录消息和服务器标签；忽略大小写。可据此检索失败原因，而非只能找文件名。 | `TransferHistoryDrawer.tsx:82`、`TransferHistoryDrawer.tsx:86` |

**日志、检索与录制**

| 建议编号 | 功能点、入口与文案 | 源码依据 |
|---|---|---|
| LOG-36 | 文件工具除“头／尾”外，有直接跳到 **25%／50%／75%** 的按钮。 | `App.tsx:2582`、`App.tsx:5025` |
| LOG-37 | 文件工具的“当前页”是重新读取当前切片的按钮；同组还有“文件信息”入口，不只是展示大小和偏移。 | `App.tsx:5035`、`App.tsx:5042` |
| LOG-38 | 书签面板内点“行 N”可定位，点该行的 × 可删除书签。 | `App.tsx:5196`、`App.tsx:5199` |
| LOG-39 | 结果页签上限的实际值是 **8**，不是需要读者自行追查的 `MAX_RESULT_TABS`。 | `types.ts:19`、`useLogViewer.ts:283` |
| LOG-40 | 搜索结果右侧有概览轨：命中标记、当前行／总行、点击或拖动定位、滚轮同步。仅普通窗口、有内容、非文件标签显示；不同于文件切片轨。 | `App.tsx:3220`、`App.tsx:5237`、`App.tsx:5241`、`App.tsx:5248`、`App.tsx:5259` |
| SRCH-23 | 高级检索抽屉有“重置／应用条件并检索”；后者执行后收起抽屉，两项均在无服务器时禁用。 | `SearchQueryPanel.tsx:193`、`SearchQueryPanel.tsx:201` |
| SRCH-24 | 高级条件中的“多文件”开关控制“文件匹配”输入框，placeholder 为 `*.log`。 | `SearchQueryPanel.tsx:236`、`SearchQueryPanel.tsx:246`、`SearchQueryPanel.tsx:249` |
| SRCH-25 | 最近检索点击只回填、不执行；无历史时 Alt+↓ 不弹。历史最多 20 条，按不区分大小写去重。 | `SearchQueryPanel.tsx:61`、`SearchQueryPanel.tsx:142`、`storage.ts:379`、`storage.ts:396` |
| SRCH-26 | 检索进行中隐藏清空按钮，显示停止动作；不是“清空”和“停止”始终并存。 | `SearchQueryPanel.tsx:118`、`SearchQueryPanel.tsx:159` |
| LIVE-22 | 打开 `.log`、`.out` 成功后，不只加载尾切片，还自动滚到底部并开启实时跟随。 | `useLogViewer.ts:735`、`useLogViewer.ts:754`、`useLogViewer.ts:758` |
| LIVE-23 | 录制面板有可展开的“上次录制”，可下载上次的全部录制文件；与当前批次“全部下载”不是同一入口。 | `MultiNodePanel.tsx:181`、`MultiNodePanel.tsx:185` |
| LIVE-24 | 可录制目标为零时禁用“开始录制”；只有一台时明确显示“单台录制 · 未连接会话自动连接”。 | `MultiNodePanel.tsx:196`、`MultiNodePanel.tsx:206` |
| LIVE-25 | 多窗格面板提示“关闭面板后台继续”；无会话时提示先在左侧连接服务器，没有当前文件的会话不可勾选。 | `MultiLivePanel.tsx:65`、`MultiLivePanel.tsx:77`、`MultiLivePanel.tsx:97` |

**终端、AI 与监控**

| 建议编号 | 功能点、入口与文案 | 源码依据 |
|---|---|---|
| TERM-24 | “最多 N 个终端标签”的实际限制是 **8**；达到后不能新建。 | `useTerminalTabs.ts:16`、`useTerminalTabs.ts:114` |
| TERM-25 | 除拖放和右键外，终端工具栏也有上传按钮；没有上传回调时禁用并提示“上传通道未就绪”。 | `TerminalWorkspace.tsx:931`、`TerminalWorkspace.tsx:932` |
| TERM-26 | 浏览器终端分屏与画中画互斥：已进 PiP 禁分屏，分屏时提示先取消分屏；不支持的浏览器有“当前浏览器不支持画中画”提示。 | `TerminalWorkspace.tsx:921`、`TerminalWorkspace.tsx:949`、`TerminalWorkspace.tsx:953` |
| TERM-27 | 已有标签、尚未收到远端首屏时有连接蒙层，说明 SSH 握手约 1～3 秒；断线重试显示“连接已断开，正在重试（第 N 次）”。 | `TerminalWorkspace.tsx:1051`、`TerminalWorkspace.tsx:1054` |
| TERM-28 | 命令历史不止键盘操作：单击填入，Mod+单击直接执行；点星标可“取消收藏”。 | `TerminalHistoryPanel.tsx:168`、`TerminalHistoryPanel.tsx:184` |
| TERM-29 | 历史本身为空与过滤零命中是两个空态，后者是“没有匹配的命令。” | `TerminalHistoryPanel.tsx:152`、`TerminalHistoryPanel.tsx:156` |
| TERM-30 | 命令历史收藏置顶，最多保留 50 个收藏；不同于历史总数上限 500。 | `TerminalHistoryPanel.tsx:63`、`useTerminalHistory.ts:87` |
| TERM-31 | 历史中命中危险命令规则的行会标红提示；这是视觉提醒，不是禁止点选或执行。 | `useTerminalHistory.ts:24`、`TerminalHistoryPanel.tsx:161`、`TerminalHistoryPanel.tsx:166` |
| TERM-32 | 同一服务器重复执行相同命令会合并、更新最近时间并显示 `×N`；非“仅本机”时行上还显示来源服务器。 | `useTerminalHistory.ts:123`、`TerminalHistoryPanel.tsx:189` |
| AI-23 | 服务商表单有“API Endpoint”和密码型“API Key”输入；Ollama 不显示 Key 字段。 | `TerminalAISettings.tsx:101`、`TerminalAISettings.tsx:110` |
| AI-24 | 只剩一个服务商时不显示删除；删除当前默认服务商后，默认值切到剩余第一项。 | `TerminalAISettings.tsx:192`、`TerminalAISettings.tsx:289` |
| AI-25 | AI 设置的“返回对话”和右上“关闭”都会清掉尚未保存的服务商表单草稿。 | `TerminalAISettings.tsx:244`、`TerminalAISettings.tsx:251` |
| AI-26 | “手动添加模型 ID”靠 Enter 提交；去首尾空格，空值和重复 ID 不添加。 | `TerminalAISettings.tsx:66`、`TerminalAISettings.tsx:155` |
| MON-20 | 当前服务器体检完成后显示健康分圆环：100 减去每项危险 12 分、每项注意 4 分，最低 0；低于 60、低于 85、其余为三档。 | `ServerMonitorCard.tsx:382`、`ServerMonitorCard.tsx:584`、`ServerMonitorCard.tsx:594` |

**设置、更新与通用交互**

| 建议编号 | 功能点、入口与文案 | 源码依据 |
|---|---|---|
| SET-27 | 图片背景除手输地址，还有“选择图片”和“清除”；无图时清除禁用。 | `ConnectionSettingsWorkspace.tsx:1910`、`ConnectionSettingsWorkspace.tsx:1925`、`ConnectionSettingsWorkspace.tsx:1931` |
| SET-28 | 强调色覆盖除“跟随主题”外，可选预置色，也可打开系统颜色选择器自选。 | `ConnectionSettingsWorkspace.tsx:2035`、`ConnectionSettingsWorkspace.tsx:2049` |
| SET-29 | 水印作用范围可选“日志/预览区”或“全局”；透明度允许 1%～20%。 | `ConnectionSettingsWorkspace.tsx:2086`、`ConnectionSettingsWorkspace.tsx:2095`、`ConnectionSettingsWorkspace.tsx:2102` |
| UPD-13 | “更多信息”是折叠区：桌面显示“检查记录 · 更新源 · 关于”，非桌面只有“检查记录 · 关于”，也不提供桌面更新主动作。 | `UpdateCenterPanel.tsx:560`、`UpdateCenterPanel.tsx:638`、`UpdateCenterPanel.tsx:644` |
| UPD-14 | 下载中或已下载待安装时禁止保存更新源；未修改或 URL 无效时同样禁用。 | `UpdateCenterPanel.tsx:415`、`UpdateCenterPanel.tsx:662` |
| UPD-15 | 更新源测试和保存分别有错误反馈：“更新源不可达：…”与“更新源保存失败”。 | `UpdateCenterPanel.tsx:428`、`UpdateCenterPanel.tsx:446` |
| UI-13 | 通用确认框和输入框均可点遮罩取消；点对话框内部不关闭。 | `ModalDialogs.tsx:46`、`ModalDialogs.tsx:92` |
| UI-14 | 自绘窗口控制有宿主限制：Windows Electron 主窗口及日志／终端独立窗使用，不是所有平台和所有进度／工具小窗都显示。 | `App.tsx:373` |
| UI-15 | 根组件渲染出错时有整页降级：“页面出错了”、原始错误信息和“刷新页面”按钮。 | `../main.tsx:62`、`../main.tsx:72`、`../main.tsx:76`、`../main.tsx:114` |
| UI-16 | 通用右抽屉可 Esc 或 × 关闭；视口 ≥1440 px 时推挤主内容且宽度至多 420 px，更窄时覆盖显示。适用于仍可达的传输记录、高级检索等抽屉。 | `Drawer.tsx:19`、`Drawer.tsx:45`、`Drawer.tsx:55`、`Drawer.tsx:74`、`SearchQueryPanel.tsx:183` |

**总体判断**

清单作为**源码索引，可信度中等；作为正式系统功能及验收清单，可信度不足**。本次确认 **70 处遗漏、67 个错误编号**。其中最应先修的不是字词，而是 **19 条已随工具抽屉失去入口的正文记录，加上 4 条未挂载的旧监控列表记录**。这 23 条会直接导致验收人员寻找并不存在的界面。

建议先纠正这 23 条及 RM-11，再合并旧凭证、旧导入、复制路径的重复记录；最后把确认框、平台差异和限制条件补入对应原条。**不要用 `388 + 70 − 67` 计算“真实功能数”**：文案纠错不减少功能，遗漏的限制也不应都拆成独立功能。
hook: Stop
hook: Stop Completed
