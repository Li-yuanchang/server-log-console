# 正式系统功能清单

- 基于提交：`5e2629b chore(0.3.337): 工作区满幅与滚动条权威归一（补版本号与条目）`
- 生成日期：2026-11-26
- 范围：`apps/extension/src`（以 `ui/*.tsx`、`ui/*.ts` 为主）。下文「源码位置」除特别注明外均相对 `apps/extension/src/ui/`。
- 说明：⌘ 在 Windows/Linux 下由 `formatKeyHint` 显示为 Ctrl；带「桌面」标注的快捷键仅 Electron 生效。
- 状态标记：【入口下线】代码保留但当前主界面无入口；【已合并】并入他条；【补】2026-11-26 依据审计新增；【文案与行为不符】界面说明与实际行为不一致，条目保留以待修正。
- 修订：2026-11-26 依据 `design/ui-v2/coverage/codex-features-review.md` 逐条回源码核对后修订，明细见文末「修订记录」。

## 模块条目数小计

「现有」= 原编号且当前可用（含标【文案与行为不符】者）；「入口下线」= 代码保留、当前主界面无入口；「已合并」= 旧流程并入其他编号、不再单独计为功能；「补」= 本次依据审计新增。

| 模块 | 前缀 | 现有 | 入口下线 | 已合并 | 补 | 编号合计 |
| --- | --- | --- | --- | --- | --- | --- |
| 工作区与会话页签 | WS | 18 | 0 | 0 | 1 | 19 |
| 服务器管理与连接 | SRV | 34 | 0 | 2 | 1 | 37 |
| 连接导入（FinalShell / Xshell） | IMP | 13 | 0 | 2 | 0 | 15 |
| 侧栏与目录树 | SIDE | 13 | 0 | 0 | 0 | 13 |
| 文件浏览器 | FB | 25 | 0 | 0 | 0 | 25 |
| 文件操作 | FOP | 12 | 0 | 0 | 0 | 12 |
| 传输（上传/下载/队列/历史/画中画） | XFER | 20 | 0 | 1 | 1 | 22 |
| 文件预览与编辑 | PRV | 23 | 4 | 0 | 0 | 27 |
| 日志查看 | LOG | 35 | 0 | 0 | 2 | 37 |
| 日志检索 | SRCH | 22 | 0 | 0 | 0 | 22 |
| 实时跟随 / 多窗格 / 录制 | LIVE | 21 | 0 | 0 | 0 | 21 |
| 终端 | TERM | 22 | 1 | 0 | 2 | 25 |
| 终端 AI 助手 | AI | 22 | 0 | 0 | 0 | 22 |
| 服务器监控与诊断 | MON | 8 | 11 | 0 | 0 | 19 |
| SSH 隧道 | TUN | 0 | 4 | 0 | 0 | 4 |
| 批量命令 | BAT | 0 | 4 | 0 | 0 | 4 |
| 设置（连接服务 / 偏好 / 外观） | SET | 26 | 0 | 0 | 0 | 26 |
| 安全 | SEC | 8 | 0 | 0 | 0 | 8 |
| 更新中心 | UPD | 12 | 0 | 0 | 0 | 12 |
| 命令面板与全局快捷键 | KEY | 8 | 0 | 0 | 2 | 10 |
| 侧边面板 / 移动端 | MOB | 5 | 0 | 0 | 0 | 5 |
| 通用交互 | UI | 12 | 0 | 0 | 2 | 14 |
| **合计（22 个模块）** | | **359** | **24** | **5** | **11** | **399** |
| 已移除或隐藏（文末单列） | RM | | | | | 14 |

当前可用功能编号 = 现有 359 + 补 11 = **370**。

---

## 1. 工作区与会话页签（WS）

| 编号 | 功能点 | 入口与交互（按钮文案 / 菜单项 / 快捷键 / 状态提示） | 源码位置（文件:行号） |
| --- | --- | --- | --- |
| WS-01 | 工作区页签条 | 标签「工作区」+「共 N 个」；页签上服务器名旁有分组时显示分组 chip | WorkspaceSessionTabs.tsx:41-42; WorkspaceSessionTabs.tsx:80-81 |
| WS-02 | 关闭单个工作区页签 | 页签 ×，aria「关闭 {服务器名}」 | WorkspaceSessionTabs.tsx:86 |
| WS-03 | 新建会话 | 按钮 title「打开服务器（⌘K）」，aria「新建会话」 | WorkspaceSessionTabs.tsx:99-100 |
| WS-04 | 页签右键菜单 | 复制服务器名称 / 复制主机地址（有主机时）/ 新增服务器 / 关闭其他工作区 / 关闭工作区 | WorkspaceTabContextMenu.tsx:26-61 |
| WS-05 | 复制名称/地址反馈 | toast「已复制服务器名称」「已复制主机地址」 | App.tsx:5940-5946 |
| WS-06 | 关闭其他工作区 | 「已关闭其他 N 个工作区。」/「没有其他工作区可关闭。」；右键非激活页时关闭后切到该页 | useServerManagement.ts:164-194 |
| WS-07 | 检索中锁定切换/关闭 | 「检索进行中，请先停止检索再切换工作区。」「…再关闭工作区。」（状态栏 + 错误 toast） | useServerManagement.ts:124-171 |
| WS-08 | 连接未完成时禁止切换 | 「当前检索或连接操作尚未完成，请稍后再切换工作区。」 | useServerManagement.ts:95 |
| WS-09 | 工作区页签拖拽排序 | 拖动页签重排 | useWorkspaceTabDrag.ts（全文件） |
| WS-10 | 启动卡：正在连接本地服务 | 标题「正在连接本地服务」，步骤「探测服务 → 加载服务器」，chip「自动重试…」 | WorkspaceStartupCards.tsx:39-42 |
| WS-11 | 启动卡：连接服务离线 | 「连接服务离线」；按钮「连接服务设置」「检查服务」；chip「{地址} · 未响应 · 自动重试中」 | WorkspaceStartupCards.tsx:54-62 |
| WS-12 | 启动卡：还没有服务器 | 「还没有服务器」；按钮「手动新增」「导入 FinalShell」；chip「导入只读配置 · 不改动原始数据」 | WorkspaceStartupCards.tsx:73-80 |
| WS-13 | 无服务器概览面板（数码屏） | 「全局概览」：服务器 N 台已登记 / 分组 N 个 / 最近使用（尚无记录） | App.tsx:2911-2948 |
| WS-14 | 未选服务器空态 | 「先选一台服务器」「选好后就能浏览远程目录、上传文件、打开日志。」按钮「打开检索」，步骤「选择服务器 → 浏览目录 → 查看日志」 | App.tsx:2952-2956 |
| WS-15 | 最近使用列表 | 按最近使用时间排序取前 6 台（无使用记录的服务器按原序补位）；仅当首行确有使用记录时标「上次使用」；行上显示名称、`user@host:port` 与「连接」，不逐行显示相对时间——「刚刚 / N 分钟前 / N 小时前 / N 天前」的数字与单位在左侧数码屏（WS-13）；底部「共 N 台已登记 · N 个分组」 | App.tsx:2865-2895, 2934-2942, 2962-2972 |
| WS-16 | 内容视图切换（日志/文件/终端） | title「查看日志预览/查看日志结果/暂无日志结果」（无服务器时禁用）「查看文件目录 / 先选择服务器」「查看终端 / 收起终端 / SSH 连接失败，请先在设置中修正凭证后重试」 | App.tsx:4277-4313; App.tsx:4282-4284 |
| WS-17 | 关闭窗口确认 | 「关闭确认」：「有 N 个终端会话正在连接，关闭将断开全部连接。」/「确定要关闭当前窗口吗？」按钮「关闭」 | App.tsx:3069-3073 |
| WS-18 | 本地连接服务探测 | 「正在检查本地连接服务...」→「连接服务已就绪」/「正在等待内置连接服务启动...」/「连接服务不可达：{地址}」 | useLocalService.ts:19-39 |
| WS-19 | 无会话空拖拽条【补】 | 无工作区会话时页签位置保留同高空条，作为窗口拖拽区；独立小窗不渲染 | App.tsx:4245-4258 |

## 2. 服务器管理与连接（SRV）

| 编号 | 功能点 | 入口与交互 | 源码位置 |
| --- | --- | --- | --- |
| SRV-01 | 读取服务器清单 | 「已载入 N 台服务器，请在左侧选择一台。」/ 无服务器提示 | useServerManagement.ts:81-82 |
| SRV-02 | 清单读取失败 | 「本地连接服务不可用：{原因}」 | useServerManagement.ts:85-88 |
| SRV-03 | 新增 / 编辑连接表单 | 标题「新增手动连接」/「编辑连接」；「连接信息与凭证在同一表单维护，保存后生效。」；导入连接（FinalShell / Xshell）也可就地编辑，表单标「编辑导入连接 · 就地保存」，重新导入时默认保留本地修改 | ConnectionSettingsWorkspace.tsx:1165-1178; ConnectionSettingsWorkspace.tsx:1308, 1532 |
| SRV-04 | 基础字段 | 名称 / 主机 / 端口 / 用户名 / 日志目录 | ConnectionSettingsWorkspace.tsx:1351-1367 |
| SRV-05 | 日志模式 | 下拉「自定义」「系统日志」 | ConnectionSettingsWorkspace.tsx:1371-1376 |
| SRV-06 | 连接方式 | 下拉「普通直连」「堡垒机入口」「经堡垒机目标机」，附说明（如「保存后还需要在当前连接里指定入口账号。」） | ConnectionSettingsWorkspace.tsx:246-254, 1381-1386 |
| SRV-07 | 标签 | 标签输入 | ConnectionSettingsWorkspace.tsx:1391 |
| SRV-08 | 分组（层级） | placeholder「留空即未分组，用 / 分层：生产 / 华东」；下拉「选择已有分组 / 收起已有分组」；提示「留空 → 归入「未分组」」「复用已有分组」「将新建分组「X」」；空态「还没有已有分组，直接输入即可新建」；Esc 关闭 | ConnectionSettingsWorkspace.tsx:652, 1400-1455 |
| SRV-09 | 密码 | placeholder「留空则不更新密码」；「显示密码 / 隐藏密码」 | ConnectionSettingsWorkspace.tsx:1462-1480 |
| SRV-10 | 私钥 | placeholder「可直接粘贴私钥内容」；「显示私钥 / 隐藏私钥」 | ConnectionSettingsWorkspace.tsx:1491-1507 |
| SRV-11 | 表单内测试连接（免保存） | 按钮「测试连接 / 测试中…」；结果「正在测试连接 / 连接测试通过 / 连接测试失败」；校验「请先填写主机地址。」「请先填写密码或私钥再测试。」「主机、端口或用户名已改动，已保存的凭证不再适用…」 | ConnectionSettingsWorkspace.tsx:807-852, 1326-1344 |
| SRV-12 | 保存连接 | 「取消」「保存连接」；校验「请先填写服务器名称和主机地址。」「端口必须是 1-65535 之间的整数。」；成功 toast「已保存 X」；凭证也在此表单修改（凭证卡「编辑凭证」进入，原 SRV-19 并入） | useServerManagement.ts:219-257; ConnectionSettingsWorkspace.tsx:1318-1333; ConnectionSettingsWorkspace.tsx:995 |
| SRV-13 | 删除服务器 | 确认框「删除服务器」：「确定删除服务器「X」？删除后需重新添加并配置凭证。」按钮「删除」；toast「已删除 X」 | useServerManagement.ts:262-283 |
| SRV-14 | 设置中心服务器清单 | 搜索「搜索名称、主机或标签…」；按钮手动新建 / 导入；空态「没有匹配的服务器 · 试试更短的关键词，或清空筛选」；底部「N 台连接 · 手动 N」 | ConnectionSettingsWorkspace.tsx:1081-1148 |
| SRV-15 | 当前连接标记 | chip「当前连接」 | ConnectionSettingsWorkspace.tsx:1133, 1169 |
| SRV-16 | 服务器详情操作 | 测试（用已保存凭证）/ 打开终端 / ⋯ 更多：复制地址、清除凭证、导入连接；「返回服务器清单」 | ConnectionSettingsWorkspace.tsx:1158-1210 |
| SRV-17 | 连接凭证卡 | 「已有可用凭证 · 来源」/「尚未配置可用凭证」；「编辑凭证」；认证方式 / 用户名 / 私钥（已保存/未配置） | ConnectionSettingsWorkspace.tsx:985-1000 |
| SRV-18 | 测试已保存凭证 | 「正在测试连接凭证...」；toast「凭证可用：X」/「凭证不可用：X」；通过后回写连接状态 | useServerConnection.ts:198-211 |
| SRV-19 | 【已合并】保存凭证 | 已并入 SRV-12/SRV-22：当前入口是凭证卡「编辑凭证」→ 合并表单回填 → 「保存连接」。旧独立保存回调（onSaveCredential / onSaveCredentialFor）仍定义并传参，但无按钮消费。 原描述：「正在保存连接凭证...」→「连接凭证已保存：X（已更新密码/私钥 或 继续沿用已有密钥）」 | useServerConnection.ts:225-243, 282-307; App.tsx:5798, 5823; ConnectionSettingsWorkspace.tsx:202, 216, 995, 1331 |
| SRV-20 | 【已合并】读取已保存凭证明文 | 已并入 SRV-22：明文仅在编辑表单内回填。旧读取回调（onLoadCredentialSecret / onLoadCredentialSecretFor）仍定义并传参，但无按钮消费。 原描述：「已读取 X 的保存凭证，可查看、复制或覆盖。」/「X 当前没有保存密码或私钥。」 | useServerConnection.ts:250-258, 315-323; App.tsx:5799, 5824; ConnectionSettingsWorkspace.tsx:203, 217, 695-706 |
| SRV-21 | 清除凭证 | 确认框「清除连接凭证」：「确定清除「X」保存的密码 / 私钥？…」按钮「清除」 | App.tsx:5804-5832; useServerConnection.ts:266-272 |
| SRV-22 | 编辑时回填凭证 | 「已回填保存的密码与私钥/密码/私钥」；入口为凭证卡「编辑凭证」，完整文案「已回填保存的…，可直接保存或修改」（原 SRV-20 并入） | ConnectionSettingsWorkspace.tsx:704; ConnectionSettingsWorkspace.tsx:695-706, 995 |
| SRV-23 | 连接信息只读卡 | 主机 / 端口 / 用户名 / 类型 / 目录 / 分组 / 来源 / 日志目录 / 认证 / 说明 / 标签；按钮「编辑」「编辑连接」 | ConnectionSettingsWorkspace.tsx:1527-1545, 1631-1660 |
| SRV-24 | 堡垒机连接入口配置 | 「入口账号与 JumpServer 规则」：入口账号（自动尝试）、JumpServer 模式（自动推断 / 按关键字搜索资产）、搜索关键字、资产 ID | ConnectionSettingsWorkspace.tsx:1553-1593 |
| SRV-25 | 直连服务器提示 | 两个分支：① 可配置连接入口但无需搜索规则时，显示「这台服务器不需要 JumpServer 搜索规则」「如果它本身就是堡垒机入口，通常直接打开终端后再进入目标机即可。」；② 普通直连显示折叠摘要「当前服务器按直连处理」「展开配置堡垒机 ▾」，展开后「如果你希望它走堡垒机…」 | ConnectionSettingsWorkspace.tsx:1555, 1606-1623 |
| SRV-26 | 保存二跳设置 | 「正在保存二跳设置...」→「二跳设置已保存。」 | useServerConnection.ts:349-365 |
| SRV-27 | JumpServer 资产搜索 | 「先输入 JumpServer 搜索关键字，再读取资产列表。」「已唯一命中 JumpServer 资产：X」「已读取 N 条 JumpServer 资产。」 | useServerConnection.ts:407-428 |
| SRV-28 | 应用跳转资产并重连 | 「正在应用跳转资产…」→「已选定跳转资产 X，正在重连…」 | useServerConnection.ts:377-392 |
| SRV-29 | 连接测试与目录探测 | 「正在自动连接服务器... / 正在测试服务器连接...」；堡垒机经 SFTP 读目录、读取失败回退根目录；目录不可读回退 | useServerConnection.ts:442-526 |
| SRV-30 | 连接失败提示 | 「连接失败：X」/「自动连接未完成：X」；附「可在设置中心的「当前服务器」里切换跳转入口后重试。」或「凭证可能已过期或需要重新录入。」 | useServerConnection.ts:533-558 |
| SRV-31 | 连接中空态 | 「正在连接 X」「通常 2 秒内完成，连上后自动打开目录。」；状态「握手中 / 等待建立 SSH 连接」 | App.tsx:2845, 5365-5366 |
| SRV-32 | 连接失败空态 | 「连接失败」；按钮「重连」「连接设置」 | App.tsx:5380-5384 |
| SRV-33 | 连接问题浮层（跳转资产候选） | 「连接失败」+ 候选列表「跳转资产候选」，按钮「使用」；对话框另有「重连」（忙时禁用）「稍后再说」「去修改凭证」，点遮罩关闭，默认不跳转设置中心 | App.tsx:5979-6002; App.tsx:5965-5967, 6014-6031 |
| SRV-34 | 详情区未选空态 | 「选择左侧服务器查看连接详情」「点击清单顶部「＋ 新增」手动添加，或点「导入」…」 | ConnectionSettingsWorkspace.tsx:1673-1674 |
| SRV-35 | 连接来源标签 | 「手动连接」/ FinalShell / Xshell /「内置」 | ConnectionSettingsWorkspace.tsx:239-242 |
| SRV-36 | 最近目录 | 「最近目录：X」 | ConnectionSettingsWorkspace.tsx:1685 |
| SRV-37 | 连接此服务器【补】 | 设置中心服务器详情按钮「连接此服务器」（忙时禁用）；点击选中该服务器并关闭设置中心 | ConnectionSettingsWorkspace.tsx:1642-1644; App.tsx:5790-5792 |

