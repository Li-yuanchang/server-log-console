import { useEffect, useMemo, useState, type Dispatch, type SetStateAction } from "react";
/** 终端配色 / 背景 / 纹理的类型与预设集中在 semantic-tokens，
    这里只引类型，避免再做一份联合类型副本（2026-10-28 去重：原先把
    "none" | "aurora" | ... 硬编码在 5 处，每加一张背景图都要挨个改）。 */
import { TERMINAL_BACKDROPS, type TerminalBackdrop } from "./semantic-tokens.js";

export type UiDensity = "compact" | "comfortable";
export type UiMotionMode = "normal" | "reduced";
export type AiSpriteStyle = "fireball" | "null-signal" | "bsod";
export type UiFontFamily = "geist" | "pingfang" | "microsoft-yahei" | "simsun" | "system";
/** S14：等宽字体族选项（日志 / 终端共用枚举，可各自独立选择） */
export type MonoFontFamily = "geist-mono" | "sf-mono" | "menlo" | "consolas" | "system-mono";
/** S14：水印作用范围（原型 1143-1168「日志/预览区 / 全局」） */
export type UiWatermarkScope = "content" | "global";

/* ============================================================
   主题系统（2026-10 定稿，对齐原型 T1-T5 / 设置中心重设计方案）
   - 8 套内置主题（4 色彩族 × 浅/深成对），强调色随主题走
   - toneMode（跟随系统/浅色/深色）：跟随系统时在同族内切换变体
   - 背景层 8 种（独立于主题的一层；非纯色下面板半透明 + 毛玻璃）
   - 终端配色 8 款（独立槽位，映射 xterm ITheme）
   - 强调色覆盖（高级；null = 跟随主题）
   ============================================================ */

export type UiThemePreset =
  | "geist" | "carbon" | "steel" | "slate" | "sand" | "espresso" | "cal" | "ink"
  | "sage" | "graphite";
export type UiToneMode = "system" | "light" | "dark";
export type UiBackgroundLayer =
  | "solid" | "aurora" | "linear" | "grid" | "dots" | "diag" | "noise" | "image";
/** 终端配色：follow = 底色/文字跟随 UI 主题（ANSI 用默认控制台色），其余为自带底色的深色方案。
    「日光」浅色方案已移除（2026-10-24）：与背景跟随主题架构冲突，深浅主题下均不可读。 */
export type TerminalColorSchemeId =
  | "follow" | "console" | "tokyo" | "mocha" | "dracula" | "nord" | "rose" | "solar"
  /* 2026-10-27 科技感主题包：每套同时定义终端深色 + 日志浅色底，
     切视图时两端色调一致、语义色同步（见 semantic-tokens.ts） */
  | "sage" | "space" | "aurora" | "neon" | "charcoal" | "moss";
/** 终端光标样式：对齐 VRC「光标样式」三档（块 / 竖线 / 下划线） */
export type TerminalCursorStyle = "block" | "bar" | "underline";

export type ThemePresetFamily = "neutral" | "cool" | "warm" | "mono" | "sage";

export type ThemePreset = {
  id: UiThemePreset;
  name: string;
  fam: ThemePresetFamily;
  tone: "light" | "dark";
  desc: string;
  /** token 组：与 theme-modern.css .ui-theme-<id> 块一一对应 */
  v: {
    bg: string; panel: string; muted: string;
    ink: string; soft: string; mut: string;
    line: string; lineS: string;
    accent: string;
    shell: string; shellInk: string;
  };
  /** 该主题语义色（日志等级 / 状态点），深色主题单独给值 */
  sem: { green: string; red: string; amber: string };
};

/** 8 套内置主题（用户在「主题选款-本系统风格」中确认的定稿）。
 *
 * ── 2026-10-28 全站暖灰化 ──
 * 用户反馈「灰不拉几、冷色调、没档次」。量化诊断（对截图取色统计）：
 *   改造前 geist 的 panel 是纯白 #ffffff（饱和度 0.00 / 色相 0°）——
 *   中性色是「死灰」，一点色温都没有；而 accent 却是 #0070f3（饱和度 1.00）。
 *   中性 0.00 ↔ 强调 1.00 的饱和落差，视觉上既刺眼又空洞。
 * 对照 VRC 默认主题：panel #fbfbf7（饱和 0.33 / 色相 60°）、
 *   border #d9ded0（0.18 / 81°）、accent #426b57（0.24 / 151°）——
 *   整套落在 60–150° 的暖灰绿家族，饱和度克制在 0.2–0.35。
 *   这才是「有档次」的物理成因：灰里有温度，强调色不抢戏。
 *
 * 改造原则（所有 10 套主题统一执行，保留各自性格）：
 *   ① 浅色 panel 由纯白 → 同族微暖白；深色底同样带同族色相，不留纯灰
 *   ② 中性色（ink/soft/mut/line/lineS）统一带同族色相，饱和度 0.04–0.20
 *   ③ accent 饱和度从 0.8–1.0 压到 0.30–0.50，不再刺眼
 *   ④ 语义色（green/red/amber）同步降饱和，与新基调协调
 */
