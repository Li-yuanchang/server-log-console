import { useEffect, useRef, useState, useCallback } from "react";
import { TERMINAL_SCHEMES, type TerminalColorSchemeId } from "./useUiTheme.js";
import { CommandLineBuffer, appendTerminalHistory } from "./useTerminalHistory.js";
import type { ServerSummary } from "@server-log-console/shared";
import { looksLikeJumpServer } from "./terminal-utils.js";
import { getGatewayToken } from "./api.js";
import { createTerminalColorizer, type TerminalColorizer } from "./terminal-decorations.js";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { WebLinksAddon } from "@xterm/addon-web-links";
import "@xterm/xterm/css/xterm.css";

const MIN_TERMINAL_FIT_WIDTH = 180;
const MIN_TERMINAL_FIT_HEIGHT = 72;
const MIN_TERMINAL_COLS = 24;
const MIN_TERMINAL_ROWS = 6;
const TERMINAL_INPUT_CHUNK_SIZE = 4096;
const TERMINAL_INPUT_CHUNK_DELAY_MS = 8;

interface UseTerminalSessionOptions {
  active: boolean;
  localServiceBase: string;
  serverId: string;
  preferredBastionId: string;
  sessionId: string;
  selectedServer: ServerSummary | null;
  isBusy: boolean;
  cwd?: string;
  onStatus: (message: string) => void;
  onActivity: (message: string) => void;
  /** 一条命令执行完毕（按 Enter 提交）时回调，用于命令历史记录。
      只记录用户键入的命令行，不解析终端输出。 */
  onCommandSubmitted?: (command: string) => void;
  onSessionIdChange?: (sessionId: string) => void;
  preserveSessionOnInactive?: boolean;
  preserveSessionOnDispose?: boolean;
  /** 选中文本变化（供 AI 面板等只读消费）。选中本身不再弹操作浮层。 */
  onSelectionTextChange?: (text: string) => void;
  /** props 缺口（终端工作台重设计）：xterm 实例创建/销毁时上报，供容器把激活终端交给 useTerminalSearch 附着。
      只做实例上报，不触及 WS 协议逻辑。 */
  onTerminalInstanceChange?: (terminal: Terminal | null) => void;
  terminalFontSize?: number;
  /** S14：终端字体族（CSS 字体栈字符串）。变更后 xterm 需重排以免列宽错位。 */
  terminalFontFamily?: string;
  terminalBackgroundColor?: string;
  /** 终端配色（独立槽位）：映射 xterm ITheme（背景/前景/光标/选区 + ANSI 16 色） */
  terminalScheme?: TerminalColorSchemeId;
  /** 终端行高倍率（xterm lineHeight，1.0~2.4）。参考 VRC「行高」步进器。 */
  terminalLineHeight?: number;
  /** 终端光标样式（xterm cursorStyle）：块 / 竖线 / 下划线。参考 VRC「光标样式」。 */
  terminalCursorStyle?: "block" | "bar" | "underline";
  /** 终端光标闪烁（xterm cursorBlink）。参考 VRC「光标闪烁」。 */
  terminalCursorBlink?: boolean;
  /** 解析后的主题标识（v3 色差修复）：ui 主题/明暗变更时触发 xterm ITheme 刷新，
      否则画布/视口底色停留在创建时的旧值，与 CSS 链路（--terminal-background 实时值）色差 */
  themeKey?: string;
  /** 终端客户端着色开关（默认 true）：纯客户端读 buffer + xterm registerDecoration 上色，
      绝不向 PTY 写入任何字节（JumpServer 红线：不能发不可见字符），跳板机会话同样安全。 */
  enableClientColoring?: boolean;
}

function readTerminalTheme(container: HTMLElement | null, overrideBackground?: string) {
  const cs = getComputedStyle(container ?? document.documentElement);
  const shellBg = overrideBackground?.trim()
    || cs.getPropertyValue("--terminal-background").trim()
    || cs.getPropertyValue("--shell").trim()
    || "#0a0a0a";
  const shellInk = cs.getPropertyValue("--shell-ink").trim() || "#d7dde5";
  return { shellBg, shellInk };
}

/** 终端配色 → xterm ITheme。背景仍可被 terminalBackgroundColor 覆盖（WinPiP 等）。
    follow：底色/文字/光标随 UI 主题（theme shell），ANSI 16 色用默认控制台方案 ——
    所有主题的 shell 均为深色，one-dark 系 ANSI 恒可读；此前「跟随主题 + 日光浅色
    方案」会把深色前景画到深色底上（不可读），follow 卡模型从根上消除该组合。 */