## 3. 连接导入（IMP）

| 编号 | 功能点 | 入口与交互 | 源码位置 |
| --- | --- | --- | --- |
| IMP-01 | 自动导入卡 | kicker「自动导入」FinalShell：检查服务 / 保存目录 / 立即导入（均在忙时禁用；「立即导入」另要求连接服务在线，点击进入变更预览 IMP-11） | ConnectionSettingsWorkspace.tsx:1224-1231 |
| IMP-02 | 配置目录输入 | 「配置目录」，按平台示例 placeholder（Windows 盘符路径 / ~/Library/FinalShell/conn） | ConnectionSettingsWorkspace.tsx:1238-1246 |
| IMP-03 | 选择配置目录 | 按钮 title「选择 FinalShell 配置目录」；按钮文字「浏览」，依赖桌面端本地选目录接口（缺失时无响应）；选中即保存并重新检测，不必再点「保存目录」 | ConnectionSettingsWorkspace.tsx:1263; ConnectionSettingsWorkspace.tsx:1251-1265 |
| IMP-04 | 检测目录（只读不导入） | title「检测当前配置目录是否有效，只读不导入」；「识别成功：路径 · 服务器 N 台 · 分组 N 组（· N 台私钥未读到）」/「识别失败：已检测 N 个位置均未找到」 | ConnectionSettingsWorkspace.tsx:1274; useImportSettings.ts:98-107 |
| IMP-05 | 导入状态信息 | 导入状态 / 识别结果 / 上次导入 / 检测路径 | ConnectionSettingsWorkspace.tsx:1281-1284 |
| IMP-06 | Xshell 兼容导入 | kicker「兼容导入」，导入按钮与状态行 | ConnectionSettingsWorkspace.tsx:1291-1299 |
| IMP-07 | 导入预览前置与失败 | 正式入口（设置中心「立即导入」、启动卡「导入 FinalShell」）一律先走变更预览：连接服务离线时「连接服务不可用，无法读取导入变更。」；在线时状态「正在比对 X 配置变更…」并打开 IMP-11 对话框；读取失败见 IMP-14「无法读取变更」+「重试」。原「未找到 X 配置目录…」「已找到配置目录 X，但其中没有可导入的连接」属旧直接导入 importFromTool，当前无界面调用 | useImportSettings.ts:114-120, 123; App.tsx:4531-4535, 5774-5778; ImportPreviewDialog.tsx:136-138 |
| IMP-08 | 【已合并】私钥未读到告警 | 已并入 IMP-13：正式流程的私钥未读到告警显示在变更预览中。原文案出自旧直接导入 importFromTool，它只被未消费的 importFromFinalShell 调用。 原描述：「已导入，但 A、B 等 N 台的私钥未读到，凭证不完整…」 | useImportSettings.ts:146-155; useImportSettings.ts:123, 178-180; ImportPreviewDialog.tsx:221-225 |
| IMP-09 | 【已合并】导入成功 | 已并入 IMP-15：正式流程的成功反馈是变更预览的应用摘要。原文案同属旧直接导入 importFromTool，当前无界面调用。 原描述：「已导入 N 台服务器，时间 T」「X 连接导入完成。」 | useImportSettings.ts:162-175; useImportSettings.ts:162-180; ImportPreviewDialog.tsx:92-104 |
| IMP-10 | 保存 FinalShell 目录 | 「正在保存 FinalShell 目录...」→「FinalShell 目录已保存。」（清空则回退自动检测） | useImportSettings.ts:79-90 |
| IMP-11 | 重新导入变更预览 | 对话框「重新导入 X · 变更预览」；「正在比对…」「N 处变化 · 未匹配 N 台」 | ImportPreviewDialog.tsx:119-134 |
| IMP-12 | 逐项决策 | 「新增」（加入）；「已从 X 移除 · 需要你决定」（删除/保留，默认保留，附本地配置警告）；「参数有变化 · 需要你决定」（用 X 的 / 保留本地）；「参数有变化」项默认也保留本地值；页脚实时显示「删除 n · 覆盖 n · 新增 n」 | ImportPreviewDialog.tsx:155-215, 276; ImportPreviewDialog.tsx:46-48, 234-237 |
| IMP-13 | 预览中的私钥告警 | 「N 台私钥未读到」 | ImportPreviewDialog.tsx:221-225 |
| IMP-14 | 应用 / 取消 / 重试 | 「应用变更 / 正在应用…」「取消」；错误「无法读取变更」+「重试」；无变化「与当前记录完全一致…」；应用期间头部与页脚「取消」均禁用 | ImportPreviewDialog.tsx:129-148, 236-246; ImportPreviewDialog.tsx:128, 239 |
| IMP-15 | 应用结果摘要 | 「新增 N · 删除 N · 更新 N · 保留 N」或「没有变化」 | ImportPreviewDialog.tsx:92-104 |

## 4. 侧栏与目录树（SIDE）

| 编号 | 功能点 | 入口与交互 | 源码位置 |
| --- | --- | --- | --- |
| SIDE-01 | 侧栏头 | 标题「服务器」（桌面）/「日志控制台」（浏览器），「N 台」 | SidebarPanel.tsx:103-104 |
| SIDE-02 | 命令面板按钮 | title「命令面板 (⌘K)」 | SidebarPanel.tsx:110-111 |
| SIDE-03 | 设置中心按钮 + 更新红点 | 「打开设置中心 / 关闭设置中心」；aria「有新版本可更新」 | SidebarPanel.tsx:118-128 |
| SIDE-04 | 左栏视图 Tab | 「服务器」「监控」（每次启动默认服务器）；「监控」Tab 仅在已纳入监控条目 > 0 时显示数量徽标 | SidebarPanel.tsx:77, 135-152; SidebarPanel.tsx:153 |
| SIDE-05 | 服务器过滤 | placeholder「输入名称、分组或地址」（输入即过滤） | SidebarPanel.tsx:168 |
| SIDE-06 | 服务离线态 | 「正在等待内置连接服务启动」/「本地服务未启动」 | SidebarPanel.tsx:199-200 |
| SIDE-07 | 无服务器空态 | 「还没有服务器」「检查 FinalShell 目录后导入，或手动补录连接信息。」；左栏过滤零命中时同样显示此空态（不同于设置中心「没有匹配的服务器」） | SidebarPanel.tsx:216-217; SidepanelMobile.tsx:38; SidebarPanel.tsx:211-219 |
| SIDE-08 | 服务器分组树 | 按 groupPath 分组，无分组归「未分组」；分组标题右侧显示组内（过滤后）条数 | useFileBrowserComputed.ts:137; SidepanelMobile.tsx:46-49 |
| SIDE-09 | 连接状态点 | 行上状态点只有三种：当前服务器按连接测试结果显示已连接（dot-connected）或待连（dot-pending），非当前服务器一律 idle。「服务离线 > 连接失败 > 连接中 > 已连接 > 未连接」五级优先级出自旧注释，不是行上的指示器 | SidepanelMobile.tsx:62; SidebarPanel.tsx:89-91（注释） |
| SIDE-10 | 目录树展开/折叠 | title「展开 / 折叠」 | FileBrowserTreeColumn.tsx:217-218 |
| SIDE-11 | 目录树宽度拖拽 | title「拖拽调整目录宽度」 | App.tsx:5450, 5558 |
| SIDE-12 | 目录树摘要 | 「目录树」「N 个目录」 | App.tsx:5438-5439, 6068-6069 |
| SIDE-13 | 窄屏打开目录树 | 按钮 title「打开目录树」 | App.tsx:4375 |

## 5. 文件浏览器（FB）

| 编号 | 功能点 | 入口与交互 | 源码位置 |
| --- | --- | --- | --- |
| FB-01 | 路径栏面包屑 | 中间层级折叠，aria「展开被隐藏的 N 级目录」 | FileBrowserPathbar.tsx:189 |
| FB-02 | 路径编辑模式 | 点击进入编辑，Enter 跳转，Esc 取消 | FileBrowserPathbar.tsx:120-148 |
| FB-03 | 路径历史下拉 | 空态「暂无历史记录」；Esc 关闭；最近访问目录按服务器分开保存，每服最多 20 条 | FileBrowserHistoryDropdown.tsx:10; App.tsx:3914; storage.ts:157-158, 177-179 |
| FB-04 | 后退 / 前进 | 「已返回目录：X」「已前进目录：X」；文件模式支持鼠标侧键（XButton1/2）按目录历史后退 / 前进 | App.tsx:2730-2738; App.tsx:2745-2757 |
| FB-05 | 过滤当前目录 | placeholder / aria「过滤当前目录」（无服务器时禁用）。另一 placeholder「输入关键词过滤当前目录...」属未挂载的旧组件 FileBrowserFilterBar | FileBrowserActions.tsx:88-92 |
| FB-06 | 上传文件按钮 | title「上传文件」 | FileBrowserActions.tsx:94 |
| FB-07 | 刷新目录 | title「刷新目录」；有服务器即可用，忙时仍可刷新；「上传文件」「新建目录」「上传目录」忙时禁用 | FileBrowserActions.tsx:98; FileBrowserActions.tsx:94, 98, 125-129 |
| FB-08 | 更多菜单 | title「返回上级 / 新建目录 / 上传目录 / 历史与传输记录」；菜单内「最近访问的目录」「传输记录」是两个独立项 | FileBrowserActions.tsx:104; FileBrowserActions.tsx:134-140 |
| FB-09 | 传输进行中 chip | 有活动传输才出现；「{详情} · 点击查看传输记录」 | FileBrowserActions.tsx:148-156 |
| FB-10 | 表头排序 | 名称 / 大小 / 修改时间 / 类型，点击切换 | App.tsx:5497-5508 |
| FB-11 | 全选 | aria「选择当前目录全部项目」 | App.tsx:5493 |
| FB-12 | 行复选框 | aria「选择 X」 | FileBrowserTableRows.tsx:245 |
| FB-13 | 行内操作 | 下载（文件）/ 重命名 / 移动 / 更多操作；打开文案「打开」（目录）/「预览」（文件） | FileBrowserTableRows.tsx:145, 274-303 |
| FB-14 | 行内传输进度 | 行内进度条 aria「X 传输进度」；表头「传输进度」列非常驻，仅 modern 布局且当前目录有活动上传 / 下载时出现 | FileBrowserTableRows.tsx:327; App.tsx:2169-2171, 5500, 5527 |
| FB-15 | 行键盘操作 | Space 勾选，Enter 打开；鼠标：无勾选时单击打开，已有勾选时单击切换勾选，双击始终进入目录 / 打开文件 | FileBrowserTableRows.tsx:201-206; FileBrowserTableRows.tsx:193-197, 211-214 |
| FB-16 | 类型列 | 「目录 / 文件」 | FileBrowserTableRows.tsx:338 |
| FB-17 | 空目录 | 「当前目录为空」/「目录为空」「回到上一级，或切换其他服务器。」按钮「返回上一级」 | FileBrowserTableRows.tsx:127; App.tsx:5522, 5608-5610 |
| FB-18 | 目录骨架屏 | 「正在读取远程目录」（9 行） | DirSkeleton.tsx:21-38; App.tsx:5513 |
| FB-19 | 多选批量栏 | 「已选 N 项」：批量移动 / 批量删除 / 清空选择；提示「Esc 清空 · 双击进入 · 拖拽移动」 | App.tsx:5401-5433 |
| FB-20 | Esc 清空选择 | 「已清空文件选择。」 | App.tsx:3930-3947 |
| FB-21 | 拖拽上传落点 | 「松开上传到 {目录}」，含文件夹时「内部的文件会在放下后统计」 | FileBrowserContentColumn.tsx:30-45 |
| FB-22 | 非落点拖拽防护 | 拖到非上传区阻止默认导航并复位遮罩 | App.tsx:1418 |
| FB-23 | 空白区右键菜单 | 空白处右键，Esc 关闭；菜单项：返回上级 / 刷新目录 / 新建目录 / 上传文件 / 上传目录 | App.tsx:3895; App.tsx:5898-5930 |
| FB-24 | 目录树 + 列表双栏布局 | FileBrowserGrid 是容纳目录树列与内容列的布局容器（树宽可拖拽，见 SIDE-11），不是用户可切换的「网格 / 条带视图」；FileBrowserStrip 未挂载 | FileBrowserGrid.tsx:3; App.tsx:5353（注释）, 5389, 5540 |
| FB-25 | 打开目录 | 「正在打开目录 X...」「正在读取远程目录...」→「目录读取完成，共 N 项。」 | App.tsx:2196; useLogViewer.ts:690-696 |