export const THEME_PRESETS: ThemePreset[] = [
  { id: "geist", name: "晨白", fam: "neutral", tone: "light", desc: "近白画布 · 微暖中性灰",
    v: { bg: "#f7f7f4", panel: "#fcfcf8", muted: "#f0f0ec", ink: "#1c1e1a", soft: "#5f635c", mut: "#8b8f86", line: "#e2e3da", lineS: "#c9cbbf", accent: "#3b6b5a", shell: "#0a0a0a", shellInk: "#d7dde5" },
    sem: { green: "#22703f", red: "#b8433a", amber: "#96601c" } },
  { id: "carbon", name: "碳黑", fam: "neutral", tone: "dark", desc: "深色画布 · 暖石墨",
    v: { bg: "#121411", panel: "#191c17", muted: "#1f231d", ink: "#eceee7", soft: "#a8ac9f", mut: "#7c8172", line: "#2e332a", lineS: "#434a3c", accent: "#5fa88a", shell: "#050605", shellInk: "#d7dde5" },
    sem: { green: "#4ade80", red: "#f87171", amber: "#fbbf24" } },
  { id: "steel", name: "钢青", fam: "cool", tone: "light", desc: "冷灰蓝 · 降饱和工程感",
    v: { bg: "#f5f7f7", panel: "#fbfcfc", muted: "#eef1f1", ink: "#1b232b", soft: "#57646d", mut: "#7f8d96", line: "#dfe5e7", lineS: "#c5ced2", accent: "#3f6c86", shell: "#0a0a0a", shellInk: "#d7dde5" },
    sem: { green: "#22703f", red: "#b8433a", amber: "#96601c" } },
  { id: "slate", name: "深钢", fam: "cool", tone: "dark", desc: "深蓝灰 · 冷静技术流",
    v: { bg: "#101820", panel: "#16202a", muted: "#121b23", ink: "#e0e7ec", soft: "#8d9aa4", mut: "#6b7883", line: "#243140", lineS: "#354556", accent: "#5b93b8", shell: "#070d12", shellInk: "#cbd5e1" },
    sem: { green: "#4ade80", red: "#f87171", amber: "#fbbf24" } },
  { id: "sand", name: "暖砂", fam: "warm", tone: "light", desc: "暖灰米调 · 克制的琥珀",
    v: { bg: "#f8f6f1", panel: "#fbf9f3", muted: "#f1ede5", ink: "#211d18", soft: "#665e52", mut: "#918777", line: "#e5dfd2", lineS: "#cfc5b2", accent: "#7d5a22", shell: "#0a0a0a", shellInk: "#d7dde5" },
    sem: { green: "#41693d", red: "#9a4a3e", amber: "#96601c" } },
  { id: "espresso", name: "暖深", fam: "warm", tone: "dark", desc: "暖褐深色 · 沉稳",
    v: { bg: "#1e1a16", panel: "#282320", muted: "#231f19", ink: "#f2efe9", soft: "#b5ada2", mut: "#847a6f", line: "#363029", lineS: "#4c443a", accent: "#c98a3f", shell: "#130f0c", shellInk: "#e7e1da" },
    sem: { green: "#4ade80", red: "#f87171", amber: "#fbbf24" } },
  { id: "cal", name: "纯白", fam: "mono", tone: "light", desc: "纯白极简 · 微暖黑强调",
    v: { bg: "#fbfbf9", panel: "#fdfdfb", muted: "#f4f4f1", ink: "#1c1c1a", soft: "#616159", mut: "#8b8b82", line: "#e4e4df", lineS: "#cacac2", accent: "#2a2a26", shell: "#0a0a0a", shellInk: "#d7dde5" },
    sem: { green: "#22703f", red: "#b8433a", amber: "#96601c" } },
  { id: "ink", name: "墨", fam: "mono", tone: "dark", desc: "深黑白 · 最高对比",
    v: { bg: "#0d0d0c", panel: "#1a1a18", muted: "#131312", ink: "#faf9f5", soft: "#a3a29b", mut: "#72716a", line: "#282825", lineS: "#403f3a", accent: "#f0efe9", shell: "#050505", shellInk: "#d7dde5" },
    sem: { green: "#4ade80", red: "#f87171", amber: "#fbbf24" } },
  /* ── 石墨青族（2026-10-20，取自 VRC 默认主题「石墨青」）──
     用户反馈「顶部线条加粗扎眼、按 VRC 配色来」：实测 SLC 的线条本就是 1px，
     扎眼的真正原因是 panel 用纯白 #ffffff 配中性灰线 #e7e7e7（白→灰硬过渡）；
     VRC 用微暖白 #fbfbf7 配「暖灰绿」线 #d9ded0，线融入整体色调而不跳。
     故这不是「把线改细」，而是整族色调换成低饱和灰绿。 */
  { id: "sage", name: "石墨青", fam: "sage", tone: "light", desc: "VRC 默认 · 低饱和灰绿，长时间看资源不累眼",
    v: { bg: "#f5f6f2", panel: "#fbfbf7", muted: "#eef1e8", ink: "#27302a", soft: "#747b70", mut: "#92988d", line: "#d9ded0", lineS: "#b8c2ae", accent: "#426b57", shell: "#0f1310", shellInk: "#d6ddd8" },
    sem: { green: "#477a45", red: "#a5483d", amber: "#b77935" } },
  { id: "graphite", name: "石墨夜", fam: "sage", tone: "dark", desc: "VRC 深色 · 石墨底 + 同族灰绿",
    v: { bg: "#171a19", panel: "#202521", muted: "#29312b", ink: "#e7ebe6", soft: "#a7b0a8", mut: "#7f8981", line: "#39433b", lineS: "#59665c", accent: "#73b59a", shell: "#0d100e", shellInk: "#d6ddd8" },
    sem: { green: "#7fcf91", red: "#d36c7b", amber: "#d49a51" } },
];

const THEME_PRESET_IDS = THEME_PRESETS.map((t) => t.id);
const FAMILY_LIGHT: Record<ThemePresetFamily, UiThemePreset> = {
  neutral: "geist", cool: "steel", warm: "sand", mono: "cal", sage: "sage",
};
const FAMILY_DARK: Record<ThemePresetFamily, UiThemePreset> = {
  neutral: "carbon", cool: "slate", warm: "espresso", mono: "ink", sage: "graphite",
};

/** 背景层（独立于主题的一层）。视觉实现全部在 theme-modern.css 的 .ui-bg-* 块。 */
export const BG_LAYERS: { id: UiBackgroundLayer; name: string; desc: string }[] = [
  { id: "solid", name: "纯色", desc: "使用主题自身底色，最干净" },
  { id: "aurora", name: "极光光晕", desc: "径向光晕 · 原 mist/paper 同款机制（默认）" },
  { id: "linear", name: "线性渐变", desc: "135° 双端渐变" },
  { id: "grid", name: "网格线", desc: "1px 方格 · 工程/蓝图感" },
  { id: "dots", name: "点阵", desc: "圆点网格 · 轻量纸感" },
  { id: "diag", name: "斜纹", desc: "45° 斜线 · 硬朗" },
  { id: "noise", name: "噪点", desc: "细噪点 · 磨砂质感" },
  { id: "image", name: "图片·磨砂", desc: "自定义图片 + 遮罩亮度 + 背景模糊" },
];

/** 终端配色（独立槽位）。colors = xterm ITheme 所需（含 ANSI 16 色，取自各官方配色）。 */
export type TerminalColorScheme = {
  id: TerminalColorSchemeId;
  name: string;
  desc: string;
  grad: [string, string, string, string];
  /** 配套的日志预览浅色底 + 语义色（2026-10-27）：与终端深色底成对给出。
      保证切视图时两端视觉同源、语义色一致（同一个 ERROR 是同一个色相）。
      未定义时沿用当前 UI 主题背景与全局 --red/--amber。 */
  logSurface?: {
    background: string;
    foreground: string;
    muted: string;
    line: string;
    /** 日志侧语义色（浅底适配，低明度） */
    error?: string;
    warning?: string;
    exception?: string;
    fatal?: string;
  };
  theme: {
    background: string; foreground: string; cursor: string; cursorAccent: string;
    selectionBackground: string;
    black: string; red: string; green: string; yellow: string;
    blue: string; magenta: string; cyan: string; white: string;
    brightBlack: string; brightRed: string; brightGreen: string; brightYellow: string;
    brightBlue: string; brightMagenta: string; brightCyan: string; brightWhite: string;
  };
};

