# UI v2 原型 · 开发约定（所有页面必须遵守）

纯静态 HTML 原型，直接用浏览器打开 `design/ui-v2/*.html`，不依赖构建工具和网络资源。
**不参考** `apps/extension/specimen.html`、`public/*preview*.html` 等旧原型。

## 1. 文件与加载顺序

```html
<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <link rel="stylesheet" href="tokens.css">
  <link rel="stylesheet" href="base.css">
  <style>@layer features { /* 本页样式 */ }</style>
</head>
<body>
  <script src="shell.js"></script>
  <script>
    const { stage, ctx, inspector } = SLC.mount({ mode: 'logs', title: '日志', ctxTitle: '检索', ctxIcon: 'search', ctx: '…', stage: '…', inspector: '…' });
  </script>
</body>
</html>
```

| 文件 | 归属 | 说明 |
|---|---|---|
| `tokens.css` | 共享，只读 | 全部 token，唯一真源 |
| `base.css` | 共享，只读 | reset / base / 公共组件 |
| `shell.js` | 共享，只读 | 壳层与公共交互，暴露 `window.SLC` |
| `index.html` | root | 服务器启动台（新建会话 / 服务器列表 / 导入） |
| `logs.html` | 子 agent A | 日志模式 |
| `files.html` / `terminal.html` | 子 agent B | 文件模式 / 终端模式 |
| `monitor.html` / `multi.html` / `settings.html` | 子 agent C | 监控 / 多节点 / 设置中心 |

共享文件如需改动，**不要直接改**，在最终回复里写明需求，由 root 统一合入，避免并行写冲突。

## 2. 硬性规则

1. 页面样式全部写在 `@layer features { … }` 里；**禁止 `!important`**；**禁止字面色**（hex / rgb / rgba），只能用 token 或 `color-mix(… var(--x) …)`。终端区域用 `--term-*`。
2. 尺寸用 `--sp-*` / `--h-*` / `--r-*` / `--fs-*`，不要裸写字号。
3. 图标只用 `SLC.icon(name, 'xs|s')`，可用名见 `SLC.ICONS`（shell.js 顶部 `I` 对象）。缺的图标就近替代，并在回复里列出。
4. 页面自定义的 `data-act` **不得**以 `shell-` 开头。
5. **可用性三规则**：上下文不存在 → 不渲染，给引导空态；存在但暂不可用 → `aria-disabled='true' data-reason='原因'`（壳层自动 toast 原因），必要时就近显示 `.reason`；不允许“点了没反应”。
6. 危险操作统一 `await SLC.confirm({ title, danger: true, target: '原文', okText })`；内联编辑用 `SLC.drawer`，不跳页。
7. 长任务登记到任务中心：`SLC.addTask({ kind: 'search|upload|download|record|live|check|batch', title, session, progress, rate, sub, doneSub, running: true, href, onStop })`，更新用 `SLC.updateTask(id, patch)`。**检索不锁工作区切换**。
8. 文案全部中文，口吻简洁专业；数字用 `.num`，路径/命令/主机用 `.mono`。
9. 深色 / 浅色、紧凑 / 舒适两种密度都要能看（标题栏右侧可切深浅色）。
10. 容器宽度 ≤ 720px 时，壳层把模式栏移到底部，页面自身也要可用（用 `@container app (max-width: 720px)`）。
11. 演示数据与 shell.js 保持一致：会话 `prod-api-01`（10.0.3.21，堡垒机，正常）、`测试-127.122`（192.168.127.122，直连，高延迟）、`db-内网-03`（10.8.1.3，会话保留倒计时）。
12. 交互要“真能点”：页签切换、筛选、折叠、菜单、确认、toast 都要有响应。数据用前端模拟。
13. 内容块（包括 AI 命令、输出、卡片展开区）禁止用侧边粗线、深色内阴影或局部黑边框强调状态。展开和选中优先用背景、文字、图标与留白区分；分隔线只用于必要的内容分组，不沿块区侧边描边。实装界面也遵守此规则。

