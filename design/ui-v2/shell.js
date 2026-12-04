/* Server Log Console · UI v2 原型 · 公共壳层
   标题栏会话页签 / 连接菜单 / 模式栏 / 状态栏 / 任务中心 / 命令面板 / 菜单 / 确认 / 抽屉 / Toast / 检查器
   用法：页面依次引入 tokens.css、base.css、shell.js，然后调用 SLC.mount({...})。
   约定：壳层自用的 data-act 一律带 shell- 前缀，页面自定义动作不要使用该前缀。 */
(function () {
  'use strict';

  const I = {
    logo: `<path d='M4 6h16M4 12h9M4 18h5'/><circle cx='17' cy='16' r='3'/><path d='m19.2 18.2 2.3 2.3'/>`,
    folder: `<path d='M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z'/>`,
    fileText: `<path d='M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z'/><path d='M14 2v4a2 2 0 0 0 2 2h4'/><path d='M10 9H8M16 13H8M16 17H8'/>`,
    terminal: `<polyline points='4 17 10 11 4 5'/><line x1='12' x2='20' y1='19' y2='19'/>`,
    activity: `<path d='M22 12h-4l-3 9L9 3l-3 9H2'/>`,
    server: `<rect width='20' height='8' x='2' y='2' rx='2'/><rect width='20' height='8' x='2' y='14' rx='2'/><path d='M6 6h.01M6 18h.01'/>`,
    layers: `<path d='m12 2 10 5-10 5L2 7z'/><path d='m2 17 10 5 10-5'/><path d='m2 12 10 5 10-5'/>`,
    plus: `<path d='M5 12h14M12 5v14'/>`,
    minus: `<path d='M5 12h14'/>`,
    x: `<path d='M18 6 6 18M6 6l12 12'/>`,
    chevronDown: `<path d='m6 9 6 6 6-6'/>`,
    chevronRight: `<path d='m9 18 6-6-6-6'/>`,
    search: `<circle cx='11' cy='11' r='8'/><path d='m21 21-4.3-4.3'/>`,
    settings: `<circle cx='12' cy='12' r='3'/><path d='M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z'/>`,
    sun: `<circle cx='12' cy='12' r='4'/><path d='M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41'/>`,
    moon: `<path d='M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z'/>`,
    play: `<polygon points='6 3 20 12 6 21 6 3'/>`,
    square: `<rect width='14' height='14' x='5' y='5' rx='2'/>`,
    record: `<circle cx='12' cy='12' r='10'/><circle cx='12' cy='12' r='3'/>`,
    radio: `<path d='M4.9 19.1C1 15.2 1 8.8 4.9 4.9'/><path d='M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5'/><circle cx='12' cy='12' r='2'/><path d='M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5'/><path d='M19.1 4.9C23 8.8 23 15.1 19.1 19'/>`,
    download: `<path d='M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4'/><polyline points='7 10 12 15 17 10'/><line x1='12' x2='12' y1='15' y2='3'/>`,
    upload: `<path d='M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4'/><polyline points='17 8 12 3 7 8'/><line x1='12' x2='12' y1='3' y2='15'/>`,
    copy: `<rect width='14' height='14' x='8' y='8' rx='2'/><path d='M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2'/>`,
    bookmark: `<path d='m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z'/>`,
    sparkles: `<path d='M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z'/><path d='M5 3v4M3 5h4M19 17v4M17 19h4'/>`,
    refresh: `<path d='M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8'/><path d='M21 3v5h-5'/><path d='M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16'/><path d='M8 16H3v5'/>`,
    more: `<circle cx='12' cy='12' r='1'/><circle cx='19' cy='12' r='1'/><circle cx='5' cy='12' r='1'/>`,
    arrowUp: `<path d='m5 12 7-7 7 7M12 19V5'/>`,
    arrowDown: `<path d='M12 5v14M19 12l-7 7-7-7'/>`,
    panelLeft: `<rect width='18' height='18' x='3' y='3' rx='2'/><path d='M9 3v18'/>`,
    panelRight: `<rect width='18' height='18' x='3' y='3' rx='2'/><path d='M15 3v18'/>`,
    split: `<rect width='18' height='18' x='3' y='3' rx='2'/><path d='M12 3v18'/>`,
    filter: `<polygon points='22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3'/>`,
    clock: `<circle cx='12' cy='12' r='10'/><polyline points='12 6 12 12 16 14'/>`,
    history: `<path d='M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8'/><path d='M3 3v5h5'/><path d='M12 7v5l4 2'/>`,
    alert: `<path d='m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3'/><path d='M12 9v4M12 17h.01'/>`,
    info: `<circle cx='12' cy='12' r='10'/><path d='M12 16v-4M12 8h.01'/>`,
    check: `<path d='M20 6 9 17l-5-5'/>`,
    loader: `<path d='M21 12a9 9 0 1 1-6.219-8.56'/>`,
    plug: `<path d='M12 22v-5M9 8V2M15 8V2'/><path d='M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z'/>`,
    link: `<path d='M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71'/><path d='M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71'/>`,
    external: `<path d='M15 3h6v6M10 14 21 3'/><path d='M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6'/>`,
    trash: `<path d='M3 6h18M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2'/>`,
    pencil: `<path d='M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z'/>`,
    wrap: `<path d='M3 6h18M3 12h15a3 3 0 1 1 0 6h-4'/><polyline points='16 16 14 18 16 20'/><path d='M3 18h7'/>`,
    list: `<path d='M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01'/>`,
    shield: `<path d='M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z'/>`,
    diff: `<circle cx='18' cy='18' r='3'/><circle cx='6' cy='6' r='3'/><path d='M13 6h3a2 2 0 0 1 2 2v7M11 18H8a2 2 0 0 1-2-2V9'/>`,
    grid: `<rect width='7' height='7' x='3' y='3' rx='1'/><rect width='7' height='7' x='14' y='3' rx='1'/><rect width='7' height='7' x='14' y='14' rx='1'/><rect width='7' height='7' x='3' y='14' rx='1'/>`,
    key: `<circle cx='7.5' cy='15.5' r='5.5'/><path d='m21 2-9.6 9.6M15.5 7.5l3 3L22 7l-3-3'/>`,
    pin: `<path d='M12 17v5'/><path d='M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z'/>`,
    star: `<polygon points='12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2'/>`,
    send: `<path d='m22 2-7 20-4-9-9-4Z'/><path d='M22 2 11 13'/>`,
    cpu: `<rect width='16' height='16' x='4' y='4' rx='2'/><rect width='6' height='6' x='9' y='9' rx='1'/><path d='M15 2v2M15 20v2M2 15h2M2 9h2M20 15h2M20 9h2M9 2v2M9 20v2'/>`,
    hardDrive: `<path d='M22 12H2'/><path d='M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z'/><path d='M6 16h.01M10 16h.01'/>`,
    heart: `<path d='M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z'/><path d='M3.22 12H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27'/>`,
    eye: `<path d='M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z'/><circle cx='12' cy='12' r='3'/>`,
    move: `<path d='M5 9l-3 3 3 3M9 5l3-3 3 3M15 19l-3 3-3-3M19 9l3 3-3 3M2 12h20M12 2v20'/>`,
    archive: `<rect width='20' height='5' x='2' y='3' rx='1'/><path d='M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8M10 12h4'/>`,
  };

  const MOD = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? '⌘' : 'Ctrl+';
  const esc = (v) => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/'/g, '&#39;');
  const icon = (name, cls) => `<svg class='icon${cls ? ' ' + cls : ''}' viewBox='0 0 24 24' aria-hidden='true'>${I[name] || I.square}</svg>`;
  const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const emit = (name, detail) => document.dispatchEvent(new CustomEvent('slc:' + name, { detail }));
  const store = {
    get(k, d) { try { const v = localStorage.getItem('slc2:' + k); return v == null ? d : v; } catch (err) { return d; } },
    set(k, v) { try { localStorage.setItem('slc2:' + k, v); } catch (err) { /* 隐私模式忽略 */ } },
  };

  /* ── 偏好：主题 / 强调色 / 密度 ── */
  const darkMq = matchMedia('(prefers-color-scheme: dark)');
  /* 密度枚举唯一真源（与 tokens.css 的 [data-density] 对应）；旧值 cozy 归一为 comfortable */
  const DENSITY = [{ value: 'compact', label: '紧凑' }, { value: 'comfortable', label: '舒适' }];
  const normDensity = (v) => (v === 'cozy' ? 'comfortable' : DENSITY.some((x) => x.value === v) ? v : 'compact');
  function applyPrefs() {
    const root = document.documentElement;
    const theme = store.get('theme', 'system');
    root.dataset.theme = theme === 'system' ? (darkMq.matches ? 'dark' : 'light') : theme;
    root.dataset.accent = store.get('accent', 'indigo');
    root.dataset.density = normDensity(store.get('density', 'compact'));
  }
  applyPrefs();
  if (darkMq.addEventListener) darkMq.addEventListener('change', applyPrefs);
  const prefs = {
    get: (k, d) => (k === 'density' ? normDensity(store.get(k, d)) : store.get(k, d)),
    set: (k, v) => { if (k === 'density') v = normDensity(v); store.set(k, v); applyPrefs(); emit('prefs', { k, v }); },
  };

  /* ── 演示数据：会话 / 任务 ── */
  const sessions = [
    { id: 's1', name: 'prod-api-01', group: '生产', user: 'root', host: '10.0.3.21', port: 22, via: '堡垒机 jms-prod', state: 'ok', latency: 38 },
    { id: 's2', name: '测试-127.122', group: '测试', user: 'app', host: '192.168.127.122', port: 22, via: '直连', state: 'warn', latency: 412 },
    { id: 's3', name: 'db-内网-03', group: '生产', user: 'root', host: '10.8.1.3', port: 22, via: '堡垒机 jms-prod', state: 'hold', hold: 87, latency: 0 },
  ];
  const EXTRA_SERVERS = [
    { name: 'staging-web-02', host: '10.0.5.12' },
    { name: 'gw-edge-01', host: '172.16.0.8' },
    { name: '批处理-job-01', host: '10.0.7.30' },
  ];
  const STATE_DOT = { ok: 'ok', warn: 'warn', hold: 'hold', err: 'err', connecting: 'info pulse' };
  const stateText = (s) => ({ ok: `${s.latency}ms`, warn: `延迟 ${s.latency}ms`, hold: `会话保留 ${s.hold}s`, err: '已断开', connecting: '连接中…' }[s.state]);
  let activeId = store.get('session', 's1');
  const active = () => sessions.find((s) => s.id === activeId) || sessions[0];

  const TASK_KIND = {
    search: { icon: 'search', label: '检索' }, upload: { icon: 'upload', label: '传输' }, download: { icon: 'download', label: '传输' },
    record: { icon: 'record', label: '录制' }, live: { icon: 'radio', label: 'LIVE' }, check: { icon: 'heart', label: '体检' }, batch: { icon: 'layers', label: '批量' },
  };
  const tasks = [
    { id: 't1', kind: 'search', title: '检索「timeout」· /app/logs/*.log', session: 'prod-api-01', progress: 52, rate: 0.35, sub: '3.0 / 5.8 GB · 已命中 128 行', doneSub: '5.8 GB · 命中 241 行', running: true, href: 'logs.html' },
    { id: 't2', kind: 'upload', title: '上传 release-2.4.1.tar.gz', session: '测试-127.122', progress: 45, rate: 0.8, sub: '48 / 107 MB · 6.2 MB/s', doneSub: '107 MB · 已校验', running: true, href: 'files.html' },
    { id: 't3', kind: 'record', title: '录制 app.log（2 台）', session: '多节点', progress: null, sub: '已录 12,480 行 · 05:12', running: true, href: 'multi.html' },
    { id: 't4', kind: 'live', title: 'LIVE tail -F gateway.log', session: 'prod-api-01', progress: null, sub: '跟随中 · +23 行/秒', running: true, href: 'logs.html' },
    { id: 't5', kind: 'check', title: '一键体检', session: '测试-127.122', progress: 100, sub: '发现 2 项问题 · 19.1s', running: false, ok: false, href: 'monitor.html' },
  ];

  const MODES = [
    { id: 'files', icon: 'folder', label: '文件', href: 'files.html', key: '1' },
    { id: 'logs', icon: 'fileText', label: '日志', href: 'logs.html', key: '2' },
    { id: 'terminal', icon: 'terminal', label: '终端', href: 'terminal.html', key: '3' },
    { id: 'monitor', icon: 'activity', label: '监控', href: 'monitor.html', key: '4', badge: () => `<span class='badge err'>2</span>` },
  ];
  const BOTTOM = [
    { id: 'home', icon: 'server', label: '服务器', href: 'index.html' },
    { id: 'settings', icon: 'settings', label: '设置', href: 'settings.html', key: ',' },
  ];
  const SESSIONLESS = ['home', 'multi', 'settings'];

  const ui = { mode: '', opts: {} };

  /* ── 标题栏 ── */
  function sessionTabsHtml() {
    const tabs = sessions.map((s) => {
      const busy = tasks.some((t) => t.running && t.session === s.name);
      return `<div class='session-tab' role='tab' tabindex='0' data-sid='${s.id}' aria-selected='${!SESSIONLESS.includes(ui.mode) && s.id === activeId}' title='${esc(`${s.user}@${s.host}:${s.port} · ${stateText(s)}`)}'>`
        + `<span class='dot ${STATE_DOT[s.state]}'></span><span class='name'>${esc(s.name)}</span>`
        + (busy ? `<span class='faint' title='有后台任务运行中'>${icon('loader', 'xs spin')}</span>` : '')
        + `<button class='caret' data-act='shell-conn' aria-label='连接菜单'>${icon('chevronDown', 'xs')}</button>`
        + `<button class='close' data-act='shell-close' aria-label='关闭会话'>${icon('x', 'xs')}</button></div>`;
    }).join('');
    return tabs
      + `<a class='session-tab' href='multi.html' data-sid='multi' aria-selected='${ui.mode === 'multi'}' title='跨服务器：视墙 / 批量录制 / 批量命令 / 对比'><span class='muted'>${icon('layers', 's')}</span><span class='name'>多节点</span></a>`
      + `<a class='icon-btn s' href='index.html' data-tip='新建会话' aria-label='新建会话'>${icon('plus', 's')}</a>`;
  }
  function titlebarHtml() {
    const o = ui.opts;
    const dark = document.documentElement.dataset.theme === 'dark';
    return `<header class='titlebar'>`
      + `<a class='brand' href='index.html' aria-label='Server Log Console'><span style='color:var(--accent)'>${icon('logo')}</span><span>SLC</span></a>`
      + `<button class='icon-btn s' data-act='shell-toggle-ctx' data-tip='上下文面板 (${MOD}B)' aria-label='切换上下文面板'${o.ctx === false ? ' hidden' : ''}>${icon('panelLeft', 's')}</button>`
      + `<nav class='session-tabs' role='tablist' aria-label='会话'>${sessionTabsHtml()}</nav>`
      + `<div class='spacer'></div>`
      + `<button class='input-wrap' data-act='shell-palette' style='width:260px;cursor:pointer' aria-label='命令面板'>${icon('search', 's')}<span class='faint grow' style='text-align:left'>搜索服务器、命令、文件…</span><span class='kbd'>${MOD}K</span></button>`
      + `<button class='icon-btn s' data-act='shell-theme' data-tip='切换深浅色' aria-label='切换深浅色'>${icon(dark ? 'sun' : 'moon', 's')}</button>`
      + `<button class='icon-btn s' data-act='shell-toggle-insp' data-tip='检查器 / AI' aria-label='切换检查器' aria-pressed='false'${o.inspector === false ? ' hidden' : ''}>${icon('panelRight', 's')}</button>`
      + `<a class='icon-btn s' href='settings.html' data-tip='设置 (${MOD},)' aria-label='设置'>${icon('settings', 's')}</a>`
      + `</header>`;
  }
  function updateSessionTabs() { const n = $('.session-tabs'); if (n) n.innerHTML = sessionTabsHtml(); }

  /* ── 模式栏 / 上下文面板 / 检查器 ── */
  function modebarHtml() {
    const item = (m) => `<a class='mode-btn' href='${m.href}' aria-current='${ui.mode === m.id}' aria-label='${m.label}' data-tip='${m.label}${m.key ? ` (${MOD}${m.key})` : ''}' data-tip-pos='right'>${icon(m.icon)}${m.badge ? `<span class='badge-wrap'>${m.badge()}</span>` : ''}</a>`;
    return `<nav class='modebar' aria-label='模式'>${MODES.map(item).join('')}<div class='sep'></div>${BOTTOM.map(item).join('')}</nav>`;
  }
  function ctxHtml() {
    const o = ui.opts;
    const saved = store.get('ctx:' + ui.mode, window.innerWidth <= 720 ? '1' : '0');
    const collapsed = o.ctx === false || saved === '1';
    const head = o.ctxTitle ? `<div class='ctx-head'>${o.ctxIcon ? `<span class='muted'>${icon(o.ctxIcon, 's')}</span>` : ''}<span class='grow'>${esc(o.ctxTitle)}</span>${o.ctxActions || ''}</div>` : '';
    return `<aside class='ctx' data-collapsed='${collapsed}' aria-label='${esc(o.ctxTitle || '上下文面板')}'>${head}<div class='ctx-body' id='ctx-body'>${o.ctx || ''}</div></aside>`;
  }
  function inspHtml() {
    const o = ui.opts;
    const open = o.inspector !== false && store.get('insp:' + ui.mode, o.inspectorOpen ? '1' : '0') === '1';
    return `<aside class='inspector' data-open='${open}' aria-label='检查器'>`
      + `<div class='insp-head'><span class='muted' id='insp-icon'>${icon(o.inspectorIcon, 's')}</span><b class='grow' id='insp-title'>${esc(o.inspectorTitle)}</b><span class='btn-group' id='insp-actions'>${o.inspectorActions || ''}</span><button class='icon-btn s' data-act='shell-close-insp' aria-label='关闭检查器'>${icon('x', 's')}</button></div>`
      + `<div class='insp-body' id='insp-body'>${o.inspector || ''}</div>`
      + `<div class='insp-foot' id='insp-foot'${o.inspectorFoot ? '' : ' hidden'}>${o.inspectorFoot || ''}</div></aside>`;
  }
  function syncInspBtn() { const b = $(`[data-act='shell-toggle-insp']`); const p = $('.inspector'); if (b && p) b.setAttribute('aria-pressed', String(p.dataset.open === 'true')); }
  const inspector = {
    open(cfg) {
      cfg = cfg || {};
      const p = $('.inspector');
      if (!p) return null;
      if (cfg.title != null) $('#insp-title').textContent = cfg.title;
      if (cfg.icon) $('#insp-icon').innerHTML = icon(cfg.icon, 's');
      if (cfg.actions != null) $('#insp-actions').innerHTML = cfg.actions;
      if (cfg.html != null) $('#insp-body').innerHTML = cfg.html;
      if (cfg.foot != null) { const f = $('#insp-foot'); f.innerHTML = cfg.foot; f.hidden = !cfg.foot; }
      p.dataset.open = 'true';
      store.set('insp:' + ui.mode, '1');
      syncInspBtn();
      emit('inspector', { open: true, key: cfg.key });
      return $('#insp-body');
    },
    close() { const p = $('.inspector'); if (!p) return; p.dataset.open = 'false'; store.set('insp:' + ui.mode, '0'); syncInspBtn(); emit('inspector', { open: false }); },
    toggle() { const p = $('.inspector'); if (!p) return; if (p.dataset.open === 'true') inspector.close(); else inspector.open(); },
    get body() { return $('#insp-body'); },
  };
  function toggleCtx() {
    const c = $('.ctx');
    if (!c || ui.opts.ctx === false) { toast('当前页面没有上下文面板', 'info'); return; }
    const collapsed = c.dataset.collapsed !== 'true';
    c.dataset.collapsed = String(collapsed);
    store.set('ctx:' + ui.mode, collapsed ? '1' : '0');
  }
  function toggleTheme() {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    prefs.set('theme', next);
    const b = $(`[data-act='shell-theme']`);
    if (b) b.innerHTML = icon(next === 'dark' ? 'sun' : 'moon', 's');
  }

  /* ── 状态栏 ── */
  function renderStatus() {
    const bar = $('#statusbar');
    if (!bar) return;
    const s = active();
    const run = tasks.filter((t) => t.running);
    const groups = {};
    run.forEach((t) => { const k = TASK_KIND[t.kind].label; (groups[k] = groups[k] || []).push(t); });
    const parts = Object.keys(groups).map((label) => {
      const list = groups[label];
      const prog = list.find((t) => t.progress != null);
      return `<span class='row' style='gap:4px'>${icon(TASK_KIND[list[0].kind].icon, 'xs')}${label} ${list.length}${prog ? ' · ' + Math.round(prog.progress) + '%' : ''}</span>`;
    }).join(`<span class='faint'>·</span>`);
    const unseen = tasks.filter((t) => !t.running && !t.seen).length;
    const tone = { warn: 'warn', hold: 'warn', err: 'err' }[s.state] || '';
    const left = ui.opts.status || (SESSIONLESS.includes(ui.mode) && ui.mode !== 'home' ? '' :
      `<span class='sb-item sb-wide mono' style='font-size:var(--fs-xs)'><span class='dot ${STATE_DOT[s.state]}'></span>${esc(s.user)}@${esc(s.host)}:${s.port}<span class='faint'>via ${esc(s.via)}</span></span><span class='sb-item sb-wide num ${tone}'>${esc(stateText(s))}</span>`);
    bar.innerHTML = `<span class='sb-item' title='本地网关 127.0.0.1:17890 · 运行中'><span class='dot ok'></span>网关</span>${left}<span class='grow'></span>`
      + `<button class='sb-item' data-act='shell-dock' title='任务中心 (${MOD}J)' aria-label='任务中心'>${run.length ? icon('loader', 'xs spin') + parts : icon('check', 'xs') + '无后台任务'}${unseen ? `<span class='badge muted'>${unseen}</span>` : ''}</button>`
      + `<span class='vsep'></span><button class='sb-item' data-act='shell-palette' aria-label='命令面板'><span class='kbd'>${MOD}K</span></button>`;
  }

  /* ── 任务中心 ── */
  function taskRow(t) {
    const k = TASK_KIND[t.kind];
    const tone = t.running ? 'muted' : t.ok === false ? 'warn' : 'ok';
    const glyph = t.running ? k.icon : t.ok === false ? 'alert' : 'check';
    const acts = t.running
      ? `<button class='icon-btn s' data-task='stop' data-tip='停止' aria-label='停止'>${icon('square', 'xs')}</button>`
      : `<button class='btn ghost s' data-task='open'>查看</button><button class='icon-btn s' data-task='remove' aria-label='移除'>${icon('x', 'xs')}</button>`;
    return `<div class='task' data-tid='${t.id}'><span class='${tone}'>${icon(glyph, 's')}</span><span class='t-title'>${esc(t.title)}</span><span class='btn-group'>${acts}</span>`
      + (t.running && t.progress != null ? `<div class='progress'><i style='width:${t.progress}%'></i></div>` : '')
      + `<div class='t-sub'><span>${esc(t.session)}</span><span class='faint'>·</span><span class='num'>${esc(t.sub)}</span></div></div>`;
  }
  function renderDock() {
    const d = $('.dock');
    if (!d) return;
    const run = tasks.filter((t) => t.running);
    const done = tasks.filter((t) => !t.running);
    d.innerHTML = `<div class='dock-head'>${icon('list', 's')}<span class='grow'>任务中心</span><span class='muted' style='font-weight:var(--fw-r);font-size:var(--fs-s)'>运行中 ${run.length}</span>`
      + (run.length > 1 ? `<button class='btn ghost s danger' data-task='stop-all'>全部停止</button>` : '')
      + `<button class='icon-btn s' data-task='close' aria-label='关闭'>${icon('x', 's')}</button></div><div class='dock-body'>`
      + (run.length ? `<div class='menu-label'>运行中</div>${run.map(taskRow).join('')}` : '')
      + (done.length ? `<div class='menu-label'>已结束</div>${done.map(taskRow).join('')}` : '')
      + (tasks.length ? '' : `<div class='empty' style='padding:24px'><p>没有后台任务。检索、传输、录制、LIVE、体检都会登记在这里。</p></div>`)
      + `</div>`;
  }
  function stopTask(t) {
    t.running = false; t.ok = false; t.seen = true;
    t.sub = t.kind === 'search' ? '已停止 · 已获得的结果保留' : '已停止';
    if (typeof t.onStop === 'function') t.onStop(t);
    emit('task-stop', t);
  }
  function toggleDock(force) {
    let d = $('.dock');
    const want = force == null ? !d : force;
    if (!want) { if (d) d.remove(); return; }
    if (!d) {
      d = h(`<div class='dock' role='dialog' aria-label='任务中心'></div>`);
      d.addEventListener('click', (e) => {
        const b = e.target.closest('[data-task]');
        if (!b) return;
        const row = b.closest('[data-tid]');
        const t = row && tasks.find((x) => x.id === row.dataset.tid);
        const a = b.dataset.task;
        if (a === 'close') { d.remove(); return; }
        if (a === 'stop-all') { tasks.filter((x) => x.running).forEach(stopTask); toast('已停止全部后台任务', 'info'); }
        if (a === 'stop' && t) { stopTask(t); toast(`已停止：${t.title}`, 'info'); }
        if (a === 'remove' && t) tasks.splice(tasks.indexOf(t), 1);
        if (a === 'open' && t && t.href) { location.href = t.href; return; }
        renderDock(); renderStatus(); updateSessionTabs();
      });
      document.body.append(d);
      pushLayer(d);
    }
    tasks.forEach((t) => { if (!t.running) t.seen = true; });
    renderDock(); renderStatus();
  }
  let taskSeq = 0;
  function addTask(t) { t.id = t.id || 't' + Date.now() + '-' + (++taskSeq); tasks.unshift(t); renderStatus(); renderDock(); updateSessionTabs(); return t; }
  /* 任务引用：既可传 addTask 返回的任务对象，也可传它的 id 字符串 */
  function taskOf(ref) {
    if (ref == null) return null;
    if (typeof ref === 'object') return tasks.includes(ref) ? ref : tasks.find((x) => x.id === ref.id) || null;
    return tasks.find((x) => x.id === String(ref)) || null;
  }
  function updateTask(ref, patch) {
    const t = taskOf(ref);
    if (t) {
      const wasRunning = t.running;
      Object.assign(t, patch);
      /* 由运行转为结束：任务中心开着就算已读，否则在状态栏计入未读角标；同时通知页面 */
      if (wasRunning && !t.running) { t.seen = !!$('.dock'); emit('task-end', t); }
      /* 只有运行状态变化才重建会话页签（页签上的忙碌图标），避免频繁进度更新抢走页签焦点 */
      if (wasRunning !== t.running) updateSessionTabs();
    }
    renderStatus(); renderDock();
    return t;
  }

  /* ── Toast ── */
  function toast(msg, kind, opt) {
    kind = kind || 'info'; opt = opt || {};
    let box = $('.toasts');
    if (!box) { box = h(`<div class='toasts' aria-live='polite'></div>`); document.body.append(box); }
    const glyph = { ok: 'check', warn: 'alert', err: 'alert', info: 'info' }[kind] || 'info';
    const t = h(`<div class='toast' role='status'><span class='${kind}'>${icon(glyph, 's')}</span><span class='grow'>${esc(msg)}</span>${opt.action ? `<button class='btn ghost s' data-a>${esc(opt.action.label)}</button>` : ''}<button class='icon-btn s' data-x aria-label='关闭'>${icon('x', 'xs')}</button></div>`);
    t.addEventListener('click', (e) => {
      if (e.target.closest('[data-a]') && opt.action) { t.remove(); opt.action.run(); }
      if (e.target.closest('[data-x]')) t.remove();
    });
    box.append(t);
    setTimeout(() => t.remove(), opt.duration || (kind === 'err' ? 6000 : 3600));
    return t;
  }
  /* 复制：等剪贴板真正写入成功才提示；失败时弹出可选中文本的对话框供手动复制。返回 Promise<boolean> */
  function copy(text, label) {
    text = String(text == null ? '' : text);
    const okMsg = !label ? '已复制到剪贴板' : /复制/.test(label) ? label : '已复制' + label;
    const viaExec = () => {
      const prev = document.activeElement;
      try {
        const ta = document.createElement('textarea');
        ta.value = text; ta.setAttribute('readonly', ''); ta.className = 'sr-only';
        document.body.append(ta); ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        if (prev && prev.focus) prev.focus();
        return ok;
      } catch (err) { return false; }
    };
    const p = navigator.clipboard && navigator.clipboard.writeText
      ? navigator.clipboard.writeText(text).then(() => true, () => viaExec())
      : Promise.resolve(viaExec());
    return p.then((ok) => { if (ok) toast(okMsg, 'ok'); else copyFallback(text); return ok; });
  }
  function copyFallback(text) {
    const s = h(`<div class='scrim' data-overlay='copy'><div class='modal' role='dialog' aria-modal='true'><div class='modal-head'><span class='warn'>${icon('alert')}</span><span data-title>无法写入剪贴板</span></div><div class='modal-body'><p>浏览器拒绝了剪贴板权限。下面的文本已全部选中，请按 <span class='kbd'>${MOD}C</span> 手动复制。</p><textarea class='textarea mono' readonly rows='6' style='margin-top:var(--sp-2)' aria-label='待复制的文本'></textarea></div><div class='modal-foot'><button class='btn primary' data-r>关闭</button></div></div></div>`);
    const ta = $('textarea', s); ta.value = text;
    const close = () => s.remove();
    s.addEventListener('click', (e) => { if (e.target.closest('[data-r]') || e.target === s) close(); });
    s.addEventListener('dismiss', close);
    openModal(s);
    ta.focus(); ta.select();
  }

  /* ── 浮层栈：菜单 / 弹窗 / 抽屉 / 任务中心 / 命令面板 都登记在这里，只有最上层响应 Esc ──
     SLC.topLayer() 返回最上层浮层元素（没有则 null），页面据此判断按键是否该自己处理；
     SLC.pushLayer(el, { close, modal, restore }) 供页面登记自建浮层，返回 { pop }。
     浮层元素被 remove() 时自动出栈，并把焦点还给打开前的元素。 */
  const layers = [];
  const FOCUSABLE = `a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])`;
  function pruneLayers() { for (let i = layers.length - 1; i >= 0; i -= 1) if (!layers[i].el.isConnected) layers.splice(i, 1); }
  function pushLayer(el, opt) {
    opt = opt || {};
    const entry = { el, modal: !!opt.modal, close: opt.close || (() => el.remove()), restore: opt.restore || document.activeElement };
    layers.push(entry);
    el.remove = function () {
      const i = layers.indexOf(entry);
      if (i >= 0) layers.splice(i, 1);
      delete el.remove;
      el.remove();
      const r = entry.restore;
      const ae = document.activeElement;
      if (r && r.isConnected && typeof r.focus === 'function' && (!ae || ae === document.body || !ae.isConnected)) r.focus();
    };
    return { pop: () => el.remove() };
  }
  function topEntry() { pruneLayers(); return layers[layers.length - 1] || null; }
  function topLayer() { const t = topEntry(); return t ? t.el : null; }
  const focusables = (root) => $$(FOCUSABLE, root).filter((x) => x.getClientRects().length && !x.closest('[hidden]'));
  function trapTab(root, e) {
    const f = focusables(root);
    if (!f.length) { e.preventDefault(); return; }
    const first = f[0];
    const last = f[f.length - 1];
    const cur = document.activeElement;
    if (!root.contains(cur)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
    else if (e.shiftKey && cur === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && cur === last) { e.preventDefault(); first.focus(); }
  }
  /* 模态框统一入口：标题（带 data-title 的元素）绑定 aria-labelledby，入栈并限制焦点 */
  let modalSeq = 0;
  function openModal(s) {
    const box = $('.modal, .palette', s) || s;
    const ttl = $('[data-title]', s);
    if (ttl) { ttl.id = ttl.id || 'slc-modal-title-' + (++modalSeq); box.setAttribute('aria-labelledby', ttl.id); }
    document.body.append(s);
    pushLayer(s, { modal: true, close: () => s.dispatchEvent(new CustomEvent('dismiss')) });
    return s;
  }

  /* ── 菜单（禁用项点了必须说原因）── */
  function closeMenus() { $$('.menu').forEach((m) => m.remove()); }
  function menu(anchor, items, opt) {
    opt = opt || {};
    closeMenus();
    const m = h(`<div class='menu' role='menu'></div>`);
    m.innerHTML = items.map((it, i) => {
      if (it === '-') return `<div class='menu-sep'></div>`;
      if (it.header) return `<div class='menu-label'>${esc(it.label)}</div>`;
      return `<button class='menu-item${it.danger ? ' danger' : ''}' role='menuitem' data-i='${i}'${it.disabled ? ` aria-disabled='true' title='${esc(it.reason || '')}'` : ''}>${it.icon ? icon(it.icon, 's') : ''}<span class='grow'>${esc(it.label)}</span>${it.kbd ? `<span class='kbd'>${esc(it.kbd)}</span>` : ''}</button>`;
    }).join('');
    document.body.append(m);
    pushLayer(m);
    const r = anchor.getBoundingClientRect();
    let left = opt.align === 'end' ? r.right - m.offsetWidth : r.left;
    let top = r.bottom + 4;
    if (top + m.offsetHeight > innerHeight - 8) top = Math.max(8, r.top - m.offsetHeight - 4);
    left = Math.min(Math.max(8, left), innerWidth - m.offsetWidth - 8);
    m.style.left = left + 'px'; m.style.top = top + 'px';
    m.addEventListener('click', (e) => {
      const b = e.target.closest('.menu-item');
      if (!b) return;
      const it = items[+b.dataset.i];
      if (it.disabled) { toast(it.reason || '当前不可用', 'warn'); return; }
      closeMenus();
      if (it.run) it.run();
    });
    const outside = (e) => { if (!m.contains(e.target)) { m.remove(); document.removeEventListener('pointerdown', outside, true); } };
    setTimeout(() => document.addEventListener('pointerdown', outside, true));
    return m;
  }

  /* ── 确认框（危险操作统一：显示目标原文）── */
  function confirm(cfg) {
    if (cfg && Array.isArray(cfg.actions)) return choose(cfg);
    const c = Object.assign({ title: '确认操作', body: '', target: '', danger: false, okText: '确定', cancelText: '取消' }, cfg);
    return new Promise((resolve) => {
      const s = h(`<div class='scrim' data-overlay='confirm'><div class='modal' role='alertdialog' aria-modal='true'><div class='modal-head'>${c.danger ? `<span class='err'>${icon('alert')}</span>` : ''}<span data-title>${esc(c.title)}</span></div><div class='modal-body'>${c.body}${c.target ? `<div class='target'>${esc(c.target)}</div>` : ''}</div><div class='modal-foot'><button class='btn ghost' data-r='0'>${esc(c.cancelText)}</button><button class='btn ${c.danger ? 'danger solid' : 'primary'}' data-r='1'>${esc(c.okText)}</button></div></div></div>`);
      let settled = false;
      const done = (v) => { if (settled) return; settled = true; s.remove(); resolve(v); };
      s.addEventListener('click', (e) => { const b = e.target.closest('[data-r]'); if (b) done(b.dataset.r === '1'); else if (e.target === s) done(false); });
      s.addEventListener('dismiss', () => done(false));
      openModal(s);
      /* 危险操作默认聚焦「取消」，避免回车误确认 */
      $(c.danger ? `[data-r='0']` : `[data-r='1']`, s).focus();
    });
  }

  /* ── 多按钮选择（同名冲突等）：resolve({ value, remember })，取消为 null ── */
  function choose(cfg) {
    const c = Object.assign({ title: '请选择', body: '', target: '', danger: false, actions: [], cancelText: '取消', remember: '' }, cfg);
    return new Promise((resolve) => {
      const kindCls = (k) => (k === 'primary' ? 'primary' : k === 'danger' ? 'danger solid' : 'ghost');
      const btns = c.actions.map((a, i) => `<button class='btn ${kindCls(a.kind)}' data-v='${i}'>${esc(a.label)}</button>`).join('');
      const s = h(`<div class='scrim' data-overlay='confirm'><div class='modal' role='alertdialog' aria-modal='true'><div class='modal-head'>${c.danger ? `<span class='err'>${icon('alert')}</span>` : ''}<span data-title>${esc(c.title)}</span></div><div class='modal-body'>${c.body}${c.target ? `<div class='target'>${esc(c.target)}</div>` : ''}${c.remember ? `<label class='check' style='margin-top:var(--sp-3)'><input type='checkbox' data-remember>${esc(c.remember)}</label>` : ''}</div><div class='modal-foot'><button class='btn ghost' data-v='-1'>${esc(c.cancelText)}</button>${btns}</div></div></div>`);
      let settled = false;
      const done = (i) => { if (settled) return; settled = true; const r = $('[data-remember]', s); s.remove(); resolve(i < 0 || !c.actions[i] ? null : { value: c.actions[i].value, remember: !!(r && r.checked) }); };
      s.addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (b) done(+b.dataset.v); else if (e.target === s) done(-1); });
      s.addEventListener('dismiss', () => done(-1));
      openModal(s);
      /* 危险选择默认聚焦「取消」；普通选择聚焦主按钮 */
      const p = c.danger ? $(`[data-v='-1']`, s) : $('.modal-foot .btn.primary', s) || $(`[data-v='0']`, s);
      if (p) p.focus();
    });
  }

  /* ── 高风险命令规则（终端 / 批量命令 / 设置页共用同一份）── */
  const RISK_RULES = [
    { re: /\brm\s+(-[a-zA-Z]*[rf][a-zA-Z]*\s+)+/, reason: '递归或强制移除文件' },
    { re: /\bchmod\s+(-R\s+)?[0-7]*777\b/, reason: '放开全部权限' },
    { re: /\bchmod\s+-R\b/, reason: '递归修改权限' },
    { re: /\bchown\s+-R\b/, reason: '递归修改属主' },
    { re: /\b(mkfs(\.\w+)?|fdisk|parted|wipefs)\b/, reason: '格式化或修改分区' },
    { re: /\bdd\s+.*\bof=\/dev\//, reason: '直接写块设备' },
    { re: />\s*\/dev\/(sd|nvme|vd|xvd)/, reason: '覆盖块设备' },
    { re: /\b(shutdown|reboot|halt|poweroff|init\s+[06])\b/, reason: '关机或重启' },
    { re: /\bsystemctl\s+(stop|restart|disable|mask)\b/, reason: '停止或重启服务' },
    { re: /\bkill(all)?\s+-9\b|\bpkill\b/, reason: '强制结束进程' },
    { re: /\biptables\s+-F\b|\bufw\s+disable\b/, reason: '清空防火墙规则' },
    { re: /\btruncate\b|(^|[^>])>\s*[\w./-]+\.log\b/, reason: '清空文件内容' },
    { re: /\b(DROP|TRUNCATE)\s+(TABLE|DATABASE)\b/i, reason: '移除数据表或数据库' },
  ];
  function riskOf(cmd) {
    const text = String(cmd || '');
    const hit = RISK_RULES.find((r) => r.re.test(text));
    return hit ? { level: 'high', reason: hit.reason } : null;
  }

  /* ── 抽屉（内联编辑，不跳页）── */
  function drawer(cfg) {
    $$(`[data-overlay='drawer']`).forEach((d) => d.remove());
    const d = h(`<aside class='drawer' role='dialog' aria-label='${esc(cfg.title)}' data-overlay='drawer'><div class='insp-head'>${cfg.icon ? `<span class='muted'>${icon(cfg.icon, 's')}</span>` : ''}<b class='grow'>${esc(cfg.title)}</b><button class='icon-btn s' data-close aria-label='关闭'>${icon('x', 's')}</button></div><div class='insp-body'>${cfg.html || ''}</div>${cfg.foot ? `<div class='insp-foot row'>${cfg.foot}</div>` : ''}</aside>`);
    const api = { el: d, close: () => d.remove() };
    d.addEventListener('click', (e) => {
      if (e.target.closest('[data-close]')) { api.close(); return; }
      const a = e.target.closest('[data-act]');
      if (a && cfg.onAction) cfg.onAction(a.dataset.act, api, a);
    });
    document.body.append(d);
    pushLayer(d, { close: api.close });
    return api;
  }

  /* ── 会话动作 ── */
  function switchSession(id) {
    activeId = id; store.set('session', id);
    if (SESSIONLESS.includes(ui.mode)) { location.href = store.get('lastMode', 'logs.html'); return; }
    updateSessionTabs(); renderStatus(); emit('session', active());
  }
  function testConn(s) {
    toast(`正在测试 ${s.name}…`, 'info', { duration: 900 });
    setTimeout(() => {
      if (s.state === 'ok') toast(`连接正常 · ${s.latency}ms`, 'ok');
      else if (s.state === 'warn') toast(`可连通，但延迟 ${s.latency}ms 偏高`, 'warn');
      else toast(`连接失败：${s.user}@${s.host}:${s.port} 认证被拒绝（Permission denied）`, 'err', { action: { label: '编辑凭证', run: () => credDrawer(s) } });
    }, 800);
  }
  function reconnect(s) {
    s.state = 'connecting'; updateSessionTabs(); renderStatus();
    setTimeout(() => { s.state = 'ok'; s.latency = 41; updateSessionTabs(); renderStatus(); toast(`${s.name} 已重新连接`, 'ok'); emit('session', active()); }, 1200);
  }
  async function closeSession(id) {
    const s = sessions.find((x) => x.id === id);
    if (!s) return;
    const running = tasks.filter((t) => t.running && t.session === s.name);
    if (running.length) {
      const ok = await confirm({ title: `关闭会话 ${s.name}？`, danger: true, okText: '停止任务并关闭', body: `<p>该会话有 ${running.length} 个任务正在运行，关闭会话会同时停止它们：</p><ul style='margin-top:8px;display:grid;gap:4px'>${running.map((t) => `<li class='mono' style='font-size:var(--fs-s)'>· ${esc(t.title)}</li>`).join('')}</ul>` });
      if (!ok) return;
      running.forEach(stopTask);
    }
    sessions.splice(sessions.indexOf(s), 1);
    if (!sessions.length) { location.href = 'index.html'; return; }
    if (activeId === id) { activeId = sessions[0].id; store.set('session', activeId); emit('session', active()); }
    updateSessionTabs(); renderStatus(); renderDock();
    toast(`已关闭会话 ${s.name}`, 'info');
  }
  function credDrawer(s) {
    drawer({
      title: `连接与凭证 · ${s.name}`, icon: 'key',
      html: `<div class='field'><label>名称</label><input class='input' value='${esc(s.name)}'></div>`
        + `<div class='row'><div class='field grow'><label>主机</label><input class='input mono' value='${esc(s.host)}'></div><div class='field' style='width:88px'><label>端口</label><input class='input mono' value='${s.port}'></div></div>`
        + `<div class='field'><label>用户名</label><input class='input mono' value='${esc(s.user)}'></div>`
        + `<div class='field'><label>认证方式</label><div class='seg block' data-seg><button aria-pressed='true'>密码</button><button aria-pressed='false'>私钥</button></div></div>`
        + `<div class='field'><label>密码</label><input class='input' type='password' value='password'><span class='hint'>${icon('shield', 'xs')} 加密保存在本机凭证库，不会上传。</span></div>`
        + `<div class='field'><label>连接路径</label><div class='seg block' data-seg><button aria-pressed='${s.via === '直连'}'>直连</button><button aria-pressed='${s.via !== '直连'}'>JumpServer 堡垒机</button></div><span class='hint'>当前：${esc(s.via)}</span></div>`,
      foot: `<button class='btn ghost' data-act='test'>${icon('activity', 's')}测试连接</button><span class='grow'></span><button class='btn ghost' data-close>取消</button><button class='btn primary' data-act='save'>保存并重连</button>`,
      onAction: (act, api) => { if (act === 'test') testConn(s); if (act === 'save') { api.close(); reconnect(s); } },
    });
  }
  function tunnelDrawer(s) {
    drawer({
      title: `SSH 隧道 · ${s.name}`, icon: 'plug',
      html: `<div class='card'>`
        + `<div class='list-item' style='cursor:default'><span class='dot ok'></span><span class='mono grow'>127.0.0.1:13306 → 10.8.1.3:3306</span><span class='chip ok'>运行中</span><button class='icon-btn s' data-act='stop' data-tip='停止' aria-label='停止'>${icon('square', 'xs')}</button></div>`
        + `<div class='list-item' style='cursor:default'><span class='dot'></span><span class='mono grow'>127.0.0.1:16379 → 10.8.1.5:6379</span><span class='chip'>已停止</span><button class='icon-btn s' data-act='start' data-tip='启动' aria-label='启动'>${icon('play', 'xs')}</button></div></div>`
        + `<div class='ctx-section'><h3>新建隧道</h3><div class='field'><div class='seg block' data-seg><button aria-pressed='true'>本地转发 -L</button><button aria-pressed='false'>远程 -R</button><button aria-pressed='false'>动态 -D</button></div></div></div>`
        + `<div class='row'><div class='field' style='width:110px'><label>本地端口</label><input class='input mono' placeholder='15432'></div><div class='field grow'><label>目标 主机:端口</label><input class='input mono' placeholder='10.8.1.7:5432'></div></div>`,
      foot: `<span class='hint grow'>隧道随会话保留，关闭会话时一并停止。</span><button class='btn primary' data-act='add'>${icon('plus', 's')}添加</button>`,
      onAction: (act) => { toast({ stop: '隧道已停止', start: '隧道已启动 127.0.0.1:16379', add: '隧道已添加并启动' }[act] || '完成', 'ok'); },
    });
  }
  function connMenu(anchor, s) {
    const broken = s.state === 'hold' || s.state === 'err';
    menu(anchor, [
      { header: true, label: `${s.user}@${s.host}:${s.port} · via ${s.via}` },
      { icon: 'activity', label: '测试连接', run: () => testConn(s) },
      broken ? { icon: 'refresh', label: '立即重连', run: () => reconnect(s) } : { icon: 'refresh', label: '重新连接', run: () => reconnect(s) },
      { icon: 'key', label: '连接与凭证…', run: () => credDrawer(s) },
      { icon: 'plug', label: 'SSH 隧道…', run: () => tunnelDrawer(s) },
      { icon: 'copy', label: '复制 ssh 命令', run: () => copy(`ssh ${s.user}@${s.host} -p ${s.port}`) },
      '-',
      { icon: 'x', label: '断开并关闭会话', danger: true, run: () => closeSession(s.id) },
    ]);
  }

  /* ── 命令面板 ⌘K ── */
  function fuzzy(q, text) { if (!q) return true; if (text.includes(q)) return true; let i = 0; for (const ch of text) { if (ch === q[i]) i += 1; if (i >= q.length) return true; } return false; }
  function paletteItems() {
    const go = (href) => () => { location.href = href; };
    const servers = sessions.map((s) => ({ group: '服务器', icon: 'server', title: s.name, sub: `${s.user}@${s.host} · ${stateText(s)}`, run: () => switchSession(s.id) }))
      .concat(EXTRA_SERVERS.map((x) => ({ group: '服务器', icon: 'server', title: x.name, sub: `${x.host} · 未打开`, run: () => toast(`正在打开会话 ${x.name}…`, 'info') })));
    const cmds = MODES.map((m) => ({ group: '命令', icon: m.icon, title: `切换到${m.label}`, kbd: MOD + m.key, run: go(m.href) })).concat([
      { group: '命令', icon: 'plus', title: '新建会话', sub: '服务器启动台', run: go('index.html') },
      { group: '命令', icon: 'layers', title: '打开多节点工作区', sub: '视墙 / 批量录制 / 批量命令 / 对比', run: go('multi.html') },
      { group: '命令', icon: 'list', title: '任务中心', kbd: MOD + 'J', run: () => toggleDock(true) },
      { group: '命令', icon: 'panelLeft', title: '收起 / 展开上下文面板', kbd: MOD + 'B', run: toggleCtx },
      { group: '命令', icon: 'sparkles', title: '打开 AI 检查器', run: () => (ui.opts.inspector === false ? toast('当前页面不提供检查器', 'info') : inspector.open()) },
      { group: '命令', icon: 'moon', title: '切换深浅色', run: toggleTheme },
      { group: '命令', icon: 'settings', title: '设置中心', kbd: MOD + ',', run: go('settings.html') },
    ]);
    const files = [
      { group: '最近文件', icon: 'fileText', title: '/app/logs/app.log', sub: 'prod-api-01 · 1.2 GB', run: go('logs.html') },
      { group: '最近文件', icon: 'fileText', title: '/app/logs/gateway.log', sub: 'prod-api-01 · LIVE', run: go('logs.html') },
      { group: '最近文件', icon: 'folder', title: '/etc/nginx/nginx.conf', sub: '测试-127.122', run: go('files.html') },
    ];
    const searches = [
      { group: '最近检索', icon: 'history', title: '「timeout」· /app/logs/*.log', sub: '最近 1 小时 · 128 条', run: go('logs.html') },
      { group: '最近检索', icon: 'star', title: 'ERROR 排除 HealthCheck', sub: '★ 常用 · 今天', run: go('logs.html') },
    ];
    return (ui.opts.palette || []).map((p) => Object.assign({ group: '当前页面' }, p)).concat(servers, cmds, files, searches);
  }
  function openPalette() {
    $$(`[data-overlay='palette']`).forEach((x) => x.remove());
    closeMenus();
    const s = h(`<div class='scrim top' data-overlay='palette'><div class='palette' role='dialog' aria-modal='true' aria-label='命令面板'><div class='palette-input'>${icon('search')}<input placeholder='搜索服务器、命令、最近文件、最近检索…' aria-label='搜索'><span class='kbd'>Esc</span></div><div class='palette-list' role='listbox'></div><div class='palette-foot'><span><span class='kbd'>↑</span> <span class='kbd'>↓</span> 选择</span><span><span class='kbd'>↵</span> 执行</span><span>输入 <span class='kbd'>&gt;</span> 只看命令</span></div></div></div>`);
    openModal(s);
    const input = $('input', s);
    const list = $('.palette-list', s);
    const all = paletteItems();
    let idx = 0;
    let shown = [];
    const close = () => s.remove();
    const run = (it) => { close(); if (it && it.run) it.run(); };
    function render() {
      let q = input.value.trim().toLowerCase();
      let pool = all;
      if (q.startsWith('>')) { pool = all.filter((i) => i.group === '命令'); q = q.slice(1).trim(); }
      shown = pool.filter((i) => fuzzy(q, `${i.title} ${i.sub || ''} ${i.group}`.toLowerCase()));
      idx = Math.min(idx, Math.max(0, shown.length - 1));
      let g = '';
      list.innerHTML = shown.map((it, n) => {
        const head = it.group !== g ? `<div class='palette-group'>${esc(it.group)}</div>` : '';
        g = it.group;
        return head + `<div class='palette-item' role='option' data-n='${n}' data-active='${n === idx}'>${icon(it.icon || 'chevronRight', 's')}<span>${esc(it.title)}</span>${it.sub ? `<span class='sub'>${esc(it.sub)}</span>` : ''}${it.kbd ? `<span class='kbd'${it.sub ? '' : ` style='margin-left:auto'`}>${esc(it.kbd)}</span>` : ''}</div>`;
      }).join('') || `<div class='empty' style='padding:24px'><p>没有匹配项</p></div>`;
      const a = $(`[data-active='true']`, list);
      if (a) a.scrollIntoView({ block: 'nearest' });
    }
    /* 中文输入法：组合态（拼音未上屏）不筛选、不响应回车/方向键，compositionend 后再筛选；列表是独立节点，输入框不会被重建 */
    input.addEventListener('input', (e) => { if (e.isComposing) return; idx = 0; render(); });
    input.addEventListener('compositionend', () => { idx = 0; render(); });
    input.addEventListener('keydown', (e) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'ArrowDown') { e.preventDefault(); idx = (idx + 1) % Math.max(1, shown.length); render(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); idx = (idx - 1 + shown.length) % Math.max(1, shown.length); render(); }
      else if (e.key === 'Enter') { e.preventDefault(); run(shown[idx]); }
    });
    list.addEventListener('mousemove', (e) => {
      const it = e.target.closest('.palette-item');
      if (!it || +it.dataset.n === idx) return;
      idx = +it.dataset.n;
      $$('.palette-item', list).forEach((x) => { x.dataset.active = String(+x.dataset.n === idx); });
    });
    list.addEventListener('click', (e) => { const it = e.target.closest('.palette-item'); if (it) run(shown[+it.dataset.n]); });
    s.addEventListener('click', (e) => { if (e.target === s) close(); });
    s.addEventListener('dismiss', close);
    render();
    input.focus();
  }

  /* ── 全局交互 ── */
  /* Esc 只关闭最上层浮层；未登记的旧式浮层按原顺序兜底 */
  function closeTop() {
    const top = topEntry();
    if (top) { top.close(); return true; }
    const m = $('.menu'); if (m) { m.remove(); return true; }
    const sc = $$('.scrim').pop(); if (sc) { sc.dispatchEvent(new CustomEvent('dismiss')); return true; }
    const d = $$(`[data-overlay='drawer']`).pop(); if (d) { d.remove(); return true; }
    const k = $('.dock'); if (k) { k.remove(); return true; }
    return false;
  }
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (e.isComposing || e.defaultPrevented) return;
      if (closeTop()) { e.preventDefault(); e.stopPropagation(); }
      return;
    }
    if (e.key === 'Tab') { const top = topEntry(); if (top && top.modal) trapTab(top.el, e); return; }
    /* 模态框打开时不响应全局快捷键 */
    { const top = topEntry(); if (top && top.modal) return; }
    if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === 'k') { e.preventDefault(); openPalette(); }
    else if (k === 'j') { e.preventDefault(); toggleDock(); }
    else if (k === 'b' && !e.shiftKey) { e.preventDefault(); toggleCtx(); }
    else if (k === ',') { e.preventDefault(); location.href = 'settings.html'; }
    else if (['1', '2', '3', '4'].includes(k) && !e.shiftKey) { e.preventDefault(); const m = MODES[+k - 1]; if (m && m.id !== ui.mode) location.href = m.href; }
  });
  /* 禁用控件：点了必须给原因（data-reason），而不是没反应 */
  document.addEventListener('click', (e) => {
    const dis = e.target.closest(`[aria-disabled='true'][data-reason]`);
    if (dis) { e.preventDefault(); e.stopImmediatePropagation(); toast(dis.dataset.reason, 'warn'); }
  }, true);
  /* 通用控件：分段 / 开关 / 按压切换 */
  document.addEventListener('click', (e) => {
    const segBtn = e.target.closest('[data-seg] > button');
    if (segBtn && segBtn.getAttribute('aria-disabled') !== 'true') {
      const group = segBtn.parentElement;
      Array.from(group.children).forEach((b) => b.setAttribute('aria-pressed', String(b === segBtn)));
      group.dispatchEvent(new CustomEvent('seg-change', { bubbles: true, detail: { value: segBtn.dataset.value || segBtn.textContent.trim(), index: Array.from(group.children).indexOf(segBtn) } }));
    }
    /* 开关唯一翻转点：壳层翻转 aria-checked 后派发 switch-change，detail.on / detail.checked 为最终值。
       页面不要在 click 里自行翻转或读取，只监听 switch-change。 */
    const sw = e.target.closest('.switch[role=switch]');
    if (sw && sw.getAttribute('aria-disabled') !== 'true') {
      const on = sw.getAttribute('aria-checked') !== 'true';
      sw.setAttribute('aria-checked', String(on));
      sw.dispatchEvent(new CustomEvent('switch-change', { bubbles: true, detail: { on, checked: on, key: sw.dataset.k || sw.id || '' } }));
    }
    const tg = e.target.closest('[data-toggle]');
    if (tg) { const on = tg.getAttribute('aria-pressed') !== 'true'; tg.setAttribute('aria-pressed', String(on)); tg.dispatchEvent(new CustomEvent('toggle-change', { bubbles: true, detail: { on } })); }
  });
  function onAppClick(e) {
    const actEl = e.target.closest(`[data-act^='shell-']`);
    const act = actEl ? actEl.dataset.act : '';
    const tab = e.target.closest('.session-tab[data-sid]');
    if (act === 'shell-conn') { e.stopPropagation(); connMenu(actEl, sessions.find((x) => x.id === tab.dataset.sid)); return; }
    if (act === 'shell-close') { e.stopPropagation(); closeSession(tab.dataset.sid); return; }
    if (tab && tab.dataset.sid !== 'multi' && !act) { switchSession(tab.dataset.sid); return; }
    if (act === 'shell-toggle-ctx') toggleCtx();
    else if (act === 'shell-toggle-insp') inspector.toggle();
    else if (act === 'shell-close-insp') inspector.close();
    else if (act === 'shell-theme') toggleTheme();
    else if (act === 'shell-palette') openPalette();
    else if (act === 'shell-dock') toggleDock();
  }

  /* ── 演示用定时器：任务推进 / 会话保留倒计时 ── */
  setInterval(() => {
    if (!ui.mode) return;
    let changed = false;
    let tabs = false;
    tasks.forEach((t) => {
      if (!t.running || t.progress == null || t.progress >= 100) return;
      t.progress = Math.min(100, t.progress + (t.rate || 1));
      changed = true;
      if (t.progress >= 100) { t.running = false; t.ok = true; t.sub = t.doneSub || '已完成'; tabs = true; toast(`${TASK_KIND[t.kind].label}完成：${t.title}`, 'ok'); emit('task-done', t); }
    });
    sessions.forEach((s) => {
      if (s.state !== 'hold') return;
      s.hold -= 1; changed = true; tabs = true;
      if (s.hold <= 0) { s.state = 'err'; emit('session', active()); }
    });
    emit('tick', { sessions: sessions.map((s) => ({ id: s.id, state: s.state, hold: s.hold })) });
    if (changed) { renderStatus(); renderDock(); }
    if (tabs) updateSessionTabs();
  }, 1000);

  /* ── 挂载 ── */
  function mount(opts) {
    ui.opts = Object.assign({ mode: 'logs', title: '', ctx: '', ctxTitle: '', ctxIcon: '', ctxActions: '', stage: '', inspector: false, inspectorTitle: 'AI 助手', inspectorIcon: 'sparkles', inspectorActions: '', inspectorFoot: '', inspectorOpen: false, palette: [], status: '' }, opts || {});
    ui.mode = ui.opts.mode;
    if (!SESSIONLESS.includes(ui.mode)) store.set('lastMode', location.pathname.split('/').pop() || 'logs.html');
    document.title = (ui.opts.title ? ui.opts.title + ' · ' : '') + 'Server Log Console';
    const app = h(`<div class='app' data-mode='${ui.mode}'>${titlebarHtml()}<div class='workbench'>${modebarHtml()}${ctxHtml()}<main class='stage' id='stage'>${ui.opts.stage}</main>${inspHtml()}</div><footer class='statusbar' id='statusbar'></footer></div>`);
    document.body.prepend(app);
    app.addEventListener('click', onAppClick);
    syncInspBtn();
    renderStatus();
    return { app, stage: $('#stage'), ctx: $('#ctx-body'), inspector };
  }

  /* 非 button 的开关（如 span role=switch）补键盘：Space / Enter 等同点击 */
  document.addEventListener('keydown', (e) => {
    const sw = e.target.closest && e.target.closest('.switch[role=switch]');
    if (!sw || sw.tagName === 'BUTTON' || (e.key !== ' ' && e.key !== 'Enter')) return;
    e.preventDefault(); sw.click();
  });

  window.SLC = { mount, icon, esc, h, $, $$, emit, toast, copy, confirm, choose, riskOf, menu, drawer, inspector, openPalette, toggleDock, toggleCtx, addTask, updateTask, tasks, sessions, active, switchSession, reconnect, testConn, credDrawer, tunnelDrawer, prefs, MOD, ICONS: Object.keys(I),
    /* 新增（只增不改）：浮层栈、任务查找、密度枚举 */
    topLayer, pushLayer, taskOf, DENSITY };
})();