export const TERMINAL_SCHEMES: TerminalColorScheme[] = [
  { id: "console", name: "控制台", desc: "默认近黑 · one-dark 系", grad: ["#0a0a0a", "#7ec8e3", "#98c379", "#e06c75"],
    theme: { background: "#0a0a0a", foreground: "#d7dde5", cursor: "#ededed", cursorAccent: "#0a0a0a", selectionBackground: "#1e5a94",
      black: "#282c34", red: "#e06c75", green: "#98c379", yellow: "#e5c07b", blue: "#61afef", magenta: "#c678dd", cyan: "#56b6c2", white: "#abb2bf",
      brightBlack: "#5c6b7a", brightRed: "#e06c75", brightGreen: "#98c379", brightYellow: "#e5c07b", brightBlue: "#61afef", brightMagenta: "#c678dd", brightCyan: "#56b6c2", brightWhite: "#ffffff" } },
  { id: "tokyo", name: "Tokyo Night", desc: "与「碳黑/夜幕」气质同源", grad: ["#1a1b26", "#7aa2f7", "#9ece6a", "#f7768e"],
    theme: { background: "#1a1b26", foreground: "#c0caf5", cursor: "#c0caf5", cursorAccent: "#1a1b26", selectionBackground: "#2f5fa8",
      black: "#32344a", red: "#f7768e", green: "#9ece6a", yellow: "#e0af68", blue: "#7aa2f7", magenta: "#bb9af7", cyan: "#7dcfff", white: "#a9b1d6",
      brightBlack: "#444b6a", brightRed: "#ff7a93", brightGreen: "#b9f27c", brightYellow: "#ff9e64", brightBlue: "#7da6ff", brightMagenta: "#bb9af7", brightCyan: "#0db9d7", brightWhite: "#c0caf5" } },
  { id: "mocha", name: "Catppuccin", desc: "Mocha 柔和派", grad: ["#1e1e2e", "#89b4fa", "#a6e3a1", "#f38ba8"],
    theme: { background: "#1e1e2e", foreground: "#cdd6f4", cursor: "#f5e0dc", cursorAccent: "#1e1e2e", selectionBackground: "#6b7ab8",
      black: "#45475a", red: "#f38ba8", green: "#a6e3a1", yellow: "#f9e2af", blue: "#89b4fa", magenta: "#f5c2e7", cyan: "#94e2d5", white: "#bac2de",
      brightBlack: "#585b70", brightRed: "#f38ba8", brightGreen: "#a6e3a1", brightYellow: "#f9e2af", brightBlue: "#89b4fa", brightMagenta: "#f5c2e7", brightCyan: "#94e2d5", brightWhite: "#a6adc8" } },
  { id: "dracula", name: "Dracula", desc: "经典高对比紫", grad: ["#282a36", "#bd93f9", "#50fa7b", "#ff5555"],
    theme: { background: "#282a36", foreground: "#f8f8f2", cursor: "#f8f8f0", cursorAccent: "#282a36", selectionBackground: "#5f6fa8",
      black: "#21222c", red: "#ff5555", green: "#50fa7b", yellow: "#f1fa8c", blue: "#bd93f9", magenta: "#ff79c6", cyan: "#8be9fd", white: "#bbbbbb",
      brightBlack: "#555555", brightRed: "#ff8787", brightGreen: "#69ff94", brightYellow: "#ffffa5", brightBlue: "#d6acff", brightMagenta: "#ff92df", brightCyan: "#a4ffff", brightWhite: "#ffffff" } },
  { id: "nord", name: "Nord", desc: "冷调北欧蓝灰", grad: ["#2e3440", "#88c0d0", "#a3be8c", "#bf616a"],
    theme: { background: "#2e3440", foreground: "#d8dee9", cursor: "#d8dee9", cursorAccent: "#2e3440", selectionBackground: "#5a7ba6",
      black: "#3b4252", red: "#bf616a", green: "#a3be8c", yellow: "#ebcb8b", blue: "#81a1c1", magenta: "#b48ead", cyan: "#88c0d0", white: "#e5e9f0",
      brightBlack: "#4c566a", brightRed: "#bf616a", brightGreen: "#a3be8c", brightYellow: "#ebcb8b", brightBlue: "#81a1c1", brightMagenta: "#b48ead", brightCyan: "#8fbcbb", brightWhite: "#eceff4" } },
  { id: "rose", name: "Rosé Pine", desc: "低饱和玫瑰紫", grad: ["#191724", "#c4a7e7", "#9ccfd8", "#eb6f92"],
    theme: { background: "#191724", foreground: "#e0def4", cursor: "#e0def4", cursorAccent: "#191724", selectionBackground: "#6a5a8f",
      black: "#26233a", red: "#eb6f92", green: "#31748f", yellow: "#f6c177", blue: "#9ccfd8", magenta: "#c4a7e7", cyan: "#ebbcba", white: "#e0def4",
      brightBlack: "#6e6a86", brightRed: "#eb6f92", brightGreen: "#31748f", brightYellow: "#f6c177", brightBlue: "#9ccfd8", brightMagenta: "#c4a7e7", brightCyan: "#ebbcba", brightWhite: "#e0def4" } },
  { id: "solar", name: "Solarized Dark", desc: "学术经典青金", grad: ["#002b36", "#268bd2", "#859900", "#dc322f"],
    theme: { background: "#002b36", foreground: "#93a1a1", cursor: "#93a1a1", cursorAccent: "#002b36", selectionBackground: "#1f7a8c",
      black: "#073642", red: "#dc322f", green: "#859900", yellow: "#b58900", blue: "#268bd2", magenta: "#d33682", cyan: "#2aa198", white: "#eee8d5",
      brightBlack: "#002b36", brightRed: "#cb4b16", brightGreen: "#586e75", brightYellow: "#657b83", brightBlue: "#839496", brightMagenta: "#6c71c4", brightCyan: "#93a1a1", brightWhite: "#fdf6e3" } },

  /* ── 科技感主题包（2026-10-27）──
     每套都是「终端深色 + 日志浅色」成对定义：
     · 背景低饱和只做氛围，语义色（ERROR/WARN/FATAL）是唯一高声量的元素
     · logSurface 保证切到日志预览时色调同源，不出现一冷一暖的割裂 */
  { id: "sage", name: "石墨青", desc: "低饱和灰绿 · 默认 · 长时间看不累", grad: ["#0f1310", "#7fcf91", "#ffc86b", "#ff7b8a"],
    theme: { background: "#0f1310", foreground: "#d6ddd8", cursor: "#d6ddd8", cursorAccent: "#0f1310", selectionBackground: "#3f6b55",
      black: "#1c2420", red: "#ff7b8a", green: "#7fcf91", yellow: "#ffc86b", blue: "#7ec8e3", magenta: "#c4a7e7", cyan: "#73b59a", white: "#d6ddd8",
      brightBlack: "#4a554e", brightRed: "#ff9aa6", brightGreen: "#9ee0ad", brightYellow: "#ffd98f", brightBlue: "#9ed8ee", brightMagenta: "#d4bfef", brightCyan: "#8fc9b0", brightWhite: "#eef3ee" },
    logSurface: { background: "#fbfbf7", foreground: "#27302a", muted: "#92988d", line: "#d9ded0", error: "#a5483d", warning: "#b77935", exception: "#b45309", fatal: "#6d28d9" } },

  { id: "space", name: "深空蓝", desc: "冷调科技感 · 排障时 ERROR 一眼抓住", grad: ["#0a1020", "#5ee4a8", "#ffc86b", "#ff7b8a"],
    theme: { background: "#0a1020", foreground: "#c8d8ea", cursor: "#c8d8ea", cursorAccent: "#0a1020", selectionBackground: "#2a5f9e",
      black: "#131c2e", red: "#ff7b8a", green: "#5ee4a8", yellow: "#ffc86b", blue: "#6ba6ff", magenta: "#b18aff", cyan: "#5be3d8", white: "#c8d8ea",
      brightBlack: "#3d4d63", brightRed: "#ff9aa6", brightGreen: "#7ff0bd", brightYellow: "#ffd98f", brightBlue: "#8dbdff", brightMagenta: "#c8aaff", brightCyan: "#7dede3", brightWhite: "#e8f0fa" },
    logSurface: { background: "#f4f7fc", foreground: "#16243a", muted: "#6b7d92", line: "#d3dde9", error: "#c0392b", warning: "#a8710f", exception: "#b45309", fatal: "#6d28d9" } },

  { id: "aurora", name: "极光青", desc: "青绿主调 · 仪表盘感", grad: ["#07161a", "#4ee8d0", "#ffd166", "#ff6b81"],
    theme: { background: "#07161a", foreground: "#bfe4e8", cursor: "#bfe4e8", cursorAccent: "#07161a", selectionBackground: "#157f8f",
      black: "#0e2328", red: "#ff6b81", green: "#4ee8d0", yellow: "#ffd166", blue: "#57b8e8", magenta: "#b48ee8", cyan: "#4ee8d0", white: "#bfe4e8",
      brightBlack: "#375a60", brightRed: "#ff8b9c", brightGreen: "#6ef2dc", brightYellow: "#ffe08f", brightBlue: "#7acbee", brightMagenta: "#c8a8f0", brightCyan: "#6ef2dc", brightWhite: "#e0f6f8" },
    logSurface: { background: "#f2fafa", foreground: "#0d2428", muted: "#5f8085", line: "#cde5e5", error: "#c62828", warning: "#b07d00", exception: "#b45309", fatal: "#6d28d9" } },

  { id: "neon", name: "暗紫霓虹", desc: "紫底霓虹粉 · 好看但长时间易累", grad: ["#140f22", "#6ee7d0", "#ffd93d", "#ff6b9d"],
    theme: { background: "#140f22", foreground: "#d4cbe8", cursor: "#d4cbe8", cursorAccent: "#140f22", selectionBackground: "#6a4d9e",
      black: "#1e1833", red: "#ff6b9d", green: "#6ee7d0", yellow: "#ffd93d", blue: "#7aa2f7", magenta: "#c4a7e7", cyan: "#6ee7d0", white: "#d4cbe8",
      brightBlack: "#4a3d63", brightRed: "#ff8bb3", brightGreen: "#8ff0dd", brightYellow: "#ffe680", brightBlue: "#9bb8fa", brightMagenta: "#d4bfef", brightCyan: "#8ff0dd", brightWhite: "#eee8f8" },
    logSurface: { background: "#f6f3fc", foreground: "#1f1633", muted: "#7a6b95", line: "#ddd4e9", error: "#b3245c", warning: "#8a6800", exception: "#b45309", fatal: "#6d28d9" } },

  { id: "charcoal", name: "炭黑中性", desc: "纯灰阶 · 只让语义色出声 · 最不抢内容", grad: ["#0a0a0a", "#a3e635", "#fbbf24", "#f87171"],
    theme: { background: "#0a0a0a", foreground: "#e0e0e0", cursor: "#e0e0e0", cursorAccent: "#0a0a0a", selectionBackground: "#4a4a4a",
      black: "#1a1a1a", red: "#f87171", green: "#a3e635", yellow: "#fbbf24", blue: "#60a5fa", magenta: "#c084fc", cyan: "#22d3ee", white: "#e0e0e0",
      brightBlack: "#4a4a4a", brightRed: "#fca5a5", brightGreen: "#bef264", brightYellow: "#fcd34d", brightBlue: "#93c5fd", brightMagenta: "#d8b4fe", brightCyan: "#67e8f9", brightWhite: "#f5f5f5" },
    logSurface: { background: "#ffffff", foreground: "#171717", muted: "#8a8a8a", line: "#e5e5e5", error: "#b91c1c", warning: "#92400e", exception: "#b45309", fatal: "#7c3aed" } },

  { id: "moss", name: "墨绿护眼", desc: "深墨绿底 · 夜间排障眼睛最省力", grad: ["#19251f", "#8fe3a8", "#ffce6b", "#ff8a80"],
    theme: { background: "#19251f", foreground: "#d0ded3", cursor: "#d0ded3", cursorAccent: "#19251f", selectionBackground: "#2d6b52",
      black: "#14201b", red: "#ff8a80", green: "#8fe3a8", yellow: "#ffce6b", blue: "#6db3d8", magenta: "#b39ddb", cyan: "#6ee7d0", white: "#cde0d4",
      brightBlack: "#3d5048", brightRed: "#ffa89f", brightGreen: "#a8f0bc", brightYellow: "#ffdf9f", brightBlue: "#8ecbe8", brightMagenta: "#c8b6e8", brightCyan: "#8ff0dd", brightWhite: "#e8f5ec" },
    logSurface: { background: "#f4f8f4", foreground: "#15261b", muted: "#68806f", line: "#d5e3d8", error: "#a83232", warning: "#8a6a12", exception: "#b45309", fatal: "#6d28d9" } },
];