## 3. SLC API 速查

- `SLC.mount(opts)` → `{ app, stage, ctx, inspector }`
  - `mode`: `files|logs|terminal|monitor|home|multi|settings`
  - `ctx`（HTML，传 `false` 表示没有上下文面板）、`ctxTitle`、`ctxIcon`、`ctxActions`
  - `stage`（HTML）
  - `inspector`（HTML，传 `false` 表示没有检查器）、`inspectorTitle`、`inspectorIcon`、`inspectorActions`、`inspectorFoot`、`inspectorOpen`
  - `palette`: `[{ icon, title, sub, kbd, run }]`，会出现在 ⌘K 的“当前页面”分组
  - `status`: 覆盖状态栏左侧内容（HTML）
- `SLC.inspector.open({ title, icon, html, actions, foot, key })` / `.close()` / `.toggle()` / `.body`
- `SLC.menu(anchorEl, [{ icon, label, kbd, run, danger, disabled, reason } | '-' | { header: true, label }], { align: 'end' })`
- `SLC.confirm(cfg)` → `Promise<boolean>`；`SLC.drawer({ title, icon, html, foot, onAction(act, api, el) })`
- `SLC.toast(msg, 'ok|warn|err|info', { action: { label, run }, duration })`；`SLC.copy(text, label)`
- `SLC.active()` 当前会话；`document.addEventListener('slc:session', e => …)` 监听会话切换
- `SLC.choose({ title, body, target, danger, actions: [{ value, label, kind: 'primary|danger|ghost' }], remember })` → `Promise<{ value, remember } | null>`；`SLC.confirm` 传入 `actions` 时等同于它（同名冲突三选一等场景）
- `SLC.riskOf(cmd)` → `{ level: 'high', reason } | null`：高风险命令规则唯一来源，终端 / 批量命令 / 设置页共用；高风险命令无论授权档位都必须 `SLC.confirm` 并显示原文
- `SLC.reconnect(session)`：重连会话（壳层统一更新页签、状态栏并派发 `slc:session`）
- 事件：`slc:task-stop`、`slc:task-done`、`slc:inspector`、`slc:prefs`、`slc:tick`（每秒一次，`detail.sessions` 含各会话 `id/state/hold`，用于会话保留倒计时，页面不要再自建轮询）
- 通用控件：`[data-seg] > button` 分段（派发 `seg-change`），`.switch[role=switch]`（派发 `switch-change`），`[data-toggle]`（派发 `toggle-change`）
- 公共类：`.btn(.primary|.ghost|.danger|.s|.block)`、`.icon-btn(.s)`、`.input`、`.input-wrap`、`.select`、`.textarea`、`.field`、`.seg`、`.chip(.ok|.warn|.err|.info|.accent)`、`.badge`、`.kbd`、`.tabs/.tab/.tab-add`、`.toolbar`、`.card/.card-head/.card-body`、`.table`、`.list-item`、`.progress`、`.skeleton`、`.empty`、`.notice(.err|.warn|.info)`、`.reason`、`.dot(.ok|.warn|.err|.hold|.pulse)`、`.lv-error|warn|info|debug`、`.ctx-section > h3`

## 4. 自检（交付前必须跑）

```sh
cd design/ui-v2
grep -n '!important' <page>.html            # 应为空
grep -nE '#[0-9a-fA-F]{3,8}\b|rgba?\(' <page>.html   # 应为空（--term-* 等 token 引用除外）
node -e "const s=require('fs').readFileSync('<page>.html','utf8');for(const m of s.matchAll(/<script>([\s\S]*?)<\/script>/g))new Function(m[1]);console.log('JS_OK')"
```

交付回复里写明：实现了哪些交互、覆盖了方案中的哪些缺陷修复点、对共享文件的改动需求（如有）。