function buildTerminalTheme(schemeId: TerminalColorSchemeId | undefined, shellBg: string, shellInk: string) {
  const follow = schemeId === "follow";
  const scheme = TERMINAL_SCHEMES.find((s) => s.id === (follow ? "console" : schemeId)) ?? TERMINAL_SCHEMES[0];
  const t = scheme.theme;
  return {
    /* 2026-10-27 修复短路 bug：原来写 `shellBg || t.background`，
       而 shellBg 恒有值（readTerminalTheme 从 --terminal-background 读到），
       导致 t.background 永远不会被使用 —— 选任何主题底色都不变。
       现在：follow 用 UI 主题 shell，非 follow 用方案自带背景。
       并且设为 transparent：背景改由 CSS 层渲染，这样纹理才能透出来。 */
    background: "transparent",
    foreground: follow ? (shellInk || t.foreground) : t.foreground,
    cursor: follow ? (shellInk || t.cursor) : t.cursor,
    cursorAccent: shellBg || t.background,
    /* 选区色：xterm 6 的 DOM 渲染器会把该值预混合成不透明色再画
       （selectionBackgroundOpaque = blend(背景, 选区)，blend 丢弃 alpha），
       单改这里的 rgba 并不能真的透出底图 —— 真正的透明化靠 theme-modern-v2.css §37 收编节
       里对 .xterm-selection div 与选中 span 的 !important 覆盖。
       这里保留半透明值作为语义声明（方案色相：中性偏亮的蓝白，深色终端上清晰，
       不与红/绿/黄日志语义色混淆；若 xterm 未来尊重 alpha 则自动生效）。 */
    selectionBackground: "rgba(120, 170, 235, 0.30)",
    /* 选中文字保持原色不变，避免「选中后字也变色」导致阅读断裂 */
    selectionForeground: undefined,
    black: t.black, red: t.red, green: t.green, yellow: t.yellow,
    blue: t.blue, magenta: t.magenta, cyan: t.cyan, white: t.white,
    brightBlack: t.brightBlack, brightRed: t.brightRed, brightGreen: t.brightGreen,
    brightYellow: t.brightYellow, brightBlue: t.brightBlue, brightMagenta: t.brightMagenta,
    brightCyan: t.brightCyan, brightWhite: t.brightWhite,
  };
}

function rebuildSelectionFromBuffer(terminal: Terminal): string {
  const selection = terminal.getSelectionPosition();
  if (!selection) {
    return "";
  }

  /* ⚠️ 坐标基准（2026-12-02 修复复制内容错位）：
     xterm 6.0.0 的 `getSelectionPosition()` 返回的是 **0 基**坐标
     （`typings/xterm.d.ts` 里「1-based」的注释已过时）：
       - x = 0 基列号（start 含、end 不含）
       - y = 0 基的 buffer 绝对行号（源码 `_getMouseBufferCoords` 已 `t[1] += buffer.ydisp`）
     此前按 1-based 注释对 x/y 都做了 `-1`，导致复制总是读到「上一行、左一列」的内容 ——
     线上现象即：选中 `ps -ef|grep yyzc`，粘贴出来却是上一行里的 `19:12:16 2026 fr`。 */
  const buffer = terminal.buffer.active;
  const isForward =
    selection.start.y < selection.end.y ||
    (selection.start.y === selection.end.y && selection.start.x <= selection.end.x);
  const rawStart = isForward ? selection.start : selection.end;
  const rawEnd = isForward ? selection.end : selection.start;

  const startY = Math.max(0, Math.min(buffer.length - 1, rawStart.y));
  const endY = Math.max(0, Math.min(buffer.length - 1, rawEnd.y));
  if (endY < startY) {
    return "";
  }

  const startX = Math.max(0, rawStart.x);
  const endX = Math.max(0, rawEnd.x);
  const selectedLines: string[] = [];

  for (let row = startY; row <= endY; row += 1) {
    const line = buffer.getLine(row);
    if (!line) {
      continue;
    }
    const from = row === startY ? startX : 0;
    const to = row === endY ? Math.min(endX, line.length) : line.length;
    selectedLines.push(line.translateToString(false, from, to));
  }

  return selectedLines
    .map((line, index) => {
      const absoluteRow = startY + index;
      const bufferLine = buffer.getLine(absoluteRow);
      return bufferLine?.isWrapped && index > 0 ? line : line.replace(/\s+$/u, "");
    })
    .reduce((text, line, index) => {
      if (index === 0) {
        return line;
      }
      const absoluteRow = startY + index;
      const bufferLine = buffer.getLine(absoluteRow);
      return bufferLine?.isWrapped ? text + line : `${text}\n${line}`;
    }, "");
}

/* 终端「自动应答」序列（本次修复配套）：
   xterm 解析 PTY 发来的查询序列（DA1/DA2 `CSI c`、CPR `CSI R`、DECRPM `CSI $y`、
   OSC 颜色/标题查询、窗口尺寸 `CSI t`）会自动回包，回包经 onData 冒出。
   它不是用户输入，绝不能转发给 PTY —— 否则远端 shell 会把残留文本当命令执行
   （线上现象：`-bash: 2R11: 未找到命令`、`rgb:0000/0000/0000: 没有那个文件或目录`）。
   注意：`Shift+F3` 恰好也是 `CSI 1;2R`，与 CPR 同形，所以不能无条件全局过滤，
   只在「回放写入窗口」内启用（见 writeReplayChunk），避免误吞用户按键。 */