/** WCAG 相对亮度 → on-accent：黑/白中取对比度更高者（禁用亮度阈值法，历史 bug 见方案文档 3.3）。 */
function relativeLuminance(hex: string): number {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  const n = parseInt(full, 16);
  const channel = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}
export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
export function onAccentColor(accent: string): string {
  return contrastRatio("#ffffff", accent) >= contrastRatio("#141414", accent) ? "#ffffff" : "#141414";
}
/** hover 色：浅色系压深、深色系提亮（与原型 accentHover 一致） */
export function accentHoverColor(accent: string, dark: boolean): string {
  return dark
    ? `color-mix(in srgb, ${accent} 82%, #ffffff)`
    : `color-mix(in srgb, ${accent} 86%, #000000)`;
}
export function accentSoftColor(accent: string): string {
  return `color-mix(in srgb, ${accent} 8%, transparent)`;
}

/** toneMode + 系统明暗 → 同族内的具体主题。 */
export function resolveThemePreset(preset: UiThemePreset, toneMode: UiToneMode, systemDark: boolean): ThemePreset {
  const base = THEME_PRESETS.find((t) => t.id === preset) ?? THEME_PRESETS[0];
  if (toneMode === "light") return THEME_PRESETS.find((t) => t.id === FAMILY_LIGHT[base.fam]) ?? base;
  if (toneMode === "dark") return THEME_PRESETS.find((t) => t.id === FAMILY_DARK[base.fam]) ?? base;
  return systemDark
    ? THEME_PRESETS.find((t) => t.id === FAMILY_DARK[base.fam]) ?? base
    : THEME_PRESETS.find((t) => t.id === FAMILY_LIGHT[base.fam]) ?? base;
}

export type UiThemeAPI = {
  uiTheme: "classic" | "modern";
  setUiTheme: (theme: "classic" | "modern") => void;
  uiDensity: UiDensity;
  setUiDensity: (density: UiDensity) => void;
  /** 主题（族基选）；点击具体主题卡时同时把 toneMode 固定到该主题明暗 */
  uiThemePreset: UiThemePreset;
  setUiThemePreset: (preset: UiThemePreset) => void;
  uiToneMode: UiToneMode;
  setUiToneMode: (mode: UiToneMode) => void;
  /** 系统当前明暗（matchMedia 实时） */
  systemDark: boolean;
  /** 按 toneMode 解析后的生效主题（类名/缩略图/设置 UI 都用它） */
  resolvedTheme: ThemePreset;
  /** 背景层（独立于主题） */
  uiBackground: UiBackgroundLayer;
  setUiBackground: (layer: UiBackgroundLayer) => void;
  /** 空态舞台氛围（2026-11-12）：solid=与界面同底（默认）；paper=细纸纹；aurora=流动极光（实验） */
  uiEmptyStage: "solid" | "paper" | "aurora";
  setUiEmptyStage: (value: "solid" | "paper" | "aurora") => void;
  /** 图片背景层的遮罩亮度(%) 与模糊(px) */
  uiImgOverlay: number;
  setUiImgOverlay: (value: number) => void;
  uiImgBlur: number;
  setUiImgBlur: (value: number) => void;
  /** 自定义背景图片（file:// / https / dataURI） */
  customBackgroundImage: string;
  setCustomBackgroundImage: (value: string) => void;
  /** 终端配色（独立槽位） */
  uiTerminalScheme: TerminalColorSchemeId;
  setUiTerminalScheme: (scheme: TerminalColorSchemeId) => void;
  /** 终端行高倍率（1.0~2.4，xterm lineHeight）。参考 VRC「行高」步进器。 */
  terminalLineHeight: number;
  /* 背景纹理已退役（2026-11-12）：状态与持久化一并移除 */
  /** 背景图预设（2026-10-27）：纯 CSS 生成的氛围光效 */
  terminalBackdrop: TerminalBackdrop;
  /** 背景图强度 0~100 */
  terminalBackdropIntensity: number;
  setTerminalLineHeight: (value: number) => void;
  setTerminalBackdrop: (value: TerminalBackdrop) => void;
  setTerminalBackdropIntensity: (value: number) => void;
  /** 终端光标样式（xterm cursorStyle）。参考 VRC「光标样式」三档。 */
  terminalCursorStyle: TerminalCursorStyle;
  setTerminalCursorStyle: (style: TerminalCursorStyle) => void;
  /** 终端光标闪烁（xterm cursorBlink）。参考 VRC「光标闪烁」开关。 */
  terminalCursorBlink: boolean;
  setTerminalCursorBlink: (value: boolean) => void;
  /** 强调色覆盖（null = 跟随主题；入口在外观节） */
  uiAccentOverride: string | null;
  setUiAccentOverride: (accent: string | null) => void;
  uiFontFamily: UiFontFamily;
  setUiFontFamily: (fontFamily: UiFontFamily) => void;
  logFontSize: number;
  setLogFontSize: (size: number) => void;
  terminalFontSize: number;
  setTerminalFontSize: (size: number) => void;
  /** 界面字号（--fs-* 梯度基准，12~18）：设置中心可调，驱动全套界面字号 token */
  uiFontSize: number;
  setUiFontSize: (size: number) => void;
  logFontFamily: MonoFontFamily;
  setLogFontFamily: (family: MonoFontFamily) => void;
  terminalFontFamily: MonoFontFamily;
  setTerminalFontFamily: (family: MonoFontFamily) => void;
  motionMode: UiMotionMode;
  setMotionMode: (mode: UiMotionMode) => void;
  aiSpriteStyle: AiSpriteStyle;
  setAiSpriteStyle: (style: AiSpriteStyle) => void;
  dynamicBackground: boolean;
  setDynamicBackground: (value: boolean) => void;
  watermarkEnabled: boolean;
  setWatermarkEnabled: (value: boolean) => void;
  watermarkTemplate: string;
  setWatermarkTemplate: (value: string) => void;
  watermarkOpacity: number;
  setWatermarkOpacity: (value: number) => void;
  watermarkScope: UiWatermarkScope;
  setWatermarkScope: (scope: UiWatermarkScope) => void;
  activityPanelVisible: boolean;
  setActivityPanelVisible: Dispatch<SetStateAction<boolean>>;
  resetUiPreferences: () => void;
};

