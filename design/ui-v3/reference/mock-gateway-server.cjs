/* 本机演示用模拟连接服务（端口 4040）：复用 mock-gateway.js 里的假数据与路由，
   只返回演示数据，不连任何服务器、不读本机网关配置与凭证。仅用于给正式前端截取已连接状态的 DOM。
   用法：node mock-gateway-server.cjs   停止：Ctrl+C 或 kill 进程 */
const http = require('http'); const fs = require('fs'); const path = require('path');
const src = fs.readFileSync(path.join(__dirname, 'mock-gateway.js'), 'utf8');
const win = { fetch: async () => { throw new Error('no real fetch'); } };
new Function('window', src)(win);
const PORT = +process.env.PORT || 4040;
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,PUT,DELETE,OPTIONS' };
http.createServer((req, res) => {
  if (req.method === 'OPTIONS') { res.writeHead(204, CORS); res.end(); return; }
  let raw = ''; req.on('data', (c) => { raw += c; });
  req.on('end', async () => {
    try {
      const r = await win.fetch('http://localhost:4040' + req.url, { method: req.method, body: raw || undefined });
      const text = await r.text();
      res.writeHead(r.status, Object.assign({ 'content-type': r.headers.get('content-type') || 'application/json' }, CORS));
      res.end(text);
    } catch (e) { res.writeHead(500, Object.assign({ 'content-type': 'application/json' }, CORS)); res.end(JSON.stringify({ message: String(e && e.message) })); }
  });
}).listen(PORT, '127.0.0.1', () => console.log('mock gateway on http://127.0.0.1:' + PORT));