## 6. 文件操作（FOP）

| 编号 | 功能点 | 入口与交互 | 源码位置 |
| --- | --- | --- | --- |
| FOP-01 | 文件右键菜单 | 打开 / 预览（目录为「打开」）、下载、编辑、移动到、重命名、复制远程路径、复制文件名、解压到当前目录、解压到...、压缩为 zip（title「打包为 zip 归档」）、新建子目录、删除；按类型裁剪：仅文件有下载、编辑，仅归档有两种解压，仅目录有新建子目录；下载 / 重命名 / 删除旁的 ⌘D、F2、⌫ 键帽仅为菜单提示，文件行实际只处理 Space、Enter | FileContextMenu.tsx:69-118; FileContextMenu.tsx:57-58, 71-119; FileBrowserTableRows.tsx:199-207 |
| FOP-02 | 复制路径 / 文件名 | 「已复制路径」「已复制文件名」 | App.tsx:5879-5883 |
| FOP-03 | 删除单项 | 确认标题「删除目录/文件」：目录「确定删除远程目录及其全部内容？此操作不可撤销。」；文件「确定删除远程文件？此操作不可撤销。」；按钮「删除」 | useFileOperations.ts:102-118（文案 108） |
| FOP-04 | 批量删除 | 确认「批量删除」；进度「正在删除 N 项...」；失败带「（已完成 i/N）」 | useFileOperations.ts:157-187 |
| FOP-05 | 重命名 | 对话框「重命名文件/文件夹」，按钮「确定」；「已重命名 A → B」 | DialogOverlays.tsx:155-158; useFileOperations.ts:202-207 |
| FOP-06 | 移动 | 对话框「移动文件/文件夹」「当前：路径」「目标目录」按钮「移动」 | DialogOverlays.tsx:167-171; useFileOperations.ts:228-233 |
| FOP-07 | 批量移动 | 「批量移动 N 项」「目标将保留原文件名或目录名。」；冲突「目标目录已存在同名文件：X」 | DialogOverlays.tsx:181-185; useFileOperations.ts:242-258 |
| FOP-08 | 移动目标校验 | 「目标位置无效：不能把目录移入它自己或它的子目录。」 | App.tsx:3869 |
| FOP-09 | 解压 | 对话框「解压文件」「目标目录」按钮「解压」；「已解压 X 到 Y」 | DialogOverlays.tsx:195-199; useFileOperations.ts:264-269 |
| FOP-10 | 新建目录 | 「新建目录」「在 X 下创建」「目录名称」按钮「创建」 | DialogOverlays.tsx:209-213; useFileOperations.ts:275-280 |
| FOP-11 | 压缩 | 「压缩」「目标目录（留空则与源同目录）」按钮「压缩」；「已压缩 X → Y」 | DialogOverlays.tsx:223-227; useFileOperations.ts:286-291 |
| FOP-12 | 拖拽移动 | 拖未选中的行只移动该项，拖已选中的行移动整个选集；可落到目录行或左侧目录树；目标为自身或子目录时拦截（FOP-08）。批量栏「拖拽移动」只是提示 | FileBrowserTableRows.tsx:160-178; App.tsx:3858, 5433 |

## 7. 传输（XFER）

| 编号 | 功能点 | 入口与交互 | 源码位置 |
| --- | --- | --- | --- |
| XFER-01 | 分片上传 + 垃圾文件过滤 | 「正在上传 N 个文件（已过滤 N 个垃圾文件）」→「已上传 N 个文件到 X（跳过 N）」；全为垃圾文件「已过滤 N 个垃圾文件，无需上传」 | useFileTransfer.ts:838-935 |
| XFER-02 | 本地路径直传（桌面） | 「正在本地直传 N 个文件...」→「已本地直传 N 个文件到 X」 | useFileTransfer.ts:634-737 |
| XFER-03 | 上传暂停 / 继续 / 取消 | 「上传已暂停」「继续上传...」「正在取消上传...」「已取消上传」 | useFileTransfer.ts:285-304, 743, 941 |
| XFER-04 | 下载（桌面保存） | 「已保存到 X」；用户取消保存「下载已取消」 | useFileTransfer.ts:476-501 |
| XFER-05 | 下载（浏览器） | 「浏览器已弹出保存对话框：X」「请选择保存位置：X」「已开始下载 X」 | useFileTransfer.ts:512-546 |
| XFER-06 | 下载暂停 / 继续 / 取消 | 「下载已暂停」「继续下载...」「正在取消下载...」「已取消下载」 | useFileTransfer.ts:246-268, 573-584 |
| XFER-07 | 下载断点续传与重连 | 「下载连接已中断，正在重新建立…」「下载连接多次中断，请停止后重新下载」「远端文件已变化，从头重新下载…」 | useFileTransfer.ts:432-437, 561-564 |
| XFER-08 | 传输失败提示 | toast「下载失败：X」「上传失败：X」 | useFileTransfer.ts:587-598, 757-774, 955-969 |
| XFER-09 | 上传冲突对话框 | 「N 个文件已存在于目标目录」「覆盖会永久替换远端文件，无法撤销。」；逐项「覆盖 / 跳过 / 重命名」，「全部」批量设定；「大小相同」标记；「N 个新文件将正常上传」；复制目标路径；页脚实时汇总「覆盖 n · 重命名 n · 跳过 n」，按钮「取消」「继续上传」，任一项选覆盖时确认按钮为危险样式 | UploadConflictDialog.tsx:49-181; UploadConflictDialog.tsx:177-187 |
| XFER-10 | 跳过同名提示 | 「已跳过 N 个同名文件」 | useFileTransfer.ts:1042, 1081 |
| XFER-11 | 传输记录抽屉 | 抽屉「传输」，分组 Tab「传输中 / 已完成 / 失败」带计数；「取消」无独立 Tab，计入「失败」；页脚「每服务器独立 · 保留最近 50 条」【文案与行为不符】：界面按服务器过滤，持久化却是所有服务器共享最近 80 条 | TransferHistoryDrawer.tsx:198-235; TransferHistoryDrawer.tsx:96-99, 198-202, 214; App.tsx:1855; storage.ts:19, 280, 290 |
| XFER-12 | 记录搜索 | placeholder「搜索文件名或路径…」；实际匹配文件名、远程路径、本地路径、记录消息与服务器标签，忽略大小写 | TransferHistoryDrawer.tsx:253; TransferHistoryDrawer.tsx:82-88 |
| XFER-13 | 批量控制 | 「全部继续」「全部暂停」（直传仅文件边界生效）「全部取消」（立即断流） | TransferHistoryDrawer.tsx:267-291 |
| XFER-14 | 批次行 | 「批次 · N 个文件」，标签「直传 / 分片」，子项「排队中 / 已完成 / 失败」，「已暂停」 | TransferHistoryDrawer.tsx:314-345 |
| XFER-15 | 单项控制 | 继续 / 暂停 / 取消上传；下载「继续下载（从断点续读）」「暂停下载（停止读取，连接保持）」「取消下载（断开即销毁 SFTP 流）」；直传单文件「仅可取消」 | TransferHistoryDrawer.tsx:375-483 |
| XFER-16 | 历史条目操作 | 打开远程目录 / 复制远程路径 / 在 Finder 中显示；状态「成功 / 失败 / 取消」；失败反馈「复制远程路径失败：X」「定位本地文件失败：X」（原 XFER-21 远程路径部分并入） | TransferHistoryDrawer.tsx:59-61, 140-186; useTransferHistory.ts:107-110, 131-134 |
| XFER-17 | 抽屉空态 | 「没有进行中的传输」「没有已完成的传输记录 / 当前服务器暂无传输记录」「没有失败的传输记录」 | TransferHistoryDrawer.tsx:494-509 |
| XFER-18 | 传输画中画小窗 | 入口「弹出独立进度小窗」；小窗「准备中… / 正在上传 / 传输完成 / 传输失败 / 已取消」，按钮「继续 / 暂停 / 取消」 | TransferHistoryDrawer.tsx:297; TransferPipWindow.tsx:116-169 |
| XFER-19 | 工具栏进度摘要 | 「上传 N%（已暂停）」「下载 N%（已暂停）」 | App.tsx:3764-3765 |
| XFER-20 | 拖文件到终端上传 | 遮罩「松开上传到文件目录」，复用上传通道 | TerminalWorkspace.tsx:297-298, 875 |
| XFER-21 | 【已合并】复制传输记录路径 | 已并入 XFER-16：「复制远程路径」即 XFER-16 的同名按钮；「复制本地路径」回调传到 DialogOverlays 后未交给抽屉（抽屉只接 onCopyRemotePath），无界面入口；本地侧操作是「在 Finder 中显示」。 原描述：复制「远程路径 / 本地路径」 | App.tsx:6166-6167; DialogOverlays.tsx:125, 259; TransferHistoryDrawer.tsx:173-187 |
| XFER-22 | 清空本服务器传输记录【补】 | 抽屉页脚「清空本服务器」（无记录时禁用）；确认「清空传输记录」「确定清空当前服务器的 N 条传输记录？此操作不可撤销。」按钮「清空」；完成 toast「已清空 N 条传输记录」 | TransferHistoryDrawer.tsx:218-222; useTransferHistory.ts:74-88 |

## 8. 文件预览与编辑（PRV）

| 编号 | 功能点 | 入口与交互 | 源码位置 |
| --- | --- | --- | --- |
| PRV-01 | 打开预览 / 编辑 | 普通文件双击或右键「打开 / 预览」进入主日志查看器；右键「编辑」才进入文件预览 / 编辑对话框；归档、.class 等特殊格式在编辑入口内先分流（PRV-20~23）；失败「加载失败：X」 | FileContextMenu.tsx:68-82; App.tsx:3843, 5859-5860; useFileOperations.ts:311-314, 343-347 |
| PRV-02 | 大文件预览确认 | 「大文件预览」「文件较大（X），将以只读模式显示尾部内容。」按钮「继续预览」；阈值：普通文件 > 10 MiB（只读） | useFileOperations.ts:353-356; useFileOperations.ts:350-358 |
| PRV-03 | 大文件编辑确认 | 「大文件编辑」「…加载可能需要较长时间，是否继续？」按钮「继续编辑」；阈值：普通文件 > 2 MiB 且 ≤ 10 MiB；特殊预览格式先分流，不经过 PRV-02/03 两个确认 | useFileOperations.ts:364-367; useFileOperations.ts:344-347, 361-368 |
| PRV-04 | 只读标识 | chip「只读」；标签「尾部预览 / 录制预览」 | FilePreviewDialog.tsx:297, 338 |
| PRV-05 | 只读大文件限制 | 底栏「只读 · 大文件仅加载最后 1MB」 | FilePreviewDialog.tsx:500 |
| PRV-06 | 未保存标记 | 圆点 title「有未保存的修改」 | FilePreviewDialog.tsx:333 |
| PRV-07 | 保存 ⌘S | 按钮「保存 / 保存中…」；编辑器 Mod-s；底栏「⌘S 保存回…」 | FilePreviewDialog.tsx:347-352, 500; CodeEditor.tsx:425 |
| PRV-08 | 保存回写 | toast「正在保存 X...」→「已保存 X」/「保存失败：X」 | useFileOperations.ts:379-390 |
| PRV-09 | 未保存关闭确认 | 「未保存的更改」「文件已修改但未保存，确定放弃更改并关闭？」按钮「放弃更改」 | App.tsx:6153-6157 |
| PRV-10 | 文件内搜索 | ⌘F；placeholder「在文件中搜索…」；Enter 下一个，Esc 关闭；上一个 / 下一个 / 位置范围 / 关闭搜索；Shift+Enter 上一处 | FilePreviewDialog.tsx:359-478; FilePreviewDialog.tsx:433-436 |
| PRV-11 | 字号缩放 | 缩小 ⌘- / 复位 ⌘0（显示 Npx）/ 放大 ⌘+；默认 / 复位 12.5px，范围 10–22px，到边界禁用对应按钮 | FilePreviewDialog.tsx:237, 504-520; FilePreviewDialog.tsx:68-70, 262, 510 |
| PRV-12 | 窗口按钮 | 下载 / 最大化（还原窗口）/ 关闭 / 更多；可编辑（非只读）时「更多」菜单内有「下载到本地」 | FilePreviewDialog.tsx:367-390; FilePreviewDialog.tsx:384, 408 |
| PRV-13 | 加载中 | 「加载中…」徽标；「正在加载文件内容…」 | FilePreviewDialog.tsx:339, 419 |
| PRV-14 | CodeMirror 基础扩展 | 行号、活动行及行号高亮、选区绘制、矩形选择、历史、缩进、括号匹配、自动闭合括号、代码折叠（「折叠代码」）、大括号折叠、选中匹配高亮 | CodeEditor.tsx:3-7, 414 |
| PRV-15 | 编辑器快捷键 | closeBrackets / default / search / history / fold keymap，Tab 缩进 | CodeEditor.tsx:418 |
| PRV-16 | 搜索替换面板中文化 | 搜索源码 / 替换为 / 下一个 / 上一个 / 全选匹配 / 区分大小写 / 正则 / 整词 / 替换 / 全部替换 / 关闭搜索 | CodeEditor.tsx:132-142 |
| PRV-17 | 语言高亮（按需加载） | json、xml、js/mjs/cjs、ts/mts/cts/tsx/jsx、py、java、sql、html/htm、css/scss/less、yaml/yml、md/markdown | CodeEditor.tsx:145-191 |
| PRV-18 | nginx 配置高亮 | nginx.conf 与 *.conf 自定义 StreamLanguage | CodeEditor.tsx:61-128 |
| PRV-19 | 编辑器暗色主题 | oneDark + 自定义 HighlightStyle | CodeEditor.tsx:8-39 |
| PRV-20 | 归档浏览 zip/jar/war/ear | 工具栏（根目录、N 项）、左侧文件夹树（无子文件夹）、表格名称/大小/压缩后大小/类型/修改时间、「..（上层目录）」 | FilePreviewDialog.tsx:615-708, 862 |
| PRV-21 | 归档条目预览 | 「正在读取归档内文件…」「点击左侧文件查看真实内容；.class 会尝试…」；失败「归档条目加载失败」 | FilePreviewDialog.tsx:882-899; useFileOperations.ts:330-339 |
| PRV-22 | .class 反编译视图 | 「已反编译 / 结构预览」，Tab 切换源码与结构，⌘F 搜索源码，大纲（类 / 字段 N / 方法 N），点击成员跳行 | FilePreviewDialog.tsx:958-1145 |
| PRV-23 | class 结构信息 | 文件头 / 版本 / 访问标志 / 父类 / 接口 / 常量池；字段、方法列表；「未读取到 class 结构信息」 | FilePreviewDialog.tsx:1069-1082, 1145 |
| PRV-24 | 【入口下线】文本对比（Monaco） | 代码保留，当前主界面无入口（工具抽屉 2026-11-16 下线）。 原描述：「对比视图」「远程: X」「本地: Y」，返回文件浏览，关闭 | DiffComparePanel.tsx:79-89; 依据 App.tsx:652, 3127, 4112, 4155-4156 |
| PRV-25 | 【入口下线】选择本地对比文件 | 代码保留，当前主界面无入口（工具抽屉 2026-11-16 下线）。 原描述：「选择本地文件进行对比」：刷新 / 主目录 / 选择目录 / 关闭，「加载中...」 | DiffComparePanel.tsx:131-142; 依据 App.tsx:652, 3127, 4112, 4155-4156 |
| PRV-26 | 【入口下线】内容一致提示 | 代码保留，当前主界面无入口（工具抽屉 2026-11-16 下线）。 原描述：「两侧内容一致」「已自动忽略换行符与 UTF-8 BOM 差异。」 | DiffComparePanel.tsx:93-94; 依据 App.tsx:652, 3127, 4112, 4155-4156 |
| PRV-27 | 【入口下线】对比工具懒加载 | 代码保留，当前主界面无入口（工具抽屉 2026-11-16 下线）。 原描述：「正在加载对比工具」 | App.tsx:4155; 依据 App.tsx:652, 3127, 4112, 4155-4156 |

