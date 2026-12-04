/* 原型 v3 骨架：结构与类名照正式系统（apps/extension/src/ui），演示数据，可点击切换。
   正式系统原样部分：左栏（服务器/监控）、工作区页签、视图切换、文件目录、日志预览、终端、空态与水印。
   新增建议：带 .proto-sug（橙点）/ .proto-only，右下「评审」开关可一键隐藏，便于和正式系统对照。 */
(() => {
  const I = window.SLC3_ICONS || {}; const F = window.SLC3_FRAGS || {};
  const ic = (n, s = 14) => I[n] ? `<svg xmlns='http://www.w3.org/2000/svg' width='${s}' height='${s}' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round' class='lucide lucide-${n}' aria-hidden='true'>${I[n]}</svg>` : '';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = (s, r = document) => r.querySelector(s); const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  /* ── 演示数据（与 reference/mock-gateway.js 一致） ── */
  const SERVERS = [
    { id: 'p1', name: 'prod-api-01', host: '10.0.3.21', user: 'root', group: '生产' },
    { id: 'p2', name: 'prod-api-02', host: '10.0.3.22', user: 'root', group: '生产' },
    { id: 'p3', name: 'prod-nginx-01', host: '10.0.3.30', user: 'root', group: '生产' },
    { id: 's1', name: 'staging-web-02', host: '10.0.5.12', user: 'deploy', group: '预发' },
    { id: 't1', name: '测试-127.122', host: '192.168.127.122', user: 'root', group: '测试' },
    { id: 't2', name: '测试-127.123', host: '192.168.127.123', user: 'root', group: '测试' },
    { id: 'd1', name: 'db-内网-01', host: '10.8.1.3', user: 'dba', group: '数据库' },
  ];
  const DIRS = { '/': ['app/', 'etc/', 'root/', 'var/'], '/app': ['logs/', 'bin/', 'conf/', 'config.yml', 'release.txt', 'app.jar'], '/app/logs': ['app.log', 'error.log', 'access.log', 'gc.log', 'archive/'], '/app/logs/archive': ['app.2026-11-24.log.gz', 'app.2026-11-25.log.gz'], '/app/bin': ['start.sh', 'stop.sh'], '/app/conf': ['application.properties', 'logback.xml', 'feature-flags.json'], '/etc': ['nginx/', 'hosts'], '/etc/nginx': ['nginx.conf'], '/root': ['apps/'], '/root/apps': ['deploy.sh'], '/var': ['log/'], '/var/log': ['syslog', 'messages'] };
  const SIZE = { 'app.log': 2.3 * 2 ** 30, 'error.log': 820 * 1024, 'access.log': 48 * 2 ** 20, 'gc.log': 12 * 2 ** 20, 'syslog': 3.1 * 2 ** 20, 'messages': 1.2 * 2 ** 20, 'app.jar': 86 * 2 ** 20 };
  const TEXT = {
    '/app/config.yml': '# 应用主配置\nserver:\n  port: 8080\n  context-path: /api\ndb:\n  url: jdbc:mysql://10.8.1.3:3306/app\n  pool:\n    max: 20\n    timeout-ms: 5000\nlog:\n  dir: /app/logs\n  level: info\n',
    '/etc/nginx/nginx.conf': 'user  nginx;\nworker_processes  auto;\n\nevents {\n    worker_connections  1024;\n}\n\nhttp {\n    upstream api {\n        server 127.0.0.1:8080 max_fails=3;\n    }\n    server {\n        listen 80;\n        location / {\n            proxy_pass http://api;\n        }\n    }\n}\n',
    '/app/conf/feature-flags.json': '{\n  "version": 14,\n  "flags": {\n    "order-dedup": { "enabled": true },\n    "new-checkout": { "enabled": false }\n  }\n}\n',
    '/app/bin/start.sh': '#!/usr/bin/env bash\nset -euo pipefail\nAPP_HOME=/app\nnohup java -jar "$APP_HOME/app.jar" > "$APP_HOME/logs/app.log" 2>&1 &\necho "已启动 PID=$!"\n',
  };
  const isDir = (n) => n.endsWith('/'); const bare = (n) => n.replace(/\/$/, '');
  const join = (d, n) => (d === '/' ? '' : d) + '/' + bare(n);
  const isLog = (p) => /\.log$|syslog$|messages$/.test(p);
  const fmtB = (b) => b == null ? '--' : b >= 2 ** 30 ? (b / 2 ** 30).toFixed(1) + ' GB' : b >= 2 ** 20 ? (b / 2 ** 20).toFixed(1) + ' MB' : b >= 1024 ? (b / 1024).toFixed(1) + ' KB' : b + ' B';
  const MSG = [['INFO', 'GET /api/orders 200 32ms'], ['INFO', 'POST /api/login 200 18ms'], ['WARN', '慢查询 1832ms: SELECT * FROM orders WHERE uid=?'], ['ERROR', '数据库连接超时 pool=main wait=5012ms'], ['INFO', '定时任务 cleanup 完成，耗时 120ms'], ['DEBUG', 'cache hit key=order:10023'], ['WARN', '重试第 2 次：payment-gw 503'], ['ERROR', 'NullPointerException at OrderService.submit(OrderService.java:212)']];
  const genLog = (seed) => { const out = []; let s = seed; const base = Date.parse('2026-11-26T10:30:00+08:00'); for (let i = 0; i < 160; i++) { s = (s * 9301 + 49297) % 233280; const m = MSG[s % MSG.length]; const t = new Date(base - (160 - i) * 3700); const hh = t.toTimeString().slice(0, 8); out.push({ t: `2026-11-26 ${hh}.${String(t.getMilliseconds()).padStart(3, '0')} `, lv: m[0], b: `${m[0].padEnd(5)} [http-nio-8080-exec-${(s % 12) + 1}] c.e.order.${m[0] === 'ERROR' ? 'OrderService' : 'ApiController'} - ${m[1]}` }); } return out; };

  /* ── 状态 ── */
  const st = { sid: null, sessions: [], leftTab: 'servers', filter: '', view: 'files', dir: '/app/logs', open: new Set(['/', '/app', '/app/logs']), fileQ: '', file: null, sel: null, hl: false, q: '', live: true };
  const cur = () => SERVERS.find((x) => x.id === st.sid);
  const toast = (t) => { $$('.proto-toast').forEach((x) => x.remove()); const n = document.createElement('div'); n.className = 'proto-toast'; n.textContent = t; document.body.append(n); setTimeout(() => n.remove(), 1800); };

  /* ── 左栏（SidebarPanel） ── */
  function sidebar() {
    const q = st.filter.trim().toLowerCase();
    const groups = {}; SERVERS.filter((x) => !q || (x.name + x.group + x.host).toLowerCase().includes(q)).forEach((x) => { (groups[x.group] = groups[x.group] || []).push(x); });
    const order = Object.keys(groups).sort((a, b) => a.localeCompare(b, 'zh'));
    const list = order.length ? order.map((g) => `<section class="server-group"><div class="server-group-title">${esc(g)}<span class="server-group-count">${groups[g].length}</span></div><div class="server-list">${groups[g].map((x) => `<div class="server-item-wrap ${x.id === st.sid ? 'server-item-wrap-active' : ''}"><button type="button" class="server-item ${x.id === st.sid ? 'server-item-active' : ''}" data-act="pick" data-id="${x.id}"><span class="server-status-dot ${x.id === st.sid ? 'dot-connected' : 'dot-idle'}"></span><span class="server-item-main"><strong>${esc(x.name)}</strong><span>${esc(x.user)}@${esc(x.host)}</span></span><span class="server-item-meta">22</span></button><div class="server-item-quick-actions" aria-label="${esc(x.name)} 管理操作"><button type="button" class="server-item-mini-action" title="更多操作" aria-label="${esc(x.name)} 更多操作" data-act="srv-more" data-id="${x.id}">${ic('ellipsis', 12)}</button></div></div>`).join('')}</div></section>`).join('')
      : `<div class="empty-box sidebar-empty-box"><strong>没有匹配的服务器</strong><span>换个名称、分组或地址试试。</span></div>`;
    const body = st.leftTab === 'monitor'
      ? (st.sid ? F.monitorSection.replace(/prod-api-01/g, esc(cur().name)) : `<section class="pane-section smm-section"><div class="empty-box sidebar-empty-box"><strong>先选一台服务器</strong><span>选中后这里显示它的 CPU、内存、磁盘与进程。</span></div></section>`)
      : `<section class="pane-section"><div class="search-wrap"><span class="search-wrap-icon" aria-hidden="true">${ic('search', 15)}</span><input id="srv-filter" value="${esc(st.filter)}" placeholder="输入名称、分组或地址"></div></section><div class="server-groups pane-section">${list}</div>`;
    return `<aside class="sidebar-panel"><div class="sidebar-head"><div class="sidebar-head-row"><div class="sidebar-head-title"><h1 class="topbar-title">日志控制台<span class="sidebar-head-count">${SERVERS.length} 台</span></h1></div><div class="sidebar-head-buttons"><button class="ghost-button icon-button" title="命令面板 (⌘K)" aria-label="命令面板" data-act="palette">${ic('command')}</button><button class="ghost-button icon-button settings-gear-button" title="打开设置中心" data-act="settings">${ic('settings')}</button></div></div></div>
      <div class="sidebar-tabs" role="tablist" aria-label="左栏视图"><button type="button" role="tab" aria-selected="${st.leftTab === 'servers'}" class="${st.leftTab === 'servers' ? 'on' : ''}" data-act="left" data-v="servers">服务器</button><button type="button" role="tab" aria-selected="${st.leftTab === 'monitor'}" class="${st.leftTab === 'monitor' ? 'on' : ''}" data-act="left" data-v="monitor">监控${st.sid ? '<b class="smm-tab-count">1</b>' : ''}</button></div>${body}</aside>`;
  }

  /* ── 工作区页签（WorkspaceSessionTabs） ── */
  function sessionStrip() {
    if (!st.sessions.length) return `<div class="workspace-session-strip workspace-session-strip-empty" aria-hidden="true"></div>`;
    return `<div class="workspace-session-strip"><div class="workspace-session-tabs-shell"><div class="workspace-session-strip-head"><span class="workspace-session-strip-label">工作区</span><span class="workspace-session-strip-count">共 ${st.sessions.length} 个</span></div><div class="workspace-session-tabs">${st.sessions.map((id) => { const x = SERVERS.find((s) => s.id === id); return `<div class="workspace-session-tab ${id === st.sid ? 'workspace-session-tab-active' : ''} workspace-session-tab-draggable"><button type="button" class="workspace-session-tab-trigger" title="${esc(x.name)} · ${esc(x.host)}" data-act="pick" data-id="${id}"><span class="workspace-session-tab-label">${esc(x.name)}</span><span class="chip workspace-session-tab-group">${esc(x.group)}</span></button><button type="button" class="ghost-button icon-button workspace-session-tab-close" aria-label="关闭 ${esc(x.name)}" data-act="close-session" data-id="${id}">${ic('x', 12)}</button></div>`; }).join('')}</div></div><button type="button" class="workspace-session-add" aria-label="新建会话" title="打开服务器（⌘K）" data-act="palette">${ic('plus', 14)}</button></div>`;
  }

  /* ── 工具栏：视图切换 + 当前视图的工具（文件：面包屑/过滤；日志：检索框/LIVE） ── */
  function toolbar() {
    const s = cur();
    const appbar = s ? `<div class="sp-appbar"><span class="srv-chip" title="当前服务器 ${esc(s.name)} —— 换服务器见左侧「服务器」页"><span class="srv-chip-dot is-ok"></span><span class="srv-chip-text"><span class="srv-chip-name">${esc(s.name)}</span><span class="srv-chip-host">${esc(s.user)}@${esc(s.host)}</span></span></span><span class="sp-top-sp"></span></div>` : '';
    const vbtn = (v, label, title) => `<button type="button" class="toolbar-view-switch-btn ${st.view === v ? 'is-active' : ''}" title="${title}" aria-pressed="${st.view === v}" data-act="view" data-v="${v}">${label}</button>`;
    const sw = `<div class="toolbar-view-switch" aria-label="内容视图切换">${vbtn('log', '日志预览', st.file && isLog(st.file) ? '查看日志预览' : '暂无日志结果')}${vbtn('files', '文件目录', '查看文件目录')}${vbtn('term', '终端', '查看终端')}</div>`;
    let tools = '';
    if (s && st.view === 'files') {
      const parts = st.dir.split('/').filter(Boolean); let acc = '';
      const crumbs = [`<div class="pathbar-breadcrumb-node"><button type="button" class="pathbar-breadcrumb-item ${parts.length ? '' : 'is-current'}" title="/" data-act="cd" data-p="/">/</button></div>`].concat(parts.map((p, i) => { acc += '/' + p; return `<div class="pathbar-breadcrumb-node"><span class="pathbar-breadcrumb-separator">›</span><button type="button" class="pathbar-breadcrumb-item ${i === parts.length - 1 ? 'is-current' : ''}" title="${acc}" data-act="cd" data-p="${acc}">${esc(p)}</button></div>`; })).join('');
      tools = `<div class="file-tools-inline file-browser-workbench"><div class="pathbar-breadcrumbs">${crumbs}</div><div class="workspace-actions"><input class="fb-filter-input" id="fb-q" placeholder="过滤当前目录" aria-label="过滤当前目录" value="${esc(st.fileQ)}"><button class="ghost-button icon-button" title="上传文件" data-act="todo" data-t="上传">${ic('upload')}</button><button class="ghost-button icon-button" title="刷新目录" data-act="todo" data-t="已刷新">${ic('refresh-cw')}</button><div class="fb-more-wrap"><button class="ghost-button icon-button" title="返回上级 / 新建目录 / 上传目录 / 历史与传输记录" data-act="todo" data-t="更多">${ic('ellipsis')}</button></div></div></div>`;
    } else if (s && st.view === 'log') {
      tools = `<div class="toolbar-search-row"><div class="keyword-shell"><span class="keyword-input-icon">${ic('search')}</span><input class="command-input command-input-keyword" id="log-q" type="search" placeholder="输入关键字，或直接用 /关键字 后回车" value="${esc(st.q)}"></div></div>` + (F.logSearchActions || '');
    }
    return `<section class="toolbar-panel">${appbar}<div class="toolbar-commandbar">${sw}${tools}</div></section>`;
  }

  /* ── 文件目录（FileBrowserGrid：目录树 | 目录内容） ── */
  function treeRows(p, depth, out) {
    const kids = (DIRS[p] || []).filter(isDir);
    const name = p === '/' ? '/' : p.split('/').pop(); const open = st.open.has(p); const has = kids.length > 0;
    out.push(`<div class="tree-row" style="padding-left:${depth * 14}px"><button type="button" class="tree-tw" aria-label="${open ? '折叠' : '展开'} ${esc(name)}" title="${open ? '折叠' : '展开'}" data-act="tw" data-p="${p}" ${has ? '' : 'style="visibility:hidden"'}>${ic(open ? 'chevron-down' : 'chevron-right', 12)}</button>${ic(open ? 'folder-open' : 'folder', 14)}<button type="button" class="tree-tn ${p === st.dir ? 'is-active' : ''}" title="${p}" data-act="cd" data-p="${p}">${esc(name)}</button>${has ? `<span class="tree-tc">${kids.length}</span>` : ''}</div>`);
    if (open) kids.forEach((k) => treeRows(join(p, k), depth + 1, out));
  }
  function filesView() {
    const tr = []; treeRows('/', 0, tr);
    const q = st.fileQ.trim().toLowerCase();
    const rows = (DIRS[st.dir] || []).filter((n) => !q || n.toLowerCase().includes(q)).sort((a, b) => (isDir(b) - isDir(a)) || a.localeCompare(b));
    const body = rows.map((n, i) => { const p = join(st.dir, n); const d = isDir(n); return `<div class="file-row ${d ? 'file-row-dir' : ''} ${st.sel === p ? 'file-row-selected' : ''}" role="button" tabindex="0" data-act="${d ? 'cd' : 'open'}" data-p="${p}"><span class="file-select-cell" role="checkbox"></span><span class="file-name-cell">${ic(d ? 'folder' : 'file-text', 15)}<strong>${esc(bare(n))}</strong></span><span class="file-size-cell">${d ? '--' : fmtB(SIZE[bare(n)] || 2048 + i * 517)}</span><span class="file-mtime-cell">2026-11-26 ${String(10 - i).padStart(2, '0')}:30</span><span class="file-kind-cell">${d ? '目录' : '文件'}</span></div>`; }).join('');
    return `<section class="workspace-panel workspace-panel-files"><div class="viewer-workbench file-browser-workbench"><div class="file-browser-workbench-main"><div class="browser-grid"><section class="browser-column browser-tree-column"><div class="browser-column-head"><strong>目录树</strong><span>${st.open.size} 个目录</span></div><div class="tree-list">${tr.join('')}</div></section><div class="browser-resizer" title="拖拽调整目录宽度"></div><section class="browser-column browser-file-column"><div class="browser-column-head"><strong>目录内容</strong><span>${rows.length} 项</span></div><div class="browser-file-column-body"><div class="file-table"><div class="file-table-head"><span class="file-select-cell file-select-cell-head"><input type="checkbox" class="file-select-checkbox" aria-label="选择当前目录全部项目"></span><button type="button" class="table-head-button">名称<span>↑</span></button><button type="button" class="table-head-button">大小<span></span></button><button type="button" class="table-head-button">修改时间<span></span></button><button type="button" class="table-head-button">类型<span></span></button></div><div class="file-table-body">${body || '<div class="empty-box"><strong>没有匹配的项目</strong></div>'}</div></div></div></section></div></div></div></section>`;
  }

  /* ── 日志预览（viewer-shell：标题条 / 切片条 / 日志行） ── */
  function logView() {
    if (!st.file || !isLog(st.file)) return `<section class="workspace-panel"><div class="lp3 ed" role="status"><div class="lp3-inner"><div class="lp3-title">还没有打开日志</div><p class="lp3-sub">在「文件目录」里双击一个 .log 文件，或直接在上方输入关键字检索。</p><div class="lp3-acts"><button type="button" class="btn2 btn2-pri" data-act="view" data-v="files">去文件目录</button></div></div></div></section>`;
    const name = st.file.split('/').pop(); const lines = genLog(name.length * 131 + 7);
    const q = st.q.trim().toLowerCase();
    const vis = q ? lines.filter((l) => (l.t + l.b).toLowerCase().includes(q)) : lines;
    const strip = (F.logViewerStrip || '').replace(/文件预览 · [^<]+/, '文件预览 · ' + esc(name));
    const bar = (F.logViewBar || '').replace(/\/ 2\.3 GB/, '/ ' + fmtB(SIZE[name] || 1e6));
    const row = (l, i) => `<div class="log-line log-line-ts log-line-clickable${st.hl && l.lv === 'ERROR' ? ' log-line-error' : st.hl && l.lv === 'WARN' ? ' log-line-warn' : ''}" data-line-index="${i}"><span class="log-line-time">${esc(l.t)}</span><span class="log-line-body">${esc(l.b)}</span></div>`;
    return `<section class="workspace-panel "><div class="viewer-workbench"><div><div class="pip-viewer-wrap"><div class="viewer-shell">${strip}${bar}<div class="viewer-content-shell"><div class="console-block viewer-console viewer-console-markup"><div class="virtuoso-scroller" style="height:100%;overflow:auto">${vis.map(row).join('') || '<div class="empty-box"><strong>本切片没有匹配的行</strong></div>'}</div></div></div></div></div></div></div></section>`;
  }

  /* ── 文件（非日志）：先用 CodeMirror 6 页内预览/编辑（新增建议：正式系统是弹窗） ── */
  function textView() {
    return `<section class="workspace-panel"><div class="viewer-workbench"><div class="viewer-shell"><div class="viewer-toolbar-row viewer-actions-strip proto-sug" title="新增建议：正式系统在弹窗里预览/编辑，这里在主区打开"><span class="viewer-strip-label">文件 · ${esc(st.file)}</span><span class="viewer-strip-spacer"></span><div class="toolbar-inline viewer-action-group"><button class="ghost-button icon-button" title="保存 ⌘S" data-act="todo" data-t="已保存（演示）">${ic('download')}</button><button class="ghost-button icon-button" title="返回目录" data-act="view" data-v="files">${ic('x')}</button></div></div><div class="viewer-content-shell"><div class="proto-cm" id="cm-host"></div></div></div></div></section>`;
  }

  function main() {
    const s = cur();
    let cls = 'main-panel main-panel-files sp-view-files'; let ws = '';
    if (!s) { ws = F.emptyMain; }
    else if (st.view === 'files') ws = filesView();
    else if (st.view === 'log') { cls = 'main-panel  sp-view-log'; ws = logView(); }
    else if (st.view === 'text') { cls = 'main-panel  sp-view-log'; ws = textView(); }
    else { cls = 'main-panel  sp-view-term'; ws = `<section class="workspace-panel  workspace-panel-terminal">${F.terminalPanel.replace(/prod-api-01/g, esc(s.name)).replace(/root@10\.0\.3\.21/g, esc(s.user + '@' + s.host))}</section>`; }
    return `<section class="${cls}">${sessionStrip()}${toolbar()}${ws}</section>`;
  }

  let cmApi = null;
  function render() {
    const a = document.activeElement; const keep = a && a.id ? [a.id, a.selectionStart, a.selectionEnd] : null;
    if (cmApi) { cmApi.destroy(); cmApi = null; }
    $('#app').innerHTML = `<main class="${window.SLC3_SHELL_CLASS || 'app-shell theme-modern'}"><section class="shell-layout">${sidebar()}${main()}</section></main>` + review();
    if (st.view === 'text' && window.SLCEditor) { const h = $('#cm-host'); if (h) cmApi = SLCEditor.create({ parent: h, doc: TEXT[st.file] || '# 演示文件\n', fileName: st.file, onSave: () => toast('已保存（演示）') }); }
    if (keep) { const n = document.getElementById(keep[0]); if (n) { n.focus(); try { n.setSelectionRange(keep[1], keep[2]); } catch (e) { /* 非文本输入 */ } } }
  }
  function review() { const on = document.body.dataset.sug !== 'off'; return `<div class="proto-review" aria-label="原型评审"><span>原型 v3</span><button type="button" data-act="sug" aria-pressed="${on}" title="显示/隐藏新增建议（橙点）">新增建议 ${on ? '显示' : '隐藏'}</button></div>`; }

  function pick(id) { if (!st.sessions.includes(id)) st.sessions.push(id); st.sid = id; if (st.view === 'text') st.view = 'files'; render(); }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return; const act = b.dataset.act;
    if (act === 'pick') pick(b.dataset.id);
    else if (act === 'left') { st.leftTab = b.dataset.v; render(); }
    else if (act === 'view') { if (!cur()) { toast('先在左侧选一台服务器'); return; } st.view = b.dataset.v; render(); }
    else if (act === 'cd') { st.dir = b.dataset.p; st.open.add(b.dataset.p); st.fileQ = ''; st.view = 'files'; render(); }
    else if (act === 'tw') { const p = b.dataset.p; if (st.open.has(p)) st.open.delete(p); else st.open.add(p); render(); }
    else if (act === 'open') { st.sel = b.dataset.p; render(); }
    else if (act === 'close-session') { e.stopPropagation(); st.sessions = st.sessions.filter((x) => x !== b.dataset.id); if (st.sid === b.dataset.id) st.sid = st.sessions[st.sessions.length - 1] || null; render(); }
    else if (act === 'sug') { document.body.dataset.sug = document.body.dataset.sug === 'off' ? 'on' : 'off'; render(); }
    else if (act === 'todo') toast(b.dataset.t || '演示中略');
    else toast('演示中略：' + (b.title || b.getAttribute('aria-label') || act));
  });
  document.addEventListener('dblclick', (e) => { const r = e.target.closest(".file-row[data-act='open']"); if (!r) return; st.file = r.dataset.p; st.view = isLog(st.file) ? 'log' : 'text'; render(); });
  /* 空态里正式系统的「连接」快捷行：按服务器名匹配 */
  document.addEventListener('click', (e) => { const r = e.target.closest('.workspace-panel-files button, .workspace-panel-files [role=button]'); if (!r || cur()) return; const s = SERVERS.find((x) => r.textContent.includes(x.name)); if (s) pick(s.id); }, true);
  document.addEventListener('input', (e) => {
    if (e.target.id === 'srv-filter') { st.filter = e.target.value; render(); }
    else if (e.target.id === 'fb-q') { st.fileQ = e.target.value; render(); }
    else if (e.target.id === 'log-q' && !e.isComposing) { st.q = e.target.value; render(); }
  });
  document.addEventListener('keydown', (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); toast('命令面板（下一轮接入）'); } });
  render();
})();
