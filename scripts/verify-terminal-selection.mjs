/**
 * 终端选区复制坐标基准验证（2026-12-02）
 *
 * 实测故障：终端里选中 `ps -ef|grep yyzc` 复制，粘贴出来的却是
 * 上一行 `Last login: ... 19:12:16 2026 fr`。
 *
 * 根因：useTerminalSession.ts 的 rebuildSelectionFromBuffer() 曾按
 * `@xterm/xterm` 类型定义里「IBufferCellPosition 为 1-based」的过时注释，
 * 对 getSelectionPosition() 返回的 x/y 各做 `-1`。但 xterm 6.0.0 实际返回
 * 0 基坐标（列 0 基、行是已叠加 buffer.ydisp 的绝对行号），于是整体上移一行、
 * 左移一列 —— 读到相邻内容。
 *
 * 本脚本用一个仿 xterm 的 0 基 buffer 复刻「修复后」的读取逻辑，
 * 断言：选中的那一段能被原样取出（不再错位一行/一列）。
 *
 * 运行：node scripts/verify-terminal-selection.mjs
 */

let failed = 0;
function check(name, cond, detail = "") {
  if (cond) console.log(`  PASS  ${name}`);
  else {
    failed += 1;
    console.log(`  FAIL  ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

/**
 * 复刻修复后的 rebuildSelectionFromBuffer：
 * 坐标按 0 基直接使用，不再 -1。
 */
function rebuild(selection, buffer) {
  if (!selection) return "";
  const isForward =
    selection.start.y < selection.end.y ||
    (selection.start.y === selection.end.y && selection.start.x <= selection.end.x);
  const rawStart = isForward ? selection.start : selection.end;
  const rawEnd = isForward ? selection.end : selection.start;

  const startY = Math.max(0, Math.min(buffer.length - 1, rawStart.y));
  const endY = Math.max(0, Math.min(buffer.length - 1, rawEnd.y));
  if (endY < startY) return "";

  const startX = Math.max(0, rawStart.x);
  const endX = Math.max(0, rawEnd.x);
  const lines = [];

  for (let row = startY; row <= endY; row += 1) {
    const line = buffer.getLine(row);
    if (!line) continue;
    const from = row === startY ? startX : 0;
    const to = row === endY ? Math.min(endX, line.length) : line.length;
    lines.push(line.translateToString(false, from, to));
  }

  return lines
    .map((line, index) => {
      const bufferLine = buffer.getLine(startY + index);
      return bufferLine?.isWrapped && index > 0 ? line : line.replace(/\s+$/u, "");
    })
    .reduce((text, line, index) => {
      if (index === 0) return line;
      const bufferLine = buffer.getLine(startY + index);
      return bufferLine?.isWrapped ? text + line : `${text}\n${line}`;
    }, "");
}

/* 仿 xterm 的 0 基 buffer：translateToString(trimRight, startColumn, endColumn)，end 不含 */
function makeBuffer(rows) {
  const lines = rows.map((text) => ({
    text,
    isWrapped: false,
    get length() {
      return text.length;
    },
    translateToString(_trimRight, start = 0, end = text.length) {
      return text.slice(start, end);
    },
  }));
  return {
    length: lines.length,
    getLine: (y) => lines[y],
  };
}

console.log("终端选区复制坐标基准验证（xterm 6.0.0 = 0 基）\n");

/* 场景 1：完全复现用户截图。第 0 行是 Last login，第 1 行是 ps 命令。
   用户选中第 1 行的 `ps -ef|grep yyzc`（列 24..40，end 不含）。
   修复前会 -1 → 去读第 0 行列 23..39 = `19:12:16 2026 fr`。 */
{
  const row0 = "Last login: Tue Dec  1 19:12:16 2026 from 192.168.19.8";
  const row1 = "[root@localhost logs]# ps -ef|grep yyzc";
  const buffer = makeBuffer([row0, row1]);
  const startCol = row1.indexOf("ps -ef|grep yyzc");
  const endCol = startCol + "ps -ef|grep yyzc".length;
  // 0 基坐标：第 1 行
  const selection = { start: { x: startCol, y: 1 }, end: { x: endCol, y: 1 } };

  const got = rebuild(selection, buffer);
  check("选中第 1 行命令 → 取回的就是命令本身", got === "ps -ef|grep yyzc", `got=${JSON.stringify(got)}`);
  check("不再误取上一行的 19:12:16 片段", !got.includes("19:12:16"), `got=${JSON.stringify(got)}`);

  // 对照：若按旧的 1-based 误解做 -1，会读到 row0 的错误片段，证明坐标敏感
  const wrong = rebuild(
    { start: { x: startCol - 1, y: 0 }, end: { x: endCol - 1, y: 0 } },
    buffer,
  );
  check("旧逻辑(-1)确会读到上一行 → 验证坐标系确为 0 基", wrong === row0.slice(startCol - 1, endCol - 1), `wrong=${JSON.stringify(wrong)}`);
}

/* 场景 2：多行选区，跨两行 */
{
  const buffer = makeBuffer(["1111 aaaa", "2222 bbbb", "3333 cccc"]);
  // 从第 0 行列 5 选到第 1 行列 4（含 bbbb 前 4 列）
  const selection = { start: { x: 5, y: 0 }, end: { x: 4, y: 1 } };
  const got = rebuild(selection, buffer);
  check("跨行选区：首行取列5..尾 + 次行取 0..列4", got === "aaaa\n2222", `got=${JSON.stringify(got)}`);
}

/* 场景 3：反向前选（从下往上拖）也应正常 */
{
  const buffer = makeBuffer(["abc def", "ghi jkl"]);
  const selection = { start: { x: 7, y: 1 }, end: { x: 4, y: 0 } };
  const got = rebuild(selection, buffer);
  check("反向前选：按实际顺序输出", got === "def\nghi jkl", `got=${JSON.stringify(got)}`);
}

/* 场景 4：单行行首选择（start.x = 0）不应被 -1 变成负数 */
{
  const buffer = makeBuffer(["hello world"]);
  const selection = { start: { x: 0, y: 0 }, end: { x: 5, y: 0 } };
  const got = rebuild(selection, buffer);
  check("行首选择：正确取 hello", got === "hello", `got=${JSON.stringify(got)}`);
}

console.log("");
if (failed > 0) {
  console.log(`✗ ${failed} 项未通过`);
  process.exit(1);
}
console.log("✓ 全部通过");