## 9. 日志查看（LOG）

| 编号 | 功能点 | 入口与交互 | 源码位置 |
| --- | --- | --- | --- |
| LOG-01 | 打开日志文件（尾部切片） | 「正在打开日志文件...」→「已打开 X，尾部切片已加载。」；失败 toast「打开失败：X」；.log / .out 打开后自动滚到底部并开启实时跟随 | useLogViewer.ts:730-764; useLogViewer.ts:735, 754-758 |
| LOG-02 | 读取元信息 | 「正在读取日志元信息...」→「已读取元信息，文件大小 X。」；入口为文件工具「文件信息」按钮 | useLogViewer.ts:771-776; App.tsx:5042-5044 |
| LOG-03 | 切片读取与缓存 | 「正在按切片读取日志...」；命中缓存「已从缓存切换，偏移 N」 | useLogViewer.ts:785-796; useSliceCache.ts:37; App.tsx:63 |
| LOG-04 | 切片栏 | 「上一页」「下一页」、拖拽跳转、「跳到尾部 / 回到头部」；文件工具组另有「当前页」按钮，重新读取当前切片 | App.tsx:4897-4947; App.tsx:5035-5037 |
| LOG-05 | 切片大小 | 下拉「自动（X）」等 | App.tsx:5010-5012 |
| LOG-06 | 文件位置信息 | 文件大小 / 偏移 a → b / 边界状态（文件头 / 中段 / 文件尾） | App.tsx:5020-5022 |
| LOG-07 | 滚到边缘翻页 | 「已到当前片段顶部，再向上滚动加载上一…」；状态「滚轮到边缘可翻页」 | useLogViewer.ts:847; App.tsx:3351 |
| LOG-08 | 跳头 / 跳尾 / 按比例跳 | 「已跳转到文件尾部 / 头部」「已跳转到 N% 附近」 | useLogViewer.ts:863-963 |
| LOG-09 | 头 / 尾快捷按钮 | 「头」「尾」 | App.tsx:2581-2585 |
| LOG-10 | 结果页签 | 「结果 N」，可关闭，上限 8 个（MAX_RESULT_TABS），超出淘汰最旧 | useLogViewer.ts:283-289; App.tsx:2798, 4807; types.ts:19 |
| LOG-11 | 上一处 / 下一处命中 | 按钮「上一处命中」「下一处命中」；「已定位到第 i 个命中，共 N 个。」 | App.tsx:4822-4826; useLogViewer.ts:323 |
| LOG-12 | 命中跳回原文件 | 「正在定位第 N 行附近...」；临时筛选结果「暂时不能直接跳回原日志文件。」 | useLogViewer.ts:346-389 |
| LOG-13 | 搜索定位卡 / 返回 | 「搜索定位 · 第 N 行」；「已返回 X，原命中第 N 行。」 | App.tsx:3503, 5071-5074 |
| LOG-14 | 异常 / 告警高亮开关 | 「开启 / 关闭异常/告警高亮」 | App.tsx:3206, 4744, 4838 |
| LOG-15 | 日志高亮规则 | fatal（panic/OOM/core dumped…）/ exception / error / warning（含 deprecated、retry、slow query）；声明级别优先 | logHighlighting.ts:10-94 |
| LOG-16 | 仅命中 / 含上下文 | 「切换到仅命中 / 切换到含上下文」 | App.tsx:3216, 4752, 4846 |
| LOG-17 | 导出结果 | 下载「检索结果-时间戳.log」；「当前结果页已触发下载。」 | useLogViewer.ts:1009-1011; App.tsx:4758 |
| LOG-18 | 书签 | 仅搜索结果标签可用：双击结果行添加 / 取消书签（普通文件标签不接书签）；面板「书签」，点「行 N」定位，点 ✕ 删除；空态「双击日志行可添加书签」；行首 ★ | App.tsx:4766, 4854, 5140-5141, 5190-5204; VirtualLogViewer.tsx:498 |
| LOG-19 | 复制选中文本 | 浮动按钮「复制」；toast「已复制选中文本」 | App.tsx:5175-5183; useLogViewer.ts:512-517 |
| LOG-20 | 按行复制 | 点击选起点，Shift 点击调整范围；「按行复制 第 a - b 行」「内容已变化，复制仍是所选原文」 | App.tsx:3437-3478, 5085-5099 |
| LOG-21 | ⌘C 复制当前日志块 | 「已复制 N 行日志」 | App.tsx:3397-3420 |
| LOG-22 | 复制搜索命令 | title「复制命令」→ 状态「搜索命令已复制到剪贴板。」 | App.tsx:4865-4869 |
| LOG-23 | 调试内容面板 | 仅独立日志查看器窗口（紧凑窗口头的非 PiP 分支）提供：「显示 / 隐藏调试内容」，面板「调试内容 N 条」；主窗口日志区无此入口 | App.tsx:3005, 4638, 4693, 4706-4716 |
| LOG-24 | 选区键盘扩选 | 需已有有效且未过期的行选区：Shift+↑ / Shift+↓ / Shift+Home / Shift+End 扩展选区，⌘C 复制选区；不是裸按方向键导航 | VirtualLogViewer.tsx:595-628 |
| LOG-25 | 回到底部 | 「回到底部」/「正在跳转到尾部…」「跳转中」 | App.tsx:5217-5226 |
| LOG-26 | 空文件空态 | 「文件当前为空」；按钮「返回文件目录」「开启实时跟随」 | App.tsx:5273-5281 |
| LOG-27 | 未加载空态 | 「文件内容暂未加载」；「打开文件目录」「重新加载」 | App.tsx:5316-5322 |
| LOG-28 | 无内容空态 | 「暂无日志内容」；「打开文件目录」「聚焦检索框」；chip「/ERROR 精确匹配 · /time 10:00 限定时间段」 | App.tsx:5332-5338 |
| LOG-29 | 无匹配空态 | 「没有匹配的日志」；「重新检索」；chip「命中 0 · 范围」 | App.tsx:5061-5064 |
| LOG-30 | 加载中卡片 | 文件名 + 服务器 +「正在读取」 | App.tsx:5114-5116 |
| LOG-31 | 日志查看器弹出小窗 | 「弹出独立小窗 / 收回小窗」；小窗内「回到主窗口」「关闭小窗」；主窗口占位「日志查看器已弹出到独立小窗」+「收回」；浏览器 Document PiP 隐藏自绘的「回到主窗口 / 关闭小窗」，改用浏览器窗框（Electron 独立窗保留） | App.tsx:3017, 4632-4685, 4775; App.tsx:3006-3007, 4664-4670 |
| LOG-32 | 小窗接力实时跟随 | 「实时跟随已转移到小窗。」「日志小窗已关闭」「已从小窗恢复实时跟随。」 | App.tsx:797-818 |
| LOG-33 | 视图状态行 | 「实时：接收中 / 已暂停滚动」「定位到 N 行」「命中 N 处」「结果 N 条」「检索中 · N 秒 · 扫描 X」 | App.tsx:3259-3352 |
| LOG-34 | 内容水印 | 按模板渲染「{用户} · {主机} · {时间} 内部资料」 | App.tsx:4603-4604, 5159-5160 |
| LOG-35 | 文件工具开关 | 工具栏文件工具切换按钮 | App.tsx:4884 |
| LOG-36 | 按比例跳转按钮【补】 | 文件工具条「头」「25%」「50%」「75%」「尾」（忙或无文件时禁用），对应 LOG-08 按比例跳转 | App.tsx:2580-2585, 5023-5027 |
| LOG-37 | 搜索结果概览轨【补】 | 搜索结果标签右侧竖向概览轨：命中标记、当前行 / 总行，点击或拖动定位，滚轮同步；仅主窗口、有内容、非文件标签时显示；不同于文件切片栏 | App.tsx:3220-3222, 5236-5259 |

## 10. 日志检索（SRCH）

| 编号 | 功能点 | 入口与交互 | 源码位置 |
| --- | --- | --- | --- |
| SRCH-01 | 检索框 | placeholder「输入关键字，或直接用 /关键字 后回车」 | SearchQueryPanel.tsx:106 |
| SRCH-02 | 输入法防误发 | 组合输入中 Enter 不触发检索 | SearchQueryPanel.tsx:99 |
| SRCH-03 | 清空 | 按钮「清空」；仅有关键字且未在检索时显示，检索中隐藏并改显停止动作 | SearchQueryPanel.tsx:122; SearchQueryPanel.tsx:118 |
| SRCH-04 | 最近检索 | Alt+↓ 打开（聚焦不再自动弹出）；「最近检索」；无历史时 Alt+↓ 不弹；点击条目只回填不执行；最多 20 条，不区分大小写去重 | SearchQueryPanel.tsx:49-55, 93, 135; SearchQueryPanel.tsx:59-63, 140-144; storage.ts:379, 396 |
| SRCH-05 | 检索进度与停止 | 「检索中」进度；按钮「停止本次检索，释放工作区切换」 | SearchQueryPanel.tsx:158-170 |
| SRCH-06 | 高级条件 | 「更多条件 / 收起条件」；面板「高级检索条件」；抽屉底部「重置」（无服务器时禁用）与应用按钮（执行检索后收起抽屉） | SearchToolbarActions.tsx:86; SearchQueryPanel.tsx:186; SearchQueryPanel.tsx:192-203 |
| SRCH-07 | 关键字模式 | 「精确包含」「任意一个」「同时包含」 | SearchQueryPanel.tsx:216-220 |
| SRCH-08 | 上下文行数 | 「上下文」0-20 | SearchQueryPanel.tsx:225-226 |
| SRCH-09 | 正则开关 | 「正则」pill | SearchQueryPanel.tsx:228-234 |
| SRCH-10 | 排除词 | 「排除」placeholder「排除包含这些词的行，空格分隔」 | SearchQueryPanel.tsx:255-262 |
| SRCH-11 | 日期时间范围 | 起止「年-月-日」「时:分:秒」 | SearchQueryPanel.tsx:273-281 |
| SRCH-12 | 检索预设 | 「常规」「查 SQL」「查异常」「大日志快筛」「正则」；手改后「自定义」 | App.tsx:2530-2576, 4424-4437 |
| SRCH-13 | 远程检索任务 | 「正在检索远程日志...」；先出快搜首批「已先返回 N 条命中，全文…」，完成后替换；「检索完成，命中 N 行。」 | useLogViewer.ts:595-643 |
| SRCH-14 | 停止检索 | 「已停止检索。」，已返回的快搜结果保留 | useLogViewer.ts:632-633, 666-667 |
| SRCH-15 | 检索失败 | toast「检索失败：X」 | useLogViewer.ts:645-654 |
| SRCH-16 | 结果内继续筛选 | 「已在 X 内继续筛选，命中 N」；「结果内筛选 · 临时页 / 继承上一次结果」 | useLogViewer.ts:543-544; utils.ts:452-521 |
| SRCH-17 | 多文件检索 | 「正在跨文件检索...」→「跨文件检索完成，N 个文件命中…」；页签「目录 (N 文件)」；入口为高级条件「多文件」开关，开启后出现「文件匹配」输入（placeholder「*.log」） | useLogViewer.ts:552-588; SearchQueryPanel.tsx:236-250 |
| SRCH-18 | 检索策略标签 | 单日快筛 / 关键字快筛 / 正则扫描 / 日期范围扫描 / 全文件扫描 | utils.ts:121-144 |
| SRCH-19 | 检索中空态 | 「检索中」「正在按关键字扫描，完成后自动打开结果页签…」chip「已扫/总量」 | App.tsx:5292-5294 |
| SRCH-20 | 空关键字校验 | 「先输入关键字再搜索」 | useLogViewer.ts:534 |
| SRCH-21 | / 快捷聚焦 | 非输入态且处于检索视图（activeLogView 为 search）时按 / 聚焦检索框（已有关键字则全选，否则预填 /） | useKeyboardShortcuts.ts:79-95 |
| SRCH-22 | n / Shift+n | 需同时满足：检索视图、焦点不在输入框、已有文件路径、关键词规范化后非空；n 下一处 / Shift+n 上一处命中 | useKeyboardShortcuts.ts:98, 134-137 |

