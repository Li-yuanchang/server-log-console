/* 演示用模拟连接服务：只在浏览器里拦截 http://localhost:4040 的请求，返回假数据。
   不连接任何真实服务器，不读本机配置与凭证。用于给正式前端截取「已连接」各状态的真实 DOM。 */
(() => {
  const BASE = /^https?:\/\/(localhost|127\.0\.0\.1):4040/;
  const NOW = Date.parse('2026-11-26T10:30:00+08:00');
  const SERVERS = [
    { id: 'p1', name: 'prod-api-01', host: '10.0.3.21', port: 22, username: 'root', basePath: '/app/logs', profile: 'spring-boot', tags: [], source: 'finalshell', groupPath: ['生产'], authType: 'password', hasStoredSecret: true, connectionKind: 'direct' },
    { id: 'p2', name: 'prod-api-02', host: '10.0.3.22', port: 22, username: 'root', basePath: '/app/logs', profile: 'spring-boot', tags: [], source: 'finalshell', groupPath: ['生产'], authType: 'password', hasStoredSecret: true, connectionKind: 'direct' },
    { id: 'p3', name: 'prod-nginx-01', host: '10.0.3.30', port: 22, username: 'root', basePath: '/var/log/nginx', profile: 'nginx', tags: [], source: 'finalshell', groupPath: ['生产'], authType: 'privateKey', hasStoredSecret: true, connectionKind: 'direct' },
    { id: 's1', name: 'staging-web-02', host: '10.0.5.12', port: 22, username: 'deploy', basePath: '/app/logs', profile: 'tomcat', tags: [], source: 'finalshell', groupPath: ['预发'], authType: 'password', hasStoredSecret: true, connectionKind: 'direct' },
    { id: 't1', name: '测试-127.122', host: '192.168.127.122', port: 22, username: 'root', basePath: '/root/apps', profile: 'custom', tags: [], source: 'finalshell', groupPath: ['测试'], authType: 'password', hasStoredSecret: true, connectionKind: 'direct' },
    { id: 't2', name: '测试-127.123', host: '192.168.127.123', port: 22, username: 'root', basePath: '/root/apps', profile: 'custom', tags: [], source: 'manual', groupPath: ['测试'], authType: 'password', hasStoredSecret: true, connectionKind: 'direct' },
    { id: 'd1', name: 'db-内网-01', host: '10.8.1.3', port: 22, username: 'dba', basePath: '/var/log/mysql', profile: 'custom', tags: [], source: 'manual', groupPath: ['数据库'], authType: 'privateKey', hasStoredSecret: true, connectionKind: 'direct', cautionLabel: '生产库' },
  ];
  const DIRS = {
    '/': ['app/', 'etc/', 'root/', 'var/'],
    '/app': ['logs/', 'bin/', 'conf/', 'config.yml', 'release.txt', 'app.jar'],
    '/app/logs': ['app.log', 'error.log', 'access.log', 'gc.log', 'archive/'],
    '/app/logs/archive': ['app.2026-11-24.log.gz', 'app.2026-11-25.log.gz'],
    '/app/bin': ['start.sh', 'stop.sh'],
    '/app/conf': ['application.properties', 'logback.xml', 'feature-flags.json'],
    '/etc': ['nginx/', 'hosts'], '/etc/nginx': ['nginx.conf', 'conf.d/'], '/etc/nginx/conf.d': ['api.conf'],
    '/root': ['apps/'], '/root/apps': ['order-service/', 'deploy.sh'], '/root/apps/order-service': ['logs/', 'application.yml'], '/root/apps/order-service/logs': ['order.log', 'order-error.log'],
    '/var': ['log/'], '/var/log': ['syslog', 'messages', 'nginx/', 'mysql/'], '/var/log/nginx': ['access.log', 'error.log'], '/var/log/mysql': ['error.log', 'slow.log'],
  };
  const SIZES = { 'app.log': 2.3 * 1024 ** 3, 'error.log': 820 * 1024, 'access.log': 48 * 1024 ** 2, 'gc.log': 12 * 1024 ** 2, 'syslog': 3.1 * 1024 ** 2, 'messages': 1.2 * 1024 ** 2, 'order.log': 310 * 1024 ** 2, 'order-error.log': 2.4 * 1024 ** 2, 'slow.log': 6 * 1024 ** 2, 'app.jar': 86 * 1024 ** 2 };
  const MSG = [['INFO', 'GET /api/orders 200 32ms'], ['INFO', 'POST /api/login 200 18ms'], ['WARN', '慢查询 1832ms: SELECT * FROM orders WHERE uid=?'], ['ERROR', '数据库连接超时 pool=main wait=5012ms'], ['INFO', '定时任务 cleanup 完成，耗时 120ms'], ['DEBUG', 'cache hit key=order:10023'], ['WARN', '重试第 2 次：payment-gw 503'], ['ERROR', 'NullPointerException at OrderService.submit(OrderService.java:212)']];
  const genLines = (seed, n) => { const out = []; let s = seed; for (let i = 0; i < n; i++) { s = (s * 9301 + 49297) % 233280; const m = MSG[s % MSG.length]; const t = new Date(NOW - (n - i) * 3700); out.push(`2026-11-26 ${t.toTimeString().slice(0, 8)}.${String(t.getMilliseconds()).padStart(3, '0')} ${m[0].padEnd(5)} [http-nio-8080-exec-${(s % 12) + 1}] c.e.order.${m[0] === 'ERROR' ? 'OrderService' : 'ApiController'} - ${m[1]}`); } return out.join('\n') + '\n'; };
  const FILES = {
    '/app/config.yml': 'server:\n  port: 8080\n  context-path: /api\ndb:\n  url: jdbc:mysql://10.8.1.3:3306/app\n  pool:\n    max: 20\nlog:\n  dir: /app/logs\n  level: info\n',
    '/etc/nginx/nginx.conf': 'user nginx;\nworker_processes auto;\nevents {\n    worker_connections 1024;\n}\nhttp {\n    upstream api { server 127.0.0.1:8080; }\n    server {\n        listen 80;\n        location / { proxy_pass http://api; }\n    }\n}\n',
  };
  const isDir = (n) => n.endsWith('/');
  const join = (d, n) => (d === '/' ? '' : d.replace(/\/$/, '')) + '/' + n.replace(/\/$/, '');
  const list = (dir) => { const d = dir.replace(/\/$/, '') || '/'; const names = DIRS[d]; if (!names) return null; return { directoryPath: d, entries: names.map((n, i) => ({ path: join(d, n), name: n.replace(/\/$/, ''), kind: isDir(n) ? 'directory' : 'file', size: isDir(n) ? undefined : (SIZES[n.replace(/\/$/, '')] || 2048 + i * 517), modifiedTime: new Date(NOW - i * 3600e3).toISOString() })) }; };
  const sizeOf = (p) => SIZES[p.split('/').pop()] || (FILES[p] ? FILES[p].length : 4096);
  const profile = (id) => { const sv = SERVERS.find((x) => x.id === id) || SERVERS[0]; const k = id.charCodeAt(0) + id.charCodeAt(1); const pct = (a) => Math.round(((k * a) % 70) + 15); return { serverId: sv.id, serverName: sv.name, host: sv.host, connectionKind: 'direct', collectedAt: new Date().toISOString(), source: 'direct', hostname: sv.name, os: 'CentOS Linux 7 (Core)', kernel: '3.10.0-1160.el7.x86_64', uptimeText: '41 天 6 小时', uptimeSeconds: 3564000, loadAverage: [1.82, 1.64, 1.4], cpu: { cores: 8, model: 'Intel Xeon Gold 6248 @ 2.50GHz', usagePercent: pct(7) }, memory: { total: 16 * 1024 ** 3, used: pct(5) / 100 * 16 * 1024 ** 3, free: (1 - pct(5) / 100) * 16 * 1024 ** 3, percent: pct(5) }, swap: { total: 4 * 1024 ** 3, used: 0.3 * 1024 ** 3, free: 3.7 * 1024 ** 3, percent: 8 }, disks: [{ filesystem: '/dev/vda1', mount: '/', total: 100 * 1024 ** 3, used: 91 * 1024 ** 3, available: 9 * 1024 ** 3, percent: 91 }, { filesystem: '/dev/vdb1', mount: '/data', total: 500 * 1024 ** 3, used: 210 * 1024 ** 3, available: 290 * 1024 ** 3, percent: 42 }], processes: [{ pid: 12873, cpuPercent: 38.2, memoryPercent: 22.4, rssKb: 3670016, command: 'java -jar /app/app.jar', ports: [8080] }, { pid: 1021, cpuPercent: 6.1, memoryPercent: 1.2, rssKb: 196608, command: 'nginx: worker process', ports: [80] }, { pid: 880, cpuPercent: 2.4, memoryPercent: 0.6, rssKb: 98304, command: 'node exporter', ports: [9100] }], network: [{ name: 'eth0', rxBytes: 8.6 * 1024 ** 4, txBytes: 3.1 * 1024 ** 4 }], warnings: [] }; };
  const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  const body = async (init) => { try { return init && init.body ? JSON.parse(init.body) : {}; } catch (e) { return {}; } };
  const realFetch = window.fetch.bind(window);
  window.__mockGateway = { SERVERS, calls: [] };
  window.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input.url;
    if (!BASE.test(url)) return realFetch(input, init);
    const path = url.replace(BASE, '').split('?')[0];
    const b = await body(init);
    window.__mockGateway.calls.push(path);
    await new Promise((r) => setTimeout(r, 60));
    if (path === '/health') return json({ ok: true, version: 'mock' });
    if (path === '/api/servers') return json(SERVERS);
    if (path === '/api/security/status') return json({ credentialEncryptionEnabled: true, authEnabled: true, secretsExportEnabled: false });
    let m = path.match(/^\/api\/servers\/([^/]+)\/test-connection$/);
    if (m) { const sv = SERVERS.find((x) => x.id === decodeURIComponent(m[1])) || SERVERS[0]; const l = list(b.directoryPath || '/') || list('/'); return json({ serverId: sv.id, serverName: sv.name, host: sv.host, username: sv.username, connected: true, directoryPath: l.directoryPath, directoryReadable: true, sampleEntries: l.entries.slice(0, 5).map((e) => e.name), message: '连接成功' }); }
    m = path.match(/^\/api\/servers\/([^/]+)\/system-profile$/); if (m) return json(profile(decodeURIComponent(m[1])));
    if (path === '/api/logs/files') { const l = list(b.directoryPath || '/'); return l ? json(l) : json({ message: '目录不存在：' + b.directoryPath }, 404); }
    if (path === '/api/logs/meta') return json({ filePath: b.filePath, size: sizeOf(b.filePath), modifiedTime: new Date(NOW).toISOString(), readable: true, encodingHint: 'utf-8' });
    if (path === '/api/logs/slice') { const size = sizeOf(b.filePath); const content = FILES[b.filePath] || genLines((b.offset || 0) % 997 + 7, 160); const off = Math.max(0, Math.min(b.offset || 0, size - content.length)); return json({ filePath: b.filePath, requestedOffset: b.offset, requestedLength: b.length, actualOffset: off, actualLength: content.length, content, isStart: off === 0, isEnd: off + content.length >= size, nextOffset: off + content.length, fileSize: size, modifiedTime: new Date(NOW).toISOString() }); }
    if (path === '/api/files/preview') return json({ filePath: b.filePath, fileName: (b.filePath || '').split('/').pop(), content: FILES[b.filePath] || genLines(3, 40), size: sizeOf(b.filePath), readOnly: false, previewKind: 'text' });
    if (path === '/api/import/finalshell/settings') return json({ configuredPath: '~/Library/FinalShell/conn', resolvedPath: '~/Library/FinalShell/conn', exists: true });
    return json({ message: '演示模拟：未实现 ' + path }, 501);
  };
})();