const DEFAULT_UI_THEME = "modern" as const;
const DEFAULT_UI_DENSITY: UiDensity = "compact";
/* 默认主题（2026-10-20 由 geist → sage）：用户反馈「顶部线条加粗扎眼，按 VRC 配色来」。
   SLC 线条实测本就是 1px，扎眼源于「纯白 panel + 中性灰线」的硬过渡；VRC 石墨青用
   「微暖白 #fbfbf7 + 暖灰绿线 #d9ded0」，线融入整体色调。故默认换成石墨青。 */
const DEFAULT_UI_THEME_PRESET: UiThemePreset = "sage";
const DEFAULT_UI_TONE_MODE: UiToneMode = "system";
/* 默认背景层（2026-10-19 由 aurora → solid）：
   aurora 是顶部蓝紫径向光晕，用户多次反馈「渐变色看着太花了」「AI 公式化」。
   改为 solid（直接用主题自身底色，最干净），aurora 仍可在设置中心选用。 */
const DEFAULT_UI_BACKGROUND: UiBackgroundLayer = "solid";
const DEFAULT_UI_TERMINAL_SCHEME: TerminalColorSchemeId = "follow";
const DEFAULT_CUSTOM_BACKGROUND_IMAGE = "";
const DEFAULT_UI_IMG_OVERLAY = 30;
const DEFAULT_UI_IMG_BLUR = 6;
const DEFAULT_UI_FONT_FAMILY: UiFontFamily = "geist";
const DEFAULT_LOG_FONT_SIZE = 12;
/* 终端独立于界面字号，大面积工作区以 14px 保证阅读舒适。 */
const DEFAULT_TERMINAL_FONT_SIZE = 14;
/* 终端行高 / 光标（参考 VRC「控制台外观」）。
   xterm 的 lineHeight 是「行高 = 字号 × 倍率」；默认 1.3 给密集输出留一点行间距。 */
const DEFAULT_TERMINAL_LINE_HEIGHT = 1.3;
const DEFAULT_TERMINAL_CURSOR_STYLE: TerminalCursorStyle = "bar";
const DEFAULT_TERMINAL_CURSOR_BLINK = true;
function shouldRefreshTerminalReadingDefaults(): boolean {
  return readLocalStorageValue("terminal-font-size-migrated-14-readable") !== "1"
    && readLocalStorageValue("terminal-font-size-migrated-12") === "1"
    && readLocalStorageValue("terminal-font-size") === "12"
    && readLocalStorageValue("terminal-line-height") === "120";
}
/* 界面字号（= --fs-base 梯度基准）：设置中心可调，联动全部 --fs-* token */
const DEFAULT_UI_FONT_SIZE = 12;

/**
 * 界面字号 → 全套 --fs-* 梯度。
 * 现行 7 档（默认 base=12）：2xs 11 / xs 12 / sm 12 / base 12 / md 13 / lg 14 / xl 16。
 * 较大的自定义字号按 base-3 / -2 / -1 / 0 / +1 / +2 / +4 递增，
 * 小字号档保持 11 / 12px 下限（title 兼容旧引用 = md）。
 * 用户改界面字号时整条梯度随动，保持层级关系不变。
 */
export function uiFontSizeVars(size: number): Record<string, string> {
  const px = (n: number) => `${n}px`;
  return {
    /* 下限必须等于文档法定默认值（style-architecture.md §10 / theme-modern.css :root）：
       --fs-2xs=11px、--fs-xs=12px。此前下限写成 10/11，界面字号=12 时
       12px 档被压成 11px、11px 档压成 10px，表头/树文字比主题小一档。 */
    "--fs-2xs": px(Math.max(11, size - 3)),
    "--fs-xs": px(Math.max(12, size - 2)),
    "--fs-sm": px(Math.max(12, size - 1)),
    "--fs-base": px(size),
    "--fs-md": px(size + 1),
    "--fs-lg": px(size + 2),
    "--fs-xl": px(size + 4),
    "--fs-title": px(size + 1),
  };
}
/** S14：等宽字体族默认值（与原 --mono 令牌一致） */
const DEFAULT_MONO_FONT_FAMILY: MonoFontFamily = "geist-mono";
const DEFAULT_WATERMARK_ENABLED = false;
const DEFAULT_WATERMARK_TEMPLATE = "{用户} · {主机} · {时间} 内部资料";
const DEFAULT_WATERMARK_OPACITY = 5;
const DEFAULT_WATERMARK_SCOPE: UiWatermarkScope = "content";
const DEFAULT_DYNAMIC_BACKGROUND = false;
const DEFAULT_AI_SPRITE_STYLE: AiSpriteStyle = "fireball";

/** S14：等宽字体族枚举 → 实际字体栈。日志区与终端共用映射，保证字形一致。 */
export function monoFontFamilyValue(value: MonoFontFamily): string {
  switch (value) {
    case "sf-mono":
      return '"SFMono-Regular", "SF Mono", Menlo, monospace';
    case "menlo":
      return 'Menlo, Monaco, "Courier New", monospace';
    case "consolas":
      return 'Consolas, "Liberation Mono", Menlo, monospace';
    case "system-mono":
      return 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    case "geist-mono":
    default:
      return '"Geist Mono", "SFMono-Regular", "Menlo", "Consolas", monospace';
  }
}
const DEFAULT_MOTION_MODE: UiMotionMode = "normal";
const DEFAULT_ACTIVITY_PANEL_VISIBLE = false;

function readLocalStorageValue(key: string): string {
  try {
    return localStorage.getItem(key) || "";
  } catch {
    return "";
  }
}

function clampPreferenceNumber(value: string, fallback: number, min: number, max: number): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, Math.round(parsed)));
}

/** S14 最小补充：空串必须回落到默认值（clampPreferenceNumber 会把 "" 当 0，导致默认被判到最小值）。 */
function readStoredNumber(key: string, fallback: number, min: number, max: number): number {
  const raw = readLocalStorageValue(key);
  if (raw === "") return fallback;
  return clampPreferenceNumber(raw, fallback, min, max);
}