## 11. 实时跟随 / 多窗格 / 录制（LIVE）

| 编号 | 功能点 | 入口与交互 | 源码位置 |
| --- | --- | --- | --- |
| LIVE-01 | 实时跟随按钮 | 主工具栏按钮文字固定「LIVE」，title「开启实时追踪 (tail -F) / 断开实时追踪」；「LIVE / 重连中 ⟳ / 未开启」三态只在小窗头出现 | SearchToolbarActions.tsx:35-47; App.tsx:4659-4663 |
| LIVE-02 | 开启 / 重连提示 | 「已开启实时跟随：X」「实时已重连：X」 | useLiveFollow.ts:193-194 |
| LIVE-03 | 自动重连 | 「实时已断开，N 秒后重连。」；页面重新可见 / 从缓存恢复时重连 | useLiveFollow.ts:120-121, 236, 334 |
| LIVE-04 | 实时失败 | 「实时跟随失败：X」「实时跟随解析失败」「实时跟随连接异常。」 | useLiveFollow.ts:206-242 |
| LIVE-05 | 实时状态区 | 「tail -F · 自动重连」 | App.tsx:4954-4959 |
| LIVE-06 | 实时过滤 | 输入框 aria「实时过滤关键字」 | App.tsx:4969 |
| LIVE-07 | 暂停 / 继续滚动 | 「暂停 / 继续」 | App.tsx:4977-4983 |
| LIVE-08 | 关闭实时保留内容 | 「已关闭实时跟随，当前内容保留；回到底部可重新读取最新日志。」 | App.tsx:3290; useLogViewer.ts:397-398 |
| LIVE-09 | 翻页自动暂停实时 | 实时开启时翻页自动暂停滚动 | useLogViewer.ts:802 |
| LIVE-10 | 等待新日志空态 | 「等待新日志写入」「实时跟随已开启，程序写入后会自动滚动到这里…」 | App.tsx:5305-5307 |
| LIVE-11 | 多窗格实时面板 | 「多窗格实时」；窗格状态「实时 / 已断开 / 连接中…」；「重试」「移除该窗格」「停止全部」；至少选 2 台；页脚「每会话一条独立 tail · 关闭面板后台继续」；无会话时「还没有打开的工作区会话——先在左侧连接服务器。」；没有当前文件的会话不可勾选 | MultiLivePanel.tsx:27-104; MultiLivePanel.tsx:65, 77, 97 |
| LIVE-12 | 多窗格实时墙 | 「多窗格实时 · 每个会话独立视窗 · 共 N 窗格」；未连接会话不预先建连，直接尝试打开流，失败在窗格内标错可重试（页脚「未连接的会话直接开：连不上会在窗格内标错可重试」）；先建连流程属于批量录制 | MultiNodeLiveWall.tsx:16; App.tsx:3644-3650; MultiLivePanel.tsx:100-104 |
| LIVE-13 | 窗格错误与上限 | 「远程 tail 已退出（文件可能被轮转）」「连接中断，可重试」；单窗格缓冲 48000 字符 | useMultiNodeLive.ts:24, 89-125 |
| LIVE-14 | 停止多窗格实时 | 「已停止多窗格实时」 | App.tsx:4515-4516, 4618 |
| LIVE-15 | 多窗格实时入口 | title「多窗格实时运行中（N 窗格）」 | SearchToolbarActions.tsx:53-54 |
| LIVE-16 | 单台录制 | 没有独立的单节点录制入口：在批量录制面板只勾一台即「单台录制 · 未连接会话自动连接」，流程同 LIVE-19。旧 startLogRecording 未被主入口调用，不承诺其「录制完成并自动打开预览」 | MultiNodePanel.tsx:196-199; App.tsx:3529-3533, 3707-3712; useLogRecording.ts:46-104（旧流程） |
| LIVE-17 | 录制按钮 | title / aria「录制（批量：已打开的会话）」/「停止全部录制（N 台）」只是按钮提示。点击效果：批量录制进行中时打开面板（运行视图），需在面板内「停止全部」；仅旧单录会话存在时才直接停止 | SearchToolbarActions.tsx:60-64; App.tsx:3707-3712; MultiNodePanel.tsx:57-61 |
| LIVE-18 | 批量录制面板 | 「批量录制」；行操作预览 / 下载 / 重试；「停止全部」「全部下载」「开新一批」；「已录制文件保留在各节点上」；可展开「上次录制 · N 完成」并下载上次的全部录制文件，与当前批次「全部下载」不同入口 | MultiNodePanel.tsx:59-200; MultiNodePanel.tsx:179-187 |
| LIVE-19 | 批量录制流程 | 「正在开始 N 台录制…」「已开始录制：N 成功 · N 失败」「已停止：N 成功」；单台重试；可录目标为 0 时禁用开始按钮，只选 1 台时提示「单台录制 · 未连接会话自动连接」 | useMultiNodeRecording.ts:84-149; MultiNodePanel.tsx:196-208 |
| LIVE-20 | 录制预览 | 「录制预览 · 服务器」；失败「加载预览失败：X」 | App.tsx:3684-3702 |
| LIVE-21 | 窗口置顶 | 「窗口置顶 / 取消置顶 (Cmd+Shift+T)」 | SearchToolbarActions.tsx:75-76 |

## 12. 终端（TERM）

| 编号 | 功能点 | 入口与交互 | 源码位置 |
| --- | --- | --- | --- |
| TERM-01 | 终端页签 | 「新建终端 ⌘T」；页签 Enter/Space 激活 | TerminalTabStrip.tsx:113-149 |
| TERM-02 | 页签关闭与右键 | ×「关闭 X」；右键「关闭 ⌘W」「关闭其他」「全部关闭」 | TerminalTabStrip.tsx:131; TerminalMenus.tsx:327-329 |
| TERM-03 | 页签上限 | 上限 8 个（TERMINAL_TABS_MAX），达到后不能新建并提示「最多 8 个终端标签」 | useTerminalTabs.ts:16, 112-116 |
| TERM-04 | 终端快捷键 | ⌘F 查找、⌘R 历史、⌘J AI；桌面 ⌘T 新建、⌘W 关闭、⌘D 左右分屏；该组快捷键仅在已有终端标签时注册，无标签时 ⌘T 不能创建首个终端（空态 chip 虽写 ⌘T） | TerminalWorkspace.tsx:726-770; TerminalWorkspace.tsx:730-732, 989-991 |
| TERM-05 | 分屏菜单 | 「左右分屏 ⌘D」「上下分屏」「三分格」「关闭当前窗格」 | TerminalWorkspace.tsx:625-629, 922 |
| TERM-06 | 窗格头按钮 | H「水平分屏」V「垂直分屏」「连接」「关闭」 | TerminalPane.tsx:151-156 |
| TERM-07 | 关闭最后窗格 | 关闭最后一个窗格 = 退出分屏 | TerminalSplitView.tsx:63-69, 330-335 |
| TERM-08 | 终端查找条 | placeholder「在终端中查找」；「上一个（Shift+Enter）」「下一个（Enter）」「区分大小写」「正则表达式」「关闭（Esc）」 | TerminalFindBar.tsx:18-83 |
| TERM-09 | 命令历史面板 | ⌘R；「命令历史」「清空历史」「搜索命令…」「仅本机」；↑↓ 选择、Enter 填入、⌘Enter 执行、⌘S 收藏；空态「还没有命令记录…」；鼠标单击填入、⌘+单击直接执行、点星标收藏 / 取消收藏，收藏置顶；过滤零命中空态「没有匹配的命令。」；危险命令行标红（仅提醒，不阻止）；同服重复命令合并显示 ×N，非「仅本机」时显示来源服务器 | TerminalHistoryPanel.tsx:78-213; TerminalHistoryPanel.tsx:61-65, 150-192; useTerminalHistory.ts:24, 121-125 |
| TERM-10 | 历史限制 | 最多 500 条，单条 2000 字符；Ctrl+U / Ctrl+C 处理；收藏最多 50 个 | useTerminalHistory.ts:19-21, 168-172; useTerminalHistory.ts:87 |
| TERM-11 | 终端状态栏 | 左段只在需要用户行动的状态出现：「已断开」「自动重试 n/N」「立即重连」；「会话已保留」「重连即恢复（网关保留 90 秒）」「恢复连接」；空闲「未连接 · 连接后显示主机与资源信息」。已连接态不显示主机与连接时长（时长组件代码保留） | TerminalStatusBar.tsx:98-148 |
| TERM-12 | 状态栏提示 | 「⌘R 历史」「⌘F 查找」 | TerminalStatusBar.tsx:157-159 |
| TERM-13 | 【入口下线】资源迷你条 | 代码保留，当前主界面无入口（终端底栏已不渲染资源迷你条，JSX 以空白伸缩元素收尾；辅助函数与 prop 注释仍在）。 原描述：CPU / 内存 / 磁盘（<60 绿 / 60-85 橙 / >85 红，无数据「--」），点击打开监控 | TerminalStatusBar.tsx:6-7, 65; 依据 TerminalStatusBar.tsx:64, 162; TerminalWorkspace.tsx:96, 1183 |
| TERM-14 | 工具栏更多菜单 | 「清屏（清回滚缓冲）」「重连」「断开连接」「在文件目录中打开」「导出会话记录」「终端设置 → 设置中心」 | TerminalMenus.tsx:233-240; TerminalWorkspace.tsx:969 |
| TERM-15 | 终端右键菜单 | 复制 ⌘C / 粘贴 ⌘V / 复制并粘贴 ⌘⇧V / 查找 ⌘F / 清屏 / 分屏(左右) / 分屏(上下) / 关闭当前窗格 / 上传文件到当前目录… / 在文件目录中打开 / 断开连接 | TerminalMenus.tsx:276-303 |
| TERM-16 | 清屏（JumpServer 兼容） | 「只清本地回滚缓冲，不向远端发送字符」 | TerminalMenus.tsx:284-286 |
| TERM-17 | 未建立会话空态 | 「未建立终端会话」「…断线时网关保活 90 秒并自动重连。」按钮「连接 X」，chip「⌘T 新建 · ⌘W 关闭 · ⌘F 终端内查找」 | TerminalWorkspace.tsx:985-995 |
| TERM-18 | 终端弹出独立小窗 | 主窗口占位「终端已弹出到独立小窗」+「收回…」；浏览器端分屏与画中画互斥：PiP 打开中分屏按钮禁用，分屏时画中画按钮提示「分屏状态下不支持画中画，先取消分屏」 | App.tsx:4545-4546; useBrowserTerminalPip.ts; TerminalWorkspace.tsx:921, 949-955 |
| TERM-19 | 查询序列过滤 | 回放时不把 DA/CPR/OSC 回包转发给 PTY（修复乱码命令） | useTerminalSession.ts:156-173 |
| TERM-20 | 终端配色跟随 UI 主题 | follow 方案使用 UI 主题 shell 色，背景透明以显示纹理 | useTerminalSession.ts:73-95 |
| TERM-21 | 终端懒加载 | 「正在加载终端」 | App.tsx:4072, 4552 |
| TERM-22 | 【文案与行为不符】选中即复制 | 设置页只读说明「终端选中复制 · 选中即复制，右键粘贴 · 默认开启」与实际不符：选区变化只上报文本（供 AI 引用），不写剪贴板；右键打开终端右键菜单（TERM-15），不直接粘贴。复制 / 粘贴需经右键菜单或快捷键 | ConnectionSettingsWorkspace.tsx:2288-2290; useTerminalSession.ts:462-464; TerminalWorkspace.tsx:431-444; TerminalMenus.tsx:276 |
| TERM-23 | 终端 ERROR/WARN 着色 | 扫描缓冲区为 ERROR/WARN/WARNING 着色，失败自动停用 | terminal-decorations.ts:237-278 |
| TERM-24 | 工具栏上传按钮【补】 | 终端工具栏上传图标，title「上传文件到当前目录」；无上传回调时禁用并提示「上传通道未就绪」（另见 XFER-20 拖放、TERM-15 右键） | TerminalWorkspace.tsx:927-934 |
| TERM-25 | SSH 连接蒙层【补】 | 已有标签、未收到远端首屏时显示「正在建立 SSH 连接」「SSH 握手 + 远端 shell 首屏输出需要 1~3 秒…」，chip「user@host:port · 握手中」；断线重试时「连接已断开，正在重试（第 N 次）」 | TerminalWorkspace.tsx:1049-1056 |

## 13. 终端 AI 助手（AI）