const TERMINAL_REPLY_PATTERN = /^(?:\u001b\[[?>]?[0-9;]*(?:c|R|t)|\u001b\[[?>]?[0-9;]*\$y|\u001b\][0-9]+;[^\u0007\u001b]*(?:\u0007|\u001b\\))+$/;

function isTerminalReplySequence(data: string) {
  if (!data.startsWith("\u001b")) {
    return false;
  }
  return TERMINAL_REPLY_PATTERN.test(data);
}

/* 输出侧「查询序列」识别：出现这些就说明 xterm 马上会自动应答（需要开回放/应答窗口）。
   与上面的应答模式相对：这里是 PTY → 终端 的提问，上面是 终端 → PTY 的回包。
   与网关 stripTerminalQueries 保持同一口径（含窗口尺寸查询 CSI 14/16/18 t）。 */
const TERMINAL_QUERY_PATTERN = /\u001b(?:\[[?>]?[0-9;]*[cn]|\[1[468](?:;[0-9]*)?t|\[[?>]?[0-9;]*\$p|\]1[0-2];\?|\]4;[0-9]+;\?)/;

function containsTerminalQuery(chunk: string) {
  return TERMINAL_QUERY_PATTERN.test(chunk);
}

export function useTerminalSession(options: UseTerminalSessionOptions) {
  const [connected, setConnected] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const terminalRef = useRef<Terminal | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);
  const socketRef = useRef<WebSocket | null>(null);
  const expectedCloseRef = useRef(false);
  const sessionKeyRef = useRef("");
  const onDataDisposableRef = useRef<{ dispose: () => void } | null>(null);
  /** 命令行累积器：把原始键入流还原为可记录的命令（见 useTerminalHistory） */
  const commandBufferRef = useRef<CommandLineBuffer | null>(null);
  const onResizeDisposableRef = useRef<{ dispose: () => void } | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const fitTimersRef = useRef<number[]>([]);
  const outputSettleTimerRef = useRef<number | null>(null);
  const colorizerRef = useRef<TerminalColorizer | null>(null);
  const decorationScanTimerRef = useRef<number | null>(null);
  const retryCountRef = useRef(0);
  const reconnectDesiredRef = useRef(false);
  const followOutputRef = useRef(true);
  const activeSessionIdRef = useRef("");
  const terminalReadyRef = useRef(false);
  const pendingInputTimerRef = useRef<number | null>(null);
  const pendingInputChunksRef = useRef<string[]>([]);
  /* 回放写入窗口：此刻正要交给 xterm 解析的是「历史输出」，其中可能含查询序列，
     xterm 会立即自动应答；应答必须丢弃，不能当键盘输入回传 PTY。 */
  const replayingOutputRef = useRef(false);
  const replayTimerRef = useRef<number | null>(null);

  const canApplyTerminalFit = useCallback(() => {
    const container = containerRef.current;
    if (!container) {
      return false;
    }
    const rect = container.getBoundingClientRect();
    return rect.width >= MIN_TERMINAL_FIT_WIDTH && rect.height >= MIN_TERMINAL_FIT_HEIGHT;
  }, []);

  const syncResizeToSocket = useCallback(() => {
    const terminal = terminalRef.current;
    const socket = socketRef.current;
    if (!terminal || socket?.readyState !== WebSocket.OPEN || !terminalReadyRef.current) {
      return false;
    }
    if (terminal.cols < MIN_TERMINAL_COLS || terminal.rows < MIN_TERMINAL_ROWS) {
      return false;
    }
    socket.send(JSON.stringify({ action: "resize", sessionId: activeSessionIdRef.current || undefined, cols: terminal.cols, rows: terminal.rows }));
    return true;
  }, []);

  const clearFitTimers = useCallback(() => {
    for (const timer of fitTimersRef.current) {
      window.clearTimeout(timer);
    }
    fitTimersRef.current = [];
  }, []);

  const clearOutputSettleTimer = useCallback(() => {
    if (outputSettleTimerRef.current !== null) {
      window.clearTimeout(outputSettleTimerRef.current);
      outputSettleTimerRef.current = null;
    }
  }, []);

  const clearDecorationScanTimer = useCallback(() => {
    if (decorationScanTimerRef.current !== null) {
      window.clearTimeout(decorationScanTimerRef.current);
      decorationScanTimerRef.current = null;
    }
  }, []);

  /* 客户端着色扫描（80ms 合并防抖）；resize 后的重扫也复用该定时器。
     纯读 buffer + 装饰渲染，不向 PTY 写入任何字节。 */
  const scheduleDecorationScan = useCallback((delay = 80) => {
    if (!options.enableClientColoring || !colorizerRef.current) {
      return;
    }
    clearDecorationScanTimer();
    decorationScanTimerRef.current = window.setTimeout(() => {
      decorationScanTimerRef.current = null;
      try {
        colorizerRef.current?.scan();
      } catch {
        /* 着色异常绝不影响终端数据流 */
      }
    }, delay);
  }, [clearDecorationScanTimer, options.enableClientColoring]);

  const clearPendingInput = useCallback(() => {
    if (pendingInputTimerRef.current !== null) {
      window.clearTimeout(pendingInputTimerRef.current);
      pendingInputTimerRef.current = null;
    }
    pendingInputChunksRef.current = [];
  }, []);

  const clearReplayWindow = useCallback(() => {
    if (replayTimerRef.current !== null) {
      window.clearTimeout(replayTimerRef.current);
      replayTimerRef.current = null;
    }
    replayingOutputRef.current = false;
  }, []);

  /* 回放历史输出（transcript / initialBuffer / resumed 重放）：
     写入期间打开「回放窗口」，onData 里丢弃 xterm 的自动应答。
     xterm 的 write 按行分片异步解析，所以用 write 回调精确关闭窗口；
     另加 2s 兜底，防止回调因渲染重入丢失导致窗口永久打开。 */
  const writeReplayChunk = useCallback((terminal: Terminal, chunk: string) => {
    replayingOutputRef.current = true;
    if (replayTimerRef.current !== null) {
      window.clearTimeout(replayTimerRef.current);
    }
    replayTimerRef.current = window.setTimeout(() => {
      replayTimerRef.current = null;
      replayingOutputRef.current = false;
    }, 2000);
    terminal.write(chunk, () => {
      clearReplayWindow();
    });
  }, [clearReplayWindow]);

  const updateFollowOutputState = useCallback(() => {
    const viewport = containerRef.current?.querySelector(".xterm-viewport") as HTMLDivElement | null;
    if (!viewport) {
      followOutputRef.current = true;
      return;
    }
    const remaining = viewport.scrollHeight - viewport.clientHeight - viewport.scrollTop;
    followOutputRef.current = remaining <= 6;
  }, []);

  const runFit = useCallback(() => {
    const terminal = terminalRef.current;
    const container = containerRef.current;
    if (terminal?.element && container && !container.contains(terminal.element)) {
      container.appendChild(terminal.element);
    }
    if (!terminal || !canApplyTerminalFit()) {
      return false;
    }
    fitAddonRef.current?.fit();
    syncResizeToSocket();
    return true;
  }, [canApplyTerminalFit, syncResizeToSocket]);

  const settleTerminalViewport = useCallback(() => {
    clearOutputSettleTimer();
    outputSettleTimerRef.current = window.setTimeout(() => {
      outputSettleTimerRef.current = null;
      runFit();
      if (followOutputRef.current) {
        terminalRef.current?.scrollToBottom();
      }
      /* 输出落定 → 扫描最近行上色（内部再 80ms 合并） */
      scheduleDecorationScan();
    }, 32);
  }, [clearOutputSettleTimer, runFit, scheduleDecorationScan]);

  const scheduleFit = useCallback((delays: number[] = [0, 16, 80, 180, 320]) => {
    clearFitTimers();
    for (const delay of delays) {
      const timer = window.setTimeout(() => {
        runFit();
      }, delay);
      fitTimersRef.current.push(timer);
    }
  }, [clearFitTimers, runFit]);

  const ensureTerminal = useCallback(() => {
    if (terminalRef.current) {
      return terminalRef.current;
    }

    const { shellBg } = readTerminalTheme(containerRef.current, options.terminalBackgroundColor);

    const terminal = new Terminal({
      /* 光标：样式/闪烁改为可配置（默认仍 bar + 闪烁 = 原写死值，观感不变） */
      cursorBlink: options.terminalCursorBlink ?? true,
      /* 用户反馈：默认块状光标太粗 → 默认竖线光标（2px，闪烁保留） */
      cursorStyle: options.terminalCursorStyle ?? "bar",
      cursorWidth: 2,
      /* 搜索高亮（addon-search decorations）与客户端着色（registerDecoration）依赖提案 API，
         未开启时 findNext 在高亮环节抛错（被 safeSearchCall 吞掉 → 恒 0/0）、着色静默失效。 */
      allowProposedApi: true,
      /* 2026-10-27 关键修复：不开启时 xterm 的 canvas 会用 theme.background 铺满不透明，
         完全盖住 .xterm-container 上的背景层 —— 表现为「选了背景图但看不到任何变化」。
         开启后画布透明，背景由 CSS 层（--terminal-background + --terminal-texture-image）承担。 */
      allowTransparency: true,
      /* 原型 .term（prototype.html 190 行）原为 11px，用户确认过小 → 默认 14
         （= useUiTheme DEFAULT_TERMINAL_FONT_SIZE，设置中心可调）；字体兜底栈 = --mono token。 */
      fontSize: options.terminalFontSize || 14,
      /* 行高改为可配置（默认 1.2，与 useUiTheme DEFAULT_TERMINAL_LINE_HEIGHT 一致） */
      lineHeight: options.terminalLineHeight || 1.2,
      fontFamily: options.terminalFontFamily || "'Geist Mono', 'SFMono-Regular', 'Menlo', 'Consolas', monospace",
      theme: buildTerminalTheme(options.terminalScheme, shellBg, ""),
      scrollback: 20000,
      convertEol: true,
    });

    const fitAddon = new FitAddon();
    terminal.loadAddon(fitAddon);
    terminal.loadAddon(new WebLinksAddon());

    fitAddonRef.current = fitAddon;
    terminalRef.current = terminal;
    /* 终端客户端着色器（默认开启）：纯 buffer 读取 + registerDecoration 渲染层上色，
       不向 PTY 写入字节（JumpServer 安全）；API 缺失/异常时模块内部静默降级。 */
    colorizerRef.current = options.enableClientColoring !== false ? createTerminalColorizer(terminal) : null;
    options.onTerminalInstanceChange?.(terminal);
    return terminal;
    // terminalFontFamily / terminalScheme 变更需重建实例，故一并作为依赖
  }, [options.enableClientColoring, options.terminalFontSize, options.terminalFontFamily, options.terminalScheme]);

  useEffect(() => {
    const terminal = terminalRef.current;
    if (!terminal) {
      return;
    }
    const { shellBg, shellInk } = readTerminalTheme(containerRef.current, options.terminalBackgroundColor);
    terminal.options.fontSize = options.terminalFontSize || 14;
    /* S14：字体族同步。改字体族会改变字符宽度，必须配合 scheduleFit 重排，
       否则 xterm 的列数/光标位置会错乱。 */
    if (options.terminalFontFamily) {
      terminal.options.fontFamily = options.terminalFontFamily;
    }
    /* 终端配色：整套 ITheme 替换（ANSI 16 色随方案切换） */
    terminal.options.theme = buildTerminalTheme(options.terminalScheme, shellBg, shellInk);
    /* 🔍 临时诊断（2026-10-28）：定位「终端配色不生效」。
       输出 4 个关键值，用于判断断在哪一环：
         scheme      —— 组件收到的方案 id（aurora = 极光青）
         shellBg     —— 从 --terminal-background 读到的值（应为 #07161a）
         themeBg     —— 实际塞给 xterm 的 theme.background（预期 "transparent"）
         containerBg —— 容器 CSS 计算出的背景（应为 #07161a）
       打开终端后在 DevTools 控制台过滤 `[term-diag]` 即可看到。 */
    if (containerRef.current) {
      console.info("[term-diag]", {
        scheme: options.terminalScheme,
        shellBg,
        themeBg: terminal.options.theme?.background,
        containerBg: getComputedStyle(containerRef.current).backgroundColor,
        containerBgImage: getComputedStyle(containerRef.current).backgroundImage.slice(0, 60),
      });
    }
    /* 行高 / 光标：即时同步（设置中心改完立刻生效，无需重连会话）。
       行高变化会改变每行像素高度 → 必须 scheduleFit 重排。 */
    if (typeof options.terminalLineHeight === "number" && options.terminalLineHeight > 0) {
      terminal.options.lineHeight = options.terminalLineHeight;
    }
    if (options.terminalCursorStyle) {
      terminal.options.cursorStyle = options.terminalCursorStyle;
    }
    if (typeof options.terminalCursorBlink === "boolean") {
      terminal.options.cursorBlink = options.terminalCursorBlink;
    }
    scheduleFit([0, 24, 96]);
  }, [options.terminalBackgroundColor, options.terminalFontSize, options.terminalFontFamily, options.terminalScheme, options.terminalLineHeight, options.terminalCursorStyle, options.terminalCursorBlink, options.themeKey, scheduleFit]);

  useEffect(() => {
    if (!options.active || !containerRef.current) {
      return;
    }

    const terminal = ensureTerminal();
    const container = containerRef.current;

    if (!terminal.element) {
      terminal.open(container);
      scheduleFit();
    } else if (!container.contains(terminal.element)) {
      container.appendChild(terminal.element);
      scheduleFit();
    }

    /* 选中操作浮层已移除（用户要求：选中不再弹层，只保留右键菜单触发）。
       这里只保留滚动跟随状态刷新 + 选区文本上报（AI 面板消费）。 */
    const onViewportScroll = () => {
      updateFollowOutputState();
    };

    const onSelectionChange = () => {
      options.onSelectionTextChange?.(terminal.getSelection());
    };

    container.addEventListener("scroll", onViewportScroll, true);
    const selectionDisposable = terminal.onSelectionChange(onSelectionChange);
    updateFollowOutputState();

    return () => {
      container.removeEventListener("scroll", onViewportScroll, true);
      selectionDisposable.dispose();
    };
  }, [ensureTerminal, options.active, options.onSelectionTextChange, scheduleFit, updateFollowOutputState]);

  useEffect(() => {
    if (!options.active) {
      return;
    }

    const handleResize = () => {
      scheduleFit([0, 24, 96, 220]);
    };

    window.addEventListener("resize", handleResize);
    const timer = window.setTimeout(handleResize, 100);

    let resizeObserver: ResizeObserver | null = null;
    if (containerRef.current && typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(() => {
        scheduleFit([0, 16, 72, 180]);
      });
      resizeObserver.observe(containerRef.current);
    }

    return () => {
      window.removeEventListener("resize", handleResize);
      resizeObserver?.disconnect();
      window.clearTimeout(timer);
      clearFitTimers();
      clearOutputSettleTimer();
      clearDecorationScanTimer();
      clearPendingInput();
      clearReplayWindow();
    };
  }, [options.active, clearFitTimers, clearOutputSettleTimer, clearDecorationScanTimer, clearPendingInput, clearReplayWindow, scheduleFit]);

  useEffect(() => {
    if (!options.active || !options.serverId) {
      return;
    }

    const socket = socketRef.current;
    if (connected || socket?.readyState === WebSocket.OPEN || socket?.readyState === WebSocket.CONNECTING) {
      return;
    }

    startTerminal({ auto: true });
    /* isBusy 入依赖：忙碌期间启动被跳过/中断时，忙碌结束后自动补连（否则会停留在"已断开"且无重试） */
  }, [connected, options.active, options.serverId, options.isBusy]);

  useEffect(() => () => {
    clearFitTimers();
    clearOutputSettleTimer();
    clearDecorationScanTimer();
    clearPendingInput();
    clearReplayWindow();
    stopTerminal({
      preserveSession: options.preserveSessionOnDispose,
      preserveSessionKey: options.preserveSessionOnDispose,
      preserveRetryCount: options.preserveSessionOnDispose,
      keepContent: options.preserveSessionOnDispose,
    });
    onDataDisposableRef.current?.dispose();
    onDataDisposableRef.current = null;
    onResizeDisposableRef.current?.dispose();
    onResizeDisposableRef.current = null;
    colorizerRef.current?.disposeAll();
    colorizerRef.current = null;
    terminalRef.current?.dispose();
    terminalRef.current = null;
    fitAddonRef.current = null;
    options.onTerminalInstanceChange?.(null);
  }, [clearFitTimers, clearOutputSettleTimer, clearDecorationScanTimer, clearPendingInput, clearReplayWindow, options.preserveSessionOnDispose]);

  function clearReconnectTimer() {
    if (reconnectTimerRef.current !== null) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
  }

  function scheduleReconnect() {
    if (!reconnectDesiredRef.current) return;
    clearReconnectTimer();
    clearPendingInput();
    const next = retryCountRef.current + 1;
    retryCountRef.current = next;
    setRetryCount(next);
    const delay = Math.min(10000, 1500 * next);
    options.onStatus(`终端已断开，${Math.round(delay / 1000)} 秒后重连...`);
    options.onActivity(`终端已断开，准备第 ${next} 次重连。`);
    reconnectTimerRef.current = window.setTimeout(() => {
      if (!reconnectDesiredRef.current) return;
      startTerminal({ auto: true, isReconnect: true });
    }, delay);
  }

  function stopTerminal(optionsArg?: { keepContent?: boolean; preserveSessionKey?: boolean; preserveRetryCount?: boolean; preserveSession?: boolean }) {
    expectedCloseRef.current = true;
    clearReconnectTimer();
    reconnectDesiredRef.current = false;
    terminalReadyRef.current = false;
    /* 会话停止：清空客户端装饰并取消待扫描（terminal.clear 时 marker 已随 buffer 释放，
       这里同步登记表；keepContent 保留内容的场景按规格同样清空） */
    colorizerRef.current?.disposeAll();
    clearDecorationScanTimer();
    if (!optionsArg?.preserveRetryCount) {
      retryCountRef.current = 0;
      setRetryCount(0);
    }
    onDataDisposableRef.current?.dispose();
    onDataDisposableRef.current = null;
    onResizeDisposableRef.current?.dispose();
    onResizeDisposableRef.current = null;
    /* 会话停止/重连：关闭回放窗口，避免过滤标记延续到下一次连接 */
    clearReplayWindow();
    const socket = socketRef.current;
    const activeSessionId = options.sessionId.trim();
    if (socket?.readyState === WebSocket.OPEN && activeSessionId) {
      socket.send(JSON.stringify({ action: optionsArg?.preserveSession ? "detach" : "close", sessionId: activeSessionId }));
    }
    socket?.close();
    socketRef.current = null;
    setConnected(false);
    if (!optionsArg?.keepContent) {
      terminalRef.current?.clear();
      followOutputRef.current = true;
    }
    if (!optionsArg?.preserveSessionKey) {
      sessionKeyRef.current = "";
    }
  }

  useEffect(() => {
    if (options.active) {
      return;
    }

    clearFitTimers();
    stopTerminal({
      preserveSession: options.preserveSessionOnInactive,
      preserveSessionKey: options.preserveSessionOnInactive,
      preserveRetryCount: options.preserveSessionOnInactive,
      keepContent: options.preserveSessionOnInactive,
    });
  }, [options.active, clearFitTimers, options.preserveSessionOnInactive]);

  function startTerminal(startOptions?: { auto?: boolean; isReconnect?: boolean; sessionId?: string }) {
    if (!options.serverId) {
      return;
    }

    const connectionKind = options.selectedServer?.connectionKind;
    const bastionId =
      connectionKind === "bastion"
        ? options.selectedServer!.id
        : connectionKind === "bastion-target"
          ? (options.preferredBastionId || undefined)
          : !connectionKind
            ? (options.preferredBastionId || undefined)
            : undefined;
    const activeSessionId = (startOptions?.sessionId || options.sessionId || "").trim();
    if (activeSessionId) {
      activeSessionIdRef.current = activeSessionId;
      options.onSessionIdChange?.(activeSessionId);
    }
    const sessionKey = [options.serverId, bastionId || "", activeSessionId].join("|");
    const currentSocket = socketRef.current;
    if (
      sessionKeyRef.current === sessionKey
      && (connected || currentSocket?.readyState === WebSocket.OPEN || currentSocket?.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    stopTerminal({ keepContent: startOptions?.isReconnect, preserveSessionKey: true, preserveRetryCount: startOptions?.isReconnect });
    reconnectDesiredRef.current = true;
    terminalReadyRef.current = false;
    sessionKeyRef.current = sessionKey;
    setConnected(false);

    const terminal = ensureTerminal();
    if (!startOptions?.isReconnect) {
      terminal.clear();
      /* 清屏后装饰随 marker 释放，这里同步登记表（幂等） */
      colorizerRef.current?.disposeAll();
    }

    onDataDisposableRef.current?.dispose();
    commandBufferRef.current = new CommandLineBuffer();
    onDataDisposableRef.current = terminal.onData((data: string) => {
      /* 自动应答过滤（2026-11-17）：仅在「回放窗口」内生效。
         回放 transcript 时，里面残留的 DA/CPR/OSC 查询序列会让 xterm 立即自动应答，
         应答经 onData 冒出；若照常转发，远端 shell 就把应答当命令执行 ——
         线上现象正是 `-bash: 2R11: 未找到命令`、`rgb:0000/0000/0000: 没有那个文件或目录`。
         窗口外不过滤：`Shift+F3` 也是 `CSI 1;2R`，与 CPR 同形，全局过滤会误吞按键。 */
      if (replayingOutputRef.current && isTerminalReplySequence(data)) {
        return;
      }
      /* 命令历史采集：只累积用户键入的字符，遇到 Enter 提交一条。
         放在发送之前 —— 即使用户输入被远端忽略，本地记录仍反映真实意图。
         含方向键/Tab 的输入会被缓冲器整体放弃（宁可漏记也不要错记）。 */
      const submitted = commandBufferRef.current?.feed(data);
      if (submitted) {
        options.onCommandSubmitted?.(submitted);
      }
      const socket = socketRef.current;
      if (socket?.readyState === WebSocket.OPEN && terminalReadyRef.current) {
        socket.send(JSON.stringify({ action: "input", sessionId: activeSessionIdRef.current || undefined, data }));
      }
    });

    onResizeDisposableRef.current?.dispose();
    onResizeDisposableRef.current = terminal.onResize(({ cols, rows }) => {
      /* 终端 reflow 会使装饰列错位：先清空，待布局稳定后重扫一次（复用 80ms 防抖定时器） */
      colorizerRef.current?.disposeAll();
      scheduleDecorationScan(260);
      const socket = socketRef.current;
      if (
        socket?.readyState === WebSocket.OPEN
        && terminalReadyRef.current
        && cols >= MIN_TERMINAL_COLS
        && rows >= MIN_TERMINAL_ROWS
      ) {
        socket.send(JSON.stringify({ action: "resize", sessionId: activeSessionIdRef.current || undefined, cols, rows }));
      }
	    });

    const wsToken = getGatewayToken();
    const wsUrl = options.localServiceBase.replace(/^http/, "ws") + "/ws/terminal" + (wsToken ? `?token=${encodeURIComponent(wsToken)}` : "");
    const socket = new WebSocket(wsUrl);
    socketRef.current = socket;
    expectedCloseRef.current = false;

    socket.addEventListener("open", () => {
      if (socketRef.current !== socket) {
        return;
      }
      expectedCloseRef.current = false;
      socket.send(
        JSON.stringify({
          action: "start",
          serverId: options.serverId,
          bastionId,
          sessionId: activeSessionId || undefined,
          cwd: options.cwd || undefined
        })
      );
      options.onStatus(startOptions?.isReconnect ? "正在重连终端..." : (startOptions?.auto ? "正在打开终端..." : "正在连接终端..."));
      options.onActivity(startOptions?.isReconnect ? `正在重连终端：${options.selectedServer?.name || options.serverId}` : `正在打开终端：${options.selectedServer?.name || options.serverId}`);
    });

    socket.addEventListener("message", (event) => {
      if (socketRef.current !== socket) {
        return;
      }

      try {
        const payload = JSON.parse(String(event.data)) as {
          type?: "ready" | "output" | "stderr" | "closed" | "error" | "detached";
          chunk?: string;
          message?: string;
          sessionId?: string;
          resumed?: boolean;
        };

        if (payload.type === "error") {
          setConnected(false);
          if (payload.message === "终端尚未连接。") {
            options.onStatus("正在连接终端...");
            return;
          }
          options.onStatus(`终端失败：${payload.message || "未知错误"}`);
          options.onActivity(`终端失败：${payload.message || "未知错误"}`);
          return;
        }

        if (payload.type === "closed") {
          setConnected(false);
          options.onStatus("终端已关闭。");
          options.onActivity("终端已关闭。");
          return;
        }

        if (payload.type === "detached") {
          setConnected(false);
          return;
        }

        if (payload.type === "ready") {
	          if (payload.sessionId) {
	            activeSessionIdRef.current = payload.sessionId;
	            options.onSessionIdChange?.(payload.sessionId);
	          }
	          terminalReadyRef.current = true;
          setConnected(true);
          retryCountRef.current = 0;
          setRetryCount(0);
          if (payload.resumed) {
            terminal.clear();
            colorizerRef.current?.disposeAll();
          }
          if (payload.chunk) {
            terminalReadyRef.current = true;
            /* 回放历史（含 resumed 重放的 transcript）：走回放窗口，屏蔽自动应答回传 */
            writeReplayChunk(terminal, payload.chunk);
            settleTerminalViewport();
          }
          options.onStatus(
            looksLikeJumpServer(options.selectedServer)
              ? "终端已连接，可直接输入 /关键字 或资产编号。"
              : "终端已连接，支持 Tab 补全、方向键历史。"
          );
          options.onActivity(`终端已连接：${options.selectedServer?.name || options.serverId}`);
          terminal.focus();
          scheduleFit([0, 16, 80, 180, 320]);
          syncResizeToSocket();
          terminal.scrollToBottom();
          return;
        }

        if (payload.chunk) {
          /* 实时输出同样可能夹带查询序列（部分 shell/程序启动时会探测终端能力）。
             仅在真正含查询时才开窗口：平铺输出照常直写，不引入额外延迟。 */
          if (containsTerminalQuery(payload.chunk)) {
            writeReplayChunk(terminal, payload.chunk);
          } else {
            terminal.write(payload.chunk);
          }
          settleTerminalViewport();
          if (!connected) {
            setConnected(true);
          }
        }
      } catch (error) {
        options.onStatus(`终端解析失败：${error instanceof Error ? error.message : "未知错误"}`);
      }
    });

    socket.addEventListener("close", () => {
      if (socketRef.current !== socket) {
        return;
      }

      if (socketRef.current === socket) {
        socketRef.current = null;
      }

      if (expectedCloseRef.current) {
        expectedCloseRef.current = false;
        return;
      }

	      setConnected(false);
	      terminalReadyRef.current = false;
	      scheduleReconnect();
    });
  }

  function focusTerminal() {
    terminalRef.current?.focus();
  }

  function focusTerminalSoon() {
    window.requestAnimationFrame(() => {
      terminalRef.current?.focus();
    });
  }

  function fitTerminal() {
    scheduleFit([0, 16, 64, 140, 260]);
    if (followOutputRef.current) {
      terminalRef.current?.scrollToBottom();
    }
  }

  /**
   * 跨窗口安全的手动重排（PiP 弹出场景专用，2026-10-04）：
   * DOM 搬入 PiP 窗口后，addon-fit 的 proposeDimensions 读取主 window 上下文的
   * 计算样式会失效 → fit() 静默 return，xterm 列数停留在弹出前的窄列数。
   * 这里绕过 fit 插件：直接量 PiP 内容器尺寸 + 用渲染器已缓存的字符单元尺寸
   * 手动 terminal.resize()（渲染画布在 PiP document 中仍可正常绘制）。
   */
  function resizeToContainer() {
    const terminal = terminalRef.current;
    const container = containerRef.current;
    if (!terminal || !container || !terminal.element) {
      console.info("[slc-pip] resizeToContainer skip: no terminal/container/element", {
        hasTerminal: !!terminal, hasContainer: !!container, hasElement: !!terminal?.element,
      });
      return false;
    }
    const core = (terminal as unknown as { _core?: { _renderService?: { dimensions?: { css?: { cell?: { width?: number; height?: number } } } } } })._core;
    const cellW = core?._renderService?.dimensions?.css?.cell?.width;
    const cellH = core?._renderService?.dimensions?.css?.cell?.height;
    const availW = container.clientWidth;
    const availH = container.clientHeight;
    if (!cellW || !cellH || cellW <= 0 || cellH <= 0) {
      /* 字符单元尺寸不可读（渲染器未就绪）→ 交给 fit 插件兜底 */
      console.info("[slc-pip] resizeToContainer: cell dims unreadable → fit fallback", { availW, availH });
      fitAddonRef.current?.fit();
      syncResizeToSocket();
      return true;
    }
    if (availW < MIN_TERMINAL_FIT_WIDTH || availH < MIN_TERMINAL_FIT_HEIGHT) {
      console.info("[slc-pip] resizeToContainer skip: container too small", { availW, availH });
      return false;
    }
    /* .xterm-container 无内边距（v2 §日志区 padding 落在 .xterm 上，忽略不计） */
    const cols = Math.max(2, Math.floor(availW / cellW));
    const rows = Math.max(2, Math.floor(availH / cellH));
    const changed = cols !== terminal.cols || rows !== terminal.rows;
    console.info("[slc-pip] resizeToContainer", { availW, availH, cellW, cellH, cols, rows, changed, oldCols: terminal.cols, oldRows: terminal.rows });
    if (changed) {
      terminal.resize(cols, rows);
    }
    syncResizeToSocket();
    return true;
  }

  function getSelection(): string {
    const terminal = terminalRef.current;
    if (!terminal) {
      return "";
    }
    /* 以 xterm 原生 `getSelection()` 为准（它就是选区权威文本，按行 trimRight、换行规则与终端一致）。
       仅当原生返回空（极少数渲染器状态未刷新）时，才回退用 buffer 重建兜底 ——
       此前是「谁长用谁」，一旦重建坐标错位（见 rebuildSelectionFromBuffer 注释）反而会
       用错位的长串盖掉正确文本，是本次复制内容错乱的直接放大器。 */
    const selectedText = terminal.getSelection();
    if (selectedText) {
      return selectedText;
    }
    return rebuildSelectionFromBuffer(terminal);
  }

  function clearSelection() {
    terminalRef.current?.clearSelection();
  }

  function pasteToTerminal(text: string) {
    clearPendingInput();
    const socket = socketRef.current;
    if (socket?.readyState !== WebSocket.OPEN || !text) {
      focusTerminalSoon();
      return;
    }

    const chunks: string[] = [];
    for (let index = 0; index < text.length; index += TERMINAL_INPUT_CHUNK_SIZE) {
      chunks.push(text.slice(index, index + TERMINAL_INPUT_CHUNK_SIZE));
    }
    pendingInputChunksRef.current = chunks;

    const sendNextChunk = () => {
      const activeSocket = socketRef.current;
      if (activeSocket?.readyState !== WebSocket.OPEN) {
        clearPendingInput();
        return;
      }
      const next = pendingInputChunksRef.current.shift();
      if (!next) {
        pendingInputTimerRef.current = null;
        return;
      }
      activeSocket.send(JSON.stringify({ action: "input", sessionId: activeSessionIdRef.current || undefined, data: next }));
      if (pendingInputChunksRef.current.length > 0) {
        pendingInputTimerRef.current = window.setTimeout(sendNextChunk, TERMINAL_INPUT_CHUNK_DELAY_MS);
      } else {
        pendingInputTimerRef.current = null;
      }
    };

    sendNextChunk();
    focusTerminalSoon();
  }

  return {
    connected,
    retryCount,
    containerRef,
    startTerminal,
    stopTerminal,
    focusTerminal,
    focusTerminalSoon,
    fitTerminal,
    resizeToContainer,
    getSelection,
    clearSelection,
    pasteToTerminal,
  };
}
