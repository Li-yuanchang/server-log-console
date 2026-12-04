import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { SlcDesktopUpdateState, SlcDesktopUpdateStatus } from "../types/desktop-update.js";
import type { ToastState } from "./FeedbackOverlays.js";
import { LogoLoader } from "./LogEmptyState.js";

/* ============================================================
   软件更新面板（设置中心第三视图）
   视觉与文案依据：docs/prototypes/update-center-v1.html
   方案：docs/在线更新与打包方案.md §4.3
   ============================================================ */

const AUTO_CHECK_KEY = "slc.update.auto-check";
const AUTO_CHECK_SESSION_KEY = "slc.update.auto-checked-this-session";
const CHECK_LOG_KEY = "slc.update.check-log";
const CHECK_LOG_LIMIT = 5;
const RESTART_OVERLAY_DELAY_MS = 1100;
const RESTART_STALL_HINT_MS = 30000;
const PROGRESS_THROTTLE_MS = 100;

const IDLE_UPDATE_STATE: SlcDesktopUpdateState = {
  status: "idle",
  error: null,
  appInfo: null,
  updateInfo: null,
  progress: null,
  updateUrl: null,
  bundledReleaseNotes: null,
};

export type DesktopUpdateHostKind = "desktop" | "extension" | "web";

export interface DesktopUpdateCheckLogEntry {
  time: string;
  ok: boolean;
  message: string;
}

/** UI 构建版本号：vite define 注入裸标识符 __APP_VERSION__，未注入时兜底 0.0.0 */
export function resolveAppVersion(): string {
  return typeof __APP_VERSION__ === "string" && __APP_VERSION__ ? __APP_VERSION__ : "0.0.0";
}

/** 宿主形态：Electron（有 slcDesktopUpdate）/ Chrome 扩展（chrome.runtime.id）/ Web（网关托管） */
export function resolveUpdateHostKind(): DesktopUpdateHostKind {
  if (window.slcDesktopUpdate) return "desktop";
  const chromeRuntime = (window as unknown as { chrome?: { runtime?: { id?: string } } }).chrome?.runtime;
  if (chromeRuntime?.id) return "extension";
  return "web";
}