| 编号 | 功能点 | 入口与交互 | 源码位置 |
| --- | --- | --- | --- |
| AI-01 | 打开 AI | 工具栏「AI 助手（引用选中内容）⌘J」 | TerminalWorkspace.tsx:941 |
| AI-02 | 面板头 | 「终端 AI」「未配置」；新对话 / 最小化为悬浮球 / AI 设置 / 关闭；Esc 关闭 | TerminalAI.tsx:714, 1098-1126 |
| AI-03 | 悬浮球 | 「展开终端 AI」，固定在终端区右下角 | TerminalAI.tsx:1051-1062 |
| AI-04 | 宽度拖拽 | 「拖动调整宽度」，范围 320–720px，无有效存储值时默认 420px，持久化（源码注释仍写 280~560，已过时） | TerminalAI.tsx:581-589, 980-984, 1090-1091 |
| AI-05 | 上下文条 | 「上下文」：「终端画面 · N 行」开关、「已引用选中 N 行」 | TerminalAI.tsx:1134-1159 |
| AI-06 | 欢迎页 | 「智能终端助手」；示例「查看磁盘空间和大文件」「查找最近的错误日志」「Java 应用内存排查」「分析网络连接状态」 | TerminalAI.tsx:1165-1176 |
| AI-07 | 快捷提问 | 「解释错误」「给出修复命令」「找日志位置」 | TerminalAI.tsx:168 |
| AI-08 | 输入框 | placeholder「描述你想做的事…」/「针对选中内容提问…」/「请先在 AI 设置中配置服务商」；Enter 发送、Shift+Enter 换行、输入法组合不发送 | TerminalAI.tsx:651-652, 1017-1027 |
| AI-09 | 授权模式 | 「只读」「需要授权」（默认）「完全访问」及说明 | TerminalAI.tsx:176-183, 1260-1268 |
| AI-10 | 自动执行命令 | [[RUN]] 标记自动执行并回灌输出，单次最多 4 轮；「已达单次自动执行上限 4 轮…」 | TerminalAI.tsx:770-862; ai-service.ts:140-197 |
| AI-11 | ask 模式确认 | confirm「AI 请求执行以下命令…允许执行吗？（本次会话不再询问）」；拒绝「已拒绝执行…」 | TerminalAI.tsx:824-829 |
| AI-12 | 危险命令拦截 / 先备份 | 状态「已拦截」「待备份」；「请先执行对应的备份命令，再执行修改命令」 | TerminalAI.tsx:371-384 |
| AI-13 | 命令步骤卡（默认折叠） | 「终端命令」；复制命令 / 发送到终端 / 等待输出… / 让 AI 分析（分析中…） | TerminalAI.tsx:339-469 |
| AI-14 | 输出超时 | 「输出不完整（15 秒未结束，已捕获 N 行）」「退出正常 · N 行输出」 | TerminalAI.tsx:444-445 |
| AI-15 | 模型选择 | 「选择模型」弹层；空态「未启用模型，请在设置中添加」；「管理服务商与模型」 | TerminalAI.tsx:1293-1375 |
| AI-16 | 发送 / 等待 / 终止 | 三态同位：发送 /「等待模型响应」/「终止生成」 | TerminalAI.tsx:1301-1333 |
| AI-17 | Markdown 流式渲染 | Streamdown + CJK，bash 代码卡带「复制代码」 | TerminalAI.tsx:257-282, 534-538 |
| AI-18 | 请求错误 | 「⚠ X / 请求失败」；「思考中…」 | TerminalAI.tsx:879, 1214 |
| AI-19 | AI 设置：服务商 | 「AI 设置」「N 个服务商」；Tab「服务商 / 会话」；点卡片设默认、编辑、删除；「未配置 Endpoint」；「添加服务商」；仅剩一个服务商时不显示删除，删除默认服务商后默认切到剩余第一项；「返回对话」与右上「关闭」都会丢弃未保存的服务商表单草稿 | TerminalAISettings.tsx:244-322; TerminalAISettings.tsx:190-193, 244, 251, 289 |
| AI-20 | 服务商表单 | 名称 / 协议类型；「测试连接」「拉取模型列表」「连接成功 · Nms · N 个模型」；启用模型勾选、「+ 手动添加模型 ID」；取消 / 保存；字段「API Endpoint」「API Key」（Ollama 协议不显示 Key）；手动添加模型 ID 按 Enter 提交，去首尾空格，空值与重复不添加 | TerminalAISettings.tsx:75-167; TerminalAISettings.tsx:66-69, 101-112, 153-157 |
| AI-21 | 会话设置 | 启用 AI 助手 / 上下文轮数 / 最大输出长度 / temperature / 流式输出 / 自动附带终端画面 | TerminalAISettings.tsx:329-365 |
| AI-22 | 预置服务商 | 智谱 GLM（GLM-4-Flash 免费）、需 API Key 的服务商、Ollama（本地） | ai-service.ts:55-80 |

## 14. 服务器监控与诊断（MON）

| 编号 | 功能点 | 入口与交互 | 源码位置 |
| --- | --- | --- | --- |
| MON-01 | 【入口下线】监控列表（左栏「监控」Tab） | 代码保留，当前主界面无入口（旧多服务器列表 ServerMonitorList 未挂载；左栏「监控」Tab 实际渲染当前服务器 ServerMonitorCard，见 MON-05~12）。 原描述：行状态「失败 / 延迟 Ns / 采集中 / 正常」；点击切换服务器；CPU / 内存 / 网络 / 磁盘单元格 | ServerMonitorList.tsx:63-121; 依据 SidebarPanel.tsx:8, 174-176; 全仓无 <ServerMonitorList 挂载 |
| MON-02 | 【入口下线】失败行重试 | 代码保留，当前主界面无入口（旧多服务器列表 ServerMonitorList 未挂载；左栏「监控」Tab 实际渲染当前服务器 ServerMonitorCard，见 MON-05~12）。 原描述：「采集失败」「最后数据 HH:MM」「自动重试 n/3」；「重试 / 立即重试」 | ServerMonitorList.tsx:83-96; 依据 SidebarPanel.tsx:8, 174-176; 全仓无 <ServerMonitorList 挂载 |
| MON-03 | 【入口下线】概览统计 | 代码保留，当前主界面无入口（旧多服务器列表 ServerMonitorList 未挂载；左栏「监控」Tab 实际渲染当前服务器 ServerMonitorCard，见 MON-05~12）。 原描述：「概览 · 采集中 N 台 · 风险 N」：平均 CPU / 平均内存 / 磁盘峰值 | ServerMonitorList.tsx:143-147; 依据 SidebarPanel.tsx:8, 174-176; 全仓无 <ServerMonitorList 挂载 |
| MON-04 | 【入口下线】监控空态 | 代码保留，当前主界面无入口（旧多服务器列表 ServerMonitorList 未挂载；左栏「监控」Tab 实际渲染当前服务器 ServerMonitorCard，见 MON-05~12）。 原描述：「没有已连接的会话 —— 在「服务器」Tab 连接后自动纳入监控」 | ServerMonitorList.tsx:140; 依据 SidebarPanel.tsx:8, 174-176; 全仓无 <ServerMonitorList 挂载 |
| MON-05 | 监控卡采集状态 | 「采集中 / 未采集」「正在建立采集（首次采样约需数秒）」「采集失败：X」「当前服务器未连接…」；「重试采集」 | ServerMonitorCard.tsx:411-427 |
| MON-06 | 数据延迟提示 | 「延迟 Ns / 正常」 | ServerMonitorCard.tsx:343, 454 |
| MON-07 | CPU 利用率口径 | 「估算口径 load/核数」/「真实口径 /proc/stat 差分」；IO 等待提示 | ServerMonitorCard.tsx:475-483 |
| MON-08 | 资源区块 | 内存 / swap（未启用）/ 网络下行 / 上行 / 磁盘（合计、已用 · 剩）/ 进程 TOP 3（监听端口）/ 负载说明 | ServerMonitorCard.tsx:150-568 |
| MON-09 | 五项只读体检 | 「开始体检 / 体检中… / 重新体检」；「正在体检 · 通常 5–20 秒」；计数「N 项危险 · N 项注意 / 全部通过」；Esc 关闭；体检完成后显示健康分圆环：100 − 危险×12 − 注意×4（最低 0），<60 / <85 / 其余三档配色 | ServerMonitorCard.tsx:24, 459, 598-769; ServerMonitorCard.tsx:382, 584-594 |
| MON-10 | 体检规则 | 磁盘空间与 inode（70%/85%、inode 90%、已删除未释放）、慢访问归因（IO 等待 30/50%、MemAvailable、swap、load）、MySQL 状态、SSH 服务与安全（OOM、登录失败 > 50）、内存压力与 OOM | ServerMonitorCard.tsx:203-307 |
| MON-11 | 复制排查命令 | 单项「点击复制命令」→「已复制」；「复制全部修复命令」；通过项折叠「N 项通过」 | ServerMonitorCard.tsx:711-780 |
| MON-12 | 体检失败 | 「诊断执行失败」 | ServerMonitorCard.tsx:361, 664 |
| MON-13 | 【入口下线】状态面板头 | 代码保留，当前主界面无入口（工具抽屉 2026-11-16 下线）。采集与 10s 定时器同受抽屉状态门控。 原描述：主机名 / OS / 主机 / 核数；类型「JumpServer 资产 / 堡垒机目标 / 直连主机」；「异常 N / 正常」 | ServerStatusPanel.tsx:693-798; 依据 App.tsx:652, 3162, 3168, 3188, 4112, 4137 |
| MON-14 | 【入口下线】负载趋势图 | 代码保留，当前主界面无入口（工具抽屉 2026-11-16 下线）。采集与 10s 定时器同受抽屉状态门控。 原描述：范围「5 分钟 / 30 分钟 / 1 小时」；图例点击显隐曲线；「尖峰 N」；「采样积累中… / 已隐藏全部曲线」 | ServerStatusPanel.tsx:55-57, 188, 259, 852-892; 依据 App.tsx:652, 3162, 3168, 3188, 4112, 4137 |
| MON-15 | 【入口下线】详情卡 | 代码保留，当前主界面无入口（工具抽屉 2026-11-16 下线）。采集与 10s 定时器同受抽屉状态门控。 原描述：磁盘（最高 N%）/ 进程 TOP 5（按 CPU）/ 网络（累计流量）/ 系统（内核、运行、CPU 型号、采集方式）及各自空态 | ServerStatusPanel.tsx:922-1024; 依据 App.tsx:652, 3162, 3168, 3188, 4112, 4137 |
| MON-16 | 【入口下线】刷新控制 | 代码保留，当前主界面无入口（工具抽屉 2026-11-16 下线）。采集与 10s 定时器同受抽屉状态门控。 原描述：「开启 / 关闭自动刷新」「刷新状态」「更新 中… / 时间」 | ServerStatusPanel.tsx:1062-1086; 依据 App.tsx:652, 3162, 3168, 3188, 4112, 4137 |
| MON-17 | 【入口下线】状态面板空态 | 代码保留，当前主界面无入口（工具抽屉 2026-11-16 下线）。采集与 10s 定时器同受抽屉状态门控。 原描述：「尚未采集到状态数据，点击右下角「刷新」读取。」 | ServerStatusPanel.tsx:1105; 依据 App.tsx:652, 3162, 3168, 3188, 4112, 4137 |
| MON-18 | 【入口下线】磁盘阈值提示 | 代码保留，当前主界面无入口（工具抽屉 2026-11-16 下线）。采集与 10s 定时器同受抽屉状态门控。 原描述：「X 已用 N%，已超过阈值，建议尽快…」/「距离阈值还剩…」 | ServerStatusPanel.tsx:710-713; 依据 App.tsx:652, 3162, 3168, 3188, 4112, 4137 |
| MON-19 | 【入口下线】状态读取失败 | 代码保留，当前主界面无入口（工具抽屉 2026-11-16 下线）。采集与 10s 定时器同受抽屉状态门控。 原描述：「请先选择服务器。」「读取服务器状态失败」 | App.tsx:3135-3151; 依据 App.tsx:652, 3162, 3168, 3188, 4112, 4137 |

## 15. SSH 隧道（TUN）

| 编号 | 功能点 | 入口与交互 | 源码位置 |
| --- | --- | --- | --- |
| TUN-01 | 【入口下线】隧道面板 | 代码保留，当前主界面无入口（工具抽屉 2026-11-16 下线）。 原描述：「SSH 隧道」；刷新 / 新建隧道 / 关闭 | SshTunnelPanel.tsx:82-86; 依据 App.tsx:652（showUtilityWorkspace 仅被置 false）, 3162（打开函数空实现）, 3330（命令面板不列）, 4112（抽屉挂载门控）, 4121; ToolDrawer.tsx:76（onPopout 未传） |
| TUN-02 | 【入口下线】新建表单 | 代码保留，当前主界面无入口（工具抽屉 2026-11-16 下线）。 原描述：类型「本地转发 (-L) / 远程转发 (-R)」；本地地址、远程地址、端口；「创建」「取消」 | SshTunnelPanel.tsx:93-112; 依据 App.tsx:652（showUtilityWorkspace 仅被置 false）, 3162（打开函数空实现）, 3330（命令面板不列）, 4112（抽屉挂载门控）, 4121; ToolDrawer.tsx:76（onPopout 未传） |
| TUN-03 | 【入口下线】校验与结果 | 代码保留，当前主界面无入口（工具抽屉 2026-11-16 下线）。 原描述：「请输入有效的端口号」「隧道已创建: …」「创建隧道失败」「隧道已关闭」 | SshTunnelPanel.tsx:46-75; 依据 App.tsx:652（showUtilityWorkspace 仅被置 false）, 3162（打开函数空实现）, 3330（命令面板不列）, 4112（抽屉挂载门控）, 4121; ToolDrawer.tsx:76（onPopout 未传） |
| TUN-04 | 【入口下线】隧道列表 | 代码保留，当前主界面无入口（工具抽屉 2026-11-16 下线）。 原描述：「加载中...」；空态「暂无活跃隧道 / 新建后在这里监控转发状态」；状态「活跃」；「关闭隧道」 | SshTunnelPanel.tsx:117-138; 依据 App.tsx:652（showUtilityWorkspace 仅被置 false）, 3162（打开函数空实现）, 3330（命令面板不列）, 4112（抽屉挂载门控）, 4121; ToolDrawer.tsx:76（onPopout 未传） |

## 16. 批量命令（BAT）

| 编号 | 功能点 | 入口与交互 | 源码位置 |
| --- | --- | --- | --- |
| BAT-01 | 【入口下线】批量执行面板 | 代码保留，当前主界面无入口（工具抽屉 2026-11-16 下线）。勿与仍可用的批量录制（LIVE-18/19）混淆。 原描述：「批量执行」「关闭」；「全选 (n/N)」服务器勾选 | BatchCommandPanel.tsx:68-76; 依据 App.tsx:652, 3162, 4112, 4129; ToolDrawer.tsx:76 |
| BAT-02 | 【入口下线】命令输入与执行 | 代码保留，当前主界面无入口（工具抽屉 2026-11-16 下线）。勿与仍可用的批量录制（LIVE-18/19）混淆。 原描述：placeholder「输入要批量执行的命令...」；「执行 / 执行中...」 | BatchCommandPanel.tsx:93-99; 依据 App.tsx:652, 3162, 4112, 4129; ToolDrawer.tsx:76 |
| BAT-03 | 【入口下线】校验 | 代码保留，当前主界面无入口（工具抽屉 2026-11-16 下线）。勿与仍可用的批量录制（LIVE-18/19）混淆。 原描述：「请输入要执行的命令」「请选择至少一台服务器」 | BatchCommandPanel.tsx:24-28; 依据 App.tsx:652, 3162, 4112, 4129; ToolDrawer.tsx:76 |
| BAT-04 | 【入口下线】结果展示 | 代码保留，当前主界面无入口（工具抽屉 2026-11-16 下线）。勿与仍可用的批量录制（LIVE-18/19）混淆。 原描述：「批量执行完成，N 台服务器」/「n/N 台执行失败」；逐台 stdout/stderr，「（无输出）」 | BatchCommandPanel.tsx:40-42, 120; 依据 App.tsx:652, 3162, 4112, 4129; ToolDrawer.tsx:76 |