function persistLocalStorageValue(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch { /* ignore */ }
}

/** 主题初始化：读新 key；没有则迁移旧 ui-surface（plain→晨白 / mist→钢青 / paper→暖砂 / custom→晨白）。 */
function initialThemePreset(): UiThemePreset {
  const value = readLocalStorageValue("ui-theme-preset");
  /* 一次性迁移（2026-10-20）：默认主题 geist → sage（VRC 石墨青）。
     旧默认值会在首次挂载时写入 localStorage，无法区分「从未改过」与「主动选过
     geist」。这里把 geist 统一迁到 sage；确实想留晨白的用户重新选一次即可
     （迁移标记写入后不再覆盖）。其余主题（carbon/steel/…）一律尊重用户选择。 */
  const migrated = readLocalStorageValue("ui-theme-preset-migrated") === "1";
  if (!migrated && value === "geist" && DEFAULT_UI_THEME_PRESET !== "geist") {
    return DEFAULT_UI_THEME_PRESET;
  }
  if (THEME_PRESET_IDS.includes(value as UiThemePreset)) return value as UiThemePreset;
  const legacySurface = readLocalStorageValue("ui-surface");
  if (legacySurface === "mist") return "steel";
  if (legacySurface === "paper") return "sand";
  return DEFAULT_UI_THEME_PRESET;
}

function systemPrefersDark(): boolean {
  try {
    return window.matchMedia?.("(prefers-color-scheme: dark)")?.matches ?? false;
  } catch {
    return false;
  }
}