function formatNowLabel(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function formatMb(bytes: number): string {
  return (bytes / 1024 / 1024).toFixed(1);
}

function formatReleaseDate(value?: string): string {
  if (!value) return "";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  const p = (n: number) => String(n).padStart(2, "0");
  return `${parsed.getFullYear()}-${p(parsed.getMonth() + 1)}-${p(parsed.getDate())}`;
}

function isValidUpdateSource(value: string): boolean {
  try {
    const url = new URL(value.trim());
    return (url.protocol === "http:" || url.protocol === "https:") && Boolean(url.hostname)
      && !url.username && !url.password && !url.search && !url.hash;
  } catch {
    return false;
  }
}

function readCheckLog(): DesktopUpdateCheckLogEntry[] {
  try {
    const raw = localStorage.getItem(CHECK_LOG_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((entry): entry is DesktopUpdateCheckLogEntry =>
        Boolean(entry) && typeof (entry as DesktopUpdateCheckLogEntry).time === "string"
        && typeof (entry as DesktopUpdateCheckLogEntry).message === "string"
        && typeof (entry as DesktopUpdateCheckLogEntry).ok === "boolean")
      .slice(0, CHECK_LOG_LIMIT);
  } catch {
    return [];
  }
}

/* ============================================================
   useDesktopUpdate：App 级订阅更新状态（挂载即生效，面板只在 update 视图挂载）
   ============================================================ */

export interface DesktopUpdateController {
  state: SlcDesktopUpdateState;
  /** available / downloading / ready —— 驱动 rail 与设置入口红点 */
  updateAvailable: boolean;
  checkLog: DesktopUpdateCheckLogEntry[];
  check: () => void;
  download: () => void;
  install: () => Promise<SlcDesktopUpdateState | void>;
}

export function useDesktopUpdate(): DesktopUpdateController {
  const [state, setState] = useState<SlcDesktopUpdateState>(IDLE_UPDATE_STATE);
  const stateRef = useRef<SlcDesktopUpdateState>(IDLE_UPDATE_STATE);
  const lastProgressAtRef = useRef(0);
  const [checkLog, setCheckLog] = useState<DesktopUpdateCheckLogEntry[]>(() => readCheckLog());

  const appendCheckLog = useCallback((ok: boolean, message: string) => {
    const entry: DesktopUpdateCheckLogEntry = { time: formatNowLabel(), ok, message };
    setCheckLog((prev) => {
      const next = [entry, ...prev].slice(0, CHECK_LOG_LIMIT);
      try {
        localStorage.setItem(CHECK_LOG_KEY, JSON.stringify(next));
      } catch {
        /* 持久化失败不影响 UI */
      }
      return next;
    });
  }, []);

  /** 订阅推送 / 主动调用结果统一入口；进度事件按 100ms 节流防渲染抖动 */
  const applyState = useCallback((next: SlcDesktopUpdateState, options?: { logTransitions?: boolean }) => {
    if (next.status === "downloading" && next.progress) {
      const now = Date.now();
      if (now - lastProgressAtRef.current < PROGRESS_THROTTLE_MS) return;
      lastProgressAtRef.current = now;
    } else {
      lastProgressAtRef.current = 0;
    }
    const prev = stateRef.current;
    stateRef.current = next;
    setState(next);
    if (options?.logTransitions && next.status !== prev.status) {
      const version = next.updateInfo?.version ?? next.appInfo?.version ?? resolveAppVersion();
      switch (next.status) {
        case "up-to-date":
          appendCheckLog(true, `${version} 为正式版渠道最新版本`);
          break;
        case "available":
          appendCheckLog(true, `发现新版本 ${next.updateInfo?.version ?? version}`);
          break;
        case "unavailable":
          appendCheckLog(false, next.error || "更新失败");
          break;
        case "error":
          if (prev.status === "checking") appendCheckLog(false, next.error || "检查更新失败");
          break;
        default:
          break;
      }
    }
  }, [appendCheckLog]);

  useEffect(() => {
    const api = window.slcDesktopUpdate;
    if (!api) return undefined;
    let disposed = false;
    // 初次同步主进程状态（不写检查记录，避免把历史状态当新检查）
    api.getState()
      .then((initial) => {
        if (!disposed) applyState(initial);
      })
      .catch(() => { /* 主进程暂不可达时保持 idle */ });
    const unsubscribe = api.onUpdateState((next) => applyState(next, { logTransitions: true }));
    // 启动自动检查：开关开启且本会话未检查过时执行一次（结果只做红点提醒，不自动下载）
    const autoCheckEnabled = localStorage.getItem(AUTO_CHECK_KEY) !== "false";
    const alreadyChecked = sessionStorage.getItem(AUTO_CHECK_SESSION_KEY) === "1";
    if (autoCheckEnabled && !alreadyChecked) {
      sessionStorage.setItem(AUTO_CHECK_SESSION_KEY, "1");
      api.check().catch(() => { /* 自动检查失败静默，红点逻辑不受影响 */ });
    }
    return () => {
      disposed = true;
      unsubscribe();
    };
  }, [applyState]);

  const check = useCallback(() => {
    window.slcDesktopUpdate?.check()
      .then((next) => applyState(next, { logTransitions: true }))
      .catch(() => { /* 失败状态经订阅通道推送 */ });
  }, [applyState]);

  const download = useCallback(() => {
    window.slcDesktopUpdate?.download()
      .then((next) => applyState(next, { logTransitions: true }))
      .catch(() => { /* 失败状态经订阅通道推送 */ });
  }, [applyState]);

  const install = useCallback(() => window.slcDesktopUpdate?.install() ?? Promise.reject(new Error("更新组件不可用")), []);

  const updateAvailable = state.status === "available" || state.status === "downloading" || state.status === "ready";

  return { state, updateAvailable, checkLog, check, download, install };
}

/* ============================================================
   面板
   ============================================================ */

const STATUS_TEXT: Record<SlcDesktopUpdateStatus, string> = {
  idle: "就绪",
  checking: "正在检查更新…",
  unavailable: "暂不可用",
  "up-to-date": "已是最新版本",
  available: "发现新版本",
  downloading: "正在下载…",
  ready: "待重启安装",
  error: "更新失败",
};

const STATUS_TONE: Record<SlcDesktopUpdateStatus, "" | "info" | "ok" | "warn" | "err" | "dim"> = {
  idle: "",
  checking: "info",
  unavailable: "dim",
  "up-to-date": "ok",
  available: "warn",
  downloading: "info",
  ready: "ok",
  error: "err",
};

const UNAVAILABLE_FALLBACK = "开发模式不支持自动更新";

function platformLabel(state: SlcDesktopUpdateState): string {
  const info = state.appInfo;
  if (!info) return "";
  if (info.platform === "darwin") return info.arch === "arm64" ? "macOS (Apple Silicon)" : "macOS (Intel)";
  if (info.platform === "win32") return info.arch === "arm64" ? "Windows (ARM64)" : "Windows (x64)";
  return `Linux (${info.arch})`;
}

function hostBadgeLabel(kind: DesktopUpdateHostKind, state: SlcDesktopUpdateState): string {
  if (kind === "desktop") {
    const platform = platformLabel(state);
    return platform ? `桌面版 · ${platform}` : "桌面版";
  }
  if (kind === "extension") return "Chrome 扩展";
  return "Web 版";
}

function updatePlatformIcon(kind: DesktopUpdateHostKind, state: SlcDesktopUpdateState): { name: string; src: string } {
  if (kind === "extension") return { name: "chrome", src: "./update-chrome.svg" };
  if (kind === "desktop") {
    if (state.appInfo?.platform === "darwin") return { name: "apple", src: "" };
    if (state.appInfo?.platform === "win32") return { name: "windows", src: "./update-windows.svg" };
    if (state.appInfo?.platform === "linux") return { name: "linux", src: "./update-linux.svg" };
  }
  return { name: "web", src: "./update-web.svg" };
}

/** 非 Web/扩展宿主：不渲染主按钮，展示各自更新方式说明（对齐方案 §4.3 文案策略） */
function hostActionNote(kind: DesktopUpdateHostKind): string {
  if (kind === "extension") return "扩展更新由浏览器负责（P1 接入自托管清单）";
  return "UI 资源随网关更新，发布完成后刷新浏览器生效";
}

interface NoteGroup {
  label: string | null;
  kind: "feat" | "fix" | "plain";
  items: string[];
}

/** releaseNotes 简单分组：独立的「新增:/修复:」行作为小标题，其余为列表项（要求带冒号，避免误吞以"新增/修复"开头的条目） */
function parseReleaseNotes(notes: string): NoteGroup[] {
  const groups: NoteGroup[] = [];
  let current: NoteGroup | null = null;
  const pushItem = (item: string) => {
    if (!current) {
      current = { label: null, kind: "plain", items: [] };
      groups.push(current);
    }
    current.items.push(item);
  };
  for (const rawLine of notes.split(/\r?\n/)) {
    const line = rawLine.trim().replace(/^[-*]\s*/, "");
    if (!line) continue;
    const heading = line.match(/^(新增|修复)[:：]\s*(.*)$/);
    if (heading) {
      current = { label: heading[1], kind: heading[1] === "新增" ? "feat" : "fix", items: [] };
      groups.push(current);
      if (heading[2]) current.items.push(heading[2]);
    } else {
      pushItem(line);
    }
  }
  return groups;
}

export interface UpdateCenterPanelProps {
  state: SlcDesktopUpdateState;
  checkLog: DesktopUpdateCheckLogEntry[];
  onCheck: () => void;
  onDownload: () => void;
  onInstall: () => Promise<SlcDesktopUpdateState | void>;
  showToast: (type: ToastState["type"], message: string) => void;
}

export function UpdateCenterPanel(props: UpdateCenterPanelProps) {
  const { state, checkLog, onCheck, onDownload, onInstall, showToast } = props;
  const hostKind = useMemo(resolveUpdateHostKind, []);
  const isDesktop = hostKind === "desktop";
  const platformIcon = updatePlatformIcon(hostKind, state);

  const [autoCheckEnabled, setAutoCheckEnabled] = useState(() => localStorage.getItem(AUTO_CHECK_KEY) !== "false");
  const [sourceTesting, setSourceTesting] = useState(false);
  const [sourceSaving, setSourceSaving] = useState(false);
  const [sourceDraft, setSourceDraft] = useState<string | null>(null);
  const [restartPending, setRestartPending] = useState(false);
  const [restartStalled, setRestartStalled] = useState(false);
  const [restartSettled, setRestartSettled] = useState(false);

  useEffect(() => {
    if (!restartPending) {
      setRestartSettled(false);
      return;
    }
    const timer = window.setTimeout(() => setRestartSettled(true), 700);
    return () => window.clearTimeout(timer);
  }, [restartPending]);

  // 兜底提示：遮罩超过阈值仍未重启，说明客户端退出被阻塞，引导用户手动退出完成安装
  useEffect(() => {
    if (!restartPending) {
      setRestartStalled(false);
      return;
    }
    const timer = window.setTimeout(() => setRestartStalled(true), RESTART_STALL_HINT_MS);
    return () => window.clearTimeout(timer);
  }, [restartPending]);

  useEffect(() => {
    if (restartPending && state.status === "error") {
      setRestartPending(false);
      showToast("error", state.error || "安装未能启动，请稍后重试");
    }
  }, [restartPending, state.status, state.error, showToast]);

  const status: SlcDesktopUpdateStatus = state.status;
  const nextVersion = state.updateInfo?.version ?? "";
  const showNextVersion = isDesktop && (status === "available" || status === "downloading" || status === "ready");
  const currentVersion = state.appInfo?.version ?? resolveAppVersion();

  const statusText = status === "available" && nextVersion
    ? `发现新版本 ${nextVersion}`
    : status === "unavailable"
      ? (state.error || UNAVAILABLE_FALLBACK)
      : STATUS_TEXT[status];

  const badgeTone = STATUS_TONE[status];

  const mainActionDisabled = status === "checking" || status === "downloading" || (status === "unavailable" && !state.appInfo?.packaged);
  const mainActionLabel = (() => {
    switch (status) {
      case "checking":
        return "检查中…";
      case "downloading":
        return "下载中…";
      case "ready":
        return "重启并安装";
      case "error":
      case "unavailable":
        return "重试检查";
      case "available":
        return "下载更新";
      default:
        return "检查更新";
    }
  })();

  const lastCheckLabel = checkLog[0]?.time ?? null;

  const handleMainAction = () => {
    if (status === "available") {
      onDownload();
      return;
    }
    if (status === "ready") {
      setRestartPending(true);
      window.setTimeout(() => {
        void onInstall().catch((error: unknown) => {
          setRestartPending(false);
          showToast("error", error instanceof Error ? error.message : "安装未能启动，请稍后重试");
        });
      }, RESTART_OVERLAY_DELAY_MS);
      return;
    }
    onCheck();
  };

  const toggleAutoCheck = () => {
    setAutoCheckEnabled((current) => {
      const next = !current;
      try {
        if (next) {
          localStorage.removeItem(AUTO_CHECK_KEY);
        } else {
          localStorage.setItem(AUTO_CHECK_KEY, "false");
        }
      } catch {
        /* 忽略持久化失败 */
      }
      showToast(next ? "success" : "error", `启动时自动检查：${next ? "开" : "关"}`);
      return next;
    });
  };

  // 更新源编辑缓冲：null = 未改动，跟随生效值；测试/保存针对草稿值
  const effectiveSource = state.updateUrl ?? "";
  const sourceValue = sourceDraft ?? effectiveSource;
  const sourceDirty = sourceDraft !== null && sourceDraft.trim() !== effectiveSource;
  const sourceValid = isValidUpdateSource(sourceValue);
  const sourceBusy = sourceSaving || sourceTesting || status === "checking" || status === "downloading" || status === "ready";
  const sourceSaveDisabled = !sourceDirty || !sourceValid || sourceBusy;

  const handleSaveSource = async () => {
    const url = sourceValue.trim();
    if (!isValidUpdateSource(url)) {
      showToast("error", "请输入有效的 http:// 或 https:// 更新源地址");
      return;
    }
    setSourceSaving(true);
    try {
      if (!window.slcDesktopUpdate) throw new Error("更新组件不可用");
      await window.slcDesktopUpdate.setSource(url);
      setSourceDraft(null);
      showToast("success", `更新源已保存：${url}`);
    } catch (error) {
      showToast("error", error instanceof Error ? error.message : "更新源保存失败");
    } finally {
      setSourceSaving(false);
    }
  };

  const handleRestoreSource = async () => {
    setSourceSaving(true);
    try {
      if (!window.slcDesktopUpdate) throw new Error("更新组件不可用");
      const next = await window.slcDesktopUpdate.setSource("");
      setSourceDraft(null);
      showToast("success", next?.updateUrl ? `已恢复内置更新源：${next.updateUrl}` : "已恢复内置更新源");
    } catch (error) {
      showToast("error", error instanceof Error ? error.message : "恢复内置更新源失败");
    } finally {
      setSourceSaving(false);
    }
  };

  const handleTestSource = async () => {
    const baseUrl = sourceValue.trim();
    if (!baseUrl) {
      showToast("error", "未配置更新源，无法测试");
      return;
    }
    setSourceTesting(true);
    try {
      if (!window.slcDesktopUpdate) throw new Error("更新组件不可用");
      const result = await window.slcDesktopUpdate.testSource(baseUrl);
      showToast("success", `当前平台更新清单可用${result?.version ? ` · 版本 ${result.version}` : ""}`);
    } catch (detail) {
      showToast("error", `更新源不可达：${detail instanceof Error ? detail.message : "网络错误"}`);
    } finally {
      setSourceTesting(false);
    }
  };

  const showProgress = isDesktop && (status === "downloading" || status === "ready");
  const progressPercent = status === "ready"
    ? 100
    : Math.max(0, Math.min(100, state.progress?.percent ?? 0));
  const progress = state.progress;
  const progressAmount = progress
    ? `${formatMb(status === "ready" ? progress.total : progress.transferred)} / ${formatMb(progress.total)} MB`
    : "0 / -- MB";
  const progressSpeed = status === "downloading" && progress?.bytesPerSecond
    ? `${formatMb(progress.bytesPerSecond)} MB/s`
    : null;

  // 版本说明双来源：发现新版本时展示新版本说明（随更新清单下发），否则展示包内当前版本说明
  const showNewNotes = showNextVersion && Boolean(state.updateInfo?.releaseNotes);
  const showCurrentNotes = !showNextVersion && Boolean(state.bundledReleaseNotes);
  const notesVisible = showNewNotes || showCurrentNotes;
  const notesVersion = showNewNotes ? (state.updateInfo?.version ?? "") : currentVersion;
  const noteGroups = notesVisible
    ? parseReleaseNotes(showNewNotes ? (state.updateInfo?.releaseNotes ?? "") : (state.bundledReleaseNotes ?? ""))
    : [];
  const releaseDateLabel = showNewNotes ? formatReleaseDate(state.updateInfo?.releaseDate) : "";
  const notesHint = showNewNotes ? (releaseDateLabel ? `发布于 ${releaseDateLabel}` : "新版本") : "当前版本";

  const statusReason = (() => {
    if (status === "unavailable") return state.error || UNAVAILABLE_FALLBACK;
    if (status === "error") return state.error || "更新失败";
    return null;
  })();

  const aboutItems: Array<[string, string]> = (() => {
    const items: Array<[string, string]> = [["UI 构建", resolveAppVersion()]];
    if (isDesktop && state.appInfo) {
      items.push(["当前版本", state.appInfo.version]);
    }
    items.push(["宿主", hostBadgeLabel(hostKind, state)]);
    items.push(["平台架构", isDesktop && state.appInfo ? `${state.appInfo.platform} · ${state.appInfo.arch}` : (navigator.platform || "--")]);
    if (isDesktop && state.appInfo) {
      items.push(["打包模式", state.appInfo.packaged ? "已打包" : "开发模式"]);
    }
    items.push(["更新源", state.updateUrl ?? "--"]);
    items.push(["校验方式", "更新清单哈希（SHA-512）"]);
    return items;
  })();

  return (
    <div className="settings-update-view">
      <div className="conn-detail-head">
        <div>
          <h2>软件更新</h2>
          <p>检查新版本、下载更新包并应用；下载包经更新清单哈希校验。</p>
        </div>
        <div className="conn-head-actions">
          <span className={badgeTone ? `settings-update-badge settings-update-badge-${badgeTone}` : "settings-update-badge"}>
            <span className="settings-update-badge-dot" aria-hidden="true" />
            {statusText}
          </span>
        </div>
      </div>

      <div className="settings-update-scroll">
        <div className="settings-update-inner">

          {/* 1. 状态主卡
              2026-10-28 规范统一（图2b）：标题提到卡片外（.u-kicker-out），
              卡片内不再有「灰标题栏」；「自动检查」开关从标题行移到卡片内第一行，
              遵循「一行一个设置（左标签 + 右控件）」的统一结构。 */}
          <div className="settings-card-kicker">版本状态</div>
          <section className="settings-update-card">
            {isDesktop ? (
              <div className="settings-update-toggle-row">
                <span className="settings-update-toggle-label">自动检查更新</span>
                <label className="slc-switch" title="启动时自动检查">
                  <input
                    type="checkbox"
                    role="switch"
                    checked={autoCheckEnabled}
                    aria-label="启动时自动检查"
                    onChange={toggleAutoCheck}
                  />
                  <span />
                </label>
              </div>
            ) : null}
            <div className="settings-update-card-body">
              <div className="settings-update-hero">
                <div className={`settings-update-app-icon settings-update-app-icon-${platformIcon.name}`} aria-hidden="true">
                  <img className="settings-update-app-icon-tile" src="./update-tile.svg" alt="" />
                  {platformIcon.name === "apple"
                    ? <span className="settings-update-app-icon-apple" />
                    : <img src={platformIcon.src} alt="" />}
                </div>
                <div className="settings-update-hero-main">
                  <div className="settings-update-hero-ver">
                    <span className="settings-update-product-name">{isDesktop ? "桌面客户端" : "当前客户端"}</span>
                    <span className="settings-update-ver-cur">{currentVersion}</span>
                    {showNextVersion ? (
                      <>
                        <span className="settings-update-ver-arrow" aria-hidden="true">→</span>
                        <span className="settings-update-ver-next">{nextVersion || "新版本"}</span>
                      </>
                    ) : null}
                  </div>
                  <div className="settings-update-hero-meta">
                    <span>{hostBadgeLabel(hostKind, state)}</span>
                    {isDesktop ? <span>· {lastCheckLabel ? `上次检查 ${lastCheckLabel}` : "尚未检查更新"}</span> : null}
                  </div>
                </div>
                {status !== "downloading" ? (
                  <div className="settings-update-hero-side">
                    {isDesktop ? (
                      <button
                        type="button"
                        className="settings-update-btn settings-update-btn-primary"
                        onClick={handleMainAction}
                        disabled={mainActionDisabled}
                      >
                        {mainActionLabel}
                      </button>
                    ) : (
                      <span className="settings-update-host-note">{hostActionNote(hostKind)}</span>
                    )}
                  </div>
                ) : null}
              </div>

              {statusReason ? (
                <div className={status === "error" ? "settings-update-status-reason settings-update-status-reason-err" : "settings-update-status-reason"}>
                  {statusReason}
                </div>
              ) : null}

              {showProgress ? (
                <div className="settings-update-progress-wrap">
                  <div className="settings-update-progress-top">
                    <span className="settings-update-progress-title">{status === "ready" ? "下载完成" : "下载进度"}</span>
                    {status === "ready" ? (
                      /* 校验通过并入顶行（原为进度条下方独立一行，完成时凭空增高导致页面抖动） */
                      <span className="settings-update-sha-chip">
                        <svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M3 8.5l3.2 3.2L13 5" /></svg>
                        下载包校验通过
                      </span>
                    ) : (
                      <span className="settings-update-progress-percent">{Math.round(progressPercent)}%</span>
                    )}
                  </div>
                  <div className={`settings-update-progress-track${status === "ready" ? " settings-update-progress-ready" : ""}`} role="progressbar" aria-label="更新包下载进度" aria-valuenow={progressPercent} aria-valuemin={0} aria-valuemax={100}>
                    <div className="settings-update-progress-fill" style={{ transform: `scaleX(${progressPercent / 100})` }} />
                  </div>
                  <div className="settings-update-progress-details">
                    <span>{progressAmount}</span>
                    {progressSpeed ? <span>{progressSpeed}</span> : null}
                  </div>
                </div>
              ) : null}
            </div>
          </section>

          {/* 2. 版本说明卡（新版本说明 / 当前版本说明）
              2026-10-28 规范统一：标题移到卡片外，卡片内不再有灰标题栏。 */}
          {notesVisible ? (
            <>
            <div className="settings-card-kicker">版本说明</div>
            <section className="settings-update-card">
              <div className="settings-update-card-body">
                <div className="settings-update-notes-ver">
                  <span className="settings-update-notes-v">{notesVersion}</span>
                  {releaseDateLabel ? <span className="settings-update-notes-d">{releaseDateLabel}</span> : null}
                </div>
                {noteGroups.length ? (
                  noteGroups.map((group, groupIndex) => (
                    <div
                      key={`${group.label ?? "plain"}-${groupIndex}`}
                      className={group.kind === "plain" ? "settings-update-note-group" : `settings-update-note-group settings-update-note-group-${group.kind}`}
                    >
                      {group.label ? <div className="settings-update-note-group-label">{group.label}</div> : null}
                      <ul>
                        {group.items.map((item, itemIndex) => (
                          <li key={itemIndex}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  ))
                ) : (
                  <div className="settings-update-log-empty">暂无版本说明</div>
                )}
              </div>
            </section>
            </>
          ) : null}

          {/* 3. 低频信息折叠：更新源（仅桌面版可编辑）/ 检查记录 / 关于 */}
          <details className="settings-update-more">
            <summary>
              更多信息
              <span className="settings-update-more-hint">{isDesktop ? "检查记录 · 更新源 · 关于" : "检查记录 · 关于"}</span>
            </summary>
            <div className="settings-update-more-body">
              {isDesktop ? (
                <>
                <div className="settings-card-kicker">更新源</div>
                <section className="settings-update-card">
                  <div className="settings-update-card-body">
                    <div className="settings-update-src-line">
                      <input
                        type="text"
                        className={sourceDirty && !sourceValid ? "settings-update-src-input settings-update-src-input-invalid" : "settings-update-src-input"}
                        value={sourceValue}
                        placeholder="http://192.168.2.208/desktop-updates"
                        spellCheck={false}
                        onChange={(event) => setSourceDraft(event.target.value)}
                      />
                      <button
                        type="button"
                        className="settings-update-btn settings-update-btn-primary"
                        onClick={() => { void handleSaveSource(); }}
                        disabled={sourceSaveDisabled}
                        title={sourceSaveDisabled ? (sourceDirty && !sourceValid ? "请输入有效的 http:// 或 https:// 地址" : "尚未修改或更新正在进行") : `保存 ${sourceValue.trim()}`}
                      >
                        保存
                      </button>
                      <button
                        type="button"
                        className="settings-update-btn settings-update-btn-ghost"
                        onClick={() => { void handleTestSource(); }}
                        disabled={sourceBusy || !sourceValid}
                        title="测试当前平台的更新清单及下载包地址"
                      >
                        {sourceTesting ? "测试中…" : "测试"}
                      </button>
                      <button type="button" className="settings-update-btn settings-update-btn-ghost" onClick={() => { void handleRestoreSource(); }} disabled={sourceBusy}>恢复内置地址</button>
                    </div>
                  </div>
                </section>
                </>
              ) : null}

              <div className="settings-card-kicker">检查记录</div>
              <section className="settings-update-card">
                <div className="settings-update-card-body">
                  {checkLog.length ? (
                    checkLog.map((entry, index) => (
                      <div key={`${entry.time}-${index}`} className="settings-update-log-row">
                        <span className="settings-update-log-time">{entry.time}</span>
                        <span className={entry.ok ? "settings-update-badge settings-update-badge-ok" : "settings-update-badge settings-update-badge-err"}>
                          <span className="settings-update-badge-dot" aria-hidden="true" />
                          {entry.ok ? "成功" : "失败"}
                        </span>
                        <span className="settings-update-log-msg">{entry.message}</span>
                      </div>
                    ))
                  ) : (
                    <div className="settings-update-log-empty">尚未检查更新 — 点击「检查更新」开始，记录保留最近 5 条。</div>
                  )}
                </div>
              </section>

              <div className="settings-card-kicker">关于本软件</div>
              <section className="settings-update-card settings-update-card-last">
                <div className="settings-update-card-body">
                  <div className="settings-update-about-grid">
                    {aboutItems.map(([key, value]) => (
                      <div key={key} className="settings-update-about-item">
                        <span className="settings-update-about-key">{key}</span>
                        <span className="settings-update-about-value">{value}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            </div>
          </details>

        </div>
      </div>

      {/* 重启遮罩：点击「重启并安装」后先展示，稍候触发 install()。
          v4.1（2026-11-02）：换统一 logo 加载语言 —— 徽标 = icon.svg 三行日志行 + 波纹双环，
          spinner 移除（徽标即唯一动效源）；亮底不变（styles-empty-state.css）。 */}
      {restartPending ? (
        <div className={`settings-update-restart-overlay${restartSettled ? " is-settled" : ""}`} role="alertdialog" aria-label="正在应用更新">
          <div className="restart-splash">
            <LogoLoader />
            <div className="restart-splash-word">日志控制台</div>
            <div className="restart-splash-ver">正在应用更新 {nextVersion || ""}</div>
            <div className="restart-splash-status">{restartStalled ? "重启被阻塞，可手动完成" : restartSettled ? "正在准备重启" : "正在应用更新"}</div>
            {/* 2026-11-12 对接启动页语言：livebar 细进度线（不定态扫动） */}
            <span className="restart-splash-livebar" aria-hidden="true"><i /></span>
            {/* 正常重启时无需说明（状态行已表达）；仅在重启被阻塞时给出人工操作指引 */}
            {restartStalled ? (
              <div className="restart-splash-restore">请从托盘菜单退出客户端，重新打开即可完成安装</div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