## 17. 设置（SET）

| 编号 | 功能点 | 入口与交互 | 源码位置 |
| --- | --- | --- | --- |
| SET-01 | 设置中心（独占层） | 「设置中心」「连接管理与偏好设置分离维护」；「返回主界面」；Esc 关闭 | SettingsModalOverlay.tsx:17-30 |
| SET-02 | ⌘, 打开设置 | ⌘, / Ctrl+, | useKeyboardShortcuts.ts:20, 52-54 |
| SET-03 | 偏好分类 | 外观 / 阅读 / 终端 / 其它（滚动联动） | ConnectionSettingsWorkspace.tsx:293-296, 1047 |
| SET-04 | 连接服务（Gateway） | 「连接服务（Gateway）」；Gateway 地址（留空 = 默认本地服务）、访问令牌（可选）；「测试连接」「保存并重载」「恢复默认」；「远程部署」说明；保存后重载页面 | ConnectionSettingsWorkspace.tsx:1705-1756; App.tsx:453-492; ConnectionSettingsWorkspace.tsx:1722 |
| SET-05 | Gateway 地址校验 | 「地址格式无效…」「公网地址必须使用 https…」「浏览器站点权限被拒绝…」 | App.tsx:464-473 |
| SET-06 | 主题模式 | 「跟随系统 / 浅色 / 深色」 | ConnectionSettingsWorkspace.tsx:1789-1799 |
| SET-07 | 内置主题 | 晨白 / 碳黑 / 钢青 / 深钢 / 暖砂 / 暖深 / 纯白 / 墨 / 石墨青 / 石墨夜 等，带深浅标 | useUiTheme.ts:79-111; ConnectionSettingsWorkspace.tsx:1805-1830 |
| SET-08 | 工作区背景 | 纯色 / 极光光晕 / 线性渐变 / 网格线 / 点阵 / 斜纹 / 噪点 / 图片·磨砂 | useUiTheme.ts:126-133; ConnectionSettingsWorkspace.tsx:1837-1846 |
| SET-09 | 空态舞台 | 「纯色（默认）/ 细纸纹 / 流动极光」 | ConnectionSettingsWorkspace.tsx:1855-1865 |
| SET-10 | 图片背景 | 遮罩亮度 / 背景模糊 / 图片地址（本地 / file:// / https:// / data:image）；另有「选择图片」与「清除」（无图时禁用） | ConnectionSettingsWorkspace.tsx:1874-1908; ConnectionSettingsWorkspace.tsx:1910-1933 |
| SET-11 | 界面密度 | 紧凑 / 舒展 | ConnectionSettingsWorkspace.tsx:1940-1944 |
| SET-12 | 动效 | 「标准 / 减少」；动态背景开关（减少时自动停用） | ConnectionSettingsWorkspace.tsx:280, 1953-1967 |
| SET-13 | 界面字体与字号 | Geist（默认）/ 苹方 / 微软雅黑 / 宋体 / 系统字体；字号 | ConnectionSettingsWorkspace.tsx:1981-2008 |
| SET-14 | 高级外观：强调色覆盖 | 折叠区「高级外观 · 强调色覆盖 · 水印」；「跟随主题」；除「跟随主题」外可选预置强调色，或用系统颜色选择器自选 | ConnectionSettingsWorkspace.tsx:2018-2030; ConnectionSettingsWorkspace.tsx:2035-2050 |
| SET-15 | 安全水印 | 开关、内容模板（默认「{用户} · {主机} · {时间} 内部资料」）、透明度；作用范围「日志/预览区」或「全局」；透明度 1%–20% | ConnectionSettingsWorkspace.tsx:29, 2063-2083; ConnectionSettingsWorkspace.tsx:2086-2102 |
| SET-16 | 阅读：正文字体 / 字号 | 等宽字体（含系统等宽）；11–16px | ConnectionSettingsWorkspace.tsx:2136-2168 |
| SET-17 | 阅读：异常高亮、日志切片 | 开关「开启 / 关闭」；切片大小「自动」等 | ConnectionSettingsWorkspace.tsx:2173-2191 |
| SET-18 | 终端：快速搭配 | 「外观组合预设」，套用后「已套用外观组合：X」 | ConnectionSettingsWorkspace.tsx:2216-2219; App.tsx:5736 |
| SET-19 | 终端字体 / 字号 | 等宽字体族；11–18px | ConnectionSettingsWorkspace.tsx:2250-2284 |
| SET-20 | 行高 | 减小 / 增大行高 | ConnectionSettingsWorkspace.tsx:2296-2310 |
| SET-21 | 光标 | 样式「块 / 竖线 / 下划线」；光标闪烁开关 | ConnectionSettingsWorkspace.tsx:2321-2351 |
| SET-22 | 终端配色 | 「跟随主题（推荐）」/ 控制台 / Tokyo Night / Catppuccin / Dracula / Nord / Rosé Pine / Solarized Dark | useUiTheme.ts:167-191; ConnectionSettingsWorkspace.tsx:2362-2380 |
| SET-23 | 终端背景图与强度 | 石墨青 / 深空蓝 / 极光青 / 暗紫霓虹 / 炭黑中性 / 墨绿护眼；「背景图强度」 | useUiTheme.ts:200-230; ConnectionSettingsWorkspace.tsx:2415-2466 |
| SET-24 | 【文案与行为不符】服务器状态自动刷新 | 行可点击切换开关，但右侧值按固定常量 10000ms 计算，始终显示「10s」，关闭后也不显示「关闭」，没有可选间隔；该开关只作用于已下线的旧状态面板定时器（MON-16，受工具抽屉门控），当前界面无可见效果 | App.tsx:174, 661, 3188, 5709-5710; ConnectionSettingsWorkspace.tsx:2485-2487 |
| SET-25 | 恢复默认显示 | 「重置主题、背景、字…」→「重置」 | ConnectionSettingsWorkspace.tsx:2490-2491 |
| SET-26 | 设置实时预览 | 界面预览 / 日志预览 / 终端预览 / 连接状态；浮动按钮「打开预览 / 收起预览」（偏好页宽窄窗口均挂载，非窄窗口专属） | ConnectionSettingsWorkspace.tsx:2579-2757; ConnectionSettingsWorkspace.tsx:2496, 2737-2742 |

## 18. 安全（SEC）

| 编号 | 功能点 | 入口与交互 | 源码位置 |
| --- | --- | --- | --- |
| SEC-01 | 安全页 | 「安全」；「正在读取… / 存在需要关注的风险项 / 关键防护已生效 / 无法读取状态」；「刷新」→「已刷新安全状态」 | SecuritySettingsView.tsx:56-63 |
| SEC-02 | 错误 / 风险横幅 | 「无法读取安全状态」；「有防护未生效」「下列标黄的项目…」 | SecuritySettingsView.tsx:71-79 |
| SEC-03 | 凭证加密保存 | AES-256-GCM；桌面「密钥由系统钥匙串托管」；「已开启 / 未开启」 | SecuritySettingsView.tsx:84-95 |
| SEC-04 | 防护边界 | 「能防住」（有效）/「防不住」（已知边界） | SecuritySettingsView.tsx:100-110 |
| SEC-05 | 访问令牌校验 | 「已启用 / 未启用」 | SecuritySettingsView.tsx:115-126 |
| SEC-06 | 跨源白名单（CORS） | 「已收紧」 | SecuritySettingsView.tsx:131-137 |
| SEC-07 | 凭证明文导出接口 | 「开放 / 已关闭」（GATEWAY_HIDE_SECRETS=1） | SecuritySettingsView.tsx:141-149 |
| SEC-08 | 令牌位置说明 | 「令牌保存在本机，不随仓库分发」~/.server-log-console/gateway-auth.json；「桌面端自动注入，无需你操作」/ 浏览器需在「连接服务」填一次 | SecuritySettingsView.tsx:155-172 |

## 19. 更新中心（UPD）

| 编号 | 功能点 | 入口与交互 | 源码位置 |
| --- | --- | --- | --- |
| UPD-01 | 软件更新页 | 「软件更新」「检查新版本、下载更新包并应用；更新包一律经 SHA-256 校验后安装。」 | UpdateCenterPanel.tsx:504-505 |
| UPD-02 | 更新状态 | 就绪 / 正在检查更新… / 暂不可用 / 已是最新版本 / 发现新版本 / 正在下载… / 待重启安装 / 更新失败 | UpdateCenterPanel.tsx:202-209 |
| UPD-03 | 主按钮 | 检查更新 / 检查中… / 下载更新 / 下载中… / 重启并安装 / 重试检查 | UpdateCenterPanel.tsx:363-373 |
| UPD-04 | 自动检查更新 | 开关「启动时自动检查」；toast「启动时自动检查：开/关」 | UpdateCenterPanel.tsx:405, 526-531 |
| UPD-05 | 最近检查时间 | 「最近检查：X / 从未检查」 | UpdateCenterPanel.tsx:377, 572 |
| UPD-06 | 版本说明 | 「版本说明」按「新增 / 修复」分组；「发布于 X / 当前版本」；「暂无版本说明」 | UpdateCenterPanel.tsx:270, 477, 608-630 |
| UPD-07 | 更新源 | （仅桌面版）输入与「保存」（需 http:// 或 https://；未修改、URL 无效、下载中或待安装时禁用）；「测试」可达性（manifest.json 版本；URL 无效或测试中禁用）；失败反馈「更新源不可达：X」「更新源保存失败」。没有可用的「恢复内置更新源」动作：空地址过不了按钮与提交校验，成功 toast 的「已恢复内置更新源」分支不可达 | UpdateCenterPanel.tsx:412-446, 646-674 |
| UPD-08 | 检查记录 | 「检查记录」成功 / 失败；空态「尚未检查更新…」 | UpdateCenterPanel.tsx:135-144, 682-697 |
| UPD-09 | 关于本软件 | UI 构建 / 当前版本 / 宿主 / 平台架构 / 打包模式 / 更新源 / 校验方式 SHA-256 | UpdateCenterPanel.tsx:486-496, 702 |
| UPD-10 | 下载进度 | 「正在下载 X / X 下载完成」「N MB / N MB · 完成」 | UpdateCenterPanel.tsx:457-462 |
| UPD-11 | 重启覆盖层 | 「日志控制台」「正在应用更新 X」「即将自动重启…」；阻塞时「请从托盘菜单退出客户端，重新打开即可完成安装」 | UpdateCenterPanel.tsx:725-735 |
| UPD-12 | 宿主差异 | 桌面版 / Chrome 扩展 / Web 版；「开发模式不支持自动更新」；「更多信息」折叠区：桌面「检查记录 · 更新源 · 关于」，非桌面「检查记录 · 关于」且不提供更新主动作 | UpdateCenterPanel.tsx:223-245; UpdateCenterPanel.tsx:560, 636-646 |

## 20. 命令面板与全局快捷键（KEY）

| 编号 | 功能点 | 入口与交互 | 源码位置 |
| --- | --- | --- | --- |
| KEY-01 | 命令面板 | ⌘K 打开；placeholder「搜索服务器、文件、命令…」；⌘K 为切换开关（已打开再按即关闭）；点遮罩退出 | App.tsx:3338; CommandPalette.tsx:56-78; App.tsx:3336-3341; CommandPalette.tsx:55 |
| KEY-02 | 面板键盘 | Esc 关闭、↑↓ 选择、Enter 执行 | CommandPalette.tsx:64-73 |
| KEY-03 | 面板条目 | 分组「服务器」（⏎ 连接）；「命令」：打开设置中心 ⌘, / 偏好设置 / 传输记录 / 打开终端 / 开启或断开实时追踪 | App.tsx:3320-3332 |
| KEY-04 | 无匹配 | 「没有匹配项」「试试更短的关键词，或换个说法」；匹配规则：仅按标题与副标题做不区分大小写的包含匹配；placeholder 虽写「文件」，当前命令源无文件条目 | CommandPalette.tsx:86-87; CommandPalette.tsx:39-42; App.tsx:3315-3332 |
| KEY-05 | 全局 Esc | 收起高级条件并恢复检索栏 | useKeyboardShortcuts.ts:73-77 |
| KEY-06 | ⌘Home / ⌘End | 跳到文件头部 / 尾部切片；焦点在输入框或无文件路径时不生效 | useKeyboardShortcuts.ts:102-112; useKeyboardShortcuts.ts:98 |
| KEY-07 | PageUp / PageDown | 切到文件视图并翻上 / 下一片；焦点在输入框或无文件路径时不生效 | useKeyboardShortcuts.ts:114-132; useKeyboardShortcuts.ts:98 |
| KEY-08 | 平台化快捷键提示 | formatKeyHint：mac 显示 ⌘，其他平台显示 Ctrl | key-hints.ts |
| KEY-09 | ⌘F 显示检索栏【补】 | 主界面 ⌘F 显示检索栏并聚焦关键词；终端（TERM-08）与文件编辑器（PRV-10）内由各自查找处理 | useKeyboardShortcuts.ts:60-64; TerminalWorkspace.tsx:739; FilePreviewDialog.tsx:250-252 |
| KEY-10 | ⌘L 编辑路径【补】 | ⌘L 进入路径栏编辑模式并全选当前路径（参见 FB-02） | useKeyboardShortcuts.ts:67-70 |

## 21. 侧边面板 / 移动端（MOB）