export function useUiTheme(): UiThemeAPI {
  const [uiTheme, setUiThemeState] = useState<"classic" | "modern">(() => {
    return readLocalStorageValue("ui-theme") === "classic" ? "classic" : DEFAULT_UI_THEME;
  });
  const [uiDensity, setUiDensity] = useState<UiDensity>(() => {
    return readLocalStorageValue("ui-density") === "comfortable" ? "comfortable" : DEFAULT_UI_DENSITY;
  });
  const [uiThemePreset, setUiThemePresetState] = useState<UiThemePreset>(initialThemePreset);
  const [uiToneMode, setUiToneModeState] = useState<UiToneMode>(() => {
    const value = readLocalStorageValue("ui-tone-mode");
    return value === "light" || value === "dark" ? value : DEFAULT_UI_TONE_MODE;
  });
  const [systemDark, setSystemDark] = useState(systemPrefersDark);
  const [uiBackground, setUiBackground] = useState<UiBackgroundLayer>(() => {
    const value = readLocalStorageValue("ui-bg-layer");
    if (!BG_LAYERS.some((b) => b.id === value)) return DEFAULT_UI_BACKGROUND;
    /* 一次性迁移（2026-10-19）：默认层 aurora → solid。
       旧默认值会在首次挂载时被写入 localStorage，因此「从未改过」与「主动选过
       aurora」在存储上无法区分 —— 这里统一迁移一次；确实喜欢极光光晕的用户可在
       设置中心重新选中（之后带 migrated 标记，不再被覆盖）。 */
    const migrated = readLocalStorageValue("ui-bg-layer-migrated") === "1";
    if (!migrated && value === "aurora") return DEFAULT_UI_BACKGROUND;
    return value as UiBackgroundLayer;
  });
  /* 空态舞台氛围（2026-11-12）：默认 solid —— 极光作为 opt-in 实验项，
     用户显式选中才生效（大面积有色 wash 与白 chrome 的色差问题已由默认值规避） */
  const [uiEmptyStage, setUiEmptyStage] = useState<"solid" | "paper" | "aurora">(() => {
    const value = readLocalStorageValue("ui-empty-stage");
    return value === "aurora" || value === "paper" ? value : "solid";
  });
  const [uiImgOverlay, setUiImgOverlay] = useState(() => {
    return readStoredNumber("custom-image-overlay", DEFAULT_UI_IMG_OVERLAY, 0, 90);
  });
  const [uiImgBlur, setUiImgBlur] = useState(() => {
    return readStoredNumber("custom-image-blur", DEFAULT_UI_IMG_BLUR, 0, 24);
  });
  const [customBackgroundImage, setCustomBackgroundImage] = useState(() => {
    return readLocalStorageValue("custom-background-image") || DEFAULT_CUSTOM_BACKGROUND_IMAGE;
  });
  const [uiTerminalScheme, setUiTerminalScheme] = useState<TerminalColorSchemeId>(() => {
    const value = readLocalStorageValue("ui-terminal-scheme");
    /* 一次性迁移（2026-10-24）：「背景跟随主题」开关并入配色网格 —— 开关开启（默认）
       或原方案为「日光」（已移除）→ 统一迁到 follow 卡；用户主动关闭过跟随主题的
       保留原方案。迁移后写标记，不再覆盖。 */
    const migrated = readLocalStorageValue("terminal-scheme-migrated") === "1";
    if (!migrated) {
      const followFlag = readLocalStorageValue("terminal-bg-follow-theme");
      if (followFlag !== "off") return "follow";
      if (value === "daylight") return "follow";
      if (TERMINAL_SCHEMES.some((s) => s.id === value)) return value as TerminalColorSchemeId;
      return "follow";
    }
    return value === "follow" || TERMINAL_SCHEMES.some((s) => s.id === value)
      ? (value as TerminalColorSchemeId)
      : DEFAULT_UI_TERMINAL_SCHEME;
  });
  const [uiAccentOverride, setUiAccentOverrideState] = useState<string | null>(() => {
    const value = readLocalStorageValue("ui-accent-override");
    return /^#[0-9a-fA-F]{6}$/.test(value) ? value : null;
  });
  const [uiFontFamily, setUiFontFamily] = useState<UiFontFamily>(() => {
    const value = readLocalStorageValue("ui-font-family");
    return value === "pingfang" || value === "microsoft-yahei" || value === "simsun" || value === "system"
      ? value
      : DEFAULT_UI_FONT_FAMILY;
  });
  const [logFontSize, setLogFontSize] = useState(() => {
    /* 用 readStoredNumber：clampPreferenceNumber 会把空串当 0 压到最小值，默认值失效 */
    return readStoredNumber("log-font-size", DEFAULT_LOG_FONT_SIZE, 11, 16);
  });
  const [terminalFontSize, setTerminalFontSize] = useState(() => {
    // 上版写入的 12px + 1.20 组合升级到更易读的默认值。
    if (shouldRefreshTerminalReadingDefaults()) return DEFAULT_TERMINAL_FONT_SIZE;
    return readStoredNumber("terminal-font-size", DEFAULT_TERMINAL_FONT_SIZE, 11, 18);
  });
  /* 终端行高（1.0~2.4）。2026-10-19：默认值 1.8 → 1.2（对齐 VRC，解决字显小）。
     迁移：旧版（0.3.279）上线时会把当时的默认值 180 写进 localStorage，仅改默认值
     对已运行过的用户无效。此处做一次性迁移：若存的是旧默认 180 且尚未迁移，则归位到
     新默认。用户主动调过的其他值（如 140/160/200）一律保留不动。 */
  const [terminalLineHeight, setTerminalLineHeight] = useState(() => {
    const stored = readStoredNumber("terminal-line-height", DEFAULT_TERMINAL_LINE_HEIGHT * 100, 100, 240);
    const migrated = readLocalStorageValue("terminal-line-height-migrated") === "1";
    if (!migrated && stored === 180) return DEFAULT_TERMINAL_LINE_HEIGHT;
    if (readLocalStorageValue("terminal-line-height-migrated-130") !== "1"
      && shouldRefreshTerminalReadingDefaults()) return DEFAULT_TERMINAL_LINE_HEIGHT;
    return stored / 100;
  });
  /* 背景纹理已退役（2026-11-12）：localStorage 里残留的
     terminal-texture / terminal-texture-intensity 两个 key 不再读取，留置无害 */
  /* 背景图预设（2026-10-27）：纯 CSS 光效，默认 none */
  const [terminalBackdrop, setTerminalBackdrop] = useState<TerminalBackdrop>(() => {
    const v = readLocalStorageValue("terminal-backdrop");
    /* 2026-10-28 修复「选了背景图不生效」的关键 bug：
       这里原先是硬编码白名单 ["aurora","nebula","mesh","carbon","wave"]，
       新增 6 张图片背景（hero-four / cosmic-violet / ...）后忘了同步 ——
       用户选了 hero-four，存进 localStorage 是 "hero-four"，但读取时
       判定为非法值，直接回退成 "none"，于是终端永远没有背景。
       改为用 TERMINAL_BACKDROPS 动态校验，以后加预设不用再改这里。 */
    /* 2026-10-29 迁移：旧的 hero-* / deep-space 已下架（用户反馈太糊）。
       老用户 localStorage 里若还是这些值，静默迁到对应新方案，
       避免「设置莫名其妙没了」。 */
    const LEGACY: Record<string, TerminalBackdrop> = {
      /* 已下架的旧值 → 迁到最接近的现存方案（2026-10-29） */
      "hero-four": "neon-ring",
      "hero-beam": "ring-glow",
      "deep-space": "orbit",
      "space-slc": "hexgrid",
      "space-deep": "orbit",
      "space-nebula": "ring-glow",
      "space-milkyway": "ridge",
      "space-grid": "hexgrid"
    };
    const migrated = LEGACY[v] ?? v;
    const valid = TERMINAL_BACKDROPS.some((b) => b.id === migrated);
    return valid ? (migrated as TerminalBackdrop) : "none";
  });
  const [terminalBackdropIntensity, setTerminalBackdropIntensity] = useState(() => {
    return readStoredNumber("terminal-backdrop-intensity", 60, 0, 100);
  });

  /* 终端光标样式 / 闪烁：原写死 bar + true，改为可调 */
  const [terminalCursorStyle, setTerminalCursorStyle] = useState<TerminalCursorStyle>(() => {
    const value = readLocalStorageValue("terminal-cursor-style");
    return value === "block" || value === "underline" || value === "bar"
      ? (value as TerminalCursorStyle)
      : DEFAULT_TERMINAL_CURSOR_STYLE;
  });
  const [terminalCursorBlink, setTerminalCursorBlink] = useState(() => {
    const value = readLocalStorageValue("terminal-cursor-blink");
    return value === "" ? DEFAULT_TERMINAL_CURSOR_BLINK : value === "on";
  });
  /* 界面字号：--fs-* 梯度基准（12~18），驱动全套界面字号 token */
  const [uiFontSize, setUiFontSize] = useState(() => {
    return readStoredNumber("ui-font-size", DEFAULT_UI_FONT_SIZE, 12, 18);
  });
  // S14：日志 / 终端字体族（各自独立，均为等宽枚举）
  const [logFontFamily, setLogFontFamily] = useState<MonoFontFamily>(() => {
    const value = readLocalStorageValue("log-font-family") as MonoFontFamily;
    return ["geist-mono", "sf-mono", "menlo", "consolas", "system-mono"].includes(value)
      ? value
      : DEFAULT_MONO_FONT_FAMILY;
  });
  const [terminalFontFamily, setTerminalFontFamily] = useState<MonoFontFamily>(() => {
    const value = readLocalStorageValue("terminal-font-family") as MonoFontFamily;
    return ["geist-mono", "sf-mono", "menlo", "consolas", "system-mono"].includes(value)
      ? value
      : DEFAULT_MONO_FONT_FAMILY;
  });
  const [motionMode, setMotionMode] = useState<UiMotionMode>(() => {
    return readLocalStorageValue("ui-motion-mode") === "reduced" ? "reduced" : DEFAULT_MOTION_MODE;
  });
  const [aiSpriteStyle, setAiSpriteStyle] = useState<AiSpriteStyle>(() => {
    const stored = readLocalStorageValue("ai-sprite-style");
    return stored === "fireball" || stored === "null-signal" || stored === "bsod"
      ? stored as AiSpriteStyle : DEFAULT_AI_SPRITE_STYLE;
  });
  const [dynamicBackground, setDynamicBackground] = useState(() => {
    return readLocalStorageValue("ui-dynamic-background") === "on";
  });
  const [watermarkEnabled, setWatermarkEnabled] = useState(() => {
    return readLocalStorageValue("ui-watermark-enabled") === "on";
  });
  const [watermarkTemplate, setWatermarkTemplate] = useState(() => {
    return readLocalStorageValue("ui-watermark-template") || DEFAULT_WATERMARK_TEMPLATE;
  });
  const [watermarkOpacity, setWatermarkOpacity] = useState(() => {
    return readStoredNumber("ui-watermark-opacity", DEFAULT_WATERMARK_OPACITY, 1, 20);
  });
  const [watermarkScope, setWatermarkScope] = useState<UiWatermarkScope>(() => {
    return readLocalStorageValue("ui-watermark-scope") === "global" ? "global" : DEFAULT_WATERMARK_SCOPE;
  });
  const [activityPanelVisible, setActivityPanelVisible] = useState(() => {
    return readLocalStorageValue("activity-panel-visible") === "show";
  });

  /* 系统明暗监听：toneMode=system 时驱动同族变体切换 */
  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-color-scheme: dark)");
    if (!mq) return;
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  /* 点击具体主题卡：固定该主题 + 把明暗固定到卡的 tone（跟随系统可再手动切回） */
  function setUiThemePreset(preset: UiThemePreset) {
    setUiThemePresetState(preset);
    const t = THEME_PRESETS.find((x) => x.id === preset);
    if (t) setUiToneModeState(t.tone);
  }
  function setUiToneMode(mode: UiToneMode) {
    setUiToneModeState(mode);
  }

  const resolvedTheme = useMemo(
    () => resolveThemePreset(uiThemePreset, uiToneMode, systemDark),
    [uiThemePreset, uiToneMode, systemDark],
  );

  useEffect(() => {
    persistLocalStorageValue("ui-theme", uiTheme);
  }, [uiTheme]);

  useEffect(() => {
    persistLocalStorageValue("ui-density", uiDensity);
  }, [uiDensity]);

  useEffect(() => {
    persistLocalStorageValue("ui-theme-preset", uiThemePreset);
    /* 迁移标记：写过值即视为完成迁移，避免下次启动把用户主动选回的 geist 又改掉 */
    persistLocalStorageValue("ui-theme-preset-migrated", "1");
  }, [uiThemePreset]);

  useEffect(() => {
    persistLocalStorageValue("ui-tone-mode", uiToneMode);
  }, [uiToneMode]);

  useEffect(() => {
    persistLocalStorageValue("ui-empty-stage", uiEmptyStage);
  }, [uiEmptyStage]);

  useEffect(() => {
    persistLocalStorageValue("ui-bg-layer", uiBackground);
    /* 迁移标记：写过值即视为完成迁移，避免下次启动把用户主动选的 aurora 又改掉 */
    persistLocalStorageValue("ui-bg-layer-migrated", "1");
  }, [uiBackground]);

  useEffect(() => {
    persistLocalStorageValue("custom-image-overlay", String(uiImgOverlay));
  }, [uiImgOverlay]);

  useEffect(() => {
    persistLocalStorageValue("custom-image-blur", String(uiImgBlur));
  }, [uiImgBlur]);

  useEffect(() => {
    persistLocalStorageValue("custom-background-image", customBackgroundImage);
  }, [customBackgroundImage]);

  useEffect(() => {
    persistLocalStorageValue("ui-terminal-scheme", uiTerminalScheme);
  }, [uiTerminalScheme]);

  useEffect(() => {
    persistLocalStorageValue("ui-accent-override", uiAccentOverride ?? "");
  }, [uiAccentOverride]);

  useEffect(() => {
    persistLocalStorageValue("ui-font-family", uiFontFamily);
  }, [uiFontFamily]);

  useEffect(() => {
    persistLocalStorageValue("log-font-size", String(logFontSize));
  }, [logFontSize]);

  useEffect(() => {
    persistLocalStorageValue("terminal-font-size", String(terminalFontSize));
    persistLocalStorageValue("terminal-font-size-migrated-12", "1");
    persistLocalStorageValue("terminal-font-size-migrated-14-readable", "1");
  }, [terminalFontSize]);

  useEffect(() => {
    persistLocalStorageValue("terminal-line-height", String(Math.round(terminalLineHeight * 100)));
    /* 迁移标记：一旦写过值即视为已完成迁移，避免下次启动把用户手调的值又改掉 */
    persistLocalStorageValue("terminal-line-height-migrated", "1");
    persistLocalStorageValue("terminal-line-height-migrated-130", "1");
  }, [terminalLineHeight]);

  useEffect(() => {
    persistLocalStorageValue("terminal-backdrop", terminalBackdrop);
  }, [terminalBackdrop]);

  useEffect(() => {
    persistLocalStorageValue("terminal-backdrop-intensity", String(terminalBackdropIntensity));
  }, [terminalBackdropIntensity]);

  useEffect(() => {
    persistLocalStorageValue("terminal-cursor-style", terminalCursorStyle);
  }, [terminalCursorStyle]);

  useEffect(() => {
    persistLocalStorageValue("terminal-cursor-blink", terminalCursorBlink ? "on" : "off");
  }, [terminalCursorBlink]);

  /* 配色迁移标记：写过值即视为完成迁移，避免下次启动再次覆盖 */
  useEffect(() => {
    persistLocalStorageValue("terminal-scheme-migrated", "1");
  }, [uiTerminalScheme]);

  useEffect(() => {
    persistLocalStorageValue("ui-font-size", String(uiFontSize));
  }, [uiFontSize]);

  // S14：字体族持久化
  useEffect(() => {
    persistLocalStorageValue("log-font-family", logFontFamily);
  }, [logFontFamily]);

  useEffect(() => {
    persistLocalStorageValue("terminal-font-family", terminalFontFamily);
  }, [terminalFontFamily]);

  useEffect(() => {
    persistLocalStorageValue("ui-motion-mode", motionMode);
  }, [motionMode]);

  useEffect(() => {
    persistLocalStorageValue("ai-sprite-style", aiSpriteStyle);
  }, [aiSpriteStyle]);

  useEffect(() => {
    persistLocalStorageValue("ui-dynamic-background", dynamicBackground ? "on" : "off");
  }, [dynamicBackground]);

  useEffect(() => {
    persistLocalStorageValue("ui-watermark-enabled", watermarkEnabled ? "on" : "off");
  }, [watermarkEnabled]);

  useEffect(() => {
    persistLocalStorageValue("ui-watermark-template", watermarkTemplate);
  }, [watermarkTemplate]);

  useEffect(() => {
    persistLocalStorageValue("ui-watermark-opacity", String(watermarkOpacity));
  }, [watermarkOpacity]);

  useEffect(() => {
    persistLocalStorageValue("ui-watermark-scope", watermarkScope);
  }, [watermarkScope]);

  useEffect(() => {
    persistLocalStorageValue("activity-panel-visible", activityPanelVisible ? "show" : "hide");
  }, [activityPanelVisible]);

  function resetUiPreferences() {
    setUiThemeState(DEFAULT_UI_THEME);
    setUiDensity(DEFAULT_UI_DENSITY);
    setUiThemePresetState(DEFAULT_UI_THEME_PRESET);
    setUiToneModeState(DEFAULT_UI_TONE_MODE);
    setUiBackground(DEFAULT_UI_BACKGROUND);
    setUiImgOverlay(DEFAULT_UI_IMG_OVERLAY);
    setUiImgBlur(DEFAULT_UI_IMG_BLUR);
    setCustomBackgroundImage(DEFAULT_CUSTOM_BACKGROUND_IMAGE);
    setUiTerminalScheme(DEFAULT_UI_TERMINAL_SCHEME);
    setUiAccentOverrideState(null);
    setUiFontFamily(DEFAULT_UI_FONT_FAMILY);
    setLogFontSize(DEFAULT_LOG_FONT_SIZE);
    setTerminalFontSize(DEFAULT_TERMINAL_FONT_SIZE);
    setTerminalLineHeight(DEFAULT_TERMINAL_LINE_HEIGHT);
    setTerminalCursorStyle(DEFAULT_TERMINAL_CURSOR_STYLE);
    setTerminalCursorBlink(DEFAULT_TERMINAL_CURSOR_BLINK);
    setUiFontSize(DEFAULT_UI_FONT_SIZE);
    setLogFontFamily(DEFAULT_MONO_FONT_FAMILY);
    setTerminalFontFamily(DEFAULT_MONO_FONT_FAMILY);
    setMotionMode(DEFAULT_MOTION_MODE);
    setAiSpriteStyle(DEFAULT_AI_SPRITE_STYLE);
    setDynamicBackground(DEFAULT_DYNAMIC_BACKGROUND);
    setWatermarkEnabled(DEFAULT_WATERMARK_ENABLED);
    setWatermarkTemplate(DEFAULT_WATERMARK_TEMPLATE);
    setWatermarkOpacity(DEFAULT_WATERMARK_OPACITY);
    setWatermarkScope(DEFAULT_WATERMARK_SCOPE);
    setActivityPanelVisible(DEFAULT_ACTIVITY_PANEL_VISIBLE);
  }

  return {
    uiTheme,
    setUiTheme: setUiThemeState,
    uiDensity,
    setUiDensity,
    uiThemePreset,
    setUiThemePreset,
    uiToneMode,
    setUiToneMode,
    systemDark,
    resolvedTheme,
    uiBackground,
    setUiBackground,
    uiEmptyStage,
    setUiEmptyStage,
    uiImgOverlay,
    setUiImgOverlay,
    uiImgBlur,
    setUiImgBlur,
    customBackgroundImage,
    setCustomBackgroundImage,
    uiTerminalScheme,
    setUiTerminalScheme,
    uiAccentOverride,
    setUiAccentOverride: setUiAccentOverrideState,
    uiFontFamily,
    setUiFontFamily,
    logFontSize,
    setLogFontSize,
    terminalFontSize,
    setTerminalFontSize,
    terminalLineHeight,
    setTerminalLineHeight,
    terminalBackdrop,
    setTerminalBackdrop,
    terminalBackdropIntensity,
    setTerminalBackdropIntensity,
    terminalCursorStyle,
    setTerminalCursorStyle,
    terminalCursorBlink,
    setTerminalCursorBlink,
    uiFontSize,
    setUiFontSize,
    logFontFamily,
    setLogFontFamily,
    terminalFontFamily,
    setTerminalFontFamily,
    motionMode,
    setMotionMode,
    aiSpriteStyle,
    setAiSpriteStyle,
    dynamicBackground,
    setDynamicBackground,
    watermarkEnabled,
    setWatermarkEnabled,
    watermarkTemplate,
    setWatermarkTemplate,
    watermarkOpacity,
    setWatermarkOpacity,
    watermarkScope,
    setWatermarkScope,
    activityPanelVisible,
    setActivityPanelVisible,
    resetUiPreferences,
  };
}