| 编号 | 功能点 | 入口与交互 | 源码位置 |
| --- | --- | --- | --- |
| MOB-01 | 顶部应用栏 | 服务器 chip「当前服务器 X —— 换服务器见左侧「服务器」页 / 未选择服务器」；命令面板 (Cmd+K)；打开 / 关闭设置中心 | SidepanelMobile.tsx:163-184 |
| MOB-02 | 底部 Tab | 日志 / 文件 / 终端；无选服时「日志」「文件」禁用；「终端」先受能力条件决定是否渲染，渲染后也受选服限制 | SidepanelMobile.tsx:207-237; SidepanelMobile.tsx:211-230 |
| MOB-03 | 目录树抽屉 | 「目录树」sheet，「关闭目录树」 | SidepanelMobile.tsx:263-271 |
| MOB-04 | 服务器行更多菜单 | 左栏服务器列表（ServerGroupsList，窄屏与桌面共用，非独立选服层）行上「更多操作」：复制连接信息 / 编辑（设置中心）——只打开连接设置页，不定位到该行 / 删除——仅 server.source 存在时出现；点击行即连接 | SidebarPanel.tsx:204; SidepanelMobile.tsx:70-118（编辑 104，删除条件 109） |
| MOB-05 | 容器查询响应式 | 档位与显隐由 styles-sidepanel.css 容器查询决定，窄档 ≤559.9px 隐藏侧栏 | SidepanelMobile.tsx:9-11, 134 |

## 22. 通用交互（UI）

| 编号 | 功能点 | 入口与交互 | 源码位置 |
| --- | --- | --- | --- |
| UI-01 | 窗口控制 | 最小化 / 最大化 / 向下还原 / 关闭；自绘窗口控制仅 Windows Electron 的主窗口与日志 / 终端独立窗显示，工具小窗与其它平台用系统边框 | WindowControls.tsx:24-43; App.tsx:373-376 |
| UI-02 | 确认对话框 | 「取消」+ 确认文案（默认「确定」）；点遮罩取消，点对话框内部不关闭 | ModalDialogs.tsx:52-61; ModalDialogs.tsx:46-47 |
| UI-03 | 输入对话框 | Enter 确认（需可确认）、Esc 取消；点遮罩取消，点对话框内部不关闭 | ModalDialogs.tsx:103-115; ModalDialogs.tsx:92-93 |
| UI-04 | Toast | loading → success / error 原位更新 | useToasts.ts |
| UI-05 | 状态栏与活动日志 | setActionStatus 状态文案 + pushActivity 活动记录（调试面板可见） | App.tsx（全局） |
| UI-06 | 即时提示 | 拦截 [title] 渲染即时 tooltip | ImmediateTooltip.tsx |
| UI-07 | 主题化下拉 | ThemedSelect，Esc 关闭 | ThemedSelect.tsx:68 |
| UI-08 | 溢出文本 | 截断并显示完整提示 | OverflowText.tsx |
| UI-09 | 菜单边界翻转 | 右键菜单贴右 / 贴底时翻转，并收敛在终端区内 | TerminalMenus.tsx:63-81 |
| UI-10 | 懒加载占位 | LazyFallback 显示调用方传入的 label，非固定文案；可达示例「正在加载终端」（「正在加载对比工具」随工具抽屉不可达） | App.tsx:264, 4072, 4552, 4155 |
| UI-11 | 主题作用域 Portal | ThemePortal 统一 portal 主题令牌 | ThemePortal.tsx |
| UI-12 | 面板拖拽调整 | 通用 resize hook | usePanelResize.ts |
| UI-13 | 页面出错降级【补】 | 根组件渲染出错时整页显示「页面出错了」、原始错误信息与「刷新页面」按钮 | ../main.tsx:62-76 |
| UI-14 | 通用右抽屉【补】 | Esc 或 ×「关闭」；视口 ≥1440px 推挤主内容、宽度至多 420px，更窄时覆盖显示；用于传输记录、高级检索等仍可达的抽屉 | Drawer.tsx:19-20, 43-58, 72-76; SearchQueryPanel.tsx:183 |

---

## 已移除或隐藏

| 编号 | 功能点 | 状态 | 依据（文件:行号） |
| --- | --- | --- | --- |
| RM-01 | 工具抽屉（隧道 / 批量 / 监控 / 对比） | 2026-11-16 下线。showUtilityWorkspace 只会被置 false、打开函数为空实现、命令面板不再列出、抽屉 onPopout 未传（无弹出窗口替代入口），因此隧道（TUN-01~04）、批量命令（BAT-01~04）、旧服务器状态面板（MON-13~19）、文本对比（PRV-24~27）在当前主界面均无入口；组件与后端能力仍保留，正文对应条目标【入口下线】。左栏当前服务器监控卡与体检（MON-05~12）不受影响 | App.tsx:652, 2155-2159, 3162, 3330, 4112-4160; ToolDrawer.tsx:11-81（弹出按钮 76） |
| RM-02 | 工具栏命令面板入口 | 2026-10-25 移除（与侧栏重复），保留侧栏与 ⌘K | SearchToolbarActions.tsx:91 |
| RM-03 | 终端快捷命令（shortcuts 浮层） | 2026-11-10 移除 | TerminalWorkspace.tsx:82 |
| RM-04 | 选服层及其共享空态 | 2026-11-09 移除 | App.tsx:4168; SidepanelMobile.tsx:134 |
| RM-05 | 日志区 LIVE 徽标 | 移除（与顶部 LIVE 按钮重复） | App.tsx:4955 |
| RM-06 | 终端选中操作浮层 | 移除，仅保留右键菜单 | useTerminalSession.ts:456 |
| RM-07 | 侧栏左下「连接概览」状态卡 | 2026-10-25 移除 | SidebarPanel.tsx:225 |
| RM-08 | 终端「日光」浅色配色方案 | 2026-10-24 移除，旧值迁移到 follow | useUiTheme.ts:31, 530 |
| RM-09 | AI 面板顶部模型 tag | 2026-11-10 移除（底部已有模型选择） | TerminalAI.tsx:1102 |
| RM-10 | 上传 / 下载悬浮进度气泡 | 上传 2026-09-30 移除，下载随后移除，改由传输抽屉与行内列承载；props 仍保留 | FeedbackOverlays.tsx:58-64 |
| RM-12 | 检索框聚焦自动弹出历史 | 已改为默认不弹，改用 Alt+↓ | SearchQueryPanel.tsx:49-55 |
| RM-13 | 侧栏左下「操作记录」面板 | 2026-10-25 移除（占高且与调试面板内容重复），操作反馈改由 toast 承担 | SidebarPanel.tsx:233-241 |
| RM-14 | 检索栏独立执行按钮 | 2026-11-02 移除（与回车检索重复），检索进度改显在输入组右端 | SearchQueryPanel.tsx:153-155 |
| RM-15 | 连接失败常驻横幅 | 2026-11-02 改为「连接失败」对话框（重连 / 稍后再说 / 去修改凭证，见 SRV-33） | App.tsx:2833, 6010 |

---

## 修订记录（2026-11-26，依据 Codex 审计）

依据：`design/ui-v2/coverage/codex-features-review.md`（只读静态审计，基于 `5e2629b`）。每条改动都已回到 `apps/extension/src/ui/` 源码核对所引行号；下文行号同正文，相对 `apps/extension/src/ui/`。

### 一、标【入口下线】（24 条，编号保留）

- TUN-01~04、BAT-01~04、MON-13~19、PRV-24~27（19 条）：工具抽屉 2026-11-16 下线。核对：`showUtilityWorkspace` 全文件只有初值 false 和若干置 false（App.tsx:652, 3114, 4118-4160），打开函数为空实现（App.tsx:3162），命令面板注释说明不再列出（App.tsx:3330），抽屉挂载受该布尔门控（App.tsx:4112），四个面板只在抽屉内挂载、全仓无其它挂载点，ToolDrawer 的弹出按钮需要 `onPopout`，而挂载处未传（ToolDrawer.tsx:76）。
- MON-01~04（4 条）：旧多服务器列表 `ServerMonitorList` 全仓未挂载，左栏「监控」Tab 实际渲染 `ServerMonitorCard`（SidebarPanel.tsx:174-176）。MON-05~12 保持现有。
- TERM-13（1 条，**超出指令所列范围，按核对结果追加**）：终端底栏资源迷你条与「点击打开监控」只剩辅助函数和注释，JSX 以空白伸缩元素收尾（TerminalStatusBar.tsx:64, 162）。下线原因不是工具抽屉，所以说明写的是「终端底栏已不渲染」。

### 二、标【已合并】（5 条）

- SRV-19 → SRV-12/22，SRV-20 → SRV-22：旧独立「保存凭证 / 读取明文」回调仍然定义、也传了参（App.tsx:5798-5799, 5823-5824），但 ConnectionSettingsWorkspace 只声明、不消费；当前入口是「编辑凭证」→ 合并表单（ConnectionSettingsWorkspace.tsx:695-706, 995, 1331）。
- IMP-08 → IMP-13，IMP-09 → IMP-15：旧直接导入 `importFromTool` 只被 `importFromFinalShell` 调用，后者全仓无消费者；两处正式入口都走变更预览（App.tsx:4531-4535, 5774-5778）。
- XFER-21 → XFER-16：`onTransferHistoryCopyLocalPath` 在 DialogOverlays 解构后没有传给抽屉（DialogOverlays.tsx:125, 259）。

### 三、正文更正（报告第二部分，除上两节外 37 条）

WS-15、WS-16、SRV-25、IMP-01、IMP-07（改写为预览流程的前置与失败）、SIDE-09、FB-05、FB-14、FB-24（改写为「目录树 + 列表双栏布局」，`FileBrowserStrip` 未挂载）、FOP-03、FOP-12、PRV-01、LOG-18、LOG-22、LOG-23、LOG-24、LOG-31、SRCH-21、SRCH-22、LIVE-01、LIVE-12、LIVE-16、LIVE-17、TERM-04、TERM-11、TERM-22（标【文案与行为不符】）、AI-04、MOB-04、SET-04、SET-11、SET-12、SET-24（核对后同样标【文案与行为不符】：值始终显示 10s，开关只作用于已下线的旧状态面板）、SET-26、UPD-07、KEY-06、KEY-07、UI-10。另有 RM-01（见第六节）。

### 四、遗漏并入原条（报告第三部分 70 处中的 59 处）

| 审计建议编号 | 并入 |
| --- | --- |
| WS-20 | WS-01 |
| SRV-38 / SRV-39 | SRV-33 / SRV-03 |
| IMP-16 / IMP-17 | IMP-03 / IMP-12、IMP-14 |
| SIDE-14 / 15 / 16 | SIDE-08 / SIDE-04 / SIDE-07 |
| KEY-11、KEY-12 | KEY-01、KEY-04 |
| MOB-06 | MOB-02 |
| FB-26 / 27 / 28 / 29 / 30 / 31 | FB-15 / FB-23 / FB-07 / FB-04 / FB-08 / FB-03 |
| FOP-13、FOP-14 | FOP-01 |
| PRV-28 / 29 / 30 / 31 | PRV-02、PRV-03 / PRV-10 / PRV-12 / PRV-11 |
| XFER-23、24 / 25 / 26 / 27 | XFER-11（XFER-23 页脚文案在说明内标【文案与行为不符】）/ XFER-16 / XFER-09 / XFER-12 |
| LOG-37（审计版：当前页、文件信息） / LOG-38 / LOG-39 | LOG-04、LOG-02 / LOG-18 / LOG-10 |
| SRCH-23 / 24 / 25 / 26 | SRCH-06 / SRCH-17 / SRCH-04 / SRCH-03 |
| LIVE-22 / 23 / 24 / 25 | LOG-01 / LIVE-18 / LIVE-19 / LIVE-11 |
| TERM-24 / 26 / 28、29、31、32 / 30 | TERM-03 / TERM-18 / TERM-09 / TERM-10 |
| AI-23、26 / AI-24、25 | AI-20 / AI-19 |
| MON-20 | MON-09 |
| SET-27 / 28 / 29 | SET-10 / SET-14 / SET-15 |
| UPD-13 / UPD-14、15 | UPD-12 / UPD-07 |
| UI-13 / UI-14 | UI-02、UI-03 / UI-01 |

### 五、新增编号【补】（11 条，均为独立可见功能）

WS-19 无会话空拖拽条；SRV-37 连接此服务器；XFER-22 清空本服务器传输记录；LOG-36 按比例跳转按钮；LOG-37 搜索结果概览轨（对应审计 LOG-40）；TERM-24 工具栏上传按钮（对应审计 TERM-25）；TERM-25 SSH 连接蒙层（对应审计 TERM-27）；KEY-09 ⌘F 显示检索栏；KEY-10 ⌘L 编辑路径；UI-13 页面出错降级（对应审计 UI-15）；UI-14 通用右抽屉（对应审计 UI-16）。新编号按本清单模块末尾接续，与审计里的建议编号不一定相同。

### 六、已移除小节

- RM-01：删掉「需核实」，改为确定结论「TUN、BAT、旧状态面板、文本对比均无入口」，并补充依据。
- 删除 RM-11：「流动极光」是外观设置里可直接选的选项（ConnectionSettingsWorkspace.tsx:1855-1865），默认纯色不等于隐藏；SET-09 保留。
- 新增 RM-13 侧栏「操作记录」面板（SidebarPanel.tsx:233）、RM-14 检索栏旧独立执行按钮（SearchQueryPanel.tsx:153）、RM-15 连接失败常驻横幅改对话框（App.tsx:6010）。

### 七、未采纳及理由

审计的主体结论全部核对成立，没有整条驳回的意见。以下几处细节没有采纳，或是采纳方式与审计建议不同：

1. FB-30 后半句「打开其一会收起另一项」：本次没有核对所引的 App.tsx:4351，暂不写入；只写「两个独立菜单项」。
2. SRV-37「仅非当前服务器显示」：没有在源码核到按钮的显示条件，只写按钮与点击效果。
3. TERM-26「不支持的浏览器有『当前浏览器不支持画中画』提示」：没有核到该文案，只写分屏与 PiP 互斥。
4. SRCH-23「应用按钮在无服务器时禁用」：只核到「重置」的禁用条件，应用按钮只写「执行后收起抽屉」。
5. AI-23「密码型 API Key」：没有核到输入框类型，只写字段名与 Ollama 不显示 Key。
6. 按审计第三部分的原则，「限制 / 分支 / 确认框」类遗漏一律并入原条，不单独建号。所以审计建议的 70 个编号中只有 11 个成为新编号，其余 59 个并入原条。LOG-36 虽然与 LOG-08/09 相近，但它们是独立可见的按钮，按指令示例单独建号。
7. TERM-13 不在指令所列的下线清单里，核对后确认实际不渲染，所以同样标【入口下线】（见第一节）。
