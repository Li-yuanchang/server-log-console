import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FeedbackOverlays } from "./FeedbackOverlays.js";
import { useServerMonitorPool, type ServerMonitorEntry } from "./useServerMonitorPool.js";
import { FileContextMenu, type FileContextMenuState } from "./FileContextMenu.js";
import { ContextMenuShell } from "./ContextMenuShell.js";
import { FileBrowserActions } from "./FileBrowserActions.js";
import { DirSkeleton } from "./DirSkeleton.js";
import { FileBrowserContentColumn } from "./FileBrowserContentColumn.js";
import { FileBrowserGrid } from "./FileBrowserGrid.js";
import { FileBrowserHistoryDropdown } from "./FileBrowserHistoryDropdown.js";
import { FileBrowserPathbar, buildBreadcrumbItems } from "./FileBrowserPathbar.js";
import { findTypedPath, resolveTypedPath, splitPathTarget, typedPathCandidates } from "./filePathNavigation.js";
import { FileBrowserTableRows } from "./FileBrowserTableRows.js";
import { FileBrowserTreeColumn } from "./FileBrowserTreeColumn.js";
import { looksLikeJumpServer } from "./terminal-utils.js";
import type { PreviewDialogState } from "./FilePreviewDialog.js";
import { ConfirmDialog, type ConfirmDialogState } from "./ModalDialogs.js";
import { ImportPreviewDialog } from "./ImportPreviewDialog.js";
import { UploadConflictDialog } from "./UploadConflictDialog.js";
import { TransferPipWindow } from "./TransferPipWindow.js";
import { useTransferPip } from "./useTransferPip.js";
import { SEMANTIC_COLORS, TERMINAL_LOOK_PRESETS, buildBackdropBackground } from "./semantic-tokens.js";
import { ConnectionSettingsWorkspace, WatermarkOverlay, type GatewayTestState, type ManualServerDraft, type SettingsWorkspaceView } from "./ConnectionSettingsWorkspace.js";
import { useDesktopUpdate } from "./UpdateCenterPanel.js";
import { SearchQueryPanel } from "./SearchQueryPanel.js";
import { SearchToolbarActions } from "./SearchToolbarActions.js";
import { SshTunnelPanel } from "./SshTunnelPanel.js";
import { BatchCommandPanel } from "./BatchCommandPanel.js";
import { ToolDrawer } from "./ToolDrawer.js";
import { ServerStatusPanel } from "./ServerStatusPanel.js";
import type { UtilityPanelType } from "./ToolDrawer.js";
import type { MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent, WheelEvent as ReactWheelEvent } from "react";
import type { CSSProperties, ReactNode } from "react";
import type {
  JumpServerAssetOption,
  LogFileEntry,
  LogFileMetaResponse,
  LogSearchResponse,
  LogSearchTaskResponse,
  LogSliceResponse,
  ServerConnectionTestResponse,
  ServerRouteConfig,
  ServerCredentialStatus,
  ServerSystemProfileResponse,
  ServerSummary
} from "@server-log-console/shared";
import { ArrowDown, ArrowLeft, Settings, Download, Copy, Bug, Bookmark, X, AlertTriangle, Search, Folder, ServerOff, FolderSearch, FileText, Activity, ArrowDownToLine, ArrowUpToLine } from "lucide-react";
import type { TerminalPaneSessionState } from "./TerminalWorkspace.js";
import { ToolIcon } from "./ToolIcon.js";
import { PipExpandIcon } from "./PipExpandIcon.js";
import { ThemedSelect } from "./ThemedSelect.js";

import type { useTerminalSession } from "./useTerminalSession.js";
import { useTerminalTabs, createTerminalTabState } from "./useTerminalTabs.js";
import { useToasts } from "./useToasts.js";
import { VirtualLogViewer, type VirtualLogViewerHandle, type VirtualLogViewerScrollState } from "./VirtualLogViewer.js";
import { useLiveFollow } from "./useLiveFollow.js";
import { usePictureInPicture } from "./usePictureInPicture.js";
import type { LogRecordingSessionResponse } from "./api.js";
import type { WorkspaceSession, WorkspaceSessionState, TerminalTabState, ViewerPipSnapshot } from "./types.js";
import {
  defaultDirectoryPath,
  MAX_PREVIEW_CACHE_ENTRIES,
} from "./types.js";
import {
  computeAutoSliceLength,
  setLimitedMapEntry,
  createManualServerDraft,
  readViewerPipSnapshot,
  writeViewerPipSnapshot,
  buildWorkspaceSession,
  createTerminalSessionId,
} from "./app-utils.js";
import { useAsyncStatus } from "./useAsyncStatus.js";
import { useLocalService } from "./useLocalService.js";
import { useSearchTimer } from "./useSearchTimer.js";
import { usePanelResize } from "./usePanelResize.js";
import { useElectronEnv } from "./useElectronEnv.js";
import { useWindowMaximized } from "./useWindowMaximized.js";
import { WindowControls } from "./WindowControls.js";
import { useUiTheme, monoFontFamilyValue, uiFontSizeVars, THEME_PRESETS, BG_LAYERS, TERMINAL_SCHEMES, onAccentColor, accentHoverColor, accentSoftColor } from "./useUiTheme.js";
import { useWorkspaceTabDrag } from "./useWorkspaceTabDrag.js";
import { useTransferHistory } from "./useTransferHistory.js";
import { useFileBrowserComputed } from "./useFileBrowserComputed.js";
import { useServerConnection } from "./useServerConnection.js";
import { useSliceCache } from "./useSliceCache.js";
import { useImportSettings } from "./useImportSettings.js";
import { useFileTransfer } from "./useFileTransfer.js";
import { useBatchDownload } from "./useBatchDownload.js";
import { useTransferStateStore } from "./useTransferStateStore.js";
import { isSpecialPreviewFile, useFileOperations } from "./useFileOperations.js";
import { useServerManagement } from "./useServerManagement.js";
import { useLogRecording } from "./useLogRecording.js";
import { MultiNodePanel, type MultiNodeSessionRow } from "./MultiNodePanel.js";
import { MultiLivePanel } from "./MultiLivePanel.js";
import { MultiNodeLiveWall } from "./MultiNodeLiveWall.js";
import { useMultiNodeRecording, type MultiRecordTarget } from "./useMultiNodeRecording.js";
import { useMultiNodeLive } from "./useMultiNodeLive.js";
import { SidebarPanel } from "./SidebarPanel.js";
import { SidepanelMobileTop, SidepanelMobileTabBar, DirectorySheet } from "./SidepanelMobile.js";
import { WorkspaceTabContextMenu, type WorkspaceTabMenuState } from "./WorkspaceTabContextMenu.js";
import { WorkspaceSessionTabs } from "./WorkspaceSessionTabs.js";
import { SettingsModalOverlay } from "./SettingsModalOverlay.js";
import { WorkspaceStartupCards } from "./WorkspaceStartupCards.js";
import { LogEmptyState, LogoLoader, SlcWatermark } from "./LogEmptyState.js";
import { CommandPalette } from "./CommandPalette.js";
import { ImmediateTooltip } from "./ImmediateTooltip.js";
import { DialogOverlays } from "./DialogOverlays.js";
import { useTerminalWindowManager } from "./useTerminalWindowManager.js";
import { useKeyboardShortcuts } from "./useKeyboardShortcuts.js";
import { useWorkspaceSessionManager, type WorkspaceSessionSetters } from "./useWorkspaceSessionManager.js";
import { useLogViewer } from "./useLogViewer.js";
import {
  DEFAULT_GATEWAY_BASE,
  localServiceBase,
  apiGetLogMeta,
  apiGetLogSlice,
  apiGetServerSystemProfile,
  apiProbeGateway,
  apiTestConnection,
  apiPreviewFile,
  applyGatewayConfig,
  normalizeGatewayBase,
} from "./api.js";
import {
  buildConnectionSummary,
  clampPercent,
  clampSliceStart,
  copyText,
  formatNumber,
  formatBytes,
  formatDateTime,
  formatDurationLabel,
  formatPercent,
  formatPreviewSnippet,
  formatSliceProgressLabel,
  parseJumpServerAssetCandidates,
  getParentDirectoryPath,
  getPreviewCacheKey,
  normalizeSearchInput,
  resolveSearchTerms,
  previewBucketSize,
  previewSliceLength,
} from "./utils.js";
import type { LineContextState, ViewerResultTab } from "./utils.js";
import {
  type TransferHistoryEntry,
  readActivityPanelHeight,
  readBrowserTreeWidth,
  readDirectoryHistory,
  readRecentServerMap,
  readGatewayConfig,
  readLastDirectoryMap,
  readLastSettingsView,
  readTransferHistory,
  rememberDirectoryIfUseful,
  writeActivityPanelHeight,
  writeBrowserTreeWidth,
  writeGatewayConfig,
  clearGatewayConfig,
  writeLastSettingsView,
} from "./storage.js";


// Detect PiP mode from URL params (Electron BrowserWindow PiP)
const pipUrlParams = new URLSearchParams(globalThis.location?.search ?? "");
const pipMode = pipUrlParams.get("pip") ?? "";
const isStandaloneViewerWindow = pipMode === "viewer";
const isStandaloneTerminalWindow = pipMode === "terminal";
const isStandaloneUtilityWindow = pipMode === "utility";
/* 快捷键键帽按平台渲染（2026-11-12 门面实装）：macOS ⌘K / Windows·Linux Ctrl K */
const IS_MAC_KEYBOARD = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
/* 上传进度小窗：只读监视 + 暂停/取消，不接受拖放 */
const isStandaloneTransferWindow = pipMode === "transfer";
const isStandalonePipWindow = isStandaloneViewerWindow || isStandaloneTerminalWindow || isStandaloneUtilityWindow || isStandaloneTransferWindow;
const SERVER_STATUS_REFRESH_INTERVAL_MS = 10000;
const JUMP_STATUS_REMOTE_ROOTS = new Set([
  "home", "var", "opt", "tmp", "root", "etc", "usr", "srv", "data", "mnt", "media", "run", "log", "logs", "app", "apps", "www"
]);

type ServerStatusContextSource = "directory" | "file" | "saved" | "none";

/**
 * 行范围选区（Shift 点击「按行复制」）。
 *
 * 关键设计（2026-10-12 用户反馈「选中后日志自己滚动刷新，会不会一直往下复制」）：
 * 同时保存**行下标**与**选中时刻的文本快照**。
 *  - `text` 是复制时的唯一依据 —— 内容随后被翻页/实时追加/头部裁剪改变，复制仍取当初选中的原文。
 *  - `start`/`end` 仅用于渲染高亮；内容变了就与快照对不上，此时隐藏高亮（见 selectionFresh），
 *    避免高亮「往下漂」指向别的行误导用户。
 */
interface ViewerLineSelection {
  start: number;
  end: number;
  /** 建立选区时从完整行数据取的文本快照；复制只认它 */
  text: string;
}

function isJumpServerStatusContextCandidate(value: string): boolean {
  const parts = value.split("/").filter(Boolean);
  return parts.some((part, index) => index > 0 && JUMP_STATUS_REMOTE_ROOTS.has(part.toLowerCase()))
    || isJumpServerAssetRootPath(value);
}

function isJumpServerAssetRootPath(value: string): boolean {
  const parts = value.split("/").filter(Boolean);
  const assetKey = parts[parts.length - 1] || "";
  return parts.length >= 2 && looksLikeJumpServerAssetKey(assetKey);
}

function looksLikeJumpServerAssetKey(value: string): boolean {
  return /\d{1,3}(?:\.\d{1,3}){1,3}/.test(value) || /^[^/\s]+_[^/]+$/.test(value);
}

function getJumpServerStatusContextLabel(value: string): string {
  const parts = value.split("/").filter(Boolean);
  for (let index = 0; index < parts.length; index += 1) {
    if (index > 0 && JUMP_STATUS_REMOTE_ROOTS.has(parts[index].toLowerCase())) {
      return parts[index - 1];
    }
  }
  if (isJumpServerAssetRootPath(value)) {
    return parts[parts.length - 1] || value;
  }
  return value || "未确定目标";
}

function toCssImageUrl(value: string): string {
  const normalized = value.trim();
  if (!normalized) return "none";
  const source = /^(https?:|file:|data:|blob:)/i.test(normalized)
    ? normalized
    : normalized.startsWith("/")
      ? `file://${normalized}`
      : normalized;
  return `url(${JSON.stringify(source)})`;
}

function fontFamilyValue(value: string): string {
  if (value === "pingfang") return "\"PingFang SC\", \"Hiragino Sans GB\", \"Microsoft YaHei\", sans-serif";
  if (value === "microsoft-yahei") return "\"Microsoft YaHei\", \"PingFang SC\", sans-serif";
  if (value === "simsun") return "\"Songti SC\", \"SimSun\", serif";
  if (value === "system") return "-apple-system, BlinkMacSystemFont, \"SF Pro Text\", \"PingFang SC\", sans-serif";
  return "\"Geist\", \"Inter\", -apple-system, \"SF Pro Text\", \"PingFang SC\", \"Hiragino Sans GB\", \"Microsoft YaHei\", sans-serif";
}

/* 首屏关键路径瘦身（2026-11-16）：下面三个组件各自会把重量级依赖拖进入口 chunk ——
   TerminalPanel → @xterm（~370KB）、DiffComparePanel → monaco-editor（~4.2MB）、
   FilePreviewDialog → @codemirror（~356KB）。它们都不参与首屏（终端要用户点开、
   对比是工具抽屉里的面板、预览要打开文件才出现），却因为同步 import 被静态打进
   入口，启动时必须先解析执行完才轮到 React 挂载 —— 实测 CPU 降频 10x 下仅这一步
   就多 1.9s。改为 React.lazy 后它们各自成为独立 chunk，首次真正渲染时才拉取。
   注意：这里只改「加载时机」，组件 props / 内部状态语义完全不变。 */
const LazyTerminalPanel = lazy(() =>
  import("./TerminalWorkspace.js").then((m) => ({ default: m.TerminalPanel }))
);
const LazyDiffComparePanel = lazy(() =>
  import("./DiffComparePanel.js").then((m) => ({ default: m.DiffComparePanel }))
);
const LazyFilePreviewDialog = lazy(() =>
  import("./FilePreviewDialog.js").then((m) => ({ default: m.FilePreviewDialog }))
);

/* 懒加载组件的兜底占位：与启动页/读文件遮罩同一套 lg-* 加载语言，
   避免 chunk 到位前出现空白块。终端面板与对比面板铺满其容器，预览弹窗只占遮罩层。 */
function LazyFallback({ label }: { label: string }) {
  return (
    <div className="lazy-panel-fallback" role="status" aria-live="polite">
      <div className="lg-unit">
        <LogoLoader small />
        <div className="lg-note"><b>{label}</b></div>
      </div>
    </div>
  );
}

export function App() {
  const [servers, setServers] = useState<ServerSummary[]>([]);
  const [serverId, setServerId] = useState(pipUrlParams.get("serverId") ?? "");
  const [filePath, setFilePath] = useState(pipUrlParams.get("filePath") ?? "");
  const [serverFilter, setServerFilter] = useState("");
  const [fileFilter, setFileFilter] = useState("");
  const [keywordInput, setKeywordInput] = useState("");
  const [keywordMode, setKeywordMode] = useState<"phrase" | "any" | "all">("phrase");
  const [excludeInput, setExcludeInput] = useState("");
  const [contextLines, setContextLines] = useState(3);
  const [useRegex, setUseRegex] = useState(false);
  const [selectedPreset, setSelectedPreset] = useState("未选择");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [results, setResults] = useState<LogSearchResponse | null>(null);
  const [resultTabs, setResultTabs] = useState<ViewerResultTab[]>([]);
  const [searchTask, setSearchTask] = useState<LogSearchTaskResponse | null>(null);
  const [activeLogView, setActiveLogView] = useState<"search" | "files">(isStandaloneViewerWindow ? "search" : ((pipUrlParams.get("activeLogView") as "search" | "files") || "files"));
  /* 终端独立窗口（pip terminal）一进来就该展开终端面板。原实现靠下方
     「服务器重置」effect 在挂载时 setTerminalPanelOpen(isStandaloneTerminalWindow)，
     而该 effect 现在只对 serverId 变化做破坏性重置，首次挂载不再执行那一步，
     因此把初始值直接给对，不依赖 effect 时机。 */
  const [terminalPanelOpen, setTerminalPanelOpen] = useState(isStandaloneTerminalWindow);
  const [terminalDetached, setTerminalDetached] = useState(false);
  /* 旧单会话 id：迁移来源 + openPipWindow 弹窗协议参数（新模型见 terminalTabs） */
  const [terminalSessionId, setTerminalSessionId] = useState(pipUrlParams.get("terminalSessionId") || "");
  /* 终端内多标签组（每工作区独立持久化）；独立终端窗从 URL 构造单标签 */
  const [terminalTabs, setTerminalTabs] = useState<TerminalTabState[]>(() => {
    if (!isStandaloneTerminalWindow) {
      return [];
    }
    const sessionId = pipUrlParams.get("terminalSessionId")?.trim() || "";
    const seedServerId = pipUrlParams.get("serverId") || "server";
    return [{ tabId: "tt-standalone", sessionId: sessionId || createTerminalSessionId(seedServerId), kind: "server" as const }];
  });
  const [activeTerminalTabId, setActiveTerminalTabId] = useState<string>(() => (isStandaloneTerminalWindow ? "tt-standalone" : ""));
  /* pane 会话状态 map（激活标签的状态供工具栏/独立窗标题派生） */
  const [terminalPaneStates, setTerminalPaneStates] = useState<Record<string, TerminalPaneSessionState>>({});
  const [terminalOverlay, setTerminalOverlay] = useState<"none" | "ai">("none");
  const [activeViewerTabId, setActiveViewerTabId] = useState("file");
  const [workspaceSessions, setWorkspaceSessions] = useState<WorkspaceSession[]>([]);
  const [activeWorkspaceSessionId, setActiveWorkspaceSessionId] = useState<string | null>(null);
  const [fileEntries, setFileEntries] = useState<LogFileEntry[]>([]);
  const [isDirectoryLoading, setIsDirectoryLoading] = useState(false);
  const [directoryPath, setDirectoryPath] = useState(pipUrlParams.get("directoryPath") || defaultDirectoryPath);
  const [statusContextPath, setStatusContextPath] = useState("");
  const [directoryNavBackStack, setDirectoryNavBackStack] = useState<string[]>([]);
  const [directoryNavForwardStack, setDirectoryNavForwardStack] = useState<string[]>([]);
  const [fileMeta, setFileMeta] = useState<LogFileMetaResponse | null>(null);
  const [sliceOffset, setSliceOffset] = useState(0);
  const [sliceLength, setSliceLength] = useState(64 * 1024);
  const [sliceLengthMode, setSliceLengthMode] = useState<"auto" | "manual">("auto");
  const [sliceData, setSliceData] = useState<LogSliceResponse | null>(null);
  const [searchStartedAt, setSearchStartedAt] = useState<number | null>(null);
  const { searchNow } = useSearchTimer(searchStartedAt);
  const [selectedImportTool, setSelectedImportTool] = useState<"finalshell" | "xshell">("finalshell");
  /* 2026-10-29 拆分（用户反馈「点 FinalShell 导入时 Xshell 状态也跟着变」）：
     原来 FinalShell 与 Xshell 共用同一个 importStatus，导入任一工具都会把
     两边的「导入状态」一起改掉。现在按工具拆成两套。 */
  const [importStatus, setImportStatus] = useState("尚未导入连接。");
  const [xshellImportStatus, setXshellImportStatus] = useState("尚未导入连接。");
  const [importPath, setImportPath] = useState("尚未解析配置目录。");
  const [finalShellPath, setFinalShellPath] = useState("");
  const [finalShellDetectedPaths, setFinalShellDetectedPaths] = useState<string[]>([]);
  const [finalShellLastImportedAt, setFinalShellLastImportedAt] = useState("");
  const [xshellDetectedPaths] = useState<string[]>([]);
  const [xshellLastImportedAt, setXshellLastImportedAt] = useState("");
  /* 传输状态按 serverId 分槽（2026-12-08）：多台服务器（尤其同目录）同时上传/下载时，
     进度、暂停态、逐文件队列、待确认冲突全部按服务器隔离，切换 tab 不再串台。 */
  const transferStore = useTransferStateStore();
  const uploadProgress = serverId ? (transferStore.uploadProgressByServer[serverId] ?? null) : null;
  const downloadProgress = serverId ? (transferStore.downloadProgressByServer[serverId] ?? null) : null;
  const uploadFileQueue = serverId ? (transferStore.uploadQueueByServer[serverId] ?? []) : [];
  const uploadPaused = serverId ? Boolean(transferStore.uploadPausedByServer[serverId]) : false;
  const uploadConflicts = serverId ? (transferStore.uploadConflictsByServer[serverId] ?? null) : null;
  const [contextMenu, setContextMenu] = useState<FileContextMenuState | null>(null);
  /* 空白处右键菜单（用户反馈 2026-09-30）：文件列表/目录树空白右键 → 新建/上传/刷新等目录级操作 */
  const [blankContextMenu, setBlankContextMenu] = useState<{ x: number; y: number } | null>(null);
  const [workspaceTabMenu, setWorkspaceTabMenu] = useState<WorkspaceTabMenuState | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  /* 关闭二次确认（2026-10-30 用户反馈「wind 点关闭直接 kill，没有反应时间」）：
     主进程拦截 close 转告渲染层（自绘 ✕ / Alt+F4 统一），这里弹框。
     独立于 confirmDialog：通用确认框的 onClose 被各流程共用，本流程取消时
     需要专门回传主进程清挂起标记（cancelCloseWindow），故单独一套状态。 */
  const [closeConfirmDialog, setCloseConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const closeConfirmOpenRef = useRef(false);
  const closeConfirmDecidedRef = useRef(false);
  /* 连接失败提示（2026-10-29）：替代此前「失败即强制跳设置中心」的打断式行为。
     用户在弹框里自行决定「去修改凭证 / 稍后再说」，当前视图不受影响。 */
  const [connectionIssue, setConnectionIssue] = useState<{ message: string; hint: string } | null>(null);
  /* 导入变更预览弹层：null = 关闭；有值 = 打开并指定工具 */
  const [importPreviewTool, setImportPreviewTool] = useState<"finalshell" | "xshell" | null>(null);
  const [renameDialog, setRenameDialog] = useState<{ entry: LogFileEntry; newName: string } | null>(null);
  const [moveDialog, setMoveDialog] = useState<{ entry: LogFileEntry; targetDir: string } | null>(null);
  const [batchMoveDialog, setBatchMoveDialog] = useState<{ entries: LogFileEntry[]; targetDir: string } | null>(null);
  const [extractDialog, setExtractDialog] = useState<{ filePath: string; fileName: string; targetDir: string } | null>(null);
  const [mkdirDialog, setMkdirDialog] = useState<{ parentDir: string; dirName: string } | null>(null);
  const [compressDialog, setCompressDialog] = useState<{ sourcePath: string; sourceName: string; archiveType: "tar.gz" | "zip"; targetDir: string } | null>(null);
  const [recordingSession, setRecordingSession] = useState<LogRecordingSessionResponse | null>(null);
  const [previewDialog, setPreviewDialog] = useState<PreviewDialogState | null>(null);
  const { isElectron, isMacOS } = useElectronEnv();
  /* Windows 自绘窗口控制（2026-10-24 方案 B；2026-10-25 修正）。
     覆盖：主窗口 + 日志/终端/工具三种独立小窗（它们在 Windows 都是无边框）。
     必须渲染在 <main> 直属层级（拖拽区之外），原因见渲染处注释。
     工具小窗（pip=utility）在 Windows 仍是系统边框（main.cjs titleBarStyle:"default"），
     系统自带按钮，不能再自绘一套 → 排除。 */
  const hasWinControls =
    isElectron
    && (window as any).electronAPI?.platform === "win32"
    && (isStandaloneViewerWindow || isStandaloneTerminalWindow || !isStandalonePipWindow);
  /* 窗口圆角（2026-11-10）：Windows 无边框窗口改为透明，四角由 CSS 画
     （DWM 硬裁会有 1px 阶梯）。最大化时归零，否则屏幕四角会露出圆角缝。 */
  const windowMaximized = useWindowMaximized();
  const { toasts, showToast, updateToast, dismissToast } = useToasts();
  const { isBusy, actionStatus, activityLines, setIsBusy, setActionStatus, pushActivity, withBusy } = useAsyncStatus({ showToast, updateToast, dismissToast });
  /* ---- 批量日志（多节点）：批量对象 = 已打开的工作区会话。
     录制走现有 /api/logs/recordings 接口并发调用；实时为每会话一条 /ws/live。
     连接守卫：未连接的开始时自动 apiTestConnection，未选文件的会话不可勾选。 ---- */
  const [multiPanelOpen, setMultiPanelOpen] = useState(false);
  const [multiLivePanelOpen, setMultiLivePanelOpen] = useState(false);
  const [multiCheckedIds, setMultiCheckedIds] = useState<Set<string>>(new Set());
  const [multiConnectingIds, setMultiConnectingIds] = useState<Set<string>>(new Set());
  /* 停止后的「本次结果」视图开关：与「上次录制」历史分开，关闭面板/开新一批后归入历史 */
  const [multiShowResult, setMultiShowResult] = useState(false);
  const multiRec = useMultiNodeRecording({
    onStatus: setActionStatus,
    pushActivity,
    showToast,
    updateToast,
    onStopped: () => setMultiShowResult(true),
  });
  const multiLive = useMultiNodeLive({ pushActivity });
  const multiRecordingCount = multiRec.targets.filter((t) => t.status === "recording" || t.status === "stopping").length;
  const isRecordingCombined = Boolean(recordingSession) || multiRecordingCount > 0;
  const { localServiceState, localServiceStatusText, checkLocalServiceHealth } = useLocalService({ isElectron, setActionStatus, pushActivity, onServiceRestored: async () => { await fetchServers(); await fetchFinalShellSettings(); } });
  /* 在线更新（update-center-v1）：App 级订阅桌面更新状态；含启动自动检查（每会话一次）与红点来源 */
  const desktopUpdate = useDesktopUpdate();
  /* 连接服务（Gateway）设置：草稿地址/令牌 + 测试结果；保存后持久化并重载页面 */
  const initialGatewayConfig = useMemo(() => readGatewayConfig(), []);
  const [gatewayDraftBaseUrl, setGatewayDraftBaseUrl] = useState(initialGatewayConfig.baseUrl);
  const [gatewayDraftToken, setGatewayDraftToken] = useState(initialGatewayConfig.token);
  const [gatewayTestState, setGatewayTestState] = useState<GatewayTestState | null>(null);

  const isLocalGatewayHost = useCallback((baseUrl: string) => {
    if (!baseUrl) return true;
    try {
      const host = new URL(baseUrl).hostname.toLowerCase();
      return host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "[::1]";
    } catch {
      return false;
    }
  }, []);

  /* 局域网/本机地址（私网 IP、localhost、无点主机名、.local）允许 http；
     公网地址才强制 https（混合内容拦截只对 https 页面 + 不可信目标生效） */
  const isPrivateGatewayHost = useCallback((baseUrl: string) => {
    if (!baseUrl) return true;
    try {
      const host = new URL(baseUrl).hostname.toLowerCase();
      if (host === "localhost" || host === "::1" || host === "[::1]") return true;
      if (/^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host)) return true;
      if (/^172\.(1[6-9]|2\d|3[01])\./.test(host)) return true;
      if (host.endsWith(".local") || !host.includes(".")) return true;
      return false;
    } catch {
      return false;
    }
  }, []);

  /* 扩展访问远程网关需要动态 host 权限；localhost 已在静态 host_permissions 中，桌面端无权限体系 */
  const requestGatewayHostPermission = useCallback(async (normalizedBase: string): Promise<boolean> => {
    if (!normalizedBase || isElectron || isLocalGatewayHost(normalizedBase)) {
      return true;
    }
    const chromeApi = (globalThis as { chrome?: { permissions?: { request?: (permissions: { origins: string[] }) => Promise<boolean> } } }).chrome;
    if (!chromeApi?.permissions?.request) {
      return true;
    }
    try {
      return Boolean(await chromeApi.permissions.request({ origins: [`${normalizedBase}/*`] }));
    } catch {
      return false;
    }
  }, [isElectron, isLocalGatewayHost]);

  const testGatewayConfig = useCallback(async () => {
    setGatewayTestState({ tone: "neutral", text: "正在测试连接服务..." });
    const result = await apiProbeGateway(gatewayDraftBaseUrl.trim() || DEFAULT_GATEWAY_BASE, gatewayDraftToken);
    setGatewayTestState({ tone: result.ok ? "success" : "danger", text: result.message });
  }, [gatewayDraftBaseUrl, gatewayDraftToken]);

  const saveGatewayConfig = useCallback(async () => {
    const trimmedBase = gatewayDraftBaseUrl.trim();
    let normalized = "";
    if (trimmedBase) {
      normalized = normalizeGatewayBase(trimmedBase) || "";
      if (!normalized) {
        setGatewayTestState({ tone: "danger", text: "地址格式无效，示例：https://gw.example.com 或 http://localhost:4040" });
        return;
      }
      const protocol = new URL(normalized).protocol;
      if (!isPrivateGatewayHost(normalized) && protocol === "http:") {
        setGatewayTestState({ tone: "danger", text: "公网地址必须使用 https（浏览器会拦截不安全的远程 WebSocket）；局域网地址可用 http" });
        return;
      }
      if (!(await requestGatewayHostPermission(normalized))) {
        setGatewayTestState({ tone: "danger", text: "浏览器站点权限被拒绝，无法访问该地址" });
        return;
      }
      writeGatewayConfig({ baseUrl: normalized, token: gatewayDraftToken });
      applyGatewayConfig({ baseUrl: normalized, token: gatewayDraftToken });
    } else {
      /* 地址留空 = 默认本地服务；令牌仍要保留（本地服务也可能开启 GATEWAY_TOKEN） */
      writeGatewayConfig({ baseUrl: "", token: gatewayDraftToken });
      applyGatewayConfig({ baseUrl: "", token: gatewayDraftToken });
    }
    pushActivity(`连接服务已更新：${localServiceBase}，页面即将重载。`);
    window.location.reload();
  }, [gatewayDraftBaseUrl, gatewayDraftToken, isPrivateGatewayHost, pushActivity, requestGatewayHostPermission]);

  const resetGatewayConfig = useCallback(() => {
    clearGatewayConfig();
    applyGatewayConfig({ baseUrl: "", token: "" });
    setGatewayDraftBaseUrl("");
    setGatewayDraftToken("");
    pushActivity("连接服务已恢复默认（本地服务），页面即将重载。");
    window.location.reload();
  }, [pushActivity]);
  const [preserveTerminalOnInactive, setPreserveTerminalOnInactive] = useState(false);
  const [pendingLiveFollowRestore, setPendingLiveFollowRestore] = useState<WorkspaceSessionState | null>(null);
  const isWorkspaceSwitchLocked = isBusy || searchTask?.status === "queued" || searchTask?.status === "running";
  /* 关闭会话只认检索锁：自动连接/存凭证这类 isBusy 动作有 serverIdRef 守卫，
     中途关 tab 会被安全打断；而直连一次 5 秒起、连不上 30 秒+，用 isBusy 锁关闭
     就是「点 × 没反应，要点好几下」（2026-11-03 用户反馈）。 */
  const isSessionCloseLocked = searchTask?.status === "queued" || searchTask?.status === "running";
  const [fileLoadingName, setFileLoadingName] = useState("");
  const [isDragOver, setIsDragOver] = useState(false);
  /* 拖拽覆盖层摘要：dragover 阶段浏览器允许读 items.length（不能读内容），
     所以能报顶层项数；文件夹内部数量必须等放下后才知道。 */
  const [dragSummary, setDragSummary] = useState<{
    itemCount: number;
    hasDirectory: boolean;
    targetLabel?: string;
  } | null>(null);
  const {
    uiTheme,
    setUiTheme,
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
    setUiAccentOverride,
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
    setTerminalBackdropIntensity,    terminalCursorStyle,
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
  } = useUiTheme();
  // 深链：?settings=connections|preferences 直接打开设置中心（web 端验证与分享用）
  const [showConnectionSettings, setShowConnectionSettings] = useState(() => new URLSearchParams(window.location.search).has("settings"));
  const [showTransferHistory, setShowTransferHistory] = useState(() => new URLSearchParams(window.location.search).has("transfer"));
  const [paletteOpen, setPaletteOpen] = useState(false);
  /* 侧栏移动档（SidepanelMobile）：目录树底部 sheet 的开关。
     移动/宽档的显隐由 styles-sidepanel.css 容器查询决定，组件 DOM 常驻。
     （选服层 2026-11-09 移除：桌面任何档位左侧都有完整服务器列表，覆盖抽屉纯重复）
     Esc 关闭浮层（目录 sheet），与桌面弹层习惯一致 */
  const [dirSheetOpen, setDirSheetOpen] = useState(false);
  /* Esc 关闭侧栏移动档浮层（目录 sheet），与桌面弹层习惯一致 */
  useEffect(() => {
    if (!dirSheetOpen) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") {
        return;
      }
      event.stopPropagation();
      setDirSheetOpen(false);
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [dirSheetOpen]);
  const [settingsWorkspaceView, setSettingsWorkspaceView] = useState<SettingsWorkspaceView>(() => {
    const param = new URLSearchParams(window.location.search).get("settings");
    if (param === "connections" || param === "gateway" || param === "preferences" || param === "update") {
      return param;
    }
    return readLastSettingsView();
  });
  const [manualServerDraft, setManualServerDraft] = useState<ManualServerDraft>(() => createManualServerDraft());
  const [showQueryAdvanced, setShowQueryAdvanced] = useState(false);
  const [credentialStatus, setCredentialStatus] = useState<ServerCredentialStatus | null>(null);
  const [serverRouteConfig, setServerRouteConfig] = useState<ServerRouteConfig | null>(null);
  const [connectionTestStatus, setConnectionTestStatus] = useState<ServerConnectionTestResponse | null>(null);
  const [credentialUsername, setCredentialUsername] = useState("");
  const [credentialPassword, setCredentialPassword] = useState("");
  const [credentialPrivateKey, setCredentialPrivateKey] = useState("");
  const [preferredBastionId, setPreferredBastionId] = useState(pipUrlParams.get("bastionId") || "");
  const [jumpMode, setJumpMode] = useState<"auto" | "jumpserver-search">("auto");
  const [jumpSearchKeyword, setJumpSearchKeyword] = useState("");
  const [jumpAssetId, setJumpAssetId] = useState("");
  const [jumpAssetOptions, setJumpAssetOptions] = useState<JumpServerAssetOption[]>([]);
  const [isPinned, setIsPinned] = useState(false);
  const [showFileTools, setShowFileTools] = useState(false);
  const [showViewerDebugPanel, setShowViewerDebugPanel] = useState(false);
  const [errorHighlightEnabled, setErrorHighlightEnabled] = useState(() => pipUrlParams.get("errorHighlight") === "1");
  const [resultContextMode, setResultContextMode] = useState(false);
  const [showKeywordBar, setShowKeywordBar] = useState(true);
  // S4 实时状态带：实时过滤关键字（原型 540-543 的过滤框，默认空=不过滤）
  const [liveFilterInput, setLiveFilterInput] = useState("");
  const [showPathHistory, setShowPathHistory] = useState(false);
  const [transferHistory, setTransferHistory] = useState<TransferHistoryEntry[]>(() => readTransferHistory());
  const [directoryInput, setDirectoryInput] = useState("");
  const [pathbarMode, setPathbarMode] = useState<"browse" | "edit">("browse");
  const [selectedFilePaths, setSelectedFilePaths] = useState<string[]>([]);
  /* 目录树宽：null = 用户从未拖拽 → 由 CSS 按档位给默认宽（宽档 208 / 侧栏窄档 132）。
     一旦拖拽过就落成像素值，各宿主共用（沿用原持久化语义）。 */
  const [browserTreeWidth, setBrowserTreeWidth] = useState<number | null>(() => readBrowserTreeWidth());
  const [activityPanelHeight, setActivityPanelHeight] = useState(() => readActivityPanelHeight());
  const [resultTabCounter, setResultTabCounter] = useState(1);
  const [activeHighlightIndex, setActiveHighlightIndex] = useState(0);
  const [viewerMatchLineIndices, setViewerMatchLineIndices] = useState<number[]>([]);
  const [viewerScrollState, setViewerScrollState] = useState<VirtualLogViewerScrollState | null>(null);
  const [viewerOverviewDragging, setViewerOverviewDragging] = useState(false);
  const [viewerOverviewDraft, setViewerOverviewDraft] = useState(0);
  const [fileSortKey, setFileSortKey] = useState<"name" | "size" | "kind" | "modifiedTime">("name");
  const [fileSortDirection, setFileSortDirection] = useState<"asc" | "desc">("asc");
  const [readerPositionDraft, setReaderPositionDraft] = useState(0);
  const [readerPositionDragging, setReaderPositionDragging] = useState(false);
  const [readerPreviewContent, setReaderPreviewContent] = useState("");
  const [readerPreviewOffset, setReaderPreviewOffset] = useState<number | null>(null);
  const [readerPreviewLoading, setReaderPreviewLoading] = useState(false);
  const [lineContextState, setLineContextState] = useState<LineContextState | null>(null);
  const [highlightCount, setHighlightCount] = useState(0);
  const [viewerSelMenu, setViewerSelMenu] = useState<{ x: number; y: number; text: string } | null>(null);
  const [viewerLineCopyRange, setViewerLineCopyRange] = useState<ViewerLineSelection | null>(null);
  const [showBookmarkPanel, setShowBookmarkPanel] = useState(false);
  const [showUtilityWorkspace, setShowUtilityWorkspace] = useState(false);
  const [activeUtilityPanel, setActiveUtilityPanel] = useState<UtilityPanelType>("compare");
  /* 对比面板是否曾被打开过。它原先是常挂载（靠 visible 显隐）以保住本地文件选择与
     diff 状态；改成 lazy 后必须「首次打开才挂载」，否则组件一渲染就会立刻去拉
     monaco（4.2MB），等于把优化又抵消掉。挂载后即长留，语义与改动前一致。 */
  const [compareEverOpened, setCompareEverOpened] = useState(false);
  const [serverSystemProfile, setServerSystemProfile] = useState<ServerSystemProfileResponse | null>(null);
  const [serverSystemProfileLoading, setServerSystemProfileLoading] = useState(false);
  const [serverSystemProfileError, setServerSystemProfileError] = useState("");
  const [serverSystemProfileAutoRefresh, setServerSystemProfileAutoRefresh] = useState(true);
  const [multiFileMode, setMultiFileMode] = useState(false);
  const [filePattern, setFilePattern] = useState("*.log");
  /* 终端视图打开动作（openTerminalView/toggleTerminalPanel 语义）：确保至少一个标签 + setTerminalPanelOpen(true) */
  const ensureAtLeastOneTerminalTab = useCallback(() => {
    if (terminalTabs.length > 0) {
      return;
    }
    const legacy = terminalSessionId.trim();
    const tab = legacy
      ? createTerminalTabState(serverId, legacy)
      : createTerminalTabState(serverId);
    setTerminalTabs([tab]);
    setActiveTerminalTabId(tab.tabId);
  }, [terminalTabs, terminalSessionId, serverId]);
  /* 双轨拆除：单例 useTerminalSession 已移入 TerminalWorkspace 的每标签 pane；
     窗口管理器只保留「打开 = 确保标签 + 开面板」的语义，协议动作一律 no-op。 */
  const terminalSessionShim: ReturnType<typeof useTerminalSession> = {
    connected: false,
    retryCount: 0,
    containerRef: { current: null },
    startTerminal: () => {
      ensureAtLeastOneTerminalTab();
    },
    stopTerminal: () => {
      /* 关闭终端视图 = 保留会话（pane 卸载时自行 detach，网关保留 90s） */
    },
    focusTerminal: () => {},
    focusTerminalSoon: () => {},
    fitTerminal: () => {},
    resizeToContainer: () => false,
    getSelection: () => "",
    clearSelection: () => {},
    pasteToTerminal: () => {},
  };
  const keywordInputRef = useRef<HTMLInputElement | null>(null);
  const directoryInputRef = useRef<HTMLInputElement | null>(null);
  const virtualViewerRef = useRef<VirtualLogViewerHandle | null>(null);
  const viewerContentShellRef = useRef<HTMLDivElement | null>(null);
  const browserGridRef = useRef<HTMLDivElement | null>(null);
  const directoryMouseNavRef = useRef<{ button: number; at: number } | null>(null);
  const contextMenuRef = useRef<HTMLDivElement | null>(null);
  const blankContextMenuRef = useRef<HTMLDivElement | null>(null);
  const workspaceTabMenuRef = useRef<HTMLDivElement | null>(null);
  
  const viewerDebugRef = useRef<HTMLDivElement | null>(null);
  const readerRailRef = useRef<HTMLDivElement | null>(null);
  const sliceTrackRef = useRef<HTMLDivElement | null>(null);
  const viewerOverviewRailRef = useRef<HTMLDivElement | null>(null);
  const initializedRef = useRef(false);
  const autoConnectServerRef = useRef("");
  /* 「连接中空态却没有请求在飞」的自愈节流（2026-11-27）。
     见下方 stalledConnectRetryRef 的使用处：同一台服务器最多自动补救一次，
     避免真失败（网络确实不通）时每帧重试把网关打爆。 */
  const stalledConnectRetryRef = useRef("");
  const sliceScrollAnchorRef = useRef<"top" | "bottom" | null>(null);
  const wheelSliceLockRef = useRef(false);
  /* 行选区是否已过期（内容变化后快照对不上）：供 Shift 点击回调即时读取 */
  const viewerLineSelectionStaleRef = useRef(false);
  const wheelSliceIntentRef = useRef<{ direction: "prev" | "next"; count: number; at: number } | null>(null);
  const lastResultTabIdRef = useRef("");
  const { treeResizeRef, activityPanelResizeRef } = usePanelResize(setBrowserTreeWidth, setActivityPanelHeight);
  const readerPreviewRequestRef = useRef(0);
  const jumpToMatchRequestRef = useRef(0);
  const openFileRequestRef = useRef(0);
  const serverSystemProfileRequestRef = useRef(0);
  const serverSystemProfileLoadingRef = useRef(false);
  const sliceRequestRef = useRef(0);
  const lastSearchResultsRef = useRef<LogSearchResponse | null>(null);
  const jumpAssetAutoSearchKeyRef = useRef("");
  const readerDraftFrameRef = useRef<number | null>(null);
  const readerPendingDraftRef = useRef<number | null>(null);
  const previewWarmRef = useRef(new Set<string>());
  const { sliceCacheRef, sliceWarmRef, previewCacheRef, cacheSlicePayload, getCachedSlice, warmSlice: warmSliceFromCache, warmNeighborSlices: warmNeighborSlicesFromCache } = useSliceCache();
  const prevServerIdForResetRef = useRef(serverId);
  const serverIdRef = useRef(serverId);
  const workspaceSessionStatesRef = useRef<Record<string, WorkspaceSessionState>>({});
  const pendingWorkspaceActivationRef = useRef<{ session: WorkspaceSession; state: WorkspaceSessionState; fromCache: boolean } | null>(null);
  const restoringWorkspaceStateRef = useRef<WorkspaceSessionState | null>(null);
  const restoringWorkspaceFromCacheRef = useRef(false);
  const skipServerSelectionResetRef = useRef(false);
  const skipServerAutoConnectRef = useRef(false);
  const standaloneViewerSnapshotRef = useRef<ViewerPipSnapshot | null>(isStandaloneViewerWindow ? readViewerPipSnapshot() : null);
  const standaloneViewerSnapshotAppliedRef = useRef(false);

  const liveReconnectRef = useRef<((target: { filePath: string; fileName: string }) => void) | null>(null);
  const liveFollow = useLiveFollow({
    serverId,
    sliceContent: sliceData?.content,
    onStatus: setActionStatus,
    onActivity: pushActivity,
    onReconnectNeeded: liveReconnectRef,
    viewerRef: virtualViewerRef,
  });
  const {
    liveFollowEnabled, liveFollowConnected, liveFollowContent,
    liveFollowRetryCount, liveFollowPaused, viewerNotAtBottom, viewerJumping,
    setLiveFollowPaused, setLiveFollowContent,
    startLiveFollow, stopLiveFollow, clearLiveContent,
    handleViewerNearBottomChange, scrollViewerToBottom,
  } = liveFollow;

  const captureViewerPipSnapshot = useCallback((): ViewerPipSnapshot => ({
    serverId,
    filePath,
    directoryPath,
    keywordInput,
    keywordMode,
    excludeInput,
    useRegex,
    preferredBastionId,
    activeLogView,
    activeViewerTabId,
    results,
    resultTabs: [...resultTabs],
    searchStartedAt,
    fileMeta,
    sliceOffset,
    sliceLength,
    sliceLengthMode,
    sliceData,
    lineContextState,
    resultContextMode,
    activeHighlightIndex,
    showFileTools,
    errorHighlightEnabled,
    liveFollowEnabled,
    liveFollowPaused,
    liveFollowContent,
  }), [serverId, filePath, directoryPath, keywordInput, keywordMode, excludeInput, useRegex, preferredBastionId, activeLogView, activeViewerTabId, results, resultTabs, searchStartedAt, fileMeta, sliceOffset, sliceLength, sliceLengthMode, sliceData, lineContextState, resultContextMode, activeHighlightIndex, showFileTools, errorHighlightEnabled, liveFollowEnabled, liveFollowPaused, liveFollowContent]);

  const pipLiveFollowRef = useRef(false);
  const liveFollowEnabledRef = useRef(false);
  const errorHighlightEnabledRef = useRef(false);
  liveFollowEnabledRef.current = liveFollowEnabled;
  errorHighlightEnabledRef.current = errorHighlightEnabled;
  function resolveCurrentLiveFollowEnabled() {
    if (liveFollowEnabled || liveFollowConnected || liveFollowEnabledRef.current) {
      return true;
    }
    const liveButton = document.querySelector<HTMLButtonElement>('button[title*="实时跟随"]');
    return Boolean(liveButton?.classList.contains("btn-live-active") || liveButton?.title.includes("停止"));
  }
  const pip = usePictureInPicture({
    width: 980,
    height: 680,
    onOpen: () => {
      // 仅 Electron 独立小窗（独立进程 / 独立状态树）需要「主窗停止 → 小窗接管」；
      // 浏览器 Document PiP 与主窗共用同一 React 状态树（仅 portal 换 document 渲染），
      // 若在浏览器下停掉，会连带主界面一起变成「未开启」。
      if (isElectron && resolveCurrentLiveFollowEnabled()) {
        pipLiveFollowRef.current = true;
        stopLiveFollow({ keepContent: true });
        setActionStatus("实时跟随已转移到小窗。");
      }
    },
    onClose: () => {
      setActionStatus("日志小窗已关闭");
      if (pipLiveFollowRef.current && filePath.trim()) {
        pipLiveFollowRef.current = false;
        startLiveFollow(filePath, selectedFileName || filePath);
        setActionStatus("已从小窗恢复实时跟随。");
      }
    },
    electronPipParams: () => {
      writeViewerPipSnapshot(captureViewerPipSnapshot());
      return {
        serverId,
        filePath,
        directoryPath,
        bastionId: preferredBastionId,
        activeLogView,
        errorHighlight: errorHighlightEnabledRef.current,
        liveFollow: resolveCurrentLiveFollowEnabled(),
      };
    },
  });

  useEffect(() => {
    serverIdRef.current = serverId;
  }, [serverId]);


  useEffect(() => {
    if (!isStandaloneViewerWindow || standaloneViewerSnapshotAppliedRef.current) {
      return;
    }
    const snapshot = standaloneViewerSnapshotRef.current;
    if (!snapshot || snapshot.serverId !== serverId) {
      return;
    }
    standaloneViewerSnapshotAppliedRef.current = true;
    setKeywordInput(snapshot.keywordInput);
    setKeywordMode(snapshot.keywordMode);
    setExcludeInput(snapshot.excludeInput || "");
    setUseRegex(snapshot.useRegex);
    setPreferredBastionId(snapshot.preferredBastionId);
    setResults(snapshot.results);
    setResultTabs(snapshot.resultTabs);
    setSearchStartedAt(snapshot.searchStartedAt);
    setActiveLogView(snapshot.activeLogView);
    setActiveViewerTabId(snapshot.activeViewerTabId);
    setDirectoryPath(snapshot.directoryPath);
    setDirectoryInput(snapshot.directoryPath || "/");
    setStatusContextPath(
      [snapshot.filePath?.trim() || "", snapshot.directoryPath?.trim() || ""].find(isJumpServerStatusContextCandidate) || ""
    );
    setDirectoryNavBackStack([]);
    setDirectoryNavForwardStack([]);
    setFilePath(snapshot.filePath);
    setFileMeta(snapshot.fileMeta);
    setSliceOffset(snapshot.sliceOffset);
    setSliceLength(snapshot.sliceLength);
    setSliceLengthMode(snapshot.sliceLengthMode);
    setSliceData(snapshot.sliceData);
    setLineContextState(snapshot.lineContextState);
    setResultContextMode(snapshot.resultContextMode);
    setActiveHighlightIndex(snapshot.activeHighlightIndex);
    setShowFileTools(snapshot.showFileTools);
    setErrorHighlightEnabled(snapshot.errorHighlightEnabled);
    setLiveFollowContent(snapshot.liveFollowContent);
    setLiveFollowPaused(snapshot.liveFollowPaused);
  }, [serverId]);

  function resetFileReaderState() {
    sliceRequestRef.current += 1;
    readerPreviewRequestRef.current += 1;
    setFileMeta(null);
    setSliceData(null);
    setLineContextState(null);
    setSliceOffset(0);
    setReaderPositionDraft(0);
    setReaderPositionDragging(false);
    setReaderPreviewContent("");
    setReaderPreviewOffset(null);
    setReaderPreviewLoading(false);
    setLiveFollowContent("");
    previewCacheRef.current.clear();
    previewWarmRef.current.clear();
    sliceCacheRef.current.clear();
    sliceWarmRef.current.clear();
  }

  const workspaceSessionSetters: WorkspaceSessionSetters = {
    setActiveWorkspaceSessionId,
    setServerId,
    setKeywordInput,
    setKeywordMode,
    setExcludeInput,
    setContextLines,
    setUseRegex,
    setSelectedPreset,
    setStartDate,
    setEndDate,
    setStartTime,
    setEndTime,
    setCredentialStatus,
    setCredentialUsername,
    setCredentialPassword,
    setCredentialPrivateKey,
    setServerRouteConfig,
    setConnectionTestStatus,
    setPreferredBastionId,
    setJumpMode,
    setJumpSearchKeyword,
    setJumpAssetId,
    setJumpAssetOptions,
    setResults,
    setResultTabs,
    setSearchTask,
    setSearchStartedAt,
    setActiveLogView,
    setActiveViewerTabId,
    setDirectoryPath,
    setDirectoryInput,
    setFilePath,
    setStatusContextPath,
    setFileEntries,
    setFileMeta,
    setSliceOffset,
    setSliceLength,
    setSliceLengthMode,
    setSliceData,
    setLineContextState,
    setResultContextMode,
    setSelectedFilePaths,
    setResultTabCounter,
    setActiveHighlightIndex,
    setShowQueryAdvanced,
    setShowFileTools,
    setErrorHighlightEnabled,
    setPathbarMode,
    setBatchMoveDialog,
    setShowPathHistory,
    setShowTransferHistory,
    setFileLoadingName,
    setTerminalSessionId,
    setTerminalTabs,
    setActiveTerminalTabId,
    setTerminalDetached,
    setTerminalPanelOpen,
    setTerminalOverlay,
    setPreserveTerminalOnInactive,
    setRecordingSession,
    setLiveFollowContent,
    setLiveFollowPaused,
    setPendingLiveFollowRestore,
    setReaderPositionDraft,
    setReaderPositionDragging,
    setReaderPreviewContent,
    setReaderPreviewOffset,
    setReaderPreviewLoading,
  };

  const {
    storeWorkspaceSessionState,
    readWorkspaceSessionState,
    applyWorkspaceSessionState,
    startWorkspaceActivation,
  } = useWorkspaceSessionManager({
    serverId,
    activeWorkspaceSessionId,
    filePath,
    directoryPath,
    statusContextPath,
    keywordInput,
    keywordMode,
    excludeInput,
    contextLines,
    useRegex,
    selectedPreset,
    startDate,
    endDate,
    startTime,
    endTime,
    credentialStatus,
    credentialUsername,
    serverRouteConfig,
    connectionTestStatus,
    preferredBastionId,
    jumpMode,
    jumpSearchKeyword,
    jumpAssetId,
    jumpAssetOptions,
    results,
    resultTabs,
    searchStartedAt,
    activeLogView,
    activeViewerTabId,
    fileEntries,
    fileMeta,
    sliceOffset,
    sliceLength,
    sliceLengthMode,
    sliceData,
    lineContextState,
    resultContextMode,
    selectedFilePaths,
    resultTabCounter,
    activeHighlightIndex,
    showQueryAdvanced,
    showFileTools,
    errorHighlightEnabled,
    showPathHistory,
    showTransferHistory,
    terminalPanelOpen,
    terminalDetached,
    terminalOverlay,
    terminalSessionId,
    terminalTabs,
    activeTerminalTabId,
    recordingSession,
    liveFollowEnabled,
    liveFollowPaused,
    liveFollowContent,
    setters: workspaceSessionSetters,
    workspaceSessionStatesRef,
    pendingWorkspaceActivationRef,
    restoringWorkspaceStateRef,
    restoringWorkspaceFromCacheRef,
    skipServerSelectionResetRef,
    skipServerAutoConnectRef,
    jumpAssetAutoSearchKeyRef,
    previewCacheRef,
    previewWarmRef,
    sliceCacheRef,
    sliceWarmRef,
    isStandaloneViewerWindow,
    isStandaloneTerminalWindow,
    defaultDirectoryPath,
    stopLiveFollow,
    resetFileReaderState,
  });

  useEffect(() => {
    if (!pendingWorkspaceActivationRef.current || terminalPanelOpen || terminalDetached) {
      return;
    }

    const pendingActivation = pendingWorkspaceActivationRef.current;
    pendingWorkspaceActivationRef.current = null;
    applyWorkspaceSessionState(pendingActivation.session, pendingActivation.state, {
      fromCache: pendingActivation.fromCache
    });
  }, [terminalPanelOpen, terminalDetached]);

  useEffect(() => {
    if (!pendingLiveFollowRestore) {
      return;
    }

    if (pendingLiveFollowRestore.serverId !== serverId || pendingLiveFollowRestore.filePath !== filePath) {
      return;
    }

    if (!pendingLiveFollowRestore.liveFollowEnabled || !pendingLiveFollowRestore.filePath.trim()) {
      setPendingLiveFollowRestore(null);
      return;
    }

    const nextFileName = pendingLiveFollowRestore.filePath.split("/").filter(Boolean).pop() || pendingLiveFollowRestore.filePath;
    startLiveFollow(pendingLiveFollowRestore.filePath, nextFileName);
    if (pendingLiveFollowRestore.liveFollowPaused) {
      window.setTimeout(() => setLiveFollowPaused(true), 0);
    }
    setPendingLiveFollowRestore(null);
  }, [pendingLiveFollowRestore, serverId, filePath, startLiveFollow, setLiveFollowPaused]);

  useEffect(() => {
    if (initializedRef.current) {
      return;
    }

    initializedRef.current = true;
    void initializeWorkbench();
  }, []);

  /* L1.1（2026-11-02 拍板）：启动页停留到本地服务就绪（localServiceState 离开 checking），
     消除「splash 淡出后教学位 + 空侧栏抢跑」；超时 3s 兜底放行（落「服务就绪中」halo）。
     最短展示 700ms 策略保留；?splash 预览模式仍常驻。 */
  const splashStateRef = useRef({ removed: false, timeout: 0 });
  useEffect(() => {
    if ((window as any).__SLC_HOLD_SPLASH__ || splashStateRef.current.removed) return;
    const splash = document.getElementById("app-loading");
    if (!splash) return;
    const removeSplash = () => {
      if (splashStateRef.current.removed) return;
      splashStateRef.current.removed = true;
      window.clearTimeout(splashStateRef.current.timeout);
      /* 给入场和等待一个完整节拍，再以就绪状态交接给工作台。 */
      const shownAt = Number((window as any).__SLC_SPLASH_SHOWN_AT__) || 0;
      const remaining = Math.max(0, 1200 - (Date.now() - shownAt));
      window.setTimeout(() => {
        splash.classList.add("is-complete");
        const status = splash.querySelector(".splash-status");
        if (status) status.textContent = "已就绪";
        window.setTimeout(() => {
          splash.style.opacity = "0";
          window.setTimeout(() => {
            splash.remove();
            document.documentElement.removeAttribute("data-splash");
          }, 420);
        }, 180);
      }, remaining);
    };
    if (localServiceState === "checking") {
      if (!splashStateRef.current.timeout) {
        splashStateRef.current.timeout = window.setTimeout(removeSplash, 3000);
      }
      return;
    }
    removeSplash();
  }, [localServiceState]);

  useEffect(() => {
    const serverIdChanged = serverId !== prevServerIdForResetRef.current;
    const restoringState = restoringWorkspaceStateRef.current;
    const isRestoringWorkspace = Boolean(restoringState && restoringState.serverId === serverId);
    const isRestoringFromCache = isRestoringWorkspace && restoringWorkspaceFromCacheRef.current;
    prevServerIdForResetRef.current = serverId;

    if (!serverId) {
      restoringWorkspaceStateRef.current = null;
      restoringWorkspaceFromCacheRef.current = false;
      if (serverIdChanged) {
        terminalSessionShim.stopTerminal();
        setTerminalSessionId("");
        setTerminalTabs([]);
        setActiveTerminalTabId("");
      }
      stopLiveFollow();
      setCredentialStatus(null);
      setCredentialUsername("");
      setCredentialPassword("");
      setCredentialPrivateKey("");
      setServerRouteConfig(null);
      setConnectionTestStatus(null);
      setIsDirectoryLoading(false);
      setPreferredBastionId("");
      setJumpMode("auto");
      setJumpSearchKeyword("");
      setJumpAssetId("");
      setJumpAssetOptions([]);
      jumpAssetAutoSearchKeyRef.current = "";
      setDirectoryPath(defaultDirectoryPath);
      setStatusContextPath("");
      setDirectoryNavBackStack([]);
      setDirectoryNavForwardStack([]);
      setFilePath("");
      setFileEntries([]);
      setResults(null);
      setResultTabs([]);
      setSearchTask(null);
      setSearchStartedAt(null);
      setActiveViewerTabId("file");
      resetFileReaderState();
      return;
    }

    /* 清空连接态只在「真的换了服务器」时做（2026-11-27）。
       本 effect 的依赖里带着 servers，而 fetchServers() 每次都 setServers(全新数组)，
       所以任何一次刷新服务器清单（保存凭证后、服务恢复后、手动刷新）都会重跑这里。
       原实现无条件 setConnectionTestStatus(null) + setFileEntries([])，于是：
       设置中心改完密码 → 保存成功 → fetchServers() → 状态被清成 null →
       既不重连也没有请求在飞 → isConnectingWorkspace 恒为 true，
       主界面永远停在「正在连接 / 等待建立 SSH 连接」，只有手动重连才恢复。
       同一次 serverId 内的刷新不该抹掉已建立的连接结果与目录内容。 */
    if (!isRestoringFromCache && serverIdChanged) {
      setConnectionTestStatus(null);
      setIsDirectoryLoading(false);
    }

    if (!isRestoringWorkspace) {
      if (serverIdChanged && !isStandaloneTerminalWindow) {
        terminalSessionShim.stopTerminal();
        setTerminalSessionId("");
        setTerminalTabs([]);
        setActiveTerminalTabId("");
      }
      /* 以下都是破坏性重置（清目录、清文件列表、停 live follow、清凭证态）。
         只应在 serverId 真的变了时执行 —— 原因同上：本 effect 依赖 servers，
         而 fetchServers() 每次给新数组，刷新清单会让这里重跑一遍。
         原实现无条件执行，导致保存凭证后目录与连接结果被清空且无人重连，
         主界面卡在「正在连接」。 */
      if (serverIdChanged) {
        stopLiveFollow();
        setCredentialStatus(null);
        setCredentialUsername("");
        setCredentialPassword("");
        setCredentialPrivateKey("");
        setServerRouteConfig(null);
        setPreferredBastionId("");
        setJumpMode("auto");
        setJumpSearchKeyword("");
        setJumpAssetId("");
        setJumpAssetOptions([]);
        jumpAssetAutoSearchKeyRef.current = "";
        if (!pipMode) {
          setDirectoryPath(defaultDirectoryPath);
          setStatusContextPath("");
          setDirectoryNavBackStack([]);
          setDirectoryNavForwardStack([]);
          setFilePath("");
          setFileEntries([]);
          setResults(null);
          setResultTabs([]);
          setSearchTask(null);
          setSearchStartedAt(null);
          resetFileReaderState();
          setActiveLogView("files");
          setActiveViewerTabId("file");
        }
        /* 换服务器时收起终端面板（它属于上一台）。同样只在真换了服务器时做，
           否则每次刷新服务器清单都会把用户打开的终端收起来。 */
        setTerminalPanelOpen(isStandaloneTerminalWindow);
      }
    } else {
      restoringWorkspaceStateRef.current = null;
      restoringWorkspaceFromCacheRef.current = false;
    }

    if (!isRestoringFromCache) {
      void fetchCredentialStatus(serverId);
      void fetchServerRoute(serverId);
    }
  }, [serverId, servers, isStandaloneTerminalWindow]);

  useEffect(() => {
    if (skipServerAutoConnectRef.current) {
      skipServerAutoConnectRef.current = false;
      autoConnectServerRef.current = serverId;
      return;
    }

    if (!serverId) {
      /* 关闭全部会话时清掉自动连接记忆：ref 不清的话，重开同一台服务器会被
         「已连接过这台」判断跳过，主界面永远停在「正在连接」空态
         （2026-11-03 用户反馈「关闭后再次打开就一直卡住」）。 */
      autoConnectServerRef.current = "";
      return;
    }

    if (autoConnectServerRef.current === serverId) {
      return;
    }

    const targetServer = servers.find((server) => server.id === serverId);
    const savedDirectory = readLastDirectoryMap()[serverId];
    const pipDir = pipMode ? (pipUrlParams.get("directoryPath") || "") : "";
    autoConnectServerRef.current = serverId;
    window.setTimeout(() => {
      void testServerConnection(pipDir || savedDirectory?.trim() || targetServer?.basePath?.trim() || "/", { auto: true });
    }, 120);
  }, [serverId, servers]);

  useEffect(() => {
    if (pathbarMode === "edit") {
      return;
    }
    setDirectoryInput(directoryPath || "/");
  }, [directoryPath, pathbarMode]);

  const currentStatusContext = useMemo((): { path: string; source: ServerStatusContextSource } => {
    const candidates: Array<{ path: string; source: ServerStatusContextSource }> = [
      { path: directoryPath.trim(), source: "directory" },
      { path: filePath.trim(), source: "file" }
    ];
    return candidates.find((candidate) => isJumpServerStatusContextCandidate(candidate.path)) || { path: "", source: "none" };
  }, [directoryPath, filePath]);

  const effectiveServerStatusContext = useMemo((): { path: string; source: ServerStatusContextSource } => {
    if (currentStatusContext.path) {
      return currentStatusContext;
    }
    const savedPath = statusContextPath.trim();
    if (isJumpServerStatusContextCandidate(savedPath)) {
      return { path: savedPath, source: "saved" };
    }
    return { path: "", source: "none" };
  }, [currentStatusContext, statusContextPath]);

  const serverStatusContextLabel = useMemo(() => {
    if (!effectiveServerStatusContext.path) {
      return "";
    }
    const prefix = effectiveServerStatusContext.source === "directory"
      ? "跟随目录"
      : effectiveServerStatusContext.source === "file"
        ? "跟随日志"
        : "沿用资产";
    return `${prefix}: ${getJumpServerStatusContextLabel(effectiveServerStatusContext.path)}`;
  }, [effectiveServerStatusContext]);

  useEffect(() => {
    if (currentStatusContext.path) {
      setStatusContextPath(currentStatusContext.path);
    }
  }, [currentStatusContext]);

  useEffect(() => {
    if (skipServerSelectionResetRef.current) {
      skipServerSelectionResetRef.current = false;
      return;
    }

    setPathbarMode("browse");
    setBatchMoveDialog(null);
    setSelectedFilePaths([]);
    /* 服务器变了就收起传输记录抽屉（2026-11-06）：
       工作区切换路径已由 useWorkspaceSessionManager 处理，这里兜住「关闭全部
       工作区」「选中态被置空」等不经过 startWorkspaceActivation 的路径 ——
       否则抽屉会留在屏幕上，显示一台已经关掉的服务器的记录。 */
    setShowTransferHistory(false);
  }, [serverId]);

  useEffect(() => {
    const normalizedKeyword = fileFilter.trim().toLowerCase();
    const visibleEntryPaths = new Set(
      fileEntries
        .filter((entry) => entry.name.toLowerCase().includes(normalizedKeyword))
        .map((entry) => entry.path)
    );
    setSelectedFilePaths((current) => {
      const next = current.filter((path) => visibleEntryPaths.has(path));
      return next.length === current.length ? current : next;
    });
  }, [fileEntries, fileFilter]);

  const currentDirectoryForPathbar = directoryPath || directoryInput || "/";
  const directoryBreadcrumbItems = useMemo(
    () => buildBreadcrumbItems(currentDirectoryForPathbar),
    [currentDirectoryForPathbar]
  );

  // PiP mode: auto-load file after server connection succeeds
  const pipAutoLoadedRef = useRef(false);
  useEffect(() => {
    if (!isStandaloneViewerWindow || pipAutoLoadedRef.current) return;
    const snapshot = standaloneViewerSnapshotRef.current;
    const pipFilePath = snapshot?.filePath?.trim() || pipUrlParams.get("filePath") || "";
    if (snapshot && snapshot.serverId === serverId) {
      if (!snapshot.liveFollowEnabled) {
        pipAutoLoadedRef.current = true;
        return;
      }
      if (!pipFilePath || !connectionTestStatus?.connected) return;
      pipAutoLoadedRef.current = true;

      const pipFileName = pipFilePath.split("/").pop() || pipFilePath;
      startLiveFollow(pipFilePath, pipFileName);
      if (snapshot.liveFollowPaused) {
        window.setTimeout(() => setLiveFollowPaused(true), 0);
      }
      return;
    }
    if (!pipFilePath || !connectionTestStatus?.connected) return;
    pipAutoLoadedRef.current = true;

    const pipWantsLiveFollow = pipUrlParams.get("liveFollow") === "1";
    const pipFileName = pipFilePath.split("/").pop() || pipFilePath;

    void (async () => {
      try {
        const metaPayload = await apiGetLogMeta(serverId, pipFilePath);
        setFileMeta(metaPayload);
        const effectiveLength = computeAutoSliceLength(metaPayload.size);
        setSliceLength(effectiveLength);
        const nextOffset = Math.max(0, metaPayload.size - effectiveLength);
        const slicePayload = await apiGetLogSlice(serverId, pipFilePath, nextOffset, effectiveLength);
        setSliceOffset(slicePayload.actualOffset);
        setSliceData(slicePayload);
        setActiveLogView("search");
        setActiveViewerTabId("file");
        setActionStatus(`已打开 ${pipFileName}。`);

        if (pipWantsLiveFollow) {
          startLiveFollow(pipFilePath, pipFileName);
        }
      } catch (err) {
        setActionStatus(`PiP 自动打开文件失败：${err instanceof Error ? err.message : "未知错误"}`);
      }
    })();
  }, [connectionTestStatus?.connected, serverId, startLiveFollow, setLiveFollowPaused]);

  useEffect(() => () => {
    stopLiveFollow();
  }, []);

  useEffect(() => {
    /* 仅在有自定义宽度时落盘（null = 未拖拽过，保留 CSS 档位默认宽） */
    if (browserTreeWidth != null) {
      writeBrowserTreeWidth(browserTreeWidth);
    }
  }, [browserTreeWidth]);

  useEffect(() => {
    writeActivityPanelHeight(activityPanelHeight);
  }, [activityPanelHeight]);

  /* 全局拖拽兜底（2026-10-15 用户反馈「上传松手后遮罩常驻、切换目录都不行、只能强杀」）。
     两个职责：
     ① 外部文件拖到「非落点区域」（侧栏/工具栏/空白）时，浏览器默认行为会让 Electron
        导航到该 file:// 文件、整个 UI 被替换 → 只能强杀。这里 preventDefault 吞掉默认导航。
     ② dragend / 离开窗口 时兜底清除上传遮罩，避免「松开后遮罩常驻、无法再拖」。
     放在 window 冒泡阶段：应用自身列级 onDrop（handleFileDrop）先执行并 preventDefault，
     故用 defaultPrevented 区分「已被上传落点处理」与「落在非落点区域」。 */
  useEffect(() => {
    const isExternalFileDrag = (event: DragEvent) => Boolean(event.dataTransfer?.types?.includes("Files"));
    const onDragOver = (event: DragEvent) => {
      /* 必须 preventDefault，否则 drop 不会被派发、且松手即触发导航 */
      if (isExternalFileDrag(event)) {
        event.preventDefault();
      }
    };
    const onDrop = (event: DragEvent) => {
      if (!isExternalFileDrag(event) || event.defaultPrevented) {
        /* 非文件拖拽，或已被应用内的上传落点处理（文件浏览器列 / 终端面板） */
        return;
      }
      /* 落到非落点区域：吞掉默认行为（避免导航到 file://），并清除残留遮罩 */
      event.preventDefault();
      console.warn("[drag-guard] 文件落在非上传落点区域，已阻止默认导航并复位遮罩");
      setIsDragOver(false);
      setDragSummary(null);
    };
    const onDragEnd = () => { setIsDragOver(false); setDragSummary(null); };
    const onDragLeave = (event: DragEvent) => {
      /* relatedTarget 为空 = 拖拽离开窗口：兜底清除遮罩 */
      if (!event.relatedTarget) {
        setIsDragOver(false);
      }
    };
    window.addEventListener("dragover", onDragOver);
    window.addEventListener("drop", onDrop);
    window.addEventListener("dragend", onDragEnd);
    window.addEventListener("dragleave", onDragLeave);
    return () => {
      window.removeEventListener("dragover", onDragOver);
      window.removeEventListener("drop", onDrop);
      window.removeEventListener("dragend", onDragEnd);
      window.removeEventListener("dragleave", onDragLeave);
    };
  }, []);

  useEffect(() => {
    if (!contextMenu) {
      return;
    }

    const handlePointerDown = (event: PointerEvent) => {
      const menuElement = contextMenuRef.current;
      if (!menuElement) {
        return;
      }
      const target = event.target;
      if (target instanceof Node && menuElement.contains(target)) {
        return;
      }
      setContextMenu(null);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setContextMenu(null);
      }
    };

    window.addEventListener("pointerdown", handlePointerDown, true);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("pointerdown", handlePointerDown, true);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [contextMenu]);

  useEffect(() => {
    if (!workspaceTabMenu) {
      return;
    }

    const handlePointerDown = (event: PointerEvent) => {
      const menuElement = workspaceTabMenuRef.current;
      if (!menuElement) {
        return;
      }
      const target = event.target;
      if (target instanceof Node && menuElement.contains(target)) {
        return;
      }
      setWorkspaceTabMenu(null);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setWorkspaceTabMenu(null);
      }
    };

    window.addEventListener("pointerdown", handlePointerDown, true);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("pointerdown", handlePointerDown, true);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [workspaceTabMenu]);

  useEffect(() => {
    if (!showViewerDebugPanel) {
      return;
    }

    const handlePointerDown = (event: PointerEvent) => {
      const panelElement = viewerDebugRef.current;
      if (!panelElement) {
        return;
      }
      const target = event.target;
      if (target instanceof Node && panelElement.contains(target)) {
        return;
      }
      setShowViewerDebugPanel(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setShowViewerDebugPanel(false);
      }
    };

    window.addEventListener("pointerdown", handlePointerDown, true);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("pointerdown", handlePointerDown, true);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [showViewerDebugPanel]);


  async function initializeWorkbench() {
    const serviceReady = await checkLocalServiceHealth();
    if (!serviceReady) {
      return;
    }

    await fetchServers();
    await fetchFinalShellSettings();
  }

  useEffect(() => {
    return () => {
      stopLiveFollow();
      if (readerDraftFrameRef.current !== null) {
        window.cancelAnimationFrame(readerDraftFrameRef.current);
      }
    };
  }, []);

  const selectedServer = useMemo(
    () => servers.find((server) => server.id === serverId) ?? null,
    [servers, serverId]
  );

  const logViewerAPI = useLogViewer({
    state: {
      serverId,
      filePath,
      directoryPath,
      directoryInput,
      keywordInput,
      keywordMode,
      excludeInput,
      contextLines,
      useRegex,
      startDate,
      endDate,
      startTime,
      endTime,
      sliceOffset,
      sliceLength,
      sliceLengthMode,
      sliceData,
      fileMeta,
      fileEntries,
      results,
      resultTabs,
      resultTabCounter,
      activeLogView,
      activeViewerTabId,
      activeHighlightIndex,
      showPathHistory,
      showTransferHistory,
      isBusy,
      liveFollowEnabled,
      liveFollowPaused,
      liveFollowContent,
      lineContextState,
      resultContextMode,
      highlightCount,
      selectedFilePaths,
      viewerSelMenu,
      readerPositionDraft,
      readerPositionDragging,
      viewerOverviewDragging,
      viewerOverviewDraft,
      viewerOverviewTotalLines: viewerScrollState?.totalLines ?? 0,
      multiFileMode,
      filePattern,
    },
    setters: {
      ...workspaceSessionSetters,
      setIsBusy,
      setViewerSelMenu,
      setViewerOverviewDragging,
      setViewerOverviewDraft,
      setHighlightCount,
      setViewerMatchLineIndices,
      setViewerScrollState,
      setIsDirectoryLoading,
    },
    refs: {
      jumpToMatchRequestRef,
      sliceRequestRef,
      openFileRequestRef,
      sliceScrollAnchorRef,
      wheelSliceLockRef,
      wheelSliceIntentRef,
      readerDraftFrameRef,
      readerRailRef,
      viewerOverviewRailRef,
      virtualViewerRef,
      viewerContentShellRef,
      directoryInputRef,
      serverIdRef,
    },
    callbacks: {
      withBusy,
      pushActivity,
      setActionStatus,
      showToast,
      setIsBusy,
      stopLiveFollow,
      startLiveFollow,
      clearLiveContent,
      scrollViewerToBottom,
      resetFileReaderState,
      cacheSlicePayload,
      getCachedSlice,
      warmSliceFromCache,
      warmNeighborSlicesFromCache,
      setContextMenu,
    },
    selectedServer,
  });

  const {
    fetchDirectoryListing, fetchLogSlice, warmSlice, resolveViewerJumpTarget,
    closeResultTab, focusHighlight, jumpToSearchMatch,
    enterPathbarEditMode, exitPathbarEditMode,
    handleViewerSelectionMouseDown,
    handleViewerSelectionMouseUp, handleCopyViewerSelection,
    openContextMenu, runSearch, stopSearch, browseLogFiles,
    commitDirectoryPath, openDirectoryFromInput, browseParentDirectory,
    openEntry, loadFileMeta, loadSlice, navigateSlice,
    handleViewerWheel, loadTailSlice, handleBackToBottom,
    loadHeadSlice, jumpToSliceRatio, commitReaderPosition,
    startReaderRailDrag, startViewerOverviewDrag, exportCurrentResults,
    selectedFileName, activeFileMeta, activeSliceData,
    activeResultTab, currentLogContent,
    viewerLineClickEnabled, canDragReaderPosition,
  } = logViewerAPI;

  useKeyboardShortcuts({
    activeLogView,
    activeViewerTabId,
    filePath,
    keywordInput,
    keywordInputRef,
    setShowKeywordBar,
    setShowQueryAdvanced,
    setKeywordInput,
    setActiveLogView,
    setActiveViewerTabId,
    enterPathbarEditMode,
    loadHeadSlice,
    loadTailSlice,
    navigateSlice,
    focusHighlight,
    normalizeSearchInput,
    openConnectionSettings: () => openSettingsWorkspace("connections"),
  });

  useEffect(() => {
    if (!sliceData) return;
    const anchor = sliceScrollAnchorRef.current;
    sliceScrollAnchorRef.current = null;
    if (!anchor) {
      return;
    }
    /* 翻页落点走 settleScrollTo（收敛式重钉，等测量稳定）：上翻钉最后一行、下翻钉首行。
       不能走 scrollToBottom（那是 LIVE 跟随的轻量实现，会与 followOutput 打架）。
       滚轮锁由 navigateSlice 的 finally 释放，这里不再代管。 */
    requestAnimationFrame(() => {
      virtualViewerRef.current?.settleScrollTo(anchor === "top" ? "top" : "bottom");
    });
  }, [sliceData]);

  /* 命中高亮索引复位：检索条件 / 内容变化时归零（与行选区无关） */
  useEffect(() => {
    setActiveHighlightIndex(0);
  }, [activeViewerTabId, resultTabs, sliceData?.content, results?.rawOutput, keywordInput, useRegex]);

  /* 行范围选区（Shift 点击「按行复制」）清除时机（用户反馈 2026-10-08：
     「翻页滚动选中就会消失」）。原实现把 setViewerLineCopyRange(null) 和上面的
     高亮复位塞在同一个 effect，依赖里含 sliceData?.content —— 翻页加载新切片、
     滚轮触底换页都会改动 content，于是选区被顺手清空。
     现改为只在「查看目标」真正变化时清除：切换视图页签（含切到结果页）或换文件。
     翻页、滚动都不再清空选区。依赖只保留这两个 —— 行选区本就仅在文件视图存在
     （selectedLineRange 只对 activeViewerTabId === "file" 传入），resultTabs 的
     增删会连带改 activeViewerTabId（切到新结果页），已由 activeViewerTabId 覆盖；
     若把 resultTabs 也列入，实时检索期间的结果数组替换会误清刚建的选区。 */
  useEffect(() => {
    setViewerLineCopyRange(null);
  }, [activeViewerTabId, filePath]);

  useEffect(() => {
    lastSearchResultsRef.current = null;
  }, [serverId]);

  useEffect(() => {
    setServerSystemProfile(null);
    setServerSystemProfileError("");
    setServerSystemProfileLoading(false);
  }, [serverId]);

  useEffect(() => {
    serverSystemProfileLoadingRef.current = serverSystemProfileLoading;
  }, [serverSystemProfileLoading]);

  useEffect(() => {
    if (results && (results.matches.length > 0 || results.rawOutput || results.contextOutput)) {
      lastSearchResultsRef.current = results;
    }
  }, [results]);

  useEffect(() => {
    if (activeViewerTabId !== "file") {
      lastResultTabIdRef.current = activeViewerTabId;
    }
  }, [activeViewerTabId]);

  // Search match scrolling is explicit; content refresh should not steal the user's scroll position.

  const {
    fetchServers,
    selectServerById,
    activateWorkspaceSession,
    closeWorkspaceSession,
    closeOtherWorkspaceSessions,
    startCreateManualServer,
    startEditManualServer,
    editManualServerDraft,
    saveManualServer,
    requestDeleteServer,
  } = useServerManagement({
    serverId,
    servers,
    workspaceSessions,
    activeWorkspaceSessionId,
    isWorkspaceSwitchLocked,
    isSessionCloseLocked,
    manualServerDraft,
    workspaceSessionStatesRef,
    setServers,
    setServerId,
    setActionStatus,
    pushActivity,
    showToast,
    setConfirmDialog,
    setWorkspaceSessions,
    setActiveWorkspaceSessionId,
    setManualServerDraft,
    setSettingsWorkspaceView,
    setPendingLiveFollowRestore,
    setPreserveTerminalOnInactive,
    withBusy,
    checkLocalServiceHealth,
    startWorkspaceActivation,
    openSettingsWorkspace,
  });

  const {
    workspaceTabDragState,
    workspaceTabDragJustMovedRef,
    handleWorkspaceTabDragStart,
    handleWorkspaceTabDragOver,
    handleWorkspaceTabDrop,
    handleWorkspaceTabDragEnd
  } = useWorkspaceTabDrag(isWorkspaceSwitchLocked, setWorkspaceSessions);


  const {
    fetchFinalShellSettings,
    saveFinalShellPath,
    probeFinalShellPath,
    previewImport,
  } = useImportSettings({
    selectedImportTool,
    finalShellPath,
    setFinalShellPath,
    setFinalShellDetectedPaths,
    setFinalShellLastImportedAt,
    setXshellLastImportedAt,
    setImportPath,
    setImportStatus,
    setXshellImportStatus,
    setServers,
    setFilePath,
    setActionStatus,
    pushActivity,
    selectServerById,
    withBusy,
    checkLocalServiceHealth,
  });


  function toggleFileSort(nextKey: "name" | "size" | "kind" | "modifiedTime") {
    if (fileSortKey === nextKey) {
      setFileSortDirection((current) => (current === "asc" ? "desc" : "asc"));
      return;
    }

    setFileSortKey(nextKey);
    setFileSortDirection(nextKey === "modifiedTime" ? "desc" : "asc");
  }

  function renderSortLabel(key: "name" | "size" | "kind" | "modifiedTime", label: string) {
    const active = fileSortKey === key;
    const arrow = active ? (fileSortDirection === "asc" ? "↑" : "↓") : "";
    return <>{label}<span style={{ display: "inline-block", width: "1em", textAlign: "center" }}>{arrow}</span></>;
  }

  function openSettingsWorkspace(view?: SettingsWorkspaceView) {
    /* 无参调用保持上次视图（未打开过 = localStorage 记录），不再强制回偏好设置 */
    const next = view || settingsWorkspaceView;
    writeLastSettingsView(next);
    setSettingsWorkspaceView(next);
    setShowConnectionSettings(true);
  }

  function changeSettingsWorkspaceView(view: SettingsWorkspaceView) {
    writeLastSettingsView(view);
    setSettingsWorkspaceView(view);
  }

  function closeSettingsWorkspace() {
    setShowConnectionSettings(false);
  }


  const currentServerTransferHistory = useMemo(
    () => (serverId ? transferHistory.filter((entry) => entry.serverId === serverId) : []),
    [transferHistory, serverId]
  );

  useEffect(() => {
    const availableServerIds = new Set(servers.map((server) => server.id));
    Object.keys(workspaceSessionStatesRef.current).forEach((sessionId) => {
      const sessionState = workspaceSessionStatesRef.current[sessionId];
      if (sessionState && !availableServerIds.has(sessionState.serverId)) delete workspaceSessionStatesRef.current[sessionId];
    });
    setWorkspaceSessions((current) => current.filter((session) => availableServerIds.has(session.serverId)));
  }, [servers]);

  useEffect(() => {
    if (!selectedServer) {
      if (!serverId) {
        setActiveWorkspaceSessionId(null);
      }
      return;
    }

    const nextSession = buildWorkspaceSession(selectedServer);
    const nextSessionId = nextSession.id;
    setWorkspaceSessions((current) => {
      const existingIndex = current.findIndex((session) => session.id === nextSessionId);
      if (existingIndex === -1) {
        return [...current, nextSession];
      }

      const existing = current[existingIndex];
      if (existing.serverName === nextSession.serverName && existing.serverHost === nextSession.serverHost) {
        return current;
      }

      const next = [...current];
      next[existingIndex] = nextSession;
      return next;
    });
    setActiveWorkspaceSessionId(nextSessionId);
  }, [selectedServer?.host, selectedServer?.id, selectedServer?.name, serverId]);

  const {
    appendTransferHistory,
    requestClearTransferHistory,
    handleBrowseTransferHistoryPath,
    handleCopyTransferHistoryValue,
    handleRevealTransferHistoryLocalPath,
  } = useTransferHistory({
    serverId,
    selectedServer,
    transferHistory,
    currentServerTransferHistory,
    setTransferHistory,
    setActionStatus,
    pushActivity,
    showToast,
    setConfirmDialog,
    setShowTransferHistory,
    browseLogFiles,
    isElectron,
  });

  function handlePreferredBastionChange(nextBastionId: string) {
    setPreferredBastionId(nextBastionId);
    setJumpAssetOptions([]);
    setJumpAssetId("");
    jumpAssetAutoSearchKeyRef.current = "";
  }

  const manualServers = useMemo(
    () => servers.filter((server) => server.source === "manual"),
    [servers]
  );
  const importedServers = useMemo(
    () => servers.filter((server) => server.source === "finalshell" || server.source === "xshell"),
    [servers]
  );
  const canSaveManualServer = useMemo(
    () => Boolean(manualServerDraft.name.trim() && manualServerDraft.host.trim()),
    [manualServerDraft.host, manualServerDraft.name]
  );
  const currentConnectionDirectory = useMemo(
    () => directoryPath.trim() || selectedServer?.basePath?.trim() || "/",
    [directoryPath, selectedServer]
  );

  const availableBastions = useMemo(
    () => servers.filter((server) => server.connectionKind === "bastion"),
    [servers]
  );
  const {
    fetchCredentialStatus,
    fetchServerRoute,
    saveCredentialForServer,
    loadCredentialSecretForServer,
    clearCredentialForServer,
    fetchCredentialStatusById,
    saveCredentialToServer,
    loadCredentialSecretOfServer,
    clearCredentialOfServer,
    testServerCredentialById,
    saveServerRouteForServer,
    applyJumpAssetCandidate,
    searchJumpServerAssets,
    testServerConnection,
  } = useServerConnection({
    serverId,
    serverIdRef,
    credentialUsername,
    credentialPassword,
    credentialPrivateKey,
    preferredBastionId,
    jumpMode,
    jumpSearchKeyword,
    jumpAssetId,
    directoryPath,
    selectedServer,
    availableBastions,
    isBusy,
    setIsBusy,
    setActionStatus,
    pushActivity,
    showToast,
    setCredentialStatus,
    setCredentialPassword,
    setCredentialPrivateKey,
    setCredentialUsername,
    setServerRouteConfig,
    setPreferredBastionId,
    setJumpMode,
    setJumpSearchKeyword,
    setJumpAssetId,
    setJumpAssetOptions,
    setConnectionTestStatus,
    setDirectoryPath,
    setDirectoryInput,
    setFileEntries,
    setIsDirectoryLoading,
    jumpAssetAutoSearchKeyRef,
    withBusy,
    fetchServers,
    fetchDirectoryListing,
    rememberDirectoryIfUseful,
    openSettingsWorkspace,
    /* 2026-10-29：连接失败时弹框征求用户意见，不再强制跳设置页 */
    onConnectionNeedsAttention: (info) => setConnectionIssue(info),
  });

  const resolvedFileDirectoryPath = useMemo(
    () => (filePath ? getParentDirectoryPath(filePath) : ""),
    [filePath]
  );
  const terminalWorkingDirectory = useMemo(() => {
    const nextPath = activeLogView === "search" && filePath
      ? resolvedFileDirectoryPath
      : directoryPath;
    const normalized = nextPath.trim();
    return normalized || undefined;
  }, [activeLogView, directoryPath, filePath, resolvedFileDirectoryPath]);

  /* 双轨拆除：单例 useTerminalSession / termSelMenu 已随重设计移入 TerminalWorkspace 的每标签 pane；
     这里只保留 App 级 pane 状态 map（激活标签状态供工具栏 / 独立窗派生）与旧字段镜像。 */
  const terminalPaneStatesRef = useRef<Record<string, TerminalPaneSessionState>>({});
  const handleTerminalPaneSessionState = useCallback((tabId: string, state: TerminalPaneSessionState | null) => {
    const next = { ...terminalPaneStatesRef.current };
    if (state) {
      next[tabId] = state;
    } else {
      delete next[tabId];
    }
    terminalPaneStatesRef.current = next;
    setTerminalPaneStates(next);
  }, []);

  /* 激活标签的 sessionId 镜像进旧 terminalSessionId：openPipWindow / reconcile 弹窗协议仍按单会话 id 传参 */
  useEffect(() => {
    if (isStandaloneTerminalWindow) {
      return;
    }
    const activeTab = terminalTabs.find((tab) => tab.tabId === activeTerminalTabId);
    const sessionId = activeTab?.sessionId.trim() || "";
    if (sessionId && sessionId !== terminalSessionId) {
      setTerminalSessionId(sessionId);
    }
  }, [terminalTabs, activeTerminalTabId, terminalSessionId, isStandaloneTerminalWindow]);

  const {
    openTerminalView,
    closeTerminalOverlay,
    toggleTerminalOverlay,
    restoreEmbeddedTerminalWindow,
    toggleTerminalPanel,
    openDetachedTerminalWindow,
    closeDetachedTerminalWindow,
  } = useTerminalWindowManager({
    terminalSessionId,
    setTerminalSessionId,
    terminalDetached,
    setTerminalDetached,
    terminalPanelOpen,
    setTerminalPanelOpen,
    terminalOverlay,
    setTerminalOverlay,
    preserveTerminalOnInactive,
    setPreserveTerminalOnInactive,
    serverId,
    serverIdRef,
    isElectron,
    isStandaloneTerminalWindow,
    selectedServer,
    preferredBastionId,
    terminalWorkingDirectory,
    workspaceSessions,
    activeWorkspaceSessionId,
    workspaceSessionStatesRef,
    readWorkspaceSessionState,
    storeWorkspaceSessionState,
    terminalSession: terminalSessionShim,
    pip,
  });

  /* S10：设置中心「打开终端」——目标是清单里选中的服务器：先切换工作区，等 serverId 落地后再拉起终端 */
  const pendingTerminalForServerRef = useRef(false);
  const openTerminalForServer = useCallback((targetServerId: string) => {
    if (!targetServerId || targetServerId === serverId) {
      openTerminalView();
      closeSettingsWorkspace();
      return;
    }
    if (!selectServerById(targetServerId)) {
      return;
    }
    closeSettingsWorkspace();
    pendingTerminalForServerRef.current = true;
  }, [serverId, selectServerById, openTerminalView, closeSettingsWorkspace]);

  useEffect(() => {
    if (pendingTerminalForServerRef.current && serverId) {
      pendingTerminalForServerRef.current = false;
      openTerminalView();
    }
  }, [serverId, openTerminalView]);

  useEffect(() => {
    jumpAssetAutoSearchKeyRef.current = "";
  }, [
    jumpSearchKeyword,
    preferredBastionId,
    serverId
  ]);

  const {
    selectedFilePathSet,
    selectedFileEntries,
    directoryEntries,
    tableEntries,
    allVisibleFilesSelected,
    filteredGroupedServers,
    sidebarActivityLines,
    recentActivityLines,
  } = useFileBrowserComputed({
    fileEntries,
    fileFilter,
    selectedFilePaths,
    fileSortKey,
    fileSortDirection,
    servers,
    serverFilter,
    directoryPath,
    activityLines,
  });
  // S6 文件树懒加载目标：堡垒机 SFTP 走 bastionId，其余走 serverId（与目录列表主链路保持一致）
  const selectedFileBytes = useMemo(
    () => selectedFileEntries.reduce((sum, entry) => sum + (entry.kind === "file" && typeof entry.size === "number" ? entry.size : 0), 0),
    [selectedFileEntries],
  );
  /* 服务器监控采集池（2026-11-08 方案 E）：只采「已连接会话」。
     成员资格：工作区会话快照里的 connectionTestStatus.connected（切换会话时
     随快照存取）+ 活动服务器的实时连接态；10s 轮询 + 800ms 错峰，失败退避重试。 */
  const connectedServerIds = useMemo(() => {
    const ids = new Set<string>();
    workspaceSessions.forEach((session) => {
      const state = workspaceSessionStatesRef.current[session.id];
      if (state?.connectionTestStatus?.connected || (state?.statusContextPath || "").trim()) ids.add(session.serverId);
    });
    if (serverId && connectionTestStatus?.connected) ids.add(serverId);
    return [...ids];
  }, [workspaceSessions, serverId, connectionTestStatus]);
  const serverMonitor = useServerMonitorPool({
    connectedServerIds,
    getConnectedServerIds: () => connectedServerIds,
    /* 堡垒机会话按状态上下文采集目标资产（网关 parseJumpServerSftpPath 解析虚拟路径） */
    getContextPath: (sid) => {
      if (sid === serverId) return effectiveServerStatusContext.path || undefined;
      const session = workspaceSessions.find((s) => s.serverId === sid);
      const state = session ? workspaceSessionStatesRef.current[session.id] : undefined;
      return state?.statusContextPath || undefined;
    }
  });
  /* 监控行「详情」：先切目标服务器，再打开既有状态面板（面板的 10s 轮询
     effect 会因 serverId 变化自动取新服务器的 profile，无需在此重复取数）
     2026-11-16 同 openServerStatusPanel：工具抽屉下线，此处不再打开抽屉。
     注意只去掉「开抽屉」这一步，切服务器行为原样保留 —— 该回调还被左栏监控卡
     引用（SidebarPanel 的 monitor.openDetail），切换语义不能丢。 */
  const openMonitorDetail = useCallback((targetServerId: string) => {
    if (targetServerId !== serverId) selectServerById(targetServerId);
  }, [selectServerById, serverId]);

  // S6：传输列非常驻——**当前目录内**存在活动上传/下载时才显示该列。
  // 2026-11-07 修复：原判定是全局单例（任何目录有传输，所有目录的表头都多一列
  // 空列），表现为「切换目录后传输进度表头残留」。上传按 currentTargetDir、
  // 下载按 filePath 的父目录与当前目录比对。
  const sameDir = (a?: string, b?: string) => (a || "").replace(/\/+$/, "") === (b || "").replace(/\/+$/, "");
  const hasActiveFileTransfers = Boolean(
    (uploadProgress && uploadProgress.stage !== "completed" && sameDir(uploadProgress.currentTargetDir, directoryPath))
    || (downloadProgress && downloadProgress.percent < 100 && sameDir(downloadProgress.filePath ? getParentDirectoryPath(downloadProgress.filePath) : "", directoryPath))
  );
  const treeListingTarget = useMemo(() => {
    if (!serverId) {
      return null;
    }
    const isBastionSftp = selectedServer?.connectionKind === "bastion" && looksLikeJumpServer(selectedServer);
    return isBastionSftp ? { bastionId: serverId } : { serverId };
  }, [serverId, selectedServer]);
  const connectionStateText = buildConnectionSummary(selectedServer, connectionTestStatus);
  /* 终端动作（TerminalPanel 新 props）：弹出组合 / 在文件目录中打开 / 上传通道 */
  const toggleTerminalPopup = useCallback(() => {
    if (terminalDetached) {
      void restoreEmbeddedTerminalWindow();
      return;
    }
    void openDetachedTerminalWindow();
  }, [terminalDetached, restoreEmbeddedTerminalWindow, openDetachedTerminalWindow]);

  const revealTerminalCwdInFiles = useCallback((cwd?: string) => {
    const target = (cwd || terminalWorkingDirectory || "/").trim() || "/";
    closeTerminalOverlay();
    setTerminalPanelOpen(false);
    setActiveLogView("files");
    setDirectoryInput(target);
    setActionStatus(`正在打开目录 ${target}...`);
    void browseLogFiles(target);
  }, [closeTerminalOverlay, terminalWorkingDirectory, browseLogFiles, setActionStatus]);

  const keywordTerms = useMemo(() => resolveSearchTerms(keywordInput, keywordMode), [keywordInput, keywordMode]);
  const selectedFileDirectory = resolvedFileDirectoryPath;
  const breadcrumbDirectoryPath = activeLogView === "search" && filePath
    ? selectedFileDirectory
    : directoryPath;
  const breadcrumbDirectoryLabel = breadcrumbDirectoryPath.replace(/^\/+|\/+$/g, "");
  const breadcrumbFileName = activeLogView === "search" ? selectedFileName : "";
  const sliceProgress = useMemo(() => {
    if (!sliceData || !fileMeta?.size) {
      return null;
    }

    if (sliceData.filePath !== filePath || fileMeta.filePath !== filePath) {
      return null;
    }

    const size = fileMeta.size || 0;
    const start = size > 0 ? clampPercent((sliceData.actualOffset / size) * 100) : 0;
    const end = size > 0 ? clampPercent((Math.min(sliceData.nextOffset, size) / size) * 100) : 0;

    return {
      start,
      end
    };
  }, [fileMeta, filePath, sliceData]);


  const readerPositionLabel = formatSliceProgressLabel(sliceProgress, {
    dragging: readerPositionDragging,
    draft: readerPositionDraft
  });
  // 阅读位置百分比 = 当前窗口末尾在整份文件中的位置；读到文件尾时恒为 100%
  //（旧行为用窗口起点，最后一页永远停在 90%+，与直觉不符）。
  const viewerPositionPercent = useMemo(() => {
    if (readerPositionDragging) {
      return readerPositionDraft;
    }
    if (!sliceData || !fileMeta?.size || sliceData.filePath !== filePath) {
      return sliceProgress?.start ?? 0;
    }
    if (sliceData.isEnd) {
      return 100;
    }
    return clampPercent((Math.min(sliceData.nextOffset, fileMeta.size) / fileMeta.size) * 100);
  }, [fileMeta, filePath, readerPositionDraft, readerPositionDragging, sliceData, sliceProgress?.start]);
  const atFileTail = Boolean(sliceData?.isEnd);
  const readerPreviewLabel = canDragReaderPosition
    ? `${formatPercent(readerPositionDragging ? readerPositionDraft : viewerPositionPercent)}`
    : readerPositionLabel;
  const readerRailIndicatorTop = Math.max(2, Math.min(100, readerPositionDragging ? readerPositionDraft : viewerPositionPercent));
  // S4: 文件预览的切片定位条渲染条件（原竖向定位条复用此条件，现用于一行式切片条）
  const showReaderRail = activeLogView === "search" && activeViewerTabId === "file" && Boolean(filePath);

  useEffect(() => {
    if (readerPositionDragging || !canDragReaderPosition) {
      if (!canDragReaderPosition) {
        setReaderPositionDraft(0);
        setReaderPreviewContent("");
        setReaderPreviewOffset(null);
        setReaderPreviewLoading(false);
      }
      return;
    }

    setReaderPositionDraft(sliceProgress?.start ?? 0);
  }, [canDragReaderPosition, readerPositionDragging, sliceProgress?.start]);

  useEffect(() => {
    if (!readerPositionDragging || !canDragReaderPosition || !filePath.trim()) {
      return;
    }

    const meta = activeFileMeta;
    if (!meta?.size) {
      return;
    }

    const previewLength = Math.min(sliceLength, previewSliceLength);
    const targetOffset = clampSliceStart(meta.size, Math.floor(meta.size * (readerPositionDraft / 100)), previewLength);
    const cacheKey = getPreviewCacheKey(filePath, targetOffset);
    const cachedPreview = previewCacheRef.current.get(cacheKey);
    const currentRequestId = readerPreviewRequestRef.current + 1;
    readerPreviewRequestRef.current = currentRequestId;
    if (cachedPreview) {
      setReaderPreviewOffset(cachedPreview.offset);
      setReaderPreviewContent(cachedPreview.content);
      setReaderPreviewLoading(false);
    } else {
      setReaderPreviewLoading(true);
    }

    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const previewSlice = await fetchLogSlice(filePath, targetOffset, previewLength);
          if (readerPreviewRequestRef.current !== currentRequestId) {
            return;
          }

          const previewContent = formatPreviewSnippet(previewSlice.content) || "这一段没有完整日志行。";
          setLimitedMapEntry(previewCacheRef.current, cacheKey, {
            offset: previewSlice.actualOffset,
            content: previewContent
          }, MAX_PREVIEW_CACHE_ENTRIES);
          setReaderPreviewOffset(previewSlice.actualOffset);
          setReaderPreviewContent(previewContent);
        } catch {
          if (readerPreviewRequestRef.current !== currentRequestId) {
            return;
          }

          setReaderPreviewContent("预览读取失败。");
          setReaderPreviewOffset(targetOffset);
        } finally {
          if (readerPreviewRequestRef.current === currentRequestId) {
            setReaderPreviewLoading(false);
          }
        }
      })();
    }, cachedPreview ? 40 : 90);

    return () => {
      window.clearTimeout(timer);
    };
  }, [activeFileMeta, canDragReaderPosition, filePath, readerPositionDragging, readerPositionDraft, sliceLength]);

  useEffect(() => {
    if (!readerPositionDragging || !canDragReaderPosition || !filePath.trim()) {
      return;
    }

    const meta = activeFileMeta;
    if (!meta?.size) {
      return;
    }

    const timer = window.setTimeout(() => {
      const previewLength = Math.min(sliceLength, previewSliceLength);
      const baseOffset = clampSliceStart(meta.size, Math.floor(meta.size * (readerPositionDraft / 100)), previewLength);
      const neighborOffsets = [-1, 0, 1].map((index) => clampSliceStart(meta.size, baseOffset + index * previewBucketSize, previewLength));

      neighborOffsets.forEach((offset) => {
        const cacheKey = getPreviewCacheKey(filePath, offset);
        if (previewCacheRef.current.has(cacheKey) || previewWarmRef.current.has(cacheKey)) {
          return;
        }

        previewWarmRef.current.add(cacheKey);
        void (async () => {
          try {
            const previewSlice = await fetchLogSlice(filePath, offset, previewLength);
            setLimitedMapEntry(previewCacheRef.current, cacheKey, {
              offset: previewSlice.actualOffset,
              content: formatPreviewSnippet(previewSlice.content) || "这一段没有完整日志行。"
            }, MAX_PREVIEW_CACHE_ENTRIES);
          } catch {
            return;
          } finally {
            previewWarmRef.current.delete(cacheKey);
          }
        })();
      });
    }, 150);

    return () => { window.clearTimeout(timer); };
  }, [activeFileMeta, canDragReaderPosition, filePath, readerPositionDragging, readerPositionDraft, sliceLength]);

  useEffect(() => {
    if (!readerPositionDragging || !canDragReaderPosition || !filePath.trim()) {
      return;
    }

    const meta = activeFileMeta;
    if (!meta?.size) {
      return;
    }

    const timer = window.setTimeout(() => {
      const baseOffset = clampSliceStart(meta.size, Math.floor(meta.size * (readerPositionDraft / 100)), sliceLength);
      const neighborOffsets = [-1, 0, 1].map((index) => clampSliceStart(meta.size, baseOffset + index * sliceLength, sliceLength));

      neighborOffsets.forEach((offset) => {
        void warmSlice(filePath, offset, sliceLength);
      });
    }, 200);

    return () => { window.clearTimeout(timer); };
  }, [activeFileMeta, canDragReaderPosition, filePath, readerPositionDragging, readerPositionDraft, sliceLength]);

  useEffect(() => {
    if (!readerPositionDragging) {
      return;
    }

    // S4: 切片条进度槽为水平方向，按 clientX / rect.width 换算百分比
    function resolvePercent(clientX: number) {
      const track = sliceTrackRef.current;
      if (!track) {
        return null;
      }

      const rect = track.getBoundingClientRect();
      if (!rect.width) {
        return null;
      }

      return ((clientX - rect.left) / rect.width) * 100;
    }

    function scheduleDraft(nextPercent: number) {
      readerPendingDraftRef.current = clampPercent(nextPercent);
      if (readerDraftFrameRef.current !== null) {
        return;
      }

      readerDraftFrameRef.current = window.requestAnimationFrame(() => {
        readerDraftFrameRef.current = null;
        setReaderPositionDraft(readerPendingDraftRef.current ?? 0);
      });
    }

    function handlePointerMove(event: PointerEvent) {
      const nextPercent = resolvePercent(event.clientX);
      if (nextPercent === null) {
        return;
      }
      scheduleDraft(nextPercent);
    }

    function handlePointerEnd(event: PointerEvent) {
      const nextPercent = resolvePercent(event.clientX);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerEnd);
      window.removeEventListener("pointercancel", handlePointerEnd);
      void commitReaderPosition(nextPercent ?? readerPendingDraftRef.current ?? 0);
    }

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerEnd);
    window.addEventListener("pointercancel", handlePointerEnd);

    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerEnd);
      window.removeEventListener("pointercancel", handlePointerEnd);
    };
  }, [readerPositionDragging]);

  // S4: 切片条进度槽按下开始拖拽，与原竖向定位条共用 readerPosition 草稿/提交状态机
  function startSlicebarDrag(event: React.PointerEvent<HTMLDivElement>) {
    if (!canDragReaderPosition || isBusy) {
      return;
    }
    const track = sliceTrackRef.current;
    if (!track) {
      return;
    }
    const rect = track.getBoundingClientRect();
    if (!rect.width) {
      return;
    }
    event.preventDefault();
    setReaderPositionDragging(true);
    setReaderPreviewLoading(false);
    setReaderPositionDraft(clampPercent(((event.clientX - rect.left) / rect.width) * 100));
  }

  useEffect(() => {
    if (!viewerOverviewDragging) {
      return;
    }

    function resolvePercent(clientY: number) {
      const rail = viewerOverviewRailRef.current;
      if (!rail) {
        return null;
      }

      const rect = rail.getBoundingClientRect();
      if (!rect.height) {
        return null;
      }

      return clampPercent(((clientY - rect.top) / rect.height) * 100);
    }

    function jumpToPercent(nextPercent: number) {
      const safePercent = clampPercent(nextPercent);
      setViewerOverviewDraft(safePercent);
      const totalLines = viewerScrollState?.totalLines ?? 0;
      if (!totalLines) {
        return;
      }

      const targetLine = Math.round((safePercent / 100) * Math.max(0, totalLines - 1));
      virtualViewerRef.current?.scrollToLine(targetLine, "auto");
    }

    function handlePointerMove(event: PointerEvent) {
      const nextPercent = resolvePercent(event.clientY);
      if (nextPercent === null) {
        return;
      }
      jumpToPercent(nextPercent);
    }

    function handlePointerEnd(event: PointerEvent) {
      const nextPercent = resolvePercent(event.clientY);
      if (nextPercent !== null) {
        jumpToPercent(nextPercent);
      }
      setViewerOverviewDragging(false);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerEnd);
      window.removeEventListener("pointercancel", handlePointerEnd);
    }

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerEnd);
    window.addEventListener("pointercancel", handlePointerEnd);

    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerEnd);
      window.removeEventListener("pointercancel", handlePointerEnd);
    };
  }, [viewerOverviewDragging, viewerScrollState?.totalLines]);

  const searchPresets = [
    {
      label: "常规",
      apply: () => {
        setKeywordMode("phrase");
        setContextLines(3);
        setUseRegex(false);
        setExcludeInput(""); setStartDate(""); setEndDate(""); setStartTime(""); setEndTime("");
        setSelectedPreset("常规");
      }
    },
    {
      label: "查 SQL",
      apply: () => {
        setKeywordMode("all");
        setContextLines(2);
        setUseRegex(false);
        setExcludeInput(""); setStartDate(""); setEndDate(""); setStartTime(""); setEndTime("");
        setSelectedPreset("查 SQL");
      }
    },
    {
      label: "查异常",
      apply: () => {
        setKeywordMode("any");
        setContextLines(8);
        setUseRegex(false);
        setExcludeInput(""); setStartDate(""); setEndDate(""); setStartTime(""); setEndTime("");
        setSelectedPreset("查异常");
      }
    },
    {
      label: "大日志快筛",
      apply: () => {
        setKeywordMode("phrase");
        setContextLines(1);
        setUseRegex(false);
        setExcludeInput(""); setStartDate(""); setEndDate(""); setStartTime(""); setEndTime("");
        setSelectedPreset("大日志快筛");
      }
    },
    {
      label: "正则",
      apply: () => {
        setKeywordMode("phrase");
        setContextLines(3);
        setUseRegex(true);
        setExcludeInput(""); setStartDate(""); setEndDate(""); setStartTime(""); setEndTime("");
        setSelectedPreset("正则");
      }
    }
  ];
  const readerJumpPresets = [
    { label: "头", action: () => loadHeadSlice() },
    { label: "25%", action: () => void jumpToSliceRatio(0.25) },
    { label: "50%", action: () => void jumpToSliceRatio(0.5) },
    { label: "75%", action: () => void jumpToSliceRatio(0.75) },
    { label: "尾", action: () => loadTailSlice({ forceRefresh: true }) }
  ];

  /* 2026-10-29 用户要求：**SSH 未通过时不允许打开终端**。
     原来只看「有没有选服务器」，于是连不上也照样能点开终端、进去后干等或报错。
     现在额外要求连接测试已通过：
       · connectionTestStatus === null（还没测过）→ 仍允许，
         因为用户可能只想先连上看看，不该被“必须先测试”卡住；
       · connectionTestStatus.connected === true → 允许；
       · 明确测试失败 → 禁止（终端按钮置灰 + 提示原因）。
     parse 中「连接中」状态不算失败，仍可点。 */
  const terminalConnectionBlocked =
    Boolean(selectedServer) && connectionTestStatus !== null && !connectionTestStatus.connected && !isBusy;
  const canOpenTerminal = Boolean(selectedServer) && !terminalConnectionBlocked;
  const isFileMode = activeLogView === "files";

  /* 兜底自愈：主界面显示「正在连接」但实际没有任何请求在跑（2026-11-27）。
     ------------------------------------------------------------
     isConnectingWorkspace 的判定是「未连上且没有目录内容」，它同时把
     connectionTestStatus === null（还没测过 / 被清空）也算作连接中。
     一旦某条路径把状态清空却没有接着发起连接（本次故障：保存凭证 →
     fetchServers 触发重置 effect → 状态被清 → 无人重连），界面就永久停在
     「正在连接 xxx / 等待建立 SSH 连接」，且没有任何办法自行恢复。

     这里在「看似连接中 + 没有任何请求在跑」时补一次。每台服务器只补一次：
     真失败（网关/网络不通）会正常落到失败态并渲染失败占位，不会循环重试。 */
  useEffect(() => {
    if (!isFileMode || !serverId || !selectedServer) return;
    if (connectionTestStatus !== null) return;      // 已有明确结果，交给正常分支渲染
    if (isBusy || isDirectoryLoading) return;       // 真的有请求在跑，不是僵死态
    if (stalledConnectRetryRef.current === serverId) return;  // 本台已补过

    const timer = window.setTimeout(() => {
      /* 二次确认：定时器触发时可能已经连上了 */
      if (connectionTestStatus !== null) return;
      stalledConnectRetryRef.current = serverId;
      pushActivity("检测到连接状态异常（显示连接中但无请求进行），已自动重试一次。");
      void testServerConnection(undefined, { auto: true });
    }, 1500);

    return () => window.clearTimeout(timer);
  }, [isFileMode, serverId, selectedServer, connectionTestStatus, isBusy, isDirectoryLoading, testServerConnection, pushActivity]);

  /* 切换服务器时重置自愈节流 */
  useEffect(() => {
    stalledConnectRetryRef.current = "";
  }, [serverId]);

  const effectiveResults = results ?? lastSearchResultsRef.current;
  const hasSearchResults = Boolean(
    resultTabs.length > 0 ||
    effectiveResults?.matches?.length ||
    effectiveResults?.rawOutput ||
    effectiveResults?.contextOutput
  );
  const searchResultsTabId = useMemo(() => {
    if (lastResultTabIdRef.current && resultTabs.some((tab) => tab.id === lastResultTabIdRef.current)) {
      return lastResultTabIdRef.current;
    }
    return resultTabs[resultTabs.length - 1]?.id ?? "";
  }, [resultTabs]);
  const showingLogPreview = activeLogView === "search";
  const showingFileDirectory = activeLogView === "files";
  // S5: 终端 = 工作区内容区视图（嵌入态占满内容区；独立窗口不占用；分屏已收进标签内布局）
  const terminalAsWorkspaceView = terminalPanelOpen && !terminalDetached;
  const viewerTabs = useMemo(() => {
    const items: Array<{ id: string; label: string; kind: "file" | "result" }> = filePath
      ? [{ id: "file", label: selectedFileName || "当前文件", kind: "file" as const }]
      : [];

    return items.concat(resultTabs.map((tab) => ({ id: tab.id, label: tab.label, kind: "result" as const })));
  }, [filePath, resultTabs, selectedFileName]);
  const showingPrimaryResults = activeViewerTabId === "results-root";
  const activeViewerCommandPreview = activeResultTab?.commandPreview || ((activeViewerTabId === "file" || showingPrimaryResults) ? effectiveResults?.commandPreview : "");
  const activeViewerStrategyLabel = activeResultTab?.strategyLabel || ((activeViewerTabId === "file" || showingPrimaryResults) ? effectiveResults?.strategyLabel : "");
  const activeViewerMatchCount = activeResultTab?.matchCount ?? ((activeViewerTabId === "file" || showingPrimaryResults) ? effectiveResults?.matches.length ?? 0 : 0);
  const hasSearchContent = Boolean(activeResultTab?.content || liveFollowContent || sliceData?.content || effectiveResults?.rawOutput);
  const viewerStripLabel = activeViewerTabId === "file"
    ? `文件预览${selectedFileName ? ` · ${selectedFileName}` : ""}`
    : activeResultTab
      ? `${activeResultTab.label} · ${activeResultTab.sourceLabel}`
      : "日志预览";
  const canSwitchToDocumentContent = Boolean(serverId);

  function switchToLogPreviewView() {
    console.info("[toolbar-view-switch] click search", {
      serverId,
      hasSearchResults,
      activeLogView,
      activeViewerTabId,
      searchResultsTabId,
      resultTabs: resultTabs.length,
    });
    if (!serverId) return;
    if (activeLogView === "search" && !terminalAsWorkspaceView) {
      setActionStatus("已在日志预览。");
      return;
    }
    if (terminalPanelOpen && !terminalDetached) {
      // 终端正占用内容区：先收回终端（保持会话），再回日志视图
      closeTerminalOverlay();
      setTerminalPanelOpen(false);
    }
    setActionStatus("正在切换到日志预览...");
    setActiveLogView("search");
    if (filePath.trim()) {
      setActiveViewerTabId("file");
    } else if (!activeViewerTabId) {
      setActiveViewerTabId(searchResultsTabId || "results-root");
    }
  }

  function switchToFileDirectoryView() {
    console.info("[toolbar-view-switch] click files", {
      serverId,
      activeLogView,
      activeViewerTabId,
      directoryPath,
      fileEntries: fileEntries.length,
    });
    if (!serverId) return;
    if (activeLogView === "files" && !terminalAsWorkspaceView) {
      setActionStatus("已在文件目录。");
      return;
    }
    if (terminalPanelOpen && !terminalDetached) {
      closeTerminalOverlay();
      setTerminalPanelOpen(false);
    }
    setActionStatus("正在切换到文件目录...");
    setActiveLogView("files");
    if (!fileEntries.length && directoryPath.trim()) {
      void browseLogFiles(directoryPath);
    }
  }

  function normalizeDirectoryNavPath(path: string) {
    const trimmed = (path || "/").trim();
    if (!trimmed || trimmed === "/") return "/";
    const absolute = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
    return absolute.replace(/\/+$/, "") || "/";
  }

  /** S12 空态主按钮「查看检索示例」：回到检索视图并聚焦关键字框。 */
  function handleViewerEmptyPrimary() {
    setActiveLogView("search");
    setShowKeywordBar(true);
    window.setTimeout(() => keywordInputRef.current?.focus(), 0);
  }

  async function browseDirectoryWithNav(path: string, options?: { replace?: boolean; silent?: boolean }) {
    const fromPath = normalizeDirectoryNavPath(directoryPath || "/");
    const openedPath = await browseLogFiles(path, { manual: true, silent: options?.silent });
    if (!openedPath) return null;
    const normalizedOpenedPath = normalizeDirectoryNavPath(openedPath);
    if (options?.replace || normalizedOpenedPath === fromPath) return openedPath;
    setDirectoryNavBackStack((stack) => {
      const last = stack[stack.length - 1];
      return last === fromPath ? stack : [...stack, fromPath].slice(-80);
    });
    setDirectoryNavForwardStack([]);
    return openedPath;
  }

  async function navigateDirectoryHistory(direction: "back" | "forward") {
    if (!serverId || isBusy || isDirectoryLoading) return;
    const currentPath = normalizeDirectoryNavPath(directoryPath || "/");
    const sourceStack = direction === "back" ? directoryNavBackStack : directoryNavForwardStack;
    const targetPath = sourceStack[sourceStack.length - 1];
    if (!targetPath) return;
    const openedPath = await browseLogFiles(targetPath, { manual: true, silent: true });
    if (!openedPath) return;
    const normalizedOpenedPath = normalizeDirectoryNavPath(openedPath);
    if (direction === "back") {
      setDirectoryNavBackStack((stack) => stack.slice(0, -1));
      setDirectoryNavForwardStack((stack) => {
        const last = stack[stack.length - 1];
        return last === currentPath ? stack : [...stack, currentPath].slice(-80);
      });
      setActionStatus(`已返回目录：${normalizedOpenedPath}`);
      return;
    }
    setDirectoryNavForwardStack((stack) => stack.slice(0, -1));
    setDirectoryNavBackStack((stack) => {
      const last = stack[stack.length - 1];
      return last === currentPath ? stack : [...stack, currentPath].slice(-80);
    });
    setActionStatus(`已前进目录：${normalizedOpenedPath}`);
  }

  /* 鼠标前进/后退（XButton1/2）按目录历史导航。核心提成回调供两处复用：
     ① 网格 onMouseDown/auxClick（原有入口）；② document 捕获级监听（下方 effect）——
     文件行加了 draggable 后，行内拖拽机制会吞掉非主键 mousedown 的默认处理链，
     捕获级监听在任何目标处理之前触发，保证前进/后退始终可用。 */
  const navigateByMouseButton = useCallback((button: number) => {
    const now = Date.now();
    const previous = directoryMouseNavRef.current;
    if (previous?.button === button && now - previous.at < 180) return;
    directoryMouseNavRef.current = { button, at: now };
    void navigateDirectoryHistory(button === 3 ? "back" : "forward");
  }, [directoryNavBackStack, directoryNavForwardStack, directoryPath, serverId, isBusy, isDirectoryLoading, browseLogFiles]);

  useEffect(() => {
    if (!isFileMode) return;
    const handleMouseDown = (event: MouseEvent) => {
      if (event.button !== 3 && event.button !== 4) return;
      const target = event.target as HTMLElement | null;
      /* 浮层上（右键菜单/下拉/对话框/设置）不劫持 */
      if (target?.closest(".context-menu, .fb-more-menu, .path-history-dropdown, .preview-dialog, .settings-workspace, .command-palette")) return;
      event.preventDefault();
      navigateByMouseButton(event.button);
    };
    /* 浏览器（和 Electron webContents）的 back/forward 默认动作在 mouseup 触发：
       仅拦 mousedown 不够，会把页面打回上一条历史导致整页刷新（用户反馈 2026-09-30），
       mouseup / auxclick 也必须一并取消默认行为 */
    const swallowNavButton = (event: MouseEvent) => {
      if (event.button !== 3 && event.button !== 4) return;
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener("mousedown", handleMouseDown, true);
    window.addEventListener("mouseup", swallowNavButton, true);
    window.addEventListener("auxclick", swallowNavButton, true);
    return () => {
      window.removeEventListener("mousedown", handleMouseDown, true);
      window.removeEventListener("mouseup", swallowNavButton, true);
      window.removeEventListener("auxclick", swallowNavButton, true);
    };
  }, [isFileMode, navigateByMouseButton]);

  function handleFileBrowserMouseNavigation(event: ReactMouseEvent<HTMLDivElement>) {
    if (event.button !== 3 && event.button !== 4) return;
    event.preventDefault();
    event.stopPropagation();
    navigateByMouseButton(event.button);
  }

  function selectViewerTab(tab: { id: string; label: string; kind: "file" | "result" }) {
    console.info("[viewer-tab] click", {
      id: tab.id,
      label: tab.label,
      kind: tab.kind,
      activeLogView,
      activeViewerTabId,
    });
    setActiveLogView("search");
    setActiveViewerTabId(tab.id);
    setActionStatus(tab.kind === "file" ? `已切换到日志预览：${tab.label}` : `已切换到日志结果：${tab.label}`);
  }

  function handleTreeResizeStart(event: ReactPointerEvent<HTMLDivElement>) {
    const grid = browserGridRef.current;
    if (!grid) {
      return;
    }

    /* 起点宽度取实测值（未拖拽过时 browserTreeWidth 为 null，用实测列宽兜底） */
    const measured = grid.querySelector(".browser-tree-column")?.getBoundingClientRect().width;
    /* 拖拽上限：容器实测宽 − 拖拽手柄(6) − 右侧文件列保底 240。
       窄宿主（Chrome 侧栏 ~200px）下该值会很小，clamp 后落到下限 140，
       即「拖不动」但也不会压没文件列；宽宿主下可拉到硬上限 560。 */
    const gridWidth = grid.getBoundingClientRect().width;
    treeResizeRef.current = {
      startX: event.clientX,
      startWidth: measured || browserTreeWidth || 208,
      maxWidth: Math.max(140, Math.min(560, gridWidth - 6 - 240))
    };
    document.body.classList.add("is-resizing-tree");
    event.preventDefault();
  }

  function handleActivityPanelResizeStart(event: ReactPointerEvent<HTMLDivElement>) {
    activityPanelResizeRef.current = {
      startY: event.clientY,
      startHeight: activityPanelHeight
    };
    document.body.classList.add("is-resizing-activity-panel");
    event.preventDefault();
  }

  const hasDirectoryConnectionError = isFileMode && connectionTestStatus !== null && !connectionTestStatus.connected;
  /* connectionErrorReason 已随常驻横幅移除（2026-11-02）：横幅与连接失败弹窗重复，
     失败提示统一走弹窗（conn-issue-dialog，含 重连/稍后再说/去修改凭证）。 */
  /* S14-4：水印 {时间} 占位符——分钟级，避免每帧变化 */
  const watermarkTimeLabel = (() => {
    const date = new Date();
    const pad = (value: number) => String(value).padStart(2, "0");
    return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
  })();
  const isConnectingWorkspace =
    isFileMode && !hasDirectoryConnectionError && (!selectedServer || (!connectionTestStatus?.connected && !fileEntries.length));
  /* 连接中 chip 的文案：真实 actionStatus 常自带「...」字面省略号，
     与 lp3-ellip 的动画打点叠加会长短不一（用户 2026-11-02 实测）——
     接 chip 前剥掉尾部字面省略号，动画打点统一由组件承担。 */
  const connectingStatusText = (isBusy ? (actionStatus || "握手中") : "等待建立 SSH 连接")
    .replace(/(?:\.{3}|…)+\s*$/u, "")
    .trimEnd();
  const hasFileWorkspaceEntries = fileEntries.length > 0;
  const isDirectoryContentLoading =
    isFileMode
    && isDirectoryLoading;
  const showServiceOfflineState = localServiceState === "offline";
  const showNoServerState = localServiceState === "online" && !servers.length && !isBusy;
  /* L1.1（2026-11-02）：checking 期间由「服务就绪中」halo 兜底（splash 超时放行后可见） */
  const showServiceCheckingState = localServiceState === "checking";
  /* chrome v1 2026-11-03：快速连接「最近使用优先」——会话切换服务器时记录时间戳（storage），
     未使用过的按登记序兜底。此态本身低频，localStorage 每渲染读一次可接受。 */
  const recentServerMap = readRecentServerMap();
  /* 「先选一台服务器」门面空态（2026-11-12 抽成复用变量）：
     文件目录（L2.1a）与日志预览（顶部服务器 tab 全部关闭后）共用同一界面，
     此前日志预览在全关后会错误落到「暂无日志内容」教学位。
     2026-11-12 填白升级（Boss：右侧/下方太空）：aside 真实数据概览（宽屏显示）
     + 快捷列表扩到 6 行 + 「查看全部」尾行。水印 = 连接星图（机架稿已退役）。 */
  const noServerGroups = new Set(servers.flatMap((s) => (s.groupPath?.[0] ? [s.groupPath[0]] : []))).size;
  const noServerLastId = Object.entries(recentServerMap).sort((a, b) => b[1] - a[1])[0]?.[0];
  const noServerLast = noServerLastId ? servers.find((s) => s.id === noServerLastId) : undefined;
  const noServerLastRel = (() => {
    const ts = noServerLastId ? recentServerMap[noServerLastId] : 0;
    if (!ts) return "";
    const mins = Math.floor((Date.now() - ts) / 60000);
    if (mins < 1) return "刚刚";
    if (mins < 60) return `${mins} 分钟前`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours} 小时前`;
    return `${Math.floor(hours / 24)} 天前`;
  })();
  /* 数码屏「最近使用」大数字（原型 no-server-facade-lcd.html：显示 4，副行「小时前 · 2.111」）
     —— 时间数值单独提出来给七段码显示，正文说明走 .lcd-sub */
  const noServerRecentCount = (() => {
    const ts = noServerLastId ? recentServerMap[noServerLastId] : 0;
    if (!ts) return "0";
    const mins = Math.floor((Date.now() - ts) / 60000);
    if (mins < 60) return String(Math.max(mins, 1));
    const hours = Math.floor(mins / 60);
    if (hours < 24) return String(hours);
    return String(Math.floor(hours / 24));
  })();
  const noServerRecentUnit = (() => {
    const ts = noServerLastId ? recentServerMap[noServerLastId] : 0;
    if (!ts) return "";
    const mins = Math.floor((Date.now() - ts) / 60000);
    if (mins < 60) return "分钟前";
    const hours = Math.floor(mins / 60);
    if (hours < 24) return "小时前";
    return "天前";
  })();
  const noServerEmptyState = (
    <LogEmptyState
      icon={<Folder />}
      align="ed"
      watermark={<SlcWatermark />}
      aside={
        /* 数码屏数据面板（2026-11-12 按原型 no-server-facade-lcd.html 重建）
           原型：单张 330px 面板 + 表头 LED 呼吸点 + 2 列网格 + 七段码大数字 + 底部 SYNC 戳。
           此前实装是三个独立普通卡片（无 LED / 无网格 / 数字是普通 mono）—— 与原型完全两回事。
           七段码用 SegmentNumber 手绘 SVG（DSEG7 网络字体离线不可用）。 */
        <aside className="lp3-aside lcd" aria-hidden="true">
          <div className="lcd-head">
            <span className="lcd-head-t">
              <i className="lcd-led" />
              <b>全局概览</b>
            </span>
            <span className="lcd-eyebrow">OVERVIEW</span>
          </div>
          <div className="lcd-grid">
            <div className="lcd-col">
              <div className="lcd-cell">
                <div className="lcd-label"><i className="lcd-bar" />服务器</div>
                <div className="lcd-num">
                  <b className="lcd-seg" style={{ fontSize: 38 }}>{servers.length}</b>
                </div>
                <div className="lcd-unit">台已登记</div>
              </div>
              <div className="lcd-cell">
                <div className="lcd-label"><i className="lcd-bar" />分组</div>
                <div className="lcd-num">
                  <b className="lcd-seg" style={{ fontSize: 38 }}>{noServerGroups}</b>
                </div>
                <div className="lcd-unit">个</div>
              </div>
            </div>
            <div className="lcd-cell lcd-cell-big">
              <div className="lcd-label"><i className="lcd-bar" />最近使用</div>
              <div className="lcd-num">
                {noServerLast ? (
                  <b className="lcd-seg" style={{ fontSize: 48, color: "var(--accent)" }}>{noServerRecentCount}</b>
                ) : (
                  <b className="lcd-seg" style={{ fontSize: 48, color: "var(--ink-muted)" }}>--</b>
                )}
              </div>
              <div className="lcd-sub">
                {noServerLast ? `${noServerRecentUnit} · ${noServerLast.name}` : "尚无记录"}
              </div>
            </div>
          </div>
          <div className="lcd-foot">
            <span>{noServerLast ? "LOCAL · READY" : "LOCAL · IDLE"}</span>
            <span>{servers.length} 台</span>
          </div>
        </aside>
      }
      title="先选一台服务器"
      sub="选好后就能浏览远程目录、上传文件、打开日志。"
      acts={[{ label: "打开检索", kind: "pri", onClick: () => setPaletteOpen(true) }]}
      kbdHint={IS_MAC_KEYBOARD ? "⌘K" : "Ctrl K"}
      steps={[{ t: "选择服务器", cur: true }, { t: "浏览目录" }, { t: "查看日志" }]}
      extra={
        <div className="lp3-qlist">
          {/* chrome v1 2026-11-03：最近使用优先（未用过的按登记序兜底），
              原为 servers.slice(0,4) 纯登记序，与使用习惯无关（用户质疑）。
              2026-11-12 扩到 6 行（Boss：下方留白太空）+ 尾行「查看全部」。 */}
          {[...servers]
            .sort((a, b) => (recentServerMap[b.id] ?? 0) - (recentServerMap[a.id] ?? 0))
            .slice(0, 6)
            .map((server, index) => (
              <button key={server.id} type="button" className="lp3-qrow" onClick={() => selectServerById(server.id)}>
                <span className="lp3-qdot" aria-hidden="true" />
                <b>{server.name}</b>
                {index === 0 && recentServerMap[server.id] ? (
                  <span className="lp3-last">上次使用</span>
                ) : null}
                <span className="qmeta">{server.username}@{server.host}:{server.port}</span>
                <span className="qact">连接</span>
              </button>
            ))}
          {/* 底行改纯统计（2026-11-12 Boss：与左上「打开检索」主按钮重复）——
              不再放检索入口；总数 + 分组数，补一条信息而不是再给一个按钮 */}
          <div className="lp3-qall lp3-qstat">
            <span>共 {servers.length} 台已登记</span>
            <span className="qmeta">{noServerGroups} 个分组</span>
          </div>
        </div>
      }
    />
  );
  // 空态兜底：文件已选中但内容尚未加载（sliceData 为空 / HMR 状态残留 / live ws 断开）时，
  // 不再渲染空 console 黑洞，显示空态提示。
  const showViewerEmptyState = activeLogView === "search" && !hasSearchContent && !resultTabs.length && !fileLoadingName
    && (!filePath.trim() || !currentLogContent);
  /* 0 字节文件单独成态（2026-10-31 用户反馈「0B 的文件打开咋这样」）：
     文件已选、meta 已回但 size 为 0 时，既没有内容也没有检索语境 ——
     走检索空态会教用户「输入关键字」，切片条还会显示「0 B / 0 B」。
     meta 由 useLogViewer 按 filePath 匹配，这里再校验一次避免串到上一个文件。 */
  const isEmptyFile = activeLogView === "search"
    && activeViewerTabId === "file"
    && Boolean(filePath.trim())
    && activeFileMeta?.filePath === filePath
    && activeFileMeta.size === 0;
  /* ⑥ 结果页签 0 命中成态（v4.1）：现状 0 命中只是 viewer 里一行字面文本
     （utils.ts formatSearchViewerContent），matchCount===0 时换静默光晕空态。
     页签内 viewer 卸载/重挂丢滚动/高亮 —— 页签切换时内容本就整体替换，可接受。 */
  const activeResultZeroHit = activeLogView === "search"
    && activeViewerTabId !== "file"
    && Boolean(activeResultTab && activeResultTab.matchCount === 0);
  const showCompactViewerChrome = pip.isPip || isStandaloneViewerWindow;
  // 浏览器 Document PiP：窗口框/关闭/返回由 Chrome 提供，自带按钮会重复 → 需隐藏
  const isBrowserDocumentPip = pip.isPip && Boolean(pip.pipWindow);

  useEffect(() => {
    if (!showCompactViewerChrome && showViewerDebugPanel) {
      setShowViewerDebugPanel(false);
    }
  }, [showCompactViewerChrome, showViewerDebugPanel]);

  useEffect(() => {
    if (pip.isPip) {
      pip.setTitle(selectedFileName || activeResultTab?.label || "日志预览");
    }
  }, [pip.isPip, selectedFileName, activeResultTab?.label]);

  // PiP state sync: send errorHighlight/liveFollow changes to the other window
  useEffect(() => {
    const api = (window as any).electronAPI;
    if (!api?.sendPipState) return;
    const transferredLiveFollow = pip.isPip && pipLiveFollowRef.current;
    api.sendPipState({ errorHighlight: errorHighlightEnabled, liveFollow: transferredLiveFollow ? true : liveFollowEnabled });
  }, [errorHighlightEnabled, liveFollowEnabled, pip.isPip]);

  // PiP state sync: push initial state when PiP opens
  useEffect(() => {
    const api = (window as any).electronAPI;
    if (!api?.sendPipState || !pip.isPip) return;
    const transferredLiveFollow = pipLiveFollowRef.current;
    api.sendPipState({ errorHighlight: errorHighlightEnabled, liveFollow: transferredLiveFollow ? true : liveFollowEnabled });
  }, [pip.isPip, errorHighlightEnabled, liveFollowEnabled]);

  // PiP state sync: listen for state updates from the other window
  useEffect(() => {
    const api = (window as any).electronAPI;
    if (!api?.onPipStateUpdate) return;
    const unsubscribe = api.onPipStateUpdate((state: { errorHighlight?: boolean; liveFollow?: boolean }) => {
      if (state.errorHighlight !== undefined) setErrorHighlightEnabled(state.errorHighlight);
      if (state.liveFollow !== undefined && state.liveFollow !== liveFollowEnabled) {
        if (pip.isPip && pipLiveFollowRef.current) {
          if (!state.liveFollow) {
            pipLiveFollowRef.current = false;
          }
          return;
        }
        if (state.liveFollow && filePath) startLiveFollow(filePath, selectedFileName);
        else if (!state.liveFollow) stopLiveFollow({ keepContent: true });
      }
    });
    return () => { if (typeof unsubscribe === "function") unsubscribe(); };
  }, [filePath, selectedFileName, liveFollowEnabled, pip.isPip]);

  /* 关闭二次确认（2026-10-30）：主进程拦截 close 后转告渲染层（自绘 ✕ / Alt+F4 统一）。
     会话数取本窗口 pane 状态 —— 主窗口统计全部工作区终端，终端小窗统计自己的会话。
     工具小窗（utility）主进程不拦截（系统边框），无须监听。 */
  useEffect(() => {
    const api = (window as any).electronAPI;
    if (!api?.onCloseRequest || isStandaloneUtilityWindow) return;
    return api.onCloseRequest(() => {
      if (closeConfirmOpenRef.current) return;
      closeConfirmOpenRef.current = true;
      closeConfirmDecidedRef.current = false;
      const connectedCount = Object.values(terminalPaneStatesRef.current).filter((state) => state?.connected).length;
      setCloseConfirmDialog({
        title: "关闭确认",
        message: connectedCount > 0
          ? `有 ${connectedCount} 个终端会话正在连接，关闭将断开全部连接。`
          : "确定要关闭当前窗口吗？",
        confirmText: "关闭",
        danger: connectedCount > 0,
        onConfirm: () => {
          closeConfirmDecidedRef.current = true;
          (window as any).electronAPI?.confirmCloseWindow?.();
        },
      });
    });
  }, []);

  useEffect(() => {
    if (terminalPanelOpen && !canOpenTerminal && !isStandaloneTerminalWindow) {
      closeTerminalOverlay();
      setTerminalPanelOpen(false);
    }
  }, [terminalPanelOpen, canOpenTerminal, isStandaloneTerminalWindow]);

  const canToggleErrorHighlight = Boolean(currentLogContent);
  const canOpenComparePanel = Boolean(isElectron && activeLogView === "search" && currentLogContent.trim());
  const activeCompareLabel = activeResultTab?.label || selectedFileName || "当前内容";
  const availableUtilityPanels = useMemo(() => {
    const panels: UtilityPanelType[] = [];
    if (serverId) {
      panels.push("tunnels");
    }
    if (servers.length > 0) {
      panels.push("batch");
    }
    if (serverId) {
      panels.push("status");
    }
    if (canOpenComparePanel) {
      panels.push("compare");
    }
    return panels;
  }, [canOpenComparePanel, serverId, servers.length]);
  const canShowEmbeddedUtilityWorkspace = availableUtilityPanels.length > 0 && !showCompactViewerChrome;
  const canToggleResultContext = Boolean(activeViewerTabId !== "file" && activeResultTab?.fullContent && activeResultTab.strategyLabel !== "本地文件");

  useEffect(() => {
    if (availableUtilityPanels.length === 0) {
      setShowUtilityWorkspace(false);
      return;
    }
    if (availableUtilityPanels.includes(activeUtilityPanel)) {
      return;
    }
    setActiveUtilityPanel(availableUtilityPanels[0]);
  }, [activeUtilityPanel, availableUtilityPanels]);

  /* 对比面板首次被选中时才允许渲染（见 compareEverOpened 注释）。
     放在这里是因为「打开工具抽屉 + 切到 compare」两条路径最终都会让
     activeUtilityPanel === "compare"，一处判断即可覆盖。 */
  useEffect(() => {
    if (showUtilityWorkspace && activeUtilityPanel === "compare") {
      setCompareEverOpened(true);
    }
  }, [showUtilityWorkspace, activeUtilityPanel]);

  const refreshServerSystemProfile = useCallback(async () => {
    if (!serverId) {
      setServerSystemProfile(null);
      setServerSystemProfileError("请先选择服务器。");
      return;
    }
    const requestId = ++serverSystemProfileRequestRef.current;
    setServerSystemProfileLoading(true);
    setServerSystemProfileError("");
    try {
      const profile = await apiGetServerSystemProfile(serverId, 30000, effectiveServerStatusContext.path || undefined);
      if (serverSystemProfileRequestRef.current !== requestId) {
        return;
      }
      setServerSystemProfile(profile);
    } catch (error) {
      if (serverSystemProfileRequestRef.current !== requestId) {
        return;
      }
      setServerSystemProfileError(error instanceof Error ? error.message : "读取服务器状态失败");
    } finally {
      if (serverSystemProfileRequestRef.current === requestId) {
        setServerSystemProfileLoading(false);
      }
    }
  }, [effectiveServerStatusContext.path, serverId]);

  /* 2026-11-16 停用工具抽屉（用户决定下线）：开启入口统一在此空实现。
     抽屉本体与四个面板的代码原样保留、不做删改 —— 保留函数签名是为了不动
     其他调用点的结构与依赖数组；将来要恢复，把原实现填回即可。 */
  const openServerStatusPanel = useCallback(() => {
    /* 抽屉已停用，不再打开。 */
  }, []);


  useEffect(() => {
    if (!showUtilityWorkspace || activeUtilityPanel !== "status" || !serverId) {
      return;
    }
    if (serverSystemProfileLoading || serverSystemProfileError) {
      return;
    }
    if (!serverSystemProfile || serverSystemProfile.serverId !== serverId) {
      void refreshServerSystemProfile();
    }
  }, [
    activeUtilityPanel,
    refreshServerSystemProfile,
    serverId,
    serverSystemProfile,
    serverSystemProfileError,
    serverSystemProfileLoading,
    showUtilityWorkspace
  ]);

  useEffect(() => {
    if (!showUtilityWorkspace || activeUtilityPanel !== "status" || !serverId || !serverSystemProfileAutoRefresh) {
      return;
    }
    const timer = window.setInterval(() => {
      if (serverSystemProfileLoadingRef.current) {
        return;
      }
      void refreshServerSystemProfile();
    }, SERVER_STATUS_REFRESH_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [activeUtilityPanel, refreshServerSystemProfile, serverId, serverSystemProfileAutoRefresh, showUtilityWorkspace]);

  const toggleErrorHighlight = useCallback(() => {
    if (!canToggleErrorHighlight) {
      return;
    }
    setErrorHighlightEnabled((current) => {
      const next = !current;
      setActionStatus(next ? "已开启异常/告警高亮。" : "已关闭异常/告警高亮。");
      return next;
    });
  }, [canToggleErrorHighlight]);
  const toggleResultContext = useCallback(() => {
    if (!canToggleResultContext) {
      return;
    }
    setResultContextMode((current) => {
      const next = !current;
      setActionStatus(next ? "已切换到含上下文视图。" : "已切换到仅命中视图。");
      return next;
    });
  }, [canToggleResultContext]);
  const showSearchResultsOverviewRail = activeLogView === "search" && activeViewerTabId !== "file" && !showCompactViewerChrome && Boolean(currentLogContent);
  // S4: 文件预览的竖向定位条已由一行式切片条取代，rail 占位只剩结果总览
  const showViewerRail = !showCompactViewerChrome && showSearchResultsOverviewRail;
  const viewerOverviewTotalLines = viewerScrollState?.totalLines ?? 0;
  /*
   * 右侧命中分布刻度（2026-11-19 重做）。
   *
   * 旧实现：按全文 220 个桶聚合，把命中行号映射成百分比后画线。
   * 问题（用户实测反馈）：
   *   ① 命中集中在文件某一段时（如 120 条都在末尾 5%），220 个桶里只能占
   *      十来个，多根 2px 线挤在一起重叠成一坨，看不出「分布」；
   *   ② 只能看、不能点，点了只是按百分比滚动到大概位置，跳不到命中处。
   *
   * 新实现：
   *   · 刻度上限压到 OVERVIEW_MAX_MARKERS（见下），保证线条不重叠；
   *   · 每个刻度记录它代表的「最近一条命中行号」，点击可精确跳转到该行；
   *   · 线条粗细由该刻度范围内的命中数量决定，密集处更明显。
   */
  const OVERVIEW_MAX_MARKERS = 40;
  const viewerOverviewMarkers = useMemo(() => {
    if (viewerOverviewTotalLines <= 1 || !viewerMatchLineIndices.length) {
      return [] as Array<{ top: number; lineIndex: number; count: number }>;
    }

    const markerCount = Math.min(OVERVIEW_MAX_MARKERS, viewerMatchLineIndices.length);
    const perMarker = (viewerOverviewTotalLines - 1) / markerCount;
    const grouped = new Map<number, { lineIndex: number; count: number }>();

    for (const lineIndex of viewerMatchLineIndices) {
      const slot = Math.min(markerCount - 1, Math.floor(lineIndex / Math.max(1, perMarker)));
      const existing = grouped.get(slot);
      if (existing) {
        existing.count += 1;
      } else {
        grouped.set(slot, { lineIndex, count: 1 });
      }
    }

    return Array.from(grouped.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([slot, info]) => ({
        top: clampPercent((slot / Math.max(1, markerCount - 1)) * 100),
        lineIndex: info.lineIndex,
        count: info.count,
      }));
  }, [viewerMatchLineIndices, viewerOverviewTotalLines]);
  const viewerOverviewViewportHeight = viewerScrollState
    ? Math.min(100, Math.max(6, (viewerScrollState.clientHeight / Math.max(1, viewerScrollState.scrollHeight)) * 100))
    : 8;
  const viewerOverviewScrollRange = viewerScrollState
    ? Math.max(1, viewerScrollState.scrollHeight - viewerScrollState.clientHeight)
    : 1;
  const viewerOverviewViewportTop = viewerOverviewDragging
    ? Math.max(0, Math.min(100 - viewerOverviewViewportHeight, viewerOverviewDraft - viewerOverviewViewportHeight / 2))
    : (viewerScrollState
      ? Math.max(0, Math.min(100 - viewerOverviewViewportHeight, (viewerScrollState.scrollTop / viewerOverviewScrollRange) * (100 - viewerOverviewViewportHeight)))
      : 0);
  const viewerOverviewBadgeTop = Math.max(2, Math.min(98, viewerOverviewViewportTop + viewerOverviewViewportHeight / 2));
  const viewerOverviewCurrentLine = viewerOverviewTotalLines
    ? Math.min(viewerOverviewTotalLines, Math.max(1, Math.round((viewerOverviewBadgeTop / 100) * Math.max(0, viewerOverviewTotalLines - 1)) + 1))
    : 0;
  const viewerOverviewLabel = viewerOverviewTotalLines
    ? `${formatNumber(viewerOverviewCurrentLine)}/${formatNumber(viewerOverviewTotalLines)}`
    : "--";
  const searchElapsedLabel = searchStartedAt ? formatDurationLabel(searchStartedAt, searchNow) : "";
  /*
   * 检索进度文案（2026-11-19）。
   *
   * 实测问题：对 11 GB 文件检索一个命中稀疏的关键词时，界面显示
   * 「检索中 · 15s · 5.5MB/11.3GB」并长时间不动，看起来完全像卡死。
   * 根因是 grep 全文扫描只在「命中行」出现时才上报字节进度，
   * 而 5.5MB 正是首批快搜(512KB)+尾部快搜(5MB) 的固定基数 ——
   * 全文扫描阶段即使已扫过数 GB，只要没命中就不会刷新。
   *
   * 这里改为：全文扫描阶段尚无真实字节进展时，只显示阶段名，
   * 不给出一个会长期静止、引人误解的具体数字。
   */
  const searchProgressText = (() => {
    const task = searchTask;
    if (!task || task.totalBytes <= 0) return "";
    const phaseBytes = typeof task.phaseScannedBytes === "number" ? task.phaseScannedBytes : 0;
    if (task.progressPhase === "full_scan" && phaseBytes <= 0) {
      return "全文扫描中";
    }
    return `${formatBytes(task.scannedBytes)}/${formatBytes(task.totalBytes)}`;
  })();
  const isSearchView = activeLogView === "search";
  const activeSearchResultCount = activeViewerTabId === "file" ? (results?.matches.length ?? 0) : activeViewerMatchCount;
  const activeHighlightSummary = highlightCount ? `${Math.min(activeHighlightIndex + 1, highlightCount)} / ${highlightCount}` : "";
  const toolbarSummaryLabel = activeViewerTabId === "file"
    ? (activeHighlightSummary ? `${activeHighlightSummary} 当前片段命中` : (selectedFileName || "--"))
    : (activeHighlightSummary ? `${activeHighlightSummary} 命中` : (activeSearchResultCount ? `${formatNumber(activeSearchResultCount)} 条命中` : ""));
  const searchDoneSummary = (() => {
    const task = searchTask;
    if (!task || searchStartedAt) return "";
    const parts: string[] = [];
    if (typeof task.elapsedMs === "number" && task.elapsedMs > 0) parts.push(`${(task.elapsedMs / 1000).toFixed(1)} 秒`);
    if (typeof task.phaseScannedBytes === "number" && task.phaseScannedBytes > 0) parts.push(`扫描 ${formatBytes(task.phaseScannedBytes)}`);
    if (task.strategyLabel) parts.push(task.strategyLabel);
    return parts.join(" · ");
  })();
  const toolbarMetaLabel = searchStartedAt
    ? `检索中${searchElapsedLabel ? ` · ${searchElapsedLabel}` : ""}`
    : activeViewerTabId === "file"
      ? (activeSearchResultCount ? `搜索结果 ${formatNumber(activeSearchResultCount)} 条` : (liveFollowEnabled ? (liveFollowConnected ? "实时中" : "实时连接中") : ""))
      : `共 ${formatNumber(activeSearchResultCount)} 条结果${searchDoneSummary ? ` · ${searchDoneSummary}` : ""}`;
  const showSearchSummary = !showQueryAdvanced && isSearchView && Boolean(highlightCount || activeSearchResultCount || liveFollowEnabled || searchStartedAt);
  const canRecordLog = Boolean(serverId && filePath.trim() && isSearchView);
  /* 批量录制：只要还开着会话就能打开面板；录制中（单/批量）恒可停止 */
  const canToggleRecording = isRecordingCombined ? true : workspaceSessions.length > 0;
  const compactViewerTitle = selectedFileName || activeResultTab?.label || "日志预览";
  const canToolbarLive = Boolean(serverId && filePath.trim() && activeLogView === "search");
  const toggleToolbarLive = useCallback(() => {
    if (liveFollowEnabled) {
      /* 关闭实时必须保留已接收的内容（2026-11-16 用户反馈「取消实时就不知道日志跑哪里去了，
         也不是关闭那一刻的最新日志」）：
         旧实现走 stopLiveFollow() 默认分支 → setLiveFollowContent("")，实时缓冲整段丢弃，
         currentFileContent 回落到 sliceData.content，即**打开文件那一刻**抓的尾部切片。
         文件在跟随期间持续增长，回退后的内容与滚动位置都停在几小时前，看起来就是"日志丢了"。
         keepContent: true 把缓冲冻结在原地：内容不换、Virtuoso 不重排、视口不动。 */
      stopLiveFollow({ keepContent: true });
      setActionStatus("已关闭实时跟随，当前内容保留；回到底部可重新读取最新日志。");
      return;
    }
    if (filePath.trim()) {
      // 开启时带上 rtools 过滤框中的关键字（与原型「过滤框 + LIVE」同一语义）
      startLiveFollow(filePath, selectedFileName || filePath, { keyword: liveFilterInput.trim() || undefined });
    }
  }, [liveFollowEnabled, filePath, selectedFileName, liveFilterInput, startLiveFollow, stopLiveFollow, setActionStatus]);
  // S4 实时状态带（原型 536-546）：过滤框变更时以关键字重启实时跟随（网关 buildTailCommand 支持 keyword）
  const applyLiveFilter = useCallback((nextKeyword: string) => {
    setLiveFilterInput(nextKeyword);
    if (liveFollowEnabled && filePath.trim()) {
      startLiveFollow(filePath, selectedFileName || filePath, { isReconnect: true, keyword: nextKeyword.trim() || undefined });
    }
  }, [liveFollowEnabled, filePath, selectedFileName, startLiveFollow]);
  const toggleLivePause = useCallback(() => setLiveFollowPaused((current) => !current), [setLiveFollowPaused]);
  const toggleTerminalPanelToolbar = useCallback(() => {
    if (terminalPanelOpen || terminalDetached) {
      setTerminalPanelOpen(false);
      setTerminalDetached(false);
      closeTerminalOverlay();
      return;
    }
    openTerminalView();
  }, [terminalPanelOpen, terminalDetached, openTerminalView]);
  const paletteCommands = useMemo(() => {
    const close = () => setPaletteOpen(false);
    return [
      ...servers.map((server) => ({
        id: `srv-${server.id}`,
        group: "服务器",
        icon: "folder" as const,
        title: server.name,
        sub: `${server.username}@${server.host}:${server.port}`,
        hint: "⏎ 连接",
        run: () => { selectServerById(server.id); close(); },
      })),
      { id: "cmd-settings", group: "命令", icon: "gear" as const, title: "打开设置中心", hint: "⌘,", run: () => { openSettingsWorkspace("connections"); close(); } },
      { id: "cmd-pref", group: "命令", icon: "gear" as const, title: "偏好设置", run: () => { openSettingsWorkspace("preferences"); close(); } },
      { id: "cmd-transfer", group: "命令", icon: "file" as const, title: "传输记录", run: () => { setShowTransferHistory(true); close(); } },
      /* 2026-11-16 工具抽屉下线：命令面板不再列出该入口（避免点了没反应）。 */
      { id: "cmd-terminal", group: "命令", icon: "term" as const, title: "打开终端", run: () => { openTerminalView(); close(); } },
      { id: "cmd-live", group: "命令", icon: "zap" as const, title: liveFollowEnabled ? "断开实时追踪" : "开启实时追踪", hint: filePath ? undefined : "先选择日志文件", run: () => { toggleToolbarLive(); close(); } },
    ];
  }, [servers, selectServerById, openSettingsWorkspace, openServerStatusPanel, openTerminalView, liveFollowEnabled, filePath, toggleToolbarLive]);

  useEffect(() => {
    const onPaletteKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onPaletteKey);
    return () => window.removeEventListener("keydown", onPaletteKey);
  }, []);
  const compactReaderHint = activeViewerTabId === "file"
    ? (liveFollowEnabled
      ? `实时：${liveFollowConnected ? (liveFollowPaused ? "已暂停滚动" : "接收中") : (liveFollowRetryCount > 0 ? `重连中 ${liveFollowRetryCount}` : "连接中")}${liveFollowContent ? ` · ${formatNumber(liveFollowContent.split("\n").length)} 行` : ""}`
      : lineContextState
        ? `定位到 ${formatNumber(lineContextState.lineNumber)} 行`
        : (highlightCount ? `命中 ${highlightCount} 处` : "滚轮到边缘可翻页"))
    : `结果 ${formatNumber(activeViewerMatchCount)} 条`;
  const viewerWheelHandlerRef = useRef<(event: ReactWheelEvent<HTMLDivElement>) => void>(() => {});
  const viewerNearBottomHandlerRef = useRef<(nearBottom: boolean) => void>(() => {});
  const viewerLineClickHandlerRef = useRef<((lineIndex: number, event: ReactMouseEvent<HTMLDivElement>) => void) | undefined>(undefined);


  liveReconnectRef.current = (target) => {
    void loadTailSlice({ forceRefresh: true }).finally(() => {
      startLiveFollow(target.filePath, target.fileName, { isReconnect: true });
    });
  };

  viewerWheelHandlerRef.current = handleViewerWheel;
  viewerNearBottomHandlerRef.current = handleViewerNearBottomChange;
  viewerLineClickHandlerRef.current = viewerLineClickEnabled
    ? (lineIndex: number, _event: ReactMouseEvent<HTMLDivElement>) => {
      const match = resolveViewerJumpTarget(lineIndex);
      const sourceTab = activeResultTab || (showingPrimaryResults ? {
        id: "results-root",
        label: "当前结果",
        sourceLabel: selectedFileName || filePath || "日志结果"
      } : null);
      if (match) {
        void jumpToSearchMatch(match, sourceTab ? {
          tabId: sourceTab.id,
          tabLabel: sourceTab.label,
          sourceLabel: sourceTab.sourceLabel,
          resultLineIndex: lineIndex,
          lineNumber: match.lineNumber,
          preview: match.preview || ""
        } : undefined);
      }
    }
    : undefined;

  const handleViewerWheelWithSelectionMenu = useCallback((event: ReactWheelEvent<HTMLDivElement>) => {
    setViewerSelMenu(null);
    viewerWheelHandlerRef.current(event);
  }, []);

  const handleViewerNearBottomChangeStable = useCallback((nearBottom: boolean) => {
    viewerNearBottomHandlerRef.current(nearBottom);
  }, []);

  const handleViewerLineClick = useCallback((lineIndex: number, event: ReactMouseEvent<HTMLDivElement>) => {
    if (!(event.metaKey || event.ctrlKey)) {
      return;
    }
    viewerLineClickHandlerRef.current?.(lineIndex, event);
  }, []);

  const handleViewerFileLineClick = useCallback((lineIndex: number, event: ReactMouseEvent<HTMLDivElement>) => {
    if (event.metaKey || event.ctrlKey) {
      event.preventDefault();
      setViewerSelMenu(null);
      setViewerLineCopyRange(null);
      const block = virtualViewerRef.current?.getLogBlockText(lineIndex);
      const text = block?.text || virtualViewerRef.current?.getLineRangeText(lineIndex, lineIndex) || "";
      if (!text.trim()) {
        return;
      }
      void copyText(text).then(() => {
        const lineCount = block ? block.end - block.start + 1 : 1;
        setActionStatus(`已复制当前日志块：${formatNumber(lineCount)} 行。`);
        showToast("success", `已复制 ${formatNumber(lineCount)} 行日志`);
      }).catch((error) => {
        const detail = error instanceof Error ? error.message : "未知错误";
        setActionStatus(`复制失败：${detail}`);
        showToast("error", `复制失败：${detail}`);
      });
      return;
    }
    if (!event.shiftKey) {
      return;
    }
    event.preventDefault();
    setViewerSelMenu(null);
    /* 选区建立：每次都从「当前完整行数据」取文本快照，连同行下标一起存。
       这样即便此后内容被翻页/实时追加/头部裁剪改变，复制仍取当初选中的原文。 */
    const snapRange = (start: number, end: number) => {
      const text = virtualViewerRef.current?.getLineRangeText(start, end) || "";
      return { start, end, text };
    };
    setViewerLineCopyRange((current) => {
      if (!current || current.start !== current.end) {
        setActionStatus(`已选择复制起点：第 ${formatNumber(lineIndex + 1)} 行。`);
        return snapRange(lineIndex, lineIndex);
      }
      /* 旧选区已过期（内容翻页/实时刷新后行号失去指向）：不在其上延长，
         改为以本次点击为新起点重新开始，避免混合两段无关的日志。 */
      if (viewerLineSelectionStaleRef.current) {
        setActionStatus(`原选区内容已变化，已重新选择起点：第 ${formatNumber(lineIndex + 1)} 行。`);
        return snapRange(lineIndex, lineIndex);
      }
      const next = { start: Math.min(current.start, lineIndex), end: Math.max(current.start, lineIndex) };
      setActionStatus(`已选择复制范围：第 ${formatNumber(next.start + 1)} - ${formatNumber(next.end + 1)} 行。`);
      return snapRange(next.start, next.end);
    });
  }, [setActionStatus, showToast]);

  const handleCopyViewerLineRange = useCallback(async () => {
    if (!viewerLineCopyRange) return;
    /* 复制只认「建立选区时的文本快照」：不依赖当前内容，故翻页滚动 / LIVE 追加 / 头部裁剪
       都不会让复制范围漂移或拷到别的行（用户反馈 2026-10-12）。 */
    const text = viewerLineCopyRange.text;
    if (!text) return;
    try {
      await copyText(text);
      const count = Math.abs(viewerLineCopyRange.end - viewerLineCopyRange.start) + 1;
      setActionStatus(`已复制 ${formatNumber(count)} 行日志。`);
      showToast("success", `已复制 ${formatNumber(count)} 行日志`);
      setViewerLineCopyRange(null);
    } catch (error) {
      const detail = error instanceof Error ? error.message : "未知错误";
      setActionStatus(`复制失败：${detail}`);
      showToast("error", `复制失败：${detail}`);
    }
  }, [showToast, viewerLineCopyRange]);

  const handleViewerLineRangeChange = useCallback((range: { start: number; end: number }) => {
    setViewerSelMenu(null);
    const start = Math.min(range.start, range.end);
    const end = Math.max(range.start, range.end);
    /* 键盘 Shift+方向键调整范围：与 Shift 点击同源，重取当前完整行数据作为快照 */
    const text = virtualViewerRef.current?.getLineRangeText(start, end) || "";
    setViewerLineCopyRange({ start, end, text });
    setActionStatus(`已选择复制范围：第 ${formatNumber(start + 1)} - ${formatNumber(end + 1)} 行。`);
  }, [setActionStatus]);

  /* 选区「已过期」判定（2026-10-12）：内容翻页/LIVE 追加/头部裁剪后，快照与当前内容
     对不上 → 行号已失去指向。此时提示条给出说明，高亮由 viewer 侧一并隐藏，
     但复制仍取快照原文、不会拷错。 */
  const viewerLineSelectionStale = useMemo(() => {
    if (!viewerLineCopyRange || !viewerLineCopyRange.text) {
      return false;
    }
    const lines = currentLogContent.split("\n");
    const start = Math.max(0, Math.min(viewerLineCopyRange.start, viewerLineCopyRange.end));
    const end = Math.min(lines.length - 1, Math.max(viewerLineCopyRange.start, viewerLineCopyRange.end));
    if (end < start) {
      return true;
    }
    return lines.slice(start, end + 1).join("\n") !== viewerLineCopyRange.text;
  }, [currentLogContent, viewerLineCopyRange]);
  viewerLineSelectionStaleRef.current = viewerLineSelectionStale;

  const returnToJumpSource = useCallback(() => {
    const source = lineContextState?.jumpSource;
    if (!source) return;
    setActiveLogView("search");
    setActiveViewerTabId(source.tabId);
    setActionStatus(`已返回${source.tabLabel}，原命中第 ${formatNumber(source.lineNumber)} 行。`);
    const scrollBack = () => virtualViewerRef.current?.scrollToLine(source.resultLineIndex, "auto");
    requestAnimationFrame(() => {
      scrollBack();
      window.setTimeout(scrollBack, 60);
      window.setTimeout(scrollBack, 160);
    });
  }, [lineContextState?.jumpSource]);

  const handleBookmarkToggle = useCallback((lineIndex: number) => {
    setResultTabs((current) => {
      const targetId = activeViewerTabId;
      return current.map((tab) => {
        if (tab.id !== targetId) return tab;
        const next = { ...tab, bookmarks: { ...tab.bookmarks } };
        if (next.bookmarks && lineIndex in next.bookmarks) {
          delete next.bookmarks[lineIndex];
        } else {
          next.bookmarks = next.bookmarks || {};
          next.bookmarks[lineIndex] = "";
        }
        return next;
      });
    });
  }, [activeViewerTabId]);


  const {
    stopLogRecording,
  } = useLogRecording({
    serverId,
    filePath,
    directoryPath,
    recordingSession,
    setRecordingSession,
    setPreviewDialog,
    setActionStatus,
    pushActivity,
    showToast,
    updateToast,
  });

  /* ---- 批量日志：会话行（含非当前会话快照）/ 开始（自动连接守卫）/ 预览 / 下载 ---- */
  const multiSessionRows: MultiNodeSessionRow[] = workspaceSessions.map((session) => {
    const isActive = session.id === activeWorkspaceSessionId;
    const snapshot = isActive ? null : readWorkspaceSessionState(session);
    const rowFilePath = (isActive ? filePath : snapshot?.filePath) || "";
    const connected = isActive
      ? connectionTestStatus?.connected === true
      : snapshot?.connectionTestStatus?.connected === true;
    return {
      sessionId: session.id,
      serverId: session.serverId,
      serverName: session.serverName,
      serverHost: session.serverHost,
      username: servers.find((srv) => srv.id === session.serverId)?.username,
      filePath: rowFilePath,
      connected,
      connecting: multiConnectingIds.has(session.id),
      checked: multiCheckedIds.has(session.id),
    };
  });

  const computeDefaultCheckedIds = useCallback(() => {
    const next = new Set<string>();
    workspaceSessions.forEach((session) => {
      const isActive = session.id === activeWorkspaceSessionId;
      const snapshot = isActive ? null : readWorkspaceSessionState(session);
      const rowFilePath = (isActive ? filePath : snapshot?.filePath) || "";
      const connected = isActive
        ? connectionTestStatus?.connected === true
        : snapshot?.connectionTestStatus?.connected === true;
      if (rowFilePath && connected) next.add(session.id);
    });
    if (!next.size && activeWorkspaceSessionId && filePath.trim()) next.add(activeWorkspaceSessionId);
    return next;
  }, [workspaceSessions, activeWorkspaceSessionId, filePath, connectionTestStatus, readWorkspaceSessionState]);

  const openMultiPanel = useCallback(() => {
    const batchActive = multiRec.targets.some((t) => t.status === "recording" || t.status === "stopping");
    if (!batchActive) {
      /* 空闲打开 = 新一批：默认勾选全部就绪会话——后开的 tab 只要浏览到了文件就会进列表 */
      setMultiCheckedIds(computeDefaultCheckedIds());
    }
    setMultiPanelOpen(true);
    setMultiLivePanelOpen(false);
  }, [multiRec, computeDefaultCheckedIds]);

  const openMultiLivePanel = useCallback(() => {
    /* 运行中也打开：面板进「窗格状态」视图（移除/重试/停止全部），不给无反馈的空点击 */
    setMultiCheckedIds(computeDefaultCheckedIds());
    setMultiLivePanelOpen(true);
    setMultiPanelOpen(false);
  }, [computeDefaultCheckedIds]);

  const toggleMultiCheck = useCallback((sessionId: string, checked: boolean) => {
    setMultiCheckedIds((current) => {
      const next = new Set(current);
      if (checked) next.add(sessionId);
      else next.delete(sessionId);
      return next;
    });
  }, []);

  const startMulti = useCallback(async () => {
    const rows = multiSessionRows.filter((r) => r.checked && r.filePath);
    if (!rows.length) return;
    const unconnected = rows.filter((r) => !r.connected);
    let connFailures: { sessionId: string; serverId: string; serverName: string; failMsg: string }[] = [];
    if (unconnected.length) {
      setMultiConnectingIds(new Set(unconnected.map((r) => r.sessionId)));
      setActionStatus(`正在连接：${unconnected.map((r) => r.serverName).join("、")}…`);
      const attempts = await Promise.all(unconnected.map(async (row) => {
        try {
          const payload = await apiTestConnection(row.serverId, "/");
          return { row, ok: payload.connected === true, message: payload.message || "" };
        } catch (error) {
          return { row, ok: false, message: error instanceof Error ? error.message : "连接失败" };
        }
      }));
      setMultiConnectingIds(new Set());
      connFailures = attempts
        .filter((a) => !a.ok)
        .map((a) => ({ sessionId: a.row.sessionId, serverId: a.row.serverId, serverName: a.row.serverName, failMsg: `连接失败：${a.message}` }));
    }
    const okRows = rows.filter((r) => !connFailures.some((f) => f.sessionId === r.sessionId));
    const recItems = okRows.map((r) => {
      const session = workspaceSessions.find((s) => s.id === r.sessionId);
      const snapshot = r.sessionId === activeWorkspaceSessionId || !session ? null : readWorkspaceSessionState(session);
      return {
        sessionId: r.sessionId,
        serverId: r.serverId,
        serverName: r.serverName,
        filePath: r.filePath,
        directoryPath: (r.sessionId === activeWorkspaceSessionId ? directoryPath : snapshot?.directoryPath) || "",
      };
    });
    await multiRec.startBatch(recItems, connFailures);
    setMultiShowResult(false);
  }, [multiSessionRows, multiRec, activeWorkspaceSessionId, directoryPath, workspaceSessions, readWorkspaceSessionState, setActionStatus]);

  const startMultiLive = useCallback(() => {
    const items = multiSessionRows
      .filter((r) => r.checked && r.filePath)
      .map((r) => ({ sessionId: r.sessionId, serverId: r.serverId, serverName: r.serverName, filePath: r.filePath }));
    if (!items.length) return;
    setMultiLivePanelOpen(false);
    multiLive.start(items);
    setActionStatus(`多窗格实时：${items.length} 窗格，独立读取、独立滚动（长行自动换行）`);
  }, [multiSessionRows, multiLive, setActionStatus]);

  /* 批量面板 Esc 关闭（录制/实时两面板统一行为）：
     更高层弹窗（预览/各类对话框/检索面板/设置中心）打开时让位，由它们自己处理 Esc。 */
  useEffect(() => {
    if (!multiPanelOpen && !multiLivePanelOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (previewDialog || confirmDialog || renameDialog || moveDialog || batchMoveDialog || mkdirDialog || compressDialog || extractDialog || contextMenu || workspaceTabMenu || blankContextMenu || showViewerDebugPanel || paletteOpen || showConnectionSettings) {
        return;
      }
      if (multiPanelOpen) {
        setMultiPanelOpen(false);
        setMultiShowResult(false);
        return;
      }
      setMultiLivePanelOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [multiPanelOpen, multiLivePanelOpen, previewDialog, confirmDialog, renameDialog, moveDialog, batchMoveDialog, mkdirDialog, compressDialog, extractDialog, contextMenu, workspaceTabMenu, blankContextMenu, showViewerDebugPanel, paletteOpen, showConnectionSettings]);

  const previewMultiTarget = useCallback(async (target: MultiRecordTarget) => {
    const fileName = target.outPath.split("/").pop() || "record.log";
    setPreviewDialog({
      filePath: target.outPath,
      fileName,
      content: "",
      originalContent: "",
      size: target.sizeBytes,
      loading: true,
      readOnly: true,
      previewLabel: `录制预览 · ${target.serverName}`,
      serverId: target.serverId,
    });
    try {
      const payload = await apiPreviewFile(target.serverId, target.outPath);
      setPreviewDialog({
        filePath: payload.filePath,
        fileName,
        content: payload.content,
        originalContent: payload.content,
        size: payload.size,
        readOnly: true,
        previewLabel: `录制预览 · ${target.serverName}`,
        serverId: target.serverId,
      });
    } catch (error) {
      const detail = error instanceof Error ? error.message : "加载失败";
      setPreviewDialog((prev) => prev
        ? { ...prev, loading: false, content: `/* 加载预览失败：${detail} */\n/* 可下载文件查看完整内容 */`, originalContent: "" }
        : null);
    }
  }, []);

  const handleToolbarRecordingToggle = useCallback(() => {
    if (recordingSession) {
      void stopLogRecording();
      return;
    }
    /* 批量录制生命周期全在面板内：按钮只负责打开面板（进行中→运行视图；停止后→本次结果） */
    openMultiPanel();
  }, [recordingSession, stopLogRecording, openMultiPanel]);

  const {
    downloadFile,
    cancelDownload,
    pauseDownload,
    resumeDownload,
    uploadFiles,
    uploadFileList,
    uploadDirectory,
    handleFileDrop,
    confirmUpload,
    cancelUploadConflicts,
    pauseUpload,
    resumeUpload,
    cancelUpload,
  } = useFileTransfer({
    serverId,
    directoryPath,
    isBusy,
    setDownloadProgress: transferStore.setDownloadProgress,
    setUploadProgress: transferStore.setUploadProgress,
    setUploadQueue: transferStore.setUploadQueue,
    setUploadPaused: transferStore.setUploadPaused,
    setUploadConflicts: transferStore.setUploadConflicts,
    /* 当前 serverId 的视图：hook 只是原样返回，真正的数据源是上面的分槽派生值 */
    uploadFileQueue,
    uploadPaused,
    uploadConflicts,
    setActionStatus,
    pushActivity,
    showToast,
    updateToast,
    dismissToast,
    appendTransferHistory,
    browseLogFiles,
    setIsDragOver,
    /* 2026-11-07：不再自动打开传输记录抽屉（用户反馈"侧滑窗口很碍事"，
       对标调研也证实全行业无人自动弹面板）。传输开始后的进度入口 =
       文件工具行的传输活动 chip（常驻可见、点击开抽屉）+ 文件表行内进度。 */
  });

  /* 批量 / 目录下载（2026-11-24）：勾选多项或勾选目录时走这条通道 ——
     递归列树 → 选一次落点 → 逐文件流式落盘。与上面单文件下载各自持有闸门。 */
  const {
    downloadEntries: downloadSelectedEntries,
    cancelBatchDownload,
    batchDownloadPaused,
    pauseBatchDownload,
    resumeBatchDownload,
  } = useBatchDownload({
    serverId,
    setDownloadProgress: transferStore.setDownloadProgress,
    setActionStatus,
    pushActivity,
    showToast,
    appendTransferHistory,
  });

  /* 切回「仍有活动传输」的服务器时静默回刷其目录（2026-12-08）：
     切走期间该服务器上传/下载完成触发的 browseLogFiles 已被 serverId 守卫跳过
     （不写全局 UI，避免污染当前服务器），于是它自己的列表会停在旧数据。这里在
     回到该服务器时补一次静默刷新，让已完成的上传文件出现在列表里。 */
  useEffect(() => {
    if (!serverId) return;
    const upActive = Boolean(transferStore.uploadProgressByServer[serverId]);
    const dnActive = Boolean(transferStore.downloadProgressByServer[serverId]);
    if (!upActive && !dnActive) return;
    const dir = (directoryPath || "").trim();
    if (!dir) return;
    void browseLogFiles(dir, { silent: true, serverId });
    /* 仅按 serverId 变化触发；依赖里放入进度槽会每帧重跑 */
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serverId]);

  /* 传输活动 chip（2026-11-07，对标 Termius tab 角标 / 百度网盘计数徽标）：
     有活动传输才出现，显示各方向任务计数（↑n ↓m），详情（百分比/速度）进
     tooltip；点击打开传输记录抽屉。completed 是完成卡 8s 驻留态不算活动中。
     2026-12-08：按 serverId 分槽后，chip 跨全部服务器汇总活动任务数（多台同时
     上传时都能看到）；detail 仍取当前服务器的百分比，避免多台数字拼一起读不清。
     下载暂停态取当前服务器 downloadProgress.paused（store 派生，ref 不可靠）。 */
  const downloadPaused = Boolean(downloadProgress?.paused);
  const transferChipState = useMemo(() => {
    const uploads = Object.entries(transferStore.uploadProgressByServer);
    const downloads = Object.entries(transferStore.downloadProgressByServer);
    const activeUploads = uploads.filter(([, p]) => p && p.stage !== "completed");
    const activeDownloads = downloads.filter(([, p]) => p && p.percent < 100);
    const upActiveCur = Boolean(uploadProgress && uploadProgress.stage !== "completed");
    const dnActiveCur = Boolean(downloadProgress && downloadProgress.percent < 100);
    if (activeUploads.length === 0 && activeDownloads.length === 0) return null;
    const paused = Boolean(upActiveCur && uploadPaused);
    const dnPaused = Boolean(dnActiveCur && (downloadPaused || batchDownloadPaused));
    const parts: string[] = [];
    if (activeUploads.length > 0) {
      const suffix = activeUploads.length > 1 ? `（${activeUploads.length} 台）` : "";
      const pct = upActiveCur ? `${Math.max(2, uploadProgress!.current)}%` : "…";
      parts.push(`上传 ${pct}${suffix}${paused ? "（已暂停）" : ""}`);
    }
    if (activeDownloads.length > 0) {
      const suffix = activeDownloads.length > 1 ? `（${activeDownloads.length} 台）` : "";
      const pct = dnActiveCur ? `${Math.max(2, downloadProgress!.percent)}%` : "…";
      parts.push(`下载 ${pct}${suffix}${dnPaused ? "（已暂停）" : ""}`);
    }
    return {
      up: activeUploads.length,
      dn: activeDownloads.length,
      paused,
      detail: parts.join(" · "),
    };
  }, [transferStore.uploadProgressByServer, transferStore.downloadProgressByServer, uploadProgress, downloadProgress, uploadPaused, downloadPaused, batchDownloadPaused]);

  const downloadAllMulti = useCallback(async () => {
    const done = multiRec.targets.filter((t) => t.status === "done" && t.outPath);
    for (const target of done) {
      await downloadFile(target.outPath, { serverId: target.serverId });
    }
  }, [multiRec.targets, downloadFile]);

  /* 上传进度小窗桥接（Electron）：主窗口推进度，小窗回控制指令 */
  const { openTransferWindow } = useTransferPip({
    enabled: isElectron,
    uploadProgress,
    uploadFileQueue,
    directoryPath,
    uploadPaused,
    onPause: pauseUpload,
    onResume: resumeUpload,
    onCancel: cancelUpload,
    onStatus: setActionStatus
  });

  /* 终端工具行「上传」：容器选好文件（可多选）后走统一上传通道，目标 = 应用层联动目录
     （不承诺 shell 实时 cwd，见方案 §5 差异取舍） */
  const handleTerminalUploadFiles = useCallback((files: FileList) => {
    if (!serverId) {
      return;
    }
    void uploadFileList(Array.from(files));
  }, [serverId, uploadFileList]);

  const {
    deleteRemoteFile,
    confirmDeleteSelectedFiles,
    toggleFileSelection,
    clearSelectedFiles,
    toggleAllVisibleFiles,
    openRenameDialog,
    renameRemoteFile,
    openMoveDialog,
    openBatchMoveDialog,
    moveRemoteFile,
    moveRemoteEntries,
    extractZipFile,
    mkdirRemoteDir,
    compressRemotePath,
    previewFile,
    previewArchiveEntry,
    saveFileContent,
  } = useFileOperations({
    serverId,
    directoryPath,
    isBusy,
    selectedFileEntries,
    tableEntries,
    selectedFilePaths,
    previewDialog,
    setConfirmDialog,
    setRenameDialog,
    setMoveDialog,
    setBatchMoveDialog,
    setPreviewDialog,
    setSelectedFilePaths,
    setActionStatus,
    pushActivity,
    showToast,
    updateToast,
    withBusy,
    browseLogFiles,
  });

  const openFileBrowserEntry = (entry: LogFileEntry) => {
    if (entry.kind === "directory") {
      void browseDirectoryWithNav(entry.path);
      return;
    }
    if (isSpecialPreviewFile(entry.name || entry.path)) {
      void previewFile(entry);
      return;
    }
    void openEntry(entry);
  };

  async function goToTypedPath(value: string): Promise<string | null> {
    if (!serverId) return "请先选择服务器。";
    if (!value.trim()) return "请输入目录或文件路径。";
    const typed = resolveTypedPath(value, directoryPath || "/");
    const tryOpenDirectory = async () => {
      for (const path of typedPathCandidates(value, directoryPath || "/")) {
        try {
          if (await browseDirectoryWithNav(path, { silent: true })) return true;
        } catch { /* 继续尝试容错后的路径 */ }
      }
      return false;
    };
    try {
      const target = await findTypedPath(value, directoryPath || "/", fetchDirectoryListing);
      if (!target) {
        // 目标目录可进入、但父目录未授权列举或条目是符号链接时，直接尝试目录读取。
        return await tryOpenDirectory() ? null : `找不到路径：${typed}。请检查名称或读取权限后重试。`;
      }
      if (target.entry?.kind === "file") {
        const parent = splitPathTarget(target.path).parent;
        const opened = await browseDirectoryWithNav(parent);
        return opened ? null : `无法进入文件所在目录：${parent}。请检查读取权限和连接。`;
      }
      const opened = await browseDirectoryWithNav(target.path);
      return opened ? null : `无法进入目录：${target.path}。请检查读取权限和连接。`;
    } catch (error) {
      if (await tryOpenDirectory()) return null;
      const detail = error instanceof Error ? error.message : "未知错误";
      return `无法前往 ${typed}：${detail}。请检查路径、权限和连接。`;
    }
  }

  /* 批量条提示 ③：拖拽移动 —— 文件行拖到目录树节点上完成移动。
     moveRemoteEntries 只用 path/name（rename API），从路径重建 entry 即可；
     防呆：目标目录是自身或其子目录时跳过（否则服务端报嵌套错误）。 */
  const handleTreeDropMove = useCallback((paths: string[], targetDir: string) => {
    if (!serverId || !paths.length) return;
    const normalizedTarget = targetDir.replace(/\/+$/, "") || "/";
    /* 防呆修正（2026-09-30 用户实测：logs/0 下的文件拖到 logs 树节点无效果）：
       只拦「目标在被拖项内部」（targetDir === path 或在其下）——
       仅当被拖项是目录时才可能发生递归；文件从子目录向上级目录移动是合法场景，
       旧过滤器用 path.startsWith(targetDir) 把向上移动全部误拦且静默无提示。 */
    const movable = paths
      .filter((path) => normalizedTarget !== path && !normalizedTarget.startsWith(`${path}/`))
      .map((path) => ({ path, name: path.split("/").filter(Boolean).pop() || path, kind: "file" as const }));
    if (!movable.length) {
      setActionStatus("目标位置无效：不能把目录移入它自己或它的子目录。");
      return;
    }
    void moveRemoteEntries(movable, normalizedTarget);
  }, [serverId, moveRemoteEntries, setActionStatus]);

  /* 空白处右键菜单（用户反馈 2026-09-30）：文件列表/目录树空白右键弹出目录级操作
     （返回上级/刷新/新建目录/上传），行内右键已在行上 stopPropagation 不受影响 */
  const openBlankContextMenu = useCallback((event: ReactMouseEvent<HTMLElement>) => {
    event.preventDefault();
    event.stopPropagation();
    /* 不做估算式预夹紧（原 window.innerWidth-210 / innerHeight-260 是硬编码猜测）：
       菜单真实高度由 ContextMenuShell 量测后再翻转/收敛，贴底右键不再越界。 */
    setBlankContextMenu({ x: event.clientX, y: event.clientY });
  }, []);

  useEffect(() => {
    if (!blankContextMenu) return;
    const handlePointerDown = (event: PointerEvent) => {
      const menuElement = blankContextMenuRef.current;
      if (!menuElement) return;
      const target = event.target;
      if (target instanceof Node && menuElement.contains(target)) return;
      setBlankContextMenu(null);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setBlankContextMenu(null);
    };
    window.addEventListener("pointerdown", handlePointerDown, true);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("pointerdown", handlePointerDown, true);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [blankContextMenu]);

  /* 最近访问目录下拉：点击外部 / Esc 关闭（用户反馈 2026-09-30：打开后无法关闭） */
  useEffect(() => {
    if (!showPathHistory) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest(".path-history-dropdown")) return;
      setShowPathHistory(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setShowPathHistory(false);
    };
    window.addEventListener("pointerdown", handlePointerDown, true);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("pointerdown", handlePointerDown, true);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [showPathHistory]);

  /* 批量条提示 ①：Esc 清空 —— 有勾选时按 Esc 清空选择。
     文本输入控件内让位（正在输入）；checkbox 聚焦（刚点完勾选）时先还焦点再清空，
     否则用户得先点一下空白处 Esc 才生效；对话框、浮层打开时让位。 */
  useEffect(() => {
    if (!selectedFilePaths.length) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      const target = event.target as HTMLElement | null;
      if (target) {
        const isTextEntry =
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable ||
          (target.tagName === "INPUT" &&
            (target as HTMLInputElement).type !== "checkbox" &&
            (target as HTMLInputElement).type !== "radio");
        if (isTextEntry) return;
        if (target.tagName === "INPUT") target.blur();
      }
      if (confirmDialog || renameDialog || moveDialog || batchMoveDialog || mkdirDialog || previewDialog || contextMenu || workspaceTabMenu || blankContextMenu || showViewerDebugPanel || paletteOpen || showConnectionSettings) {
        return;
      }
      clearSelectedFiles();
      setActionStatus("已清空文件选择。");
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedFilePaths.length, clearSelectedFiles, confirmDialog, renameDialog, moveDialog, batchMoveDialog, mkdirDialog, previewDialog, contextMenu, workspaceTabMenu, blankContextMenu, showViewerDebugPanel, paletteOpen, showConnectionSettings, setActionStatus]);

  const appShellClassName = `app-shell${uiTheme === "modern" ? " theme-modern" : ""} ui-density-${uiDensity} ui-theme-${resolvedTheme.id} ui-bg-${uiBackground}${uiBackground !== "solid" ? " ui-bg-fancy" : ""} ui-motion-${motionMode}${dynamicBackground && motionMode !== "reduced" ? " ui-dynamic-background" : ""}${uiEmptyStage === "aurora" ? " ui-empty-stage-aurora" : ""}${uiEmptyStage === "paper" ? " ui-empty-stage-paper" : ""}${isElectron ? " electron-immersive" : ""}${isElectron && isMacOS ? " electron-macos-immersive" : ""}${hasWinControls ? " has-win-controls" : ""}${hasWinControls && windowMaximized ? " win-maximized" : ""}`;

  /* 终端配色（独立槽位）：背景与 ITheme 都来自所选方案。
     follow = 「跟随主题」卡：底色/文字取主题 shell，ANSI 用默认控制台色。
     定义位置必须早于 appShellStyle —— 后者要把配色注入 --terminal-background。 */
  const terminalSchemeFollow = uiTerminalScheme === "follow";
  const terminalScheme = TERMINAL_SCHEMES.find((s) => s.id === uiTerminalScheme) ?? TERMINAL_SCHEMES[0];

  /* 终端底色单一来源（2026-10-21）：CSS 层（--terminal-background）与 xterm 实例
     （terminalBackgroundColor prop）必须取同一个值，否则外壳与画布撞色。
     follow 时取 resolvedTheme.v.shell，换主题即变；否则取配色方案自带背景。 */
  const terminalBackgroundColor = terminalSchemeFollow
    ? resolvedTheme.v.shell
    : terminalScheme.theme.background;

  /* 背景纹理已退役（2026-11-12）：--terminal-texture-* 变量不再注入，
     CSS 消费方的 var(--terminal-texture-image, none) 回退值为 none，行为不变。 */

  /* 背景图（2026-10-27）：氛围光效背景层。 */
  const terminalBackdropImage = useMemo(
    () => buildBackdropBackground(terminalBackdrop, terminalBackdropIntensity),
    [terminalBackdrop, terminalBackdropIntensity]
  );

  /* 「跟随主题」卡的预览色（2026-10-24）：主题 shell 底/ink 文字 + 控制台方案 ANSI，
     与 buildTerminalTheme 的 follow 语义一致。传给设置中心的配色网格与实时预览。 */
  const terminalFollowPreview = useMemo(() => {
    const consoleScheme = TERMINAL_SCHEMES.find((s) => s.id === "console") ?? TERMINAL_SCHEMES[0];
    return {
      background: resolvedTheme.v.shell,
      foreground: resolvedTheme.v.shellInk,
      cursor: resolvedTheme.v.shellInk,
      green: consoleScheme.theme.green,
      red: consoleScheme.theme.red,
      yellow: consoleScheme.theme.yellow,
      cyan: consoleScheme.theme.cyan,
      brightBlack: consoleScheme.theme.brightBlack,
    };
  }, [resolvedTheme]);

  const appShellStyle = {
    /* 界面字号梯度：uiFontSize 驱动全套 --fs-* token（设置中心可调） */
    ...uiFontSizeVars(uiFontSize),
    "--log-font-size": `${logFontSize}px`,
    "--terminal-font-size": `${terminalFontSize}px`,
    "--app-font-family": fontFamilyValue(uiFontFamily),
    /* S14：日志 / 终端字体族独立（原型：字体三处独立，日志字体族是原缺失能力） */
    "--log-font-family": monoFontFamilyValue(logFontFamily),
    "--terminal-font-family": monoFontFamilyValue(terminalFontFamily),
    /* 终端背景（2026-10-24 随配色重构更新）：
       - uiTerminalScheme="follow"（默认）→ 取当前 UI 主题的 --shell，
         换主题时终端底色一起变。
       - 其余方案 → 取方案自带背景（Tokyo Night / Dracula 等原色）。
       CSS 层与 xterm 实例必须取同一个值，否则外壳与画布撞色。 */
    "--terminal-background": terminalBackgroundColor,
    "--terminal-background-soft": terminalBackgroundColor,
    /* 日志级别语义色（2026-10-27）：从同一套主题取，
       保证终端与日志预览「同一个 ERROR 是同一个色相」。
       follow 时不注入 → CSS 回退到全局 --red/--amber，保持原观感。 */
    /* 取当前主题自带的日志语义色（logSurface）。
       之前误用全局 SEMANTIC_COLORS，导致 6 套主题的 ERROR 色完全相同、
       换主题日志纹丝不动（实测踩到）。现在每套主题自带一套浅底适配色，
       回退顺序：主题 logSurface → 全局 SEMANTIC_COLORS。 */
    ...(terminalSchemeFollow
      ? {}
      : {
          "--log-error": terminalScheme.logSurface?.error ?? SEMANTIC_COLORS.error.log,
          "--log-warning": terminalScheme.logSurface?.warning ?? SEMANTIC_COLORS.warning.log,
          "--log-exception": terminalScheme.logSurface?.exception ?? SEMANTIC_COLORS.exception.log,
          "--log-fatal": terminalScheme.logSurface?.fatal ?? SEMANTIC_COLORS.fatal.log,
        }),
    /* 2026-10-29 终端容器底色：**永远是主题深色**，不做条件分支。
       走过的弯路记一下，避免再改错：
       ① 先设成 transparent 想「让背景图透出」→ 没背景图时透出浅色页面底，终端变白；
       ② 改成「有背景图才 transparent」→ 但碳纤维/极光这类是**半透明 CSS 条纹**，
          不是不透明图片，透明容器照样透出浅色页面底 → 还是白底 + 稀疏灰线。
       正确模型：深色底是**基底**，背景图永远叠加在它之上（background-image 在上层）。
       所以这里只给深色，不判断有没有背景图。 */
    "--terminal-surface": terminalBackgroundColor,
    /* 背景纹理已退役（2026-11-12）：只注入背景图层。
       2026-10-28 修复「选了背景图终端没变化」的历史经验仍然有效：
       图片/CSS 光效用 cover 铺满，避免 1600×900 图按原始尺寸平铺只露左上角。 */
    "--terminal-texture-image": terminalBackdropImage,
    "--terminal-texture-size": terminalBackdropImage !== "none" ? "cover" : "auto",
    "--custom-background-image": toCssImageUrl(customBackgroundImage),
    /* 背景层图片模式：遮罩亮度 / 模糊由设置滑杆驱动（原型 T1）。
       只注入 -alpha（0..1，供 CSS calc 使用）与 blur；旧的百分比版
       --custom-image-overlay 已无任何消费方，删除以免留下假配置。 */
    "--custom-image-overlay-alpha": String(Math.max(0, Math.min(0.9, uiImgOverlay / 100))),
    "--custom-image-blur": `${uiImgBlur}px`,
    /* 强调色覆盖（高级节；null = 跟随主题）：contrast() 比较法派生 on-accent */
    ...(uiAccentOverride
      ? {
          "--accent": uiAccentOverride,
          "--accent-strong": accentHoverColor(uiAccentOverride, resolvedTheme.tone === "dark"),
          "--accent-soft": accentSoftColor(uiAccentOverride),
          "--on-accent": onAccentColor(uiAccentOverride),
        }
      : {}),
  } as CSSProperties;

  /* html 底色跟随主题：index.html 防闪烁脚本写入的是内联 style（优先级最高），
     切主题时不会自动更新，这里同步，避免深色主题下窗口边缘露出浅色底。
     独立终端窗例外（2026-10-19）：其底色应跟随「终端配色方案」而非 UI 主题 ——
     否则选浅色方案（日光 #fbfbfa）时，html/body 仍是 UI 底色，窗口边缘露一圈异色。 */
  useEffect(() => {
    document.documentElement.style.background = isStandaloneTerminalWindow
      ? terminalScheme.theme.background
      : resolvedTheme.v.bg;
    document.documentElement.dataset.skTheme = resolvedTheme.id;
  }, [resolvedTheme, terminalScheme]);

  if (isStandaloneTerminalWindow) {
    return (
      <main className={`${appShellClassName} pip-standalone pip-terminal-standalone`} style={appShellStyle}>
        <section className="main-panel-terminal-standalone">
          {/* T7 独立终端窗：由 URL 的 terminalSessionId 构造单标签；分屏/弹出按钮在 standalone 隐藏。
              本窗口里终端就是全部内容，但仍走 lazy —— 静态 import 会把 @xterm 重新绑回入口
              chunk，主窗口首屏跟着变重。此处用 Suspense 包住，chunk 到位前显示加载占位。 */}
          <Suspense fallback={<LazyFallback label="正在加载终端" />}>
          <LazyTerminalPanel
            popupMode="standalone"
            server={selectedServer}
            serverId={serverId}
            preferredBastionId={preferredBastionId}
            isBusy={isBusy}
            cwd={terminalWorkingDirectory}
            tabs={terminalTabs}
            activeTabId={activeTerminalTabId}
            legacySessionId={terminalSessionId}
            onChangeTabs={(next) => {
              setTerminalTabs(next.terminalTabs);
              setActiveTerminalTabId(next.activeTerminalTabId);
            }}
            onStatus={setActionStatus}
            onActivity={pushActivity}
            terminalFontSize={terminalFontSize}
            terminalFontFamily={monoFontFamilyValue(terminalFontFamily)}
            terminalBackgroundColor={terminalBackgroundColor}
            terminalScheme={uiTerminalScheme}
            terminalLineHeight={terminalLineHeight}
            terminalCursorStyle={terminalCursorStyle}
            terminalCursorBlink={terminalCursorBlink}
            terminalThemeKey={resolvedTheme.id}
            aiSpriteStyle={aiSpriteStyle}
            aiSpriteTone={resolvedTheme.tone}
            aiSpriteMotion={motionMode}
            aiSpriteAccent={uiAccentOverride ?? resolvedTheme.v.accent}
            terminalOverlay={terminalOverlay}
            onToggleTerminalOverlay={toggleTerminalOverlay}
            onTogglePopup={() => undefined}
            detached={false}
            onSessionState={handleTerminalPaneSessionState}
          />
          </Suspense>
        </section>
        {/* Windows 自绘窗口控制：必须排在所有 drag 元素之后，与主窗口同理。 */}
        {hasWinControls ? <WindowControls /> : null}
      </main>
    );
  }

  // 工具抽屉：四个面板常挂载、以 visible 切换显示，保持各自内部状态与监控采样缓冲
  const toolDrawerNode = showUtilityWorkspace && canShowEmbeddedUtilityWorkspace ? (
    <ToolDrawer
      open
      activePanel={activeUtilityPanel}
      panels={availableUtilityPanels}
      onSelectPanel={setActiveUtilityPanel}
      onClose={() => setShowUtilityWorkspace(false)}
    >
      {serverId ? (
        <SshTunnelPanel
          visible={activeUtilityPanel === "tunnels"}
          serverId={serverId}
          onClose={() => setShowUtilityWorkspace(false)}
          onStatus={(msg) => setActionStatus(msg)}
        />
      ) : null}
      {servers.length > 0 ? (
        <BatchCommandPanel
          visible={activeUtilityPanel === "batch"}
          servers={servers}
          onClose={() => setShowUtilityWorkspace(false)}
          onStatus={(msg) => setActionStatus(msg)}
        />
      ) : null}
      {serverId ? (
        <ServerStatusPanel
          visible={activeUtilityPanel === "status"}
          server={selectedServer}
          profile={serverSystemProfile}
          loading={serverSystemProfileLoading}
          error={serverSystemProfileError}
          autoRefresh={serverSystemProfileAutoRefresh}
          refreshIntervalMs={SERVER_STATUS_REFRESH_INTERVAL_MS}
          contextLabel={serverStatusContextLabel}
          onToggleAutoRefresh={() => setServerSystemProfileAutoRefresh((current) => !current)}
          onRefresh={() => { void refreshServerSystemProfile(); }}
          onClose={() => setShowUtilityWorkspace(false)}
        />
      ) : null}
      {/* 对比面板原为常挂载、靠 visible 控制显隐（保留本地文件选择与 diff 状态）。
          现在 lazy 之后改成「首次打开才挂载，之后保持挂载」：既不在启动时拉 monaco，
          也不改变用户再次打开时状态丢失的体验。 */}
      {compareEverOpened ? (
        <Suspense fallback={<LazyFallback label="正在加载对比工具" />}>
          <LazyDiffComparePanel
            visible={activeUtilityPanel === "compare"}
            remoteContent={currentLogContent}
            remoteLabel={activeCompareLabel}
            onClose={() => setShowUtilityWorkspace(false)}
          />
        </Suspense>
      ) : null}
    </ToolDrawer>
  ) : null;

  /* 侧栏移动档（SidepanelMobile）：视图高亮判定与桌面 toolbar-view-switch 的 is-active 同源（无宽度分支）。
     选服层已移除（2026-11-09），原共享空态一并删除。 */
  const sidepanelMobileActiveView: "log" | "files" | "term" =
    showingLogPreview && !terminalAsWorkspaceView
      ? "log"
      : showingFileDirectory && !terminalAsWorkspaceView
        ? "files"
        : terminalPanelOpen || terminalDetached
          ? "term"
          : isFileMode ? "files" : "log";

  /* 上传进度小窗：完全独立的精简界面，不进主布局 */
  if (isStandaloneTransferWindow) {
    return <TransferPipWindow />;
  }

  return (
    <main className={`${appShellClassName}${isStandalonePipWindow ? " pip-standalone" : ""}${showTransferHistory || showQueryAdvanced || (showUtilityWorkspace && canShowEmbeddedUtilityWorkspace) ? " v2-drawer-push" : ""}`} style={appShellStyle}>
      <section className="shell-layout">
        <SidebarPanel
          uiTheme={uiTheme}
          isElectron={isElectron}
          showConnectionSettings={showConnectionSettings}
          actionStatus={actionStatus}
          serverFilter={serverFilter}
          onServerFilterChange={setServerFilter}
          servers={servers}
          serverId={serverId}
          selectServerById={selectServerById}
          connectionTestStatus={connectionTestStatus}
          showServiceOfflineState={showServiceOfflineState}
          filteredGroupedServers={filteredGroupedServers}
          localServiceStatusText={localServiceStatusText}
          connectionStateText={connectionStateText}
          selectedServer={selectedServer}
          directoryPath={directoryPath}
          onDeleteServer={requestDeleteServer}
          onOpenSettingsWorkspace={openSettingsWorkspace}
          onOpenPalette={() => setPaletteOpen(true)}
          onCloseSettingsWorkspace={closeSettingsWorkspace}
          hasPendingUpdate={desktopUpdate.updateAvailable}
          isBusy={isBusy}
          onRetryConnect={() => { void testServerConnection(selectedServer?.basePath?.trim() || "/"); }}
          onCheckService={() => { void checkLocalServiceHealth(); }}
          monitor={{
            entries: serverMonitor.entries,
            retry: serverMonitor.retry,
            openDetail: openMonitorDetail
          }}
          getContextPath={(sid) => {
            if (sid === serverId) return effectiveServerStatusContext.path || undefined;
            const session = workspaceSessions.find((s) => s.serverId === sid);
            const state = session ? workspaceSessionStatesRef.current[session.id] : undefined;
            return state?.statusContextPath || undefined;
          }}
        />

      <section className={`main-panel ${isFileMode ? "main-panel-files" : ""} sp-view-${sidepanelMobileActiveView}`}>
          {!isStandalonePipWindow && workspaceSessions.length > 0 ? (
            <WorkspaceSessionTabs
              workspaceSessions={workspaceSessions}
              activeWorkspaceSessionId={activeWorkspaceSessionId}
              isWorkspaceSwitchLocked={isWorkspaceSwitchLocked}
              isSessionCloseLocked={isSessionCloseLocked}
              workspaceTabDragState={workspaceTabDragState}
              workspaceTabDragJustMovedRef={workspaceTabDragJustMovedRef}
              onActivateSession={activateWorkspaceSession}
              onCloseSession={closeWorkspaceSession}
              onOpenPalette={() => setPaletteOpen(true)}
              onContextMenu={setWorkspaceTabMenu}
              dragAPI={{
                handleWorkspaceTabDragStart,
                handleWorkspaceTabDragOver,
                handleWorkspaceTabDrop,
                handleWorkspaceTabDragEnd,
              }}
            />
          ) : (
            /* 2026-10-21：无会话时保留一条同高的「空拖拽条」。
               用户反馈「服务器 tab 所在区域不连接服务器无法拖动，只有打开服务器后
               才可以拖动」—— 根因是此前该条件直接返回 null，整条 DOM 不存在，
               而窗口拖拽区正是由 .workspace-session-strip 承担
               （styles-sidebar-toolbar.css 的 -webkit-app-region: drag）。
               补一条空条后，未连接状态下顶部同样是可拖拽区，且高度/背景与有
               tab 时一致，不产生布局跳动。
               2026-10-24：独立小窗（日志/终端/工具）不渲染 —— 小窗有自己的
               头部拖拽区（viewer-floating-header / terminal-panel-bar），
               再叠一条空条会把头部顶下去、上方多出一段空白
               （用户反馈「这是什么玩意」）。 */
            !isStandalonePipWindow ? (
              <div className="workspace-session-strip workspace-session-strip-empty" aria-hidden="true" />
            ) : null
          )}
          <section className="toolbar-panel">
            {/* 侧栏移动档顶栏（sp-appbar + 服务器 chip）：宽档由 CSS display:none 隐藏，DOM 常驻 */}
            <SidepanelMobileTop
              onOpenPalette={() => setPaletteOpen(true)}
              onOpenSettings={() => {
                if (showConnectionSettings) {
                  closeSettingsWorkspace();
                  return;
                }
                openSettingsWorkspace();
              }}
              showSettingsActive={showConnectionSettings}
              selectedServer={selectedServer}
              connectionTestStatus={connectionTestStatus}
              uiTheme={uiTheme}
            />
            <div className="toolbar-commandbar">
              <div className="toolbar-view-switch" aria-label="内容视图切换">
                <button
                  type="button"
                  className={showingLogPreview && !terminalAsWorkspaceView ? "toolbar-view-switch-btn is-active" : "toolbar-view-switch-btn"}
                  aria-pressed={showingLogPreview && !terminalAsWorkspaceView}
                  onClick={switchToLogPreviewView}
                  disabled={!serverId}
                  title={filePath.trim() ? "查看日志预览" : (hasSearchResults ? "查看日志结果" : "暂无日志结果")}
                >
                  日志预览
                </button>
                <button
                  type="button"
                  className={showingFileDirectory && !terminalAsWorkspaceView ? "toolbar-view-switch-btn is-active" : "toolbar-view-switch-btn"}
                  aria-pressed={showingFileDirectory && !terminalAsWorkspaceView}
                  onClick={switchToFileDirectoryView}
                  disabled={!canSwitchToDocumentContent}
                  title={canSwitchToDocumentContent ? "查看文件目录" : "先选择服务器"}
                >
                  文件目录
                </button>
                {/* 2026-10-29：终端入口**常显**（原来 SSH 不通时整颗按钮消失，
                    用户会以为功能被删了）。改为置灰 + 说明原因，语义更清楚。 */}
                <button
                  type="button"
                  className={`toolbar-view-switch-btn${terminalPanelOpen || terminalDetached ? " is-active" : ""}`}
                  aria-pressed={terminalPanelOpen || terminalDetached}
                  onClick={toggleTerminalPanelToolbar}
                  disabled={!canOpenTerminal}
                  title={
                    !serverId
                      ? "先选择服务器"
                      : terminalConnectionBlocked
                        ? "SSH 连接失败，请先在设置中修正凭证后重试"
                        : terminalPanelOpen || terminalDetached
                          ? "收起终端"
                          : "查看终端"
                  }
                >
                  终端
                </button>
              </div>
              {isFileMode && !terminalAsWorkspaceView && !!serverId ? (
                /* 文件模式：原型 tbar 一行式 —— seg 之后紧跟目录层级（面包屑），
                   过滤框 + 图标组靠右；检索/LIVE 等日志工具不显示（用户反馈 2026-09-30）。
                   容器复用 .file-browser-workbench 作用域以继承面包屑紧凑等既有规则。
                   终端视图不渲染（一套策略：终端有自己的动作栏/会话条，
                   视图切换 seg 保留在命令栏——所有宿主/档位都有路可回，2026-10-04）。
                   2026-11-12 Boss：未选服务器时整组隐藏 —— 面包屑会只剩一个「/」、
                   「过滤当前目录」输入框也没有可过滤的对象，显示出来点不动很怪。 */
                <div className={`file-tools-inline file-browser-workbench${isConnectingWorkspace ? " is-idle" : ""}`}>
                  <FileBrowserPathbar
                    mode={pathbarMode}
                    directoryInput={directoryInput}
                    currentDirectory={currentDirectoryForPathbar}
                    breadcrumbItems={directoryBreadcrumbItems}
                    inputRef={directoryInputRef}
                    hasServer={!!serverId}
                    onSetDirectoryInput={setDirectoryInput}
                    onEnterEditMode={enterPathbarEditMode}
                    onExitEditMode={exitPathbarEditMode}
                    onOpenFromInput={goToTypedPath}
                    onListSuggestions={fetchDirectoryListing}
                    onCommitDirectoryPath={(path) => { void browseDirectoryWithNav(path); }}
                  />
                  <div className="workspace-actions">
                    <FileBrowserActions
                      uiTheme={uiTheme}
                      hasServer={!!serverId}
                      isBusy={isBusy}
                      filterValue={fileFilter}
                      showPathHistory={showPathHistory}
                      showTransferHistory={showTransferHistory}
                      onFilterChange={setFileFilter}
                      onBrowseParent={() => { void browseDirectoryWithNav(getParentDirectoryPath(directoryPath || directoryInput || "/")); }}
                      onTogglePathHistory={() => {
                        setShowTransferHistory(false);
                        setShowPathHistory((c) => !c);
                      }}
                      onToggleTransferHistory={() => {
                        setShowPathHistory(false);
                        setShowTransferHistory((c) => !c);
                      }}
                      onMkdir={() => setMkdirDialog({ parentDir: directoryPath || "/", dirName: "" })}
                      onUploadFiles={() => { void uploadFiles(); }}
                      onUploadDirectory={() => { void uploadDirectory(); }}
                      onRefresh={() => browseLogFiles(directoryPath || "/")}
                      transferChip={transferChipState}
                      onOpenTransferDrawer={() => {
                        setShowPathHistory(false);
                        setShowTransferHistory(true);
                      }}
                    />
                    {/* 侧栏移动档：目录树收进底部 sheet，此处仅是打开入口（宽档 CSS 隐藏） */}
                    <button
                      type="button"
                      className="ghost-button sp-dir-trigger"
                      onClick={() => setDirSheetOpen(true)}
                      disabled={!serverId}
                      title="打开目录树"
                    >
                      目录
                    </button>
                  </div>
                  {showPathHistory ? (
                    <FileBrowserHistoryDropdown
                      historyPaths={serverId ? readDirectoryHistory(serverId).filter((p) => p !== directoryPath) : []}
                      onBrowsePath={(path: string) => { setShowPathHistory(false); void browseDirectoryWithNav(path); }}
                    />
                  ) : null}
                </div>
              ) : !terminalAsWorkspaceView ? (
              <>
              {/* chrome v1 定稿（2026-11-02）：检索组上移进命令栏单行 —— 行序 =
                  视图切换 → 检索组 → 动作组；检索钮删除（回车检索），summary 行并入
                  viewer-actions-strip（由 viewer-strip 唯一承载）。 */}
              {/* 未选服务器时整组检索 UI 隐藏（2026-11-12 Boss：不能点还显示很怪异）
                   —— 原先只是 disabled，输入框 / LIVE / 高级筛选仍占位。
                   选择服务器后自动出现，与上方视图切换按钮的 disabled 语义一致。 */}
              {serverId ? (
              <SearchQueryPanel
                showKeywordBar={showKeywordBar}
                showQueryAdvanced={showQueryAdvanced}
                onToggleQueryAdvanced={() => {
                  setShowQueryAdvanced((current) => !current);
                }}
                hasServer={!!serverId}
                keywordInputRef={keywordInputRef}
                onKeywordInputChange={setKeywordInput}
                onRunSearch={() => { void runSearch(); }}
                onStopSearch={stopSearch}
                settings={{
                  keywordInput,
                  keywordMode,
                  excludeInput,
                  contextLines,
                  useRegex,
                  selectedPreset,
                  startDate,
                  endDate,
                  startTime,
                  endTime,
                }}
                onKeywordModeChange={setKeywordMode}
                onExcludeInputChange={setExcludeInput}
                onContextLinesChange={setContextLines}
                onToggleRegex={() => {
                  setUseRegex(!useRegex);
                  setSelectedPreset(!useRegex ? "正则" : "自定义");
                }}
                onStartDateChange={setStartDate}
                onEndDateChange={setEndDate}
                onStartTimeChange={setStartTime}
                onEndTimeChange={setEndTime}
                searchPresets={searchPresets}
                onResetAdvanced={() => {
                  setKeywordInput("");
                  setStartDate("");
                  setEndDate("");
                  setStartTime("");
                  setEndTime("");
                  setSelectedPreset("自定义");
                }}
                multiFileMode={multiFileMode}
                onToggleMultiFileMode={() => setMultiFileMode(!multiFileMode)}
                filePattern={filePattern}
                onFilePatternChange={setFilePattern}
                searching={Boolean(searchStartedAt)}
                /* 原型 S13：检索进度内联在输入组右端（如 340MB/1.2GB），不锁界面 */
                searchProgressLabel={searchProgressText}
              />
              ) : null}
              {serverId ? (
              <SearchToolbarActions
                uiTheme={uiTheme}
                isElectron={isElectron}
                liveFollowEnabled={liveFollowEnabled}
                canToggleLive={canToolbarLive}
                onToggleLive={toggleToolbarLive}
                isPinned={isPinned}
                onTogglePin={async () => {
                  const p = await (window as any).electronAPI.togglePin();
                  setIsPinned(p);
                }}
                canOpenTerminal={canOpenTerminal}
                terminalDetached={terminalDetached}
                terminalPanelOpen={terminalPanelOpen}
                onToggleTerminal={toggleTerminalPanel}
                hasServer={!!serverId}
                isRecording={isRecordingCombined}
                recordingCount={multiRecordingCount}
                canToggleRecording={canToggleRecording}
                onToggleRecording={handleToolbarRecordingToggle}
                multiLiveCount={multiLive.panes.length}
                canOpenMultiLive={workspaceSessions.length > 0}
                onOpenMultiLive={openMultiLivePanel}
                showQueryAdvanced={showQueryAdvanced}
                onToggleQueryAdvanced={() => {
                  setShowQueryAdvanced((current) => !current);
                }}
              />
              ) : null}
              </>
              ) : null}
            </div>

            {/* connection info in sidebar */}

            {/* 批量面板：绝对定位于工具栏正下方（锚定 .toolbar-panel，已在 styles-multi-node.css 置 relative）。
                四相一体：选择 → 录制中/结果 → 实时状态，全部在面板内完成；关闭面板任务后台继续。 */}
            <MultiNodePanel
              open={multiPanelOpen}
              onClose={() => {
                setMultiPanelOpen(false);
                setMultiShowResult(false);
              }}
              rows={multiSessionRows}
              targets={multiRec.targets}
              resultView={multiShowResult}
              onExitResult={() => setMultiShowResult(false)}
              onToggleCheck={toggleMultiCheck}
              onStart={() => void startMulti()}
              onStopAll={() => void multiRec.stopAll()}
              onPreview={(target) => void previewMultiTarget(target)}
              onDownload={(target) => void downloadFile(target.outPath, { serverId: target.serverId })}
              onRetryTarget={(id) => void multiRec.retry(id)}
              onDownloadAll={() => void downloadAllMulti()}
            />
            <MultiLivePanel
              open={multiLivePanelOpen}
              onClose={() => setMultiLivePanelOpen(false)}
              rows={multiSessionRows}
              panes={multiLive.panes}
              onToggleCheck={toggleMultiCheck}
              onStart={startMultiLive}
              onLiveStop={() => {
                multiLive.stopAll();
                setActionStatus("已停止多窗格实时");
                pushActivity("已停止多窗格实时");
              }}
              onLiveRemove={(id) => multiLive.remove(id)}
              onLiveRetry={(id) => multiLive.retry(id)}
            />
          </section>

          <section className={`workspace-panel ${isFileMode ? "workspace-panel-files" : ""}${terminalAsWorkspaceView ? " workspace-panel-terminal" : ""}`}>
            <WorkspaceStartupCards
              showServiceCheckingState={showServiceCheckingState}
              showServiceOfflineState={showServiceOfflineState}
              showNoServerState={showNoServerState}
              isElectron={isElectron}
              onCheckService={checkLocalServiceHealth}
              onOpenSettings={openSettingsWorkspace}
              /* 与设置中心一致：先预览变更再落库，不走旧的全量覆盖 */
              onImportFinalShell={() => {
                setImportPreviewTool("finalshell");
                void previewImport("finalshell");
              }}
              onRefreshServers={fetchServers}
            />
            {/* 终端已弹出独立小窗：内容区整体让位给「收回」占位卡（2026-10-21 修复）。
                此前该占位卡渲染在 </section> 之外，成了 .main-panel 的多余子项 ——
                既不替换内容、也不参与 grid 行模板，导致「小窗模式下日志预览仍然显示」
                （用户反馈）。现作为内容区的首个分支，与终端视图 / 日志视图互斥。 */}
            {terminalDetached ? (
              <div className="viewer-pip-placeholder">
                <PipExpandIcon size={24} strokeWidth={1.5} />
                <strong>终端已弹出到独立小窗</strong>
                <button className="ghost-button" type="button" onClick={() => void restoreEmbeddedTerminalWindow()}>收回</button>
              </div>
            ) : !showServiceOfflineState && !showNoServerState && terminalPanelOpen ? (
              /* 终端工作台（五段式容器）：标签组 / 分屏 / 查找 / 菜单 / 状态栏均在容器内；
                 分屏双轨（terminal-workarea-split 顶条 + TerminalSplitView 直挂）已拆除 */
              <>
              <Suspense fallback={<LazyFallback label="正在加载终端" />}>
              <LazyTerminalPanel
                popupMode="embedded"
                server={selectedServer}
                serverId={serverId}
                preferredBastionId={preferredBastionId}
                isBusy={isBusy}
                cwd={terminalWorkingDirectory}
                tabs={terminalTabs}
                activeTabId={activeTerminalTabId}
                legacySessionId={terminalSessionId}
                onChangeTabs={(next) => {
                  setTerminalTabs(next.terminalTabs);
                  setActiveTerminalTabId(next.activeTerminalTabId);
                  /* 关闭最后一个标签 = 关闭终端视图，回到内容区（日志预览/文件目录）。
                     否则标签清空后只剩空态工作台停留在终端视图里，用户点「终端」按钮
                     才切回内容视图，表现为「点了却打开日志预览」的错乱。 */
                  if (next.terminalTabs.length === 0) {
                    setTerminalPanelOpen(false);
                    setActiveTerminalTabId("");
                  }
                }}
                onStatus={setActionStatus}
                onActivity={pushActivity}
                terminalFontSize={terminalFontSize}
                terminalFontFamily={monoFontFamilyValue(terminalFontFamily)}
                terminalBackgroundColor={terminalBackgroundColor}
                terminalScheme={uiTerminalScheme}
                terminalLineHeight={terminalLineHeight}
                terminalCursorStyle={terminalCursorStyle}
                terminalCursorBlink={terminalCursorBlink}
                terminalThemeKey={resolvedTheme.id}
                aiSpriteStyle={aiSpriteStyle}
                aiSpriteTone={resolvedTheme.tone}
                aiSpriteMotion={motionMode}
                aiSpriteAccent={uiAccentOverride ?? resolvedTheme.v.accent}
                aiSpriteHidden={showConnectionSettings}
                terminalOverlay={terminalOverlay}
                onToggleTerminalOverlay={toggleTerminalOverlay}
                onTogglePopup={toggleTerminalPopup}
                detached={terminalDetached}
                onSessionState={handleTerminalPaneSessionState}
                        onRevealInFiles={revealTerminalCwdInFiles}
                onOpenSettings={() => openSettingsWorkspace("preferences")}
                onUploadFiles={handleTerminalUploadFiles}
              />
              </Suspense>
              {/* 终端区水印（2026-10-21 补齐）：此前 WatermarkOverlay 只挂在日志内容区
                  与全局层，终端视图内完全没有水印 —— 用户反馈「水印有效吗」。
                  作用范围=日志/预览区时同样覆盖终端，与日志区行为一致。
                  终端外框为 .workspace-panel（position: relative），水印 absolute 可正确定位。 */}
              <WatermarkOverlay
                enabled={watermarkEnabled && watermarkScope === "content"}
                template={watermarkTemplate}
                opacity={watermarkOpacity}
                scope="content"
                user={credentialUsername || selectedServer?.username || "用户"}
                host={selectedServer?.name || selectedServer?.host || "主机"}
                time={watermarkTimeLabel}
              />
              </>
            ) : !showServiceOfflineState && !showNoServerState && !showServiceCheckingState && !terminalDetached && (
              <>
                {multiLive.active ? (
                  /* 多窗格实时视墙：每会话一条 /ws/live，覆盖日志/文件视图（终端分支在其之前不受影响） */
                  <MultiNodeLiveWall
                    panes={multiLive.panes}
                    onRemove={(id) => multiLive.remove(id)}
                    onRetry={(id) => multiLive.retry(id)}
                    onStopAll={() => {
                      multiLive.stopAll();
                      setActionStatus("已停止多窗格实时");
                      pushActivity("已停止多窗格实时");
                    }}
                  />
                ) : (!isFileMode || pip.isPip) ? (
                <>
                <div
                  className="viewer-workbench"
                  style={isFileMode ? { display: "none" } : undefined}
                >
                <div style={isFileMode ? { display: "none" } : { display: "contents" }}>
                {pip.isPip && !isFileMode && (
                  <div className="viewer-pip-placeholder">
                    <PipExpandIcon size={24} strokeWidth={1.5} />
                    <strong>日志查看器已弹出到独立小窗</strong>
                    <button className="ghost-button" onClick={() => void pip.togglePip()}>收回</button>
                  </div>
                )}
                {((node: ReactNode) => pip.isPip && pip.pipWindow ? createPortal(<div className={appShellClassName} style={{ ...appShellStyle, display: "contents" }}>{node}</div>, pip.pipWindow.document.body) : pip.isPip && !pip.pipWindow ? null : node)(
                <div className={showCompactViewerChrome ? "pip-viewer-root" : "pip-viewer-wrap"}>
                {showCompactViewerChrome ? (
                  <>
                  {pip.isPip ? (
                  /* 原型 S11 .pip .ph：live 图标 + 文件名 + LIVE 徽标 + 回主窗 + 关闭，1:1 */
                  <div className="viewer-floating-header viewer-pip-header">
                    <svg className="pip-header-live-icon" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <circle cx="12" cy="12" r="2" />
                      <path d="M4.9 19.1C1 15.2 1 8.8 4.9 4.9" />
                      <path d="M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5" />
                      <circle cx="12" cy="12" r="10" />
                      <path d="M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5" />
                      <path d="M19.1 4.9C23 8.8 23 15.2 19.1 19.1" />
                    </svg>
                    <strong className="pip-header-name">{compactViewerTitle}</strong>
                    {/* 实时开关：可点击，状态跟随（浏览器 Document PiP 与主窗共享同一 React 状态；
                        Electron 独立窗口经快照/URL 参数恢复状态）。 */}
                    <button
                      type="button"
                      className={`liveb${liveFollowEnabled ? (liveFollowConnected ? "" : " retry") : " idle"}`}
                      onClick={toggleToolbarLive}
                      disabled={!canToolbarLive}
                      title={liveFollowEnabled ? "断开实时追踪" : "开启实时追踪 (tail -F)"}
                      aria-label={liveFollowEnabled ? (liveFollowConnected ? "实时追踪已连接，点击断开" : "实时追踪重连中") : "实时追踪未开启，点击开启"}
                    >
                      <i aria-hidden="true" />
                      {liveFollowEnabled ? (liveFollowConnected ? "LIVE" : "重连中 ⟳") : "未开启"}
                    </button>
                    {/* 有右侧按钮时用占位把按钮推到右端；文件名+状态徽标留在左侧成组（原 flex:1 把状态顶到最右，中间空一大段） */}
                    {!isBrowserDocumentPip ? <span className="pip-header-spacer" /> : null}
                    {/* 浏览器 Document PiP 由 Chrome 提供窗口框（自带关闭/返回），
                        自带按钮会重复 → 隐藏；Electron 独立窗口无原生控件，保留。 */}
                    {!isBrowserDocumentPip ? (
                      <>
                        <button
                          type="button"
                          className="ghost-button icon-button"
                          onClick={() => void pip.togglePip()}
                          title="回到主窗口"
                          aria-label="回到主窗口"
                        >
                          <PipExpandIcon size={13} />
                        </button>
                        <button
                          type="button"
                          className="ghost-button icon-button"
                          onClick={() => void pip.togglePip()}
                          title="关闭小窗"
                          aria-label="关闭小窗"
                        >
                          <X size={13} strokeWidth={1.8} />
                        </button>
                      </>
                    ) : null}
                  </div>
                  ) : (
                  <div className={`viewer-floating-header${isStandaloneViewerWindow ? " viewer-floating-header-standalone" : ""}`}>
                    {/* 顺序对齐终端小窗（2026-10-24 用户反馈「日志小窗的名称和快捷键
                        跟顶部 header 分开了，照终端小窗的结构改」）：
                        标题在前 → 占位弹性撑开 → 动作靠右。
                        原先 spacer 在标题之前、基础规则又是三列 grid（72px 1fr auto），
                        标题被挤进中间的弹性列并居中，视觉上与左缘脱开。 */}
                    <div className="viewer-floating-header-title">
                      <strong>{compactViewerTitle}</strong>
                    </div>
                    <div className="viewer-floating-header-spacer" />
                    <div className="viewer-floating-header-actions">
                      <div className="viewer-debug-anchor" ref={viewerDebugRef}>
                        <button
                          className={showViewerDebugPanel ? "ghost-button icon-button icon-toggle-active" : "ghost-button icon-button"}
                          onClick={() => setShowViewerDebugPanel((current) => !current)}
                          title={showViewerDebugPanel ? "隐藏调试内容" : "显示调试内容"}
                        >
                          <Bug size={14} strokeWidth={1.8} />
                        </button>
                        {showViewerDebugPanel ? (
                          <div className="viewer-floating-status">
                            <div className="viewer-floating-status-head">
                              <strong>调试内容</strong>
                              <span>{recentActivityLines.length} 条</span>
                            </div>
                            <div className="viewer-floating-status-row">
                              <span className={`viewer-floating-status-chip${liveFollowEnabled ? " viewer-floating-status-chip-live" : ""}`}>
                                {compactReaderHint}
                              </span>
                              <span className="viewer-floating-status-text">
                                {localServiceState === "online" ? actionStatus : localServiceStatusText}
                              </span>
                            </div>
                            <div className="viewer-floating-activity-list">
                              {recentActivityLines.slice(-3).map((line, index) => {
                                const match = line.match(/^(\[[\d:]+\])\s(.+)$/);
                                return (
                                  <div key={`${index}-${line}`} className="viewer-floating-activity-line">
                                    <span>{match ? match[1] : ""}</span>
                                    <strong>{match ? match[2] : line}</strong>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        ) : null}
                      </div>
                      <button
                        className={errorHighlightEnabled ? "ghost-button icon-button btn-highlight-active" : "ghost-button icon-button"}
                        onClick={toggleErrorHighlight}
                        disabled={!canToggleErrorHighlight}
                        title={errorHighlightEnabled ? "关闭异常/告警高亮" : "开启异常/告警高亮"}
                      >
                        <AlertTriangle size={14} strokeWidth={1.8} />
                      </button>
                      {canToggleResultContext ? (
                        <button
                          className={resultContextMode ? "ghost-button icon-button icon-toggle-active" : "ghost-button icon-button"}
                          onClick={toggleResultContext}
                          title={resultContextMode ? "切换到仅命中" : "切换到含上下文"}
                        >
                          <ToolIcon theme={uiTheme} kind="context" />
                        </button>
                      ) : null}
                      {activeLogView === "search" ? (
                        <button className="ghost-button icon-button" onClick={exportCurrentResults} disabled={!activeResultTab && !results} title="下载结果">
                          <Download size={14} strokeWidth={1.8} />
                        </button>
                      ) : null}
                      {activeLogView === "search" && activeResultTab ? (
                        <button
                          className={showBookmarkPanel ? "ghost-button icon-button icon-toggle-active" : "ghost-button icon-button"}
                          onClick={() => setShowBookmarkPanel((current) => !current)}
                          title={showBookmarkPanel ? "隐藏书签" : "显示书签"}
                        >
                          <Bookmark size={14} strokeWidth={1.8} />
                        </button>
                      ) : null}
                      {!isStandaloneViewerWindow ? (
                        <button
                          className={pip.isPip ? "ghost-button icon-button tab-active" : "ghost-button icon-button"}
                          onClick={() => void pip.togglePip()}
                          title={pip.isPip ? "收回小窗" : "弹出独立小窗"}
                        >
                          <PipExpandIcon size={14} />
                        </button>
                      ) : null}
                      {/* 注意：Windows 自绘窗口控制**不在这里渲染**（2026-10-25）。
                          这里在 .viewer-floating-header 内部，而该头部是
                          -webkit-app-region: drag 的拖拽区。Windows 无边框窗口下
                          拖拽区会被系统当作标题栏（HTCAPTION）接管，子元素即使标
                          no-drag 也未必能从父级拖拽区里挖出来 —— 实测表现就是
                          三枚按钮「看得见、点不动」。现统一挂到 <main> 直属层级
                          （见下方 hasWinControls 渲染处），与主窗口结构一致。 */}
                    </div>
                  </div>
                  )}
                  </>
                ) : null}

                <div className="viewer-shell">
                {/* 融合工具行：结果页签 + 标识 + 统计 + 命中导航 + 动作组
                    （原「标题行 / 结果页签行 / 动作行」三行各自占一行、均大片留白且文件名重复，此处合为一行；
                     切片条 / LIVE 若存在则落到下一行，故整体 1~2 行） */}
                {!showCompactViewerChrome ? (
                  <div className="viewer-toolbar-row viewer-actions-strip">
                    {viewerTabs.length > 1 ? (
                      <div className="result-tab-strip">
                        {viewerTabs.map((tab) => (
                          <div key={tab.id} className={`result-tab-chip ${tab.id === activeViewerTabId ? "result-tab-chip-active" : ""}`}>
                            <button className="result-tab-main" type="button" aria-pressed={tab.id === activeViewerTabId} onClick={() => selectViewerTab(tab)}>
                              {tab.label}
                            </button>
                            {tab.kind === "result" ? (
                              <button className="result-tab-close" type="button" aria-label={`关闭${tab.label}`} onClick={() => closeResultTab(tab.id)}>
                                ×
                              </button>
                            ) : null}
                          </div>
                        ))}
                      </div>
                    ) : null}
                    <span className="viewer-strip-label">{viewerStripLabel}</span>
                    {showSearchSummary && toolbarMetaLabel ? (
                      <span className="viewer-strip-summary">{toolbarMetaLabel}</span>
                    ) : null}
                    <span className="viewer-strip-spacer" />
                    {activeHighlightSummary ? (
                      <span className="summary-nav">
                        <button type="button" className="ghost-button icon-button" title="上一处命中" aria-label="上一处命中" onClick={() => focusHighlight("prev")}>
                          <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m12 19-7-7 7-7" /><path d="M19 12H5" /></svg>
                        </button>
                        <span className="mono summary-nav-count">{activeHighlightSummary}</span>
                        <button type="button" className="ghost-button icon-button" title="下一处命中" aria-label="下一处命中" onClick={() => focusHighlight("next")}>
                          <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg>
                        </button>
                      </span>
                    ) : null}
                    {/* 高频动作组：警告高亮 / 命中上下文 / 下载 / 书签 / 小窗 / 更多工具 */}
                    {activeLogView === "search" ? (
                      <div className="toolbar-inline viewer-action-group" aria-label="视图动作">
                        <button
                          className={errorHighlightEnabled ? "ghost-button icon-button btn-highlight-active" : "ghost-button icon-button"}
                          onClick={toggleErrorHighlight}
                          disabled={!canToggleErrorHighlight}
                          title={errorHighlightEnabled ? "关闭异常/告警高亮" : "开启异常/告警高亮"}
                        >
                          <AlertTriangle size={14} strokeWidth={1.8} />
                        </button>
                        {canToggleResultContext ? (
                          <button
                            className={resultContextMode ? "ghost-button icon-button icon-toggle-active" : "ghost-button icon-button"}
                            onClick={toggleResultContext}
                            title={resultContextMode ? "切换到仅命中" : "切换到含上下文"}
                          >
                            <ToolIcon theme={uiTheme} kind="context" />
                          </button>
                        ) : null}
                        <button className="ghost-button icon-button" onClick={exportCurrentResults} disabled={!activeResultTab && !results} title="下载结果">
                          <Download size={14} strokeWidth={1.8} />
                        </button>
                        {activeResultTab ? (
                          <button
                            className={showBookmarkPanel ? "ghost-button icon-button icon-toggle-active" : "ghost-button icon-button"}
                            onClick={() => setShowBookmarkPanel((current) => !current)}
                            title={showBookmarkPanel ? "隐藏书签" : "显示书签"}
                          >
                            <Bookmark size={14} strokeWidth={1.8} />
                          </button>
                        ) : null}
                        {activeViewerCommandPreview ? (
                          <button
                            className="ghost-button icon-button"
                            onClick={() => {
                              void copyText(activeViewerCommandPreview).then(() => setActionStatus("搜索命令已复制到剪贴板。"));
                            }}
                            title="复制命令"
                          >
                            <Copy size={14} strokeWidth={1.8} />
                          </button>
                        ) : null}
                        {!isStandaloneViewerWindow ? (
                          <button
                            className={pip.isPip ? "ghost-button icon-button tab-active" : "ghost-button icon-button"}
                            onClick={() => void pip.togglePip()}
                            title={pip.isPip ? "收回小窗" : "弹出独立小窗"}
                          >
                            <PipExpandIcon size={14} />
                          </button>
                        ) : null}
                        {filePath && activeViewerTabId === "file" ? (
                          <button className={showFileTools ? "ghost-button icon-button icon-toggle-active" : "ghost-button icon-button"} onClick={() => setShowFileTools((current) => !current)} title="更多工具">
                            <Settings size={14} strokeWidth={1.8} />
                          </button>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {/* 3+4 合并：切片条与实时状态带并成一行（原型此二处本就相邻） */}
                {!showCompactViewerChrome && (showReaderRail || (activeLogView === "search" && Boolean(filePath || liveFollowEnabled))) ? (
                  <div className="log-view-bar" aria-label="日志视图状态">
                  {showReaderRail && !isEmptyFile ? (
                  <div className="slicebar" aria-label="大文件切片定位">
                    <button
                      type="button"
                      className="ghost-button icon-button slicebar-nav"
                      onClick={() => void navigateSlice("prev")}
                      disabled={sliceOffset === 0 || sliceData?.isStart || isBusy}
                      title="上一页"
                      aria-label="上一页"
                    >
                      <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg>
                    </button>
                    <span className="slicebar-range">
                      <b>{formatBytes(activeSliceData?.actualOffset)}</b> / {formatBytes(activeFileMeta?.size)}
                    </span>
                    <div
                      ref={sliceTrackRef}
                      className={`slicebar-strack${canDragReaderPosition ? "" : " slicebar-strack-disabled"}`}
                      onPointerDown={startSlicebarDrag}
                      title="拖拽跳转到指定位置"
                    >
                      <span className="slicebar-fill" style={{ width: `${readerRailIndicatorTop}%` }} />
                      <span
                        className={`slicebar-thumb${readerPositionDragging ? " slicebar-thumb-dragging" : ""}`}
                        style={{ left: `${readerRailIndicatorTop}%` }}
                      />
                    </div>
                    <span className="slicebar-percent">{formatPercent(readerPositionDragging ? readerPositionDraft : viewerPositionPercent)}</span>
                    <button
                      type="button"
                      className="ghost-button icon-button slicebar-nav"
                      onClick={() => void navigateSlice("next")}
                      disabled={sliceData?.isEnd || isBusy}
                      title="下一页"
                      aria-label="下一页"
                    >
                      <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg>
                    </button>
                    <button
                      type="button"
                      className="ghost-button slim-button slicebar-tail"
                      onClick={() => { if (atFileTail) void loadHeadSlice(); else void loadTailSlice(); }}
                      disabled={isBusy || !filePath.trim()}
                      title={atFileTail ? "回到文件开头" : "跳到文件末尾"}
                      aria-label={atFileTail ? "回到文件开头" : "跳到文件末尾"}
                    >
                      {/* 窄档只留图标（theme-modern-v2.css §36 收编节 按 viewer 容器宽度隐藏文字）：
                          文字版在中等宽度下会把整条 log-view-bar 撑溢出。 */}
                      {atFileTail
                        ? <ArrowUpToLine size={13} strokeWidth={1.8} aria-hidden="true" />
                        : <ArrowDownToLine size={13} strokeWidth={1.8} aria-hidden="true" />}
                      <span className="slicebar-tail-label">{atFileTail ? "回到头部" : "跳到尾部"}</span>
                    </button>
                  </div>
                  ) : null}
                  {/* S4 实时状态带（原型 536-546）：脉冲徽标 + 文件说明 + 过滤框 + 暂停/断开
                      仅在已打开具体日志文件（可 tail -F）时出现，避免空态下误导 */}
                  {activeLogView === "search" && Boolean(filePath || liveFollowEnabled) ? (
                  <div className="rtools" aria-label="实时状态">
                    {/* LIVE 徽标已移除：与顶部工具栏的 LIVE 按钮重复（用户反馈）。
                        实时状态由顶部 LIVE 按钮承载，此处只保留文件说明 + 过滤 + 暂停。 */}
                    {/* 文件名不再重复展示：上方「文件预览 · 文件名」标题行已有；
                        长文件名会把整行撑溢出，「回到头部」按钮会叠到文字上（用户反馈 2026-10-30） */}
                    <span className="rt-note">tail -F · 自动重连</span>
                    <span className="rt-spacer" />
                    <span className="rt-filter">
                      <ToolIcon theme={uiTheme} kind="filter" />
                      <input
                        className="rt-filter-input"
                        value={liveFilterInput}
                        onChange={(event) => applyLiveFilter(event.target.value)}
                        placeholder="ERROR"
                        disabled={!canToolbarLive}
                        aria-label="实时过滤关键字"
                      />
                    </span>
                    <button
                      type="button"
                      className={liveFollowPaused ? "pill on" : "pill"}
                      onClick={toggleLivePause}
                      disabled={!liveFollowEnabled}
                      title={liveFollowPaused ? "恢复自动滚动" : "暂停自动滚动"}
                    >
                      <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                        <rect x="14" y="4" width="4" height="16" rx="1" />
                        <rect x="6" y="4" width="4" height="16" rx="1" />
                      </svg>
                      {liveFollowPaused ? "继续" : "暂停"}
                    </button>
                  </div>
                  ) : null}
                  </div>
                ) : null}

                {!showCompactViewerChrome && showFileTools && filePath && activeLogView === "search" && activeViewerTabId === "file" ? (
                  <div className="meta-list file-tools-panel">
                    <label>
                      切片大小
                      <ThemedSelect
                        value={sliceLengthMode === "auto" ? "auto" : String(sliceLength)}
                        onChange={(value) => {
                          if (value === "auto") {
                            setSliceLengthMode("auto");
                            if (activeFileMeta) {
                              setSliceLength(computeAutoSliceLength(activeFileMeta.size));
                            }
                          } else {
                            const next = Number(value);
                            if (next > 0) {
                              setSliceLengthMode("manual");
                              setSliceLength(next);
                            }
                          }
                        }}
                        ariaLabel="切片大小"
                        options={[
                          { value: "auto", label: `自动${activeFileMeta ? ` (${formatBytes(computeAutoSliceLength(activeFileMeta.size))})` : ""}` },
                          { value: "32768", label: "32 KB" },
                          { value: "65536", label: "64 KB" },
                          { value: "131072", label: "128 KB" },
                          { value: "262144", label: "256 KB" }
                        ]}
                      />
                    </label>
                    <span>文件大小：{formatBytes(activeFileMeta?.size)}</span>
                    <span>偏移：{activeSliceData ? `${formatNumber(activeSliceData.actualOffset)} → ${formatNumber(activeSliceData.nextOffset)}` : "--"}</span>
                    <span>边界状态：{activeSliceData ? `${activeSliceData.isStart ? "文件头" : "中段"} / ${activeSliceData.isEnd ? "文件尾" : "可下翻"}` : "--"}</span>
                    <div className="inline-actions file-tools-actions">
                      <div className="file-tools-strip">
                        {readerJumpPresets.map((preset) => (
                          <button key={preset.label} className="ghost-button" onClick={preset.action} disabled={isBusy || !filePath.trim()}>
                            {preset.label}
                          </button>
                        ))}
                      </div>
                      <div className="file-tools-strip">
                        <button className="ghost-button" onClick={() => void navigateSlice("prev")} disabled={sliceOffset === 0 || sliceData?.isStart || isBusy}>
                          上一页
                        </button>
                        <button className="ghost-button" onClick={() => loadSlice()} disabled={isBusy}>
                          当前页
                        </button>
                        <button className="ghost-button" onClick={() => void navigateSlice("next")} disabled={activeSliceData?.isEnd || isBusy}>
                          下一页
                        </button>
                      </div>
                      <button className="ghost-button" onClick={() => loadFileMeta()} disabled={isBusy}>
                        文件信息
                      </button>
                    </div>
                  </div>
                ) : null}

                {!selectedServer ? (
                  /* 顶部服务器 tab 全部关闭后：路由到「先选一台服务器」门面，
                     不再错误落到「暂无日志内容」教学位（2026-11-12 Boss） */
                  noServerEmptyState
                ) : activeResultZeroHit ? (
                  /* ⑥ 结果页签 0 命中（v4.1 定稿）：chip 只显示「命中 0 · 范围」（F2，
                     扫描量/耗时不随页签存，不展示）；单按钮「重新检索」（F3 已裁决删除
                     「清除时间限定」）。回车检索聚焦 = handleViewerEmptyPrimary 现有行为。 */
                  <LogEmptyState
                    icon={<Search />}
                    align="ed"
                    watermark={<SlcWatermark />}
                    title="没有匹配的日志"
                    sub={`「${keywordInput.trim() || activeResultTab?.label || "关键字"}」在 ${activeResultTab?.sourceLabel ?? "当前范围"} 中 0 命中。试试更短的关键字，或缩小检索范围。`}
                    acts={[{ label: "重新检索", kind: "pri", onClick: () => { void runSearch(); } }]}
                    chip={<>命中 0<span className="lp3-sep">·</span>{activeResultTab?.sourceLabel ?? "当前范围"}</>}
                  />
                ) : !showViewerEmptyState ? (
                  <>
                    {lineContextState?.jumpSource && activeLogView === "search" && activeViewerTabId === "file" && !showCompactViewerChrome ? (
                      <div className="viewer-jump-context-bar">
                        <div className="viewer-jump-context-main">
                          <span className="viewer-jump-context-kicker">搜索定位</span>
                          <strong>{lineContextState.jumpSource.tabLabel}</strong>
                          <span>{lineContextState.jumpSource.sourceLabel}</span>
                          <span>第 {formatNumber(lineContextState.jumpSource.lineNumber)} 行</span>
                        </div>
                        <button type="button" className="ghost-button slim-button viewer-jump-context-back" onClick={returnToJumpSource}>
                          <ArrowLeft size={13} strokeWidth={1.8} />
                          返回结果
                        </button>
                      </div>
                    ) : null}
                    {viewerLineCopyRange && activeLogView === "search" && activeViewerTabId === "file" && !showCompactViewerChrome ? (
                      <div className="viewer-line-copy-bar">
                        <div className="viewer-line-copy-main">
                          <span className="viewer-line-copy-kicker">按行复制</span>
                          <strong>
                            第 {formatNumber(viewerLineCopyRange.start + 1)} - {formatNumber(viewerLineCopyRange.end + 1)} 行
                            {" · "}
                            {formatNumber(Math.abs(viewerLineCopyRange.end - viewerLineCopyRange.start) + 1)} 行
                          </strong>
                          {viewerLineSelectionStale ? (
                            /* 内容已翻页 / 实时追加后快照对不上：高亮已隐藏，但复制仍取当初选中的原文 */
                            <span>内容已变化，复制仍是所选原文</span>
                          ) : (
                            <span>Shift 点击另一行可调整范围</span>
                          )}
                        </div>
                        <div className="viewer-line-copy-actions">
                          <button type="button" className="ghost-button slim-button" onClick={() => setViewerLineCopyRange(null)}>取消</button>
                          <button type="button" className="ghost-button slim-button viewer-line-copy-primary" onClick={() => void handleCopyViewerLineRange()}>
                            <Copy size={13} strokeWidth={1.8} />
                            复制范围
                          </button>
                        </div>
                      </div>
                    ) : null}
                    {fileLoadingName && !currentLogContent ? (
                      /* L3.0 打开文件加载（v4.1）：无卡浮层 —— logo 徽标波纹 + 文件行 +
                         log-bar 进度（幽灵行同形，不定态扫动）+ 状态行；
                         loading 与空占位互斥：本分支仅在内容为空的加载期渲染。 */
                      <div className="file-loading-overlay lpload" role="status">
                        <div className="lg-unit">
                          <LogoLoader small />
                          <div className="lg-file"><b>{fileLoadingName}</b><span>{selectedServer?.name || selectedServer?.host || "当前连接"}</span></div>
                          <div className="lg-progress"><i /></div>
                          <div className="lg-note"><b>{actionStatus || "正在读取"}</b><span>{activeViewerTabId === "file" ? formatSliceProgressLabel(sliceProgress) : compactReaderHint}</span></div>
                        </div>
                      </div>
                    ) : null}
                    <div
                      ref={viewerContentShellRef}
                      className={`viewer-content-shell ${showViewerRail ? "viewer-content-shell-with-rail" : ""}${fileLoadingName && !currentLogContent ? " viewer-content-loading" : ""}`}
                      onMouseDown={handleViewerSelectionMouseDown}
                      onMouseUp={handleViewerSelectionMouseUp}
                    >
                      <VirtualLogViewer
                        ref={virtualViewerRef}
                        /* 结果页签/主结果用行号列布局（结果行无时间戳，不保留时间列留白）；文件预览保留时间戳列 */
                        variant={activeViewerTabId === "file" ? "log" : "results"}
                        content={currentLogContent}
                        keywordTerms={keywordTerms}
                        useRegex={useRegex}
                        activeHighlightIndex={activeHighlightIndex}
                        focusLineIndex={lineContextState && activeViewerTabId === "file" ? lineContextState.lineNumber - lineContextState.startLine : undefined}
                        selectedLineRange={activeViewerTabId === "file" ? viewerLineCopyRange : null}
                        selectedLineText={activeViewerTabId === "file" ? viewerLineCopyRange?.text : undefined}
                        onLineClick={viewerLineClickEnabled ? handleViewerLineClick : (activeViewerTabId === "file" ? handleViewerFileLineClick : undefined)}
                        onSelectedLineRangeChange={activeViewerTabId === "file" ? handleViewerLineRangeChange : undefined}
                        onCopyLineRange={activeViewerTabId === "file" ? handleCopyViewerLineRange : undefined}
                        bookmarks={activeResultTab ? (activeResultTab.bookmarks || {}) : undefined}
                        onBookmarkToggle={activeResultTab ? handleBookmarkToggle : undefined}
                        onHighlightCountChange={setHighlightCount}
                        onFocusLineHighlightIndex={setActiveHighlightIndex}
                        onMatchLineIndicesChange={setViewerMatchLineIndices}
                        onWheel={handleViewerWheelWithSelectionMenu}
                        onNearBottomChange={handleViewerNearBottomChangeStable}
                        onScrollStateChange={showSearchResultsOverviewRail || viewerOverviewDragging ? setViewerScrollState : undefined}
                        errorHighlightEnabled={errorHighlightEnabled}
                        followOutput={liveFollowEnabled && !liveFollowPaused}
                        className="console-block viewer-console viewer-console-markup"
                      />
                      {/* S14-4：水印覆盖层（默认关闭）。作用范围=日志/预览区时挂在内容区之上，
                          斜向平铺低透明度文字，pointer-events:none 不挡交互。 */}
                      <WatermarkOverlay
                        enabled={watermarkEnabled && watermarkScope === "content"}
                        template={watermarkTemplate}
                        opacity={watermarkOpacity}
                        scope="content"
                        user={credentialUsername || selectedServer?.username || "用户"}
                        host={selectedServer?.name || selectedServer?.host || "主机"}
                        time={watermarkTimeLabel}
                      />
                      {viewerSelMenu ? (
                        <div
                          className="selection-copy-menu viewer-selection-menu"
                          style={{ left: viewerSelMenu.x, top: viewerSelMenu.y }}
                          onMouseDown={(event) => {
                            event.preventDefault();
                            event.stopPropagation();
                          }}
                          onMouseUp={(event) => event.stopPropagation()}
                        >
                          <button
                            type="button"
                            title="复制选中文本"
                            onMouseDown={(event) => {
                              event.preventDefault();
                              event.stopPropagation();
                            }}
                            onClick={() => void handleCopyViewerSelection()}
                          >
                            <Copy size={12} />
                            <span>复制</span>
                          </button>
                        </div>
                      ) : null}
                      {showBookmarkPanel ? (
                        <div className="bookmark-panel">
                          <div className="bookmark-panel-header">
                            <span>书签{activeResultTab?.bookmarks && Object.keys(activeResultTab.bookmarks).length > 0 ? ` (${Object.keys(activeResultTab.bookmarks).length})` : ""}</span>
                            <button className="ghost-button slim-button" onClick={() => setShowBookmarkPanel(false)}>关闭</button>
                          </div>
                          {activeResultTab?.bookmarks && Object.keys(activeResultTab.bookmarks).length > 0 ? (
                            <div className="bookmark-panel-list">
                              {Object.entries(activeResultTab.bookmarks).sort(([a], [b]) => Number(a) - Number(b)).map(([lineIdx, note]) => (
                                <div key={lineIdx} className="bookmark-entry" onClick={() => virtualViewerRef.current?.scrollToLine(Number(lineIdx))}>
                                  <span className="bookmark-line-no">行 {Number(lineIdx) + 1}</span>
                                  <span className="bookmark-note">{note || currentLogContent.split("\n")[Number(lineIdx)]?.slice(0, 60) || ""}</span>
                                  <button className="ghost-button slim-button" onClick={(e) => { e.stopPropagation(); handleBookmarkToggle(Number(lineIdx)); }}>✕</button>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <div className="bookmark-panel-empty">双击日志行可添加书签</div>
                          )}
                        </div>
                      ) : null}
                      {/* 常驻挂载 + is-visible 切换（2026-10-30 用户反馈「按钮有点击抖动」）：
                          原实现用条件渲染，实时追加时 viewerNotAtBottom 每 100ms 就可能翻转，
                          按钮反复卸载/挂载 —— 指针还按在上面时 DOM 被换掉，:active 丢失、
                          transition 重头开始，观感就是抖一下。现在只切类名，视觉靠 opacity 过渡。
                          同时补 :active 的按压反馈与「跳转中」态（spinner + 文案），
                          让点击在 0ms 就有可见响应，而不是等滚动收敛完才动。 */}
                      <button
                        className={`live-back-to-bottom${viewerNotAtBottom && activeViewerTabId === "file" ? " is-visible" : ""}${viewerJumping ? " is-jumping" : ""}`}
                        type="button"
                        aria-label={viewerJumping ? "正在跳转到尾部" : "回到底部"}
                        title={viewerJumping ? "正在跳转到尾部…" : "回到底部"}
                        aria-hidden={!(viewerNotAtBottom && activeViewerTabId === "file")}
                        tabIndex={viewerNotAtBottom && activeViewerTabId === "file" ? 0 : -1}
                        onClick={() => void handleBackToBottom()}
                      >
                        {viewerJumping ? (
                          <>
                            <span className="live-back-to-bottom-spinner" aria-hidden="true" />
                            <span className="live-back-to-bottom-label">跳转中</span>
                          </>
                        ) : (
                          <ArrowDown size={18} strokeWidth={1.9} />
                        )}
                      </button>
                      {showSearchResultsOverviewRail ? (
                        <aside className="reader-rail reader-rail-overview">
                          <div
                            ref={viewerOverviewRailRef}
                            className="reader-rail-track reader-rail-overview-track"
                            onPointerDown={(event) => {
                              event.preventDefault();
                              startViewerOverviewDrag(event.clientY);
                            }}
                            onWheel={(event) => {
                              const scroller = virtualViewerRef.current?.getScrollerElement();
                              if (scroller) {
                                scroller.scrollTop += event.deltaY;
                              }
                            }}
                          >
                            {viewerOverviewMarkers.map((marker, index) => (
                              <span
                                key={`${index}-${marker.top}`}
                                className={`reader-rail-marker${marker.count > 1 ? " reader-rail-marker-cluster" : ""}`}
                                style={{
                                  top: `${marker.top}%`,
                                  /* 命中越密集，刻度越粗，一眼看出聚集区 */
                                  height: marker.count > 3 ? 4 : marker.count > 1 ? 3 : 2,
                                }}
                                title={`点击跳转到第 ${marker.lineIndex + 1} 行（本段共 ${marker.count} 条命中）`}
                                onPointerDown={(event) => {
                                  /* 点击刻度直接跳到命中行，不再按百分比盲跳 */
                                  event.preventDefault();
                                  event.stopPropagation();
                                  virtualViewerRef.current?.scrollToLine(marker.lineIndex, "auto");
                                }}
                              />
                            ))}
                            <span
                              className={`reader-rail-slice reader-rail-overview-viewport${viewerOverviewDragging ? " reader-rail-overview-viewport-dragging" : ""}`}
                              style={{
                                top: `${viewerOverviewViewportTop}%`,
                                height: `${viewerOverviewViewportHeight}%`
                              }}
                            />
                            <span className="reader-rail-badge" style={{ top: `${viewerOverviewBadgeTop}%` }}>
                              {viewerOverviewLabel}
                            </span>
                          </div>
                        </aside>
                      ) : null}
                    </div>
                  </>
                ) : isEmptyFile ? (
                  /* ④ 0 字节文件（v4.1 定稿）：文件确实为空 ≠ 没有检索结果；
                     主行动按实时跟随开关切换，次行动退到文件目录。 */
                  <LogEmptyState
                    icon={<FileText />}
                    align="ed"
                    watermark={<SlcWatermark />}
                    title="文件当前为空"
                    sub={liveFollowEnabled
                      ? "实时跟随已连接，程序写入后会自动显示在这里。"
                      : "0 字节的空文件。开启实时跟随后，程序写入会自动显示在这里。"}
                    acts={[
                      { label: "返回文件目录", onClick: () => setActiveLogView("files") },
                      { label: "开启实时跟随", kind: "pri", onClick: toggleToolbarLive, disabled: !canToolbarLive },
                    ]}
                    chip={<>tail -F {selectedFileName || filePath.trim()}<span className="lp3-sep">·</span>程序启动后才写日志</>}
                  />
                ) : searchStartedAt ? (
                  /* ⑤ 检索进行中（v4.1 拍板 2026-11-02）：loading 语义接管空态画面，
                     与顶部「检索中 · 耗时」同源（searchStartedAt / searchTask）。 */
                  <LogEmptyState
                    icon={<Search />}
                    live
                    align="ed"
                    watermark={<SlcWatermark />}
                    liveBar
                    title="检索中"
                    sub="正在按关键字扫描，完成后自动打开结果页签，期间可继续浏览当前文件。"
                    chip={<>{searchProgressText || "正在扫描"}<span className="lp3-sep">·</span>已用时 {searchElapsedLabel || "0 秒"}<i className="lp3-ellip" aria-hidden="true" /></>}
                  />
                ) : liveFollowEnabled && filePath.trim() ? (
                  /* ③ 实时等待（v4.1）：相位映射真实字段（F7）——已连接 / 连接中 / 重连中 N；
                     无动作按钮：暂停 / 过滤由 rtools 状态带承载（F8），空态不重复。 */
                  <LogEmptyState
                    icon={<Activity />}
                    live
                    align="ed"
                    watermark={<SlcWatermark />}
                    liveBar
                    title="等待新日志写入"
                    sub="实时跟随已开启，程序写入后会自动滚动到这里，无需手动刷新。"
                    chip={<><span className="lp3-dot" aria-hidden="true" />tail -F {selectedFileName || filePath.trim()}<span className="lp3-sep">·</span>{liveFollowConnected ? "已连接 · 自动重连" : liveFollowRetryCount > 0 ? `重连中 ${liveFollowRetryCount}` : "连接中"}<i className="lp3-ellip" aria-hidden="true" /></>}
                  />
                ) : filePath.trim() ? (
                  /* ② 已选文件 · 内容空兜底（v4.1 新增）：读取失败 / HMR 残留 / live ws 断开残留；
                     不教「输入关键字」，给重新加载 + 退路。 */
                  <LogEmptyState
                    icon={<FileText />}
                    align="ed"
                    watermark={<SlcWatermark />}
                    title="文件内容暂未加载"
                    sub={`${selectedFileName || "文件"} 实际大小 ${activeFileMeta?.filePath === filePath ? formatBytes(activeFileMeta.size) : "--"}，但当前没有读到内容，多为读取失败或上次会话残留。重新加载即可恢复。`}
                    acts={[
                      { label: "打开文件目录", onClick: () => setActiveLogView("files") },
                      { label: "重新加载", kind: "pri", onClick: () => { void loadTailSlice({ forceRefresh: true }); } },
                    ]}
                    chip={<>{selectedFileName || filePath.trim()}<span className="lp3-sep">·</span>{activeFileMeta?.filePath === filePath ? formatBytes(activeFileMeta.size) : "--"}<span className="lp3-sep">·</span>已读 0 行</>}
                  />
                ) : (
                  /* ① 未选文件 · 未检索（v4.1 定稿主态）：幽灵行是全族唯一装饰位；
                     「聚焦检索框」= handleViewerEmptyPrimary（F5：原「查看示例」名不副实已裁）。
                     2026-11-12 实装 editorial：左对齐 + 极光舞台 + 日志窗水印。 */
                  <LogEmptyState
                    icon={<Search />}
                    align="ed"
                    watermark={<SlcWatermark />}
                    title="暂无日志内容"
                    sub="输入关键字回车开始检索，或打开文件目录选择一份日志文件。"
                    acts={[
                      { label: "打开文件目录", onClick: () => setActiveLogView("files") },
                      { label: "聚焦检索框", kind: "pri", onClick: () => { handleViewerEmptyPrimary(); } },
                    ]}
                    chip={<>/ERROR 精确匹配<span className="lp3-sep">·</span>/time 10:00 限定时间段</>}
                    bars
                  />
                )}
                </div>
                </div>
                )}
                </div>
                </div>
                </>
                ) : null}
                {isFileMode ? (
              <div className="viewer-workbench file-browser-workbench">
                <div className="file-browser-workbench-main">
                {/* 工具行已并入顶部命令行（.file-tools-inline，见 toolbar-commandbar），
                    此处不再渲染独立 FileBrowserStrip（原型 = tbar 一行式） */}

                {isConnectingWorkspace ? (
                  selectedServer ? (
                    /* L2.1b 连接中（v4.1 06 页）：live 徽章 = 唯一 loading（步骤① spinner 退役）；
                       actionStatus 实时并入 chip 打点。2026-11-12 实装 editorial + livebar。 */
                    <LogEmptyState
                      icon={<Folder />}
                      live
                      align="ed"
                      watermark={<SlcWatermark />}
                      liveBar
                      title={`正在连接 ${selectedServer.name}`}
                      sub="通常 2 秒内完成，连上后自动打开目录。"
                      chip={<>{connectingStatusText}<i className="lp3-ellip" aria-hidden="true" /></>}
                    />
                  ) : (
                    /* L2.1a 未选服务器：与日志预览共用 noServerEmptyState（2026-11-12 抽取） */
                    noServerEmptyState
                  )
                ) : hasDirectoryConnectionError ? (
                  /* 连接失败 = 空占位（用户 2026-11-02：关掉弹窗后应见失败态，而非「目录为空」）。
                     常驻横幅已删（与弹窗重复）；此处 halo 承载失败态，动作 = 重连 / 连接设置。 */
                  <LogEmptyState
                    icon={<ServerOff />}
                    align="ed"
                    watermark={<SlcWatermark />}
                    title="连接失败"
                    sub={connectionTestStatus?.message || "无法连接到服务器，请检查网络、凭证或服务器状态。"}
                    acts={[
                      { label: "重连", kind: "pri", onClick: () => { void testServerConnection(selectedServer?.basePath?.trim() || "/"); }, disabled: isBusy },
                      { label: "连接设置", onClick: () => openSettingsWorkspace("connections") },
                    ]}
                    chip={selectedServer ? <>{selectedServer.username}@{selectedServer.host}<span className="lp3-sep">·</span>{selectedServer.port}</> : undefined}
                  />
                ) : hasFileWorkspaceEntries ? (
                  <FileBrowserGrid
                    browserGridRef={browserGridRef}
                    browserTreeWidth={browserTreeWidth}
                    onAuxClick={handleFileBrowserMouseNavigation}
                    onMouseDown={handleFileBrowserMouseNavigation}
                  >
                    {/* 批量条承接「目录树｜目录内容」标题行（用户决策 2026-09-30）：
                        绝对定位覆盖层，钉在网格顶部、高度=列头行 34px；勾选时盖住两个标题行，
                        不占文档流 → 勾选/取消零抖动。原型 .batchbar 即此位置（唯原型未画未选态） */}
                    {selectedFileEntries.length ? (
                      <div className="file-batch-span">
                        <div className="file-batch-actions file-batch-actions-compact">
                          <b className="file-batch-title">已选 {selectedFileEntries.length} 项</b>
                          <span className="file-batch-mut">· {formatBytes(selectedFileBytes)}</span>
                          <button
                            type="button"
                            className="ghost-button file-batch-text-button"
                            onClick={() => { void downloadSelectedEntries(selectedFileEntries); }}
                            disabled={isBusy}
                            title="批量下载（选择保存位置后按原目录结构落盘）"
                          >
                            <ToolIcon theme={uiTheme} kind="download" />
                            下载…
                          </button>
                          <button
                            type="button"
                            className="ghost-button file-batch-text-button"
                            onClick={() => openBatchMoveDialog()}
                            disabled={isBusy}
                            title="批量移动"
                          >
                            <ToolIcon theme={uiTheme} kind="folder-move" />
                            移动到…
                          </button>
                          <button
                            type="button"
                            className="ghost-button file-batch-text-button file-batch-danger"
                            onClick={() => confirmDeleteSelectedFiles()}
                            disabled={isBusy}
                            title="批量删除"
                          >
                            <ToolIcon theme={uiTheme} kind="delete" />
                            删除
                          </button>
                          <button
                            type="button"
                            className="ghost-button file-batch-text-button file-batch-quiet"
                            onClick={() => clearSelectedFiles()}
                            disabled={isBusy}
                            title="清空选择"
                          >
                            <ToolIcon theme={uiTheme} kind="clear" />
                            清空选择
                          </button>
                          <span className="file-batch-spacer" />
                          <span className="file-batch-hint">Esc 清空 · 双击进入 · 拖拽移动</span>
                        </div>
                      </div>
                    ) : null}
                    <FileBrowserTreeColumn
                      title="目录树"
                      summary={`${formatNumber(directoryEntries.length)} 个目录`}
                      serverId={serverId}
                      directoryPath={directoryPath || "/"}
                      listingTarget={treeListingTarget}
                      onBrowse={(path) => { void browseDirectoryWithNav(path); }}
                      onOpenContextMenu={(entry, clientX, clientY) => {
                        openContextMenu({ path: entry.path, name: entry.label || entry.path.split("/").pop() || "/", kind: "directory" }, clientX, clientY);
                      }}
                      onDropMove={handleTreeDropMove}
                    />

                    <div className="browser-resizer" onPointerDown={handleTreeResizeStart} title="拖拽调整目录宽度" />

                    <FileBrowserContentColumn
                      isDragOver={isDragOver}
                      dragSummary={dragSummary}
                      onDragOver={(e) => {
                        /* 内部移动拖拽（批量条提示 ③）不算上传，不弹「松开上传」遮罩 */
                        if (e.dataTransfer.types.includes("application/x-slcc-move")) return;
                        e.preventDefault();
                        setIsDragOver(true);
                        /* dragover 阶段浏览器允许读 items.length 与 isDirectory，
                           但不允许遍历目录内容 —— 故只能报顶层项数。 */
                        const items = e.dataTransfer.items;
                        const count = items?.length ?? e.dataTransfer.files?.length ?? 0;
                        let hasDirectory = false;
                        try {
                          for (let i = 0; i < (items?.length ?? 0); i += 1) {
                            const entry = items[i]?.webkitGetAsEntry?.();
                            if (entry?.isDirectory) { hasDirectory = true; break; }
                          }
                        } catch {
                          /* 取不到按文件处理 */
                        }
                        setDragSummary({ itemCount: count, hasDirectory, targetLabel: directoryPath || undefined });
                      }}
                      onDragLeave={(e) => { if (e.currentTarget.contains(e.relatedTarget as Node)) return; setIsDragOver(false); }}
                      onDrop={(e) => {
                        /* 内部移动拖拽在列级不承接（不 preventDefault → 🚫 光标）：
                           有效落点 = 目录树节点 / 列表内文件夹行（各自 stopPropagation 处理） */
                        if (e.dataTransfer.types.includes("application/x-slcc-move")) { setIsDragOver(false); setDragSummary(null); return; }
                        setDragSummary(null);
                        handleFileDrop(e);
                      }}
                      onBlankContextMenu={openBlankContextMenu}
                      summary={<span>{formatNumber(tableEntries.length)} 项</span>}
                      tableHead={<>
                        <span className="file-select-cell file-select-cell-head">
                          <input
                            type="checkbox"
                            className="file-select-checkbox"
                            checked={allVisibleFilesSelected}
                            disabled={!tableEntries.length || isBusy}
                            onChange={(event) => toggleAllVisibleFiles(event.target.checked)}
                            aria-label="选择当前目录全部项目"
                          />
                        </span>
                        <button type="button" className="table-head-button" onClick={() => toggleFileSort("name")}>
                          {renderSortLabel("name", "名称")}
                        </button>
                        {/* S6：传输列非常驻——仅在目录内有活动传输时出现，避免空占一列 */}
                        {uiTheme === "modern" && hasActiveFileTransfers ? <span className="file-transfer-head-cell">传输进度</span> : null}
                        <button type="button" className="table-head-button" onClick={() => toggleFileSort("size")}>
                          {renderSortLabel("size", "大小")}
                        </button>
                        <button type="button" className="table-head-button" onClick={() => toggleFileSort("modifiedTime")}>
                          {renderSortLabel("modifiedTime", "修改时间")}
                        </button>
                        <button type="button" className="table-head-button" onClick={() => toggleFileSort("kind")}>
                          {renderSortLabel("kind", "类型")}
                        </button>
                      </>}
                    >
                      {isDirectoryContentLoading && !tableEntries.length ? (
                        <DirSkeleton rows={9} note={actionStatus || "正在读取远程目录"} />
                      ) : (
                        <FileBrowserTableRows
                          entries={tableEntries}
                          activeFilePath={filePath}
                          directoryPath={directoryPath}
                          selectedFilePathSet={selectedFilePathSet}
                          isBusy={isBusy}
                          uiTheme={uiTheme}
                          emptyLabel="目录为空"
                          formatBytes={formatBytes}
                          formatDateTime={formatDateTime}
                          uploadProgress={uploadProgress}
                          downloadProgress={downloadProgress}
                          showTransferColumn={uiTheme === "modern" && hasActiveFileTransfers}
                          onOpenEntry={openFileBrowserEntry}
                          onOpenContextMenu={(entry, clientX, clientY) => { openContextMenu(entry, clientX, clientY); }}
                          onToggleSelection={toggleFileSelection}
                          onDownload={(path) => { void downloadFile(path); }}
                          onDownloadDirectory={(entry) => { void downloadSelectedEntries([entry]); }}
                          onMove={openMoveDialog}
                          onRename={openRenameDialog}
                          onDropMove={handleTreeDropMove}
                        />
                      )}
                    </FileBrowserContentColumn>
                  </FileBrowserGrid>
                ) : (
                  <FileBrowserGrid
                    browserGridRef={browserGridRef}
                    browserTreeWidth={browserTreeWidth}
                    onAuxClick={handleFileBrowserMouseNavigation}
                    onMouseDown={handleFileBrowserMouseNavigation}
                  >
                    <FileBrowserTreeColumn
                      title="目录"
                      serverId={serverId}
                      directoryPath={directoryPath || "/"}
                      listingTarget={treeListingTarget}
                      onBrowse={(path) => { void browseDirectoryWithNav(path); }}
                      onOpenContextMenu={(entry, clientX, clientY) => {
                        openContextMenu({ path: entry.path, name: entry.label || entry.path.split("/").pop() || "/", kind: "directory" }, clientX, clientY);
                      }}
                      onDropMove={handleTreeDropMove}
                    />

                    <div className="browser-resizer" onPointerDown={handleTreeResizeStart} title="拖拽调整目录宽度" />

                    <FileBrowserContentColumn
                      isDragOver={isDragOver}
                      dragSummary={dragSummary}
                      onDragOver={(e) => {
                        /* 内部移动拖拽（批量条提示 ③）不算上传，不弹「松开上传」遮罩 */
                        if (e.dataTransfer.types.includes("application/x-slcc-move")) return;
                        e.preventDefault();
                        setIsDragOver(true);
                        /* dragover 阶段浏览器允许读 items.length 与 isDirectory，
                           但不允许遍历目录内容 —— 故只能报顶层项数。 */
                        const items = e.dataTransfer.items;
                        const count = items?.length ?? e.dataTransfer.files?.length ?? 0;
                        let hasDirectory = false;
                        try {
                          for (let i = 0; i < (items?.length ?? 0); i += 1) {
                            const entry = items[i]?.webkitGetAsEntry?.();
                            if (entry?.isDirectory) { hasDirectory = true; break; }
                          }
                        } catch {
                          /* 取不到按文件处理 */
                        }
                        setDragSummary({ itemCount: count, hasDirectory, targetLabel: directoryPath || undefined });
                      }}
                      onDragLeave={(e) => { if (e.currentTarget.contains(e.relatedTarget as Node)) return; setIsDragOver(false); }}
                      onDrop={(e) => {
                        /* 内部移动拖拽在列级不承接（不 preventDefault → 🚫 光标）：
                           有效落点 = 目录树节点 / 列表内文件夹行（各自 stopPropagation 处理） */
                        if (e.dataTransfer.types.includes("application/x-slcc-move")) { setIsDragOver(false); setDragSummary(null); return; }
                        setDragSummary(null);
                        handleFileDrop(e);
                      }}
                      onBlankContextMenu={openBlankContextMenu}
                      summary={<span>0 项</span>}
                      tableHead={<>
                        <span>名称</span>
                        <span>大小</span>
                        <span>类型</span>
                      </>}
                    >
                      {isDirectoryContentLoading ? (
                        <DirSkeleton rows={9} note={actionStatus || "正在读取远程目录"} />
                      ) : (
                        /* S12 目录空态 → editorial 实装（2026-11-12，原型 ②）：
                           目录树水印 + 极光舞台 + 主按钮「返回上一级」+ 路径 chip */
                        <LogEmptyState
                          icon={<Folder />}
                          align="ed"
                          watermark={<SlcWatermark />}
                          title="目录为空"
                          sub="回到上一级，或切换其他服务器。虚线时间轴标出了文件即将出现的位置。"
                          acts={[{ label: "返回上一级", kind: "pri", onClick: () => { void browseParentDirectory(); }, disabled: isBusy }]}
                          chip={directoryPath.trim() || undefined}
                        />
                      )}
                    </FileBrowserContentColumn>
                  </FileBrowserGrid>
                )}
                </div>
              </div>
              ) : null}
            </>
            )}
          </section>

          {/* 选服层（ServerPickerOverlay）2026-11-09 移除：桌面任何档位左侧都有完整服务器列表，
              覆盖抽屉纯重复；连接概览随选服层一并移除 */}

          {/* 侧栏移动档底部 tab 导航（sp-tabbar）：main-panel 最后一个子元素，宽档由 CSS 隐藏 */}
          <SidepanelMobileTabBar
            activeView={sidepanelMobileActiveView}
            canOpenTerminal={canOpenTerminal}
            hasServer={Boolean(serverId)}
            onLog={switchToLogPreviewView}
            onFiles={switchToFileDirectoryView}
            onTerm={toggleTerminalPanelToolbar}
          />

        </section>

        <SettingsModalOverlay open={showConnectionSettings && !isStandalonePipWindow} onClose={closeSettingsWorkspace}>
            <ConnectionSettingsWorkspace
              isElectron={isElectron}
              onActionStatus={(m: string) => setActionStatus(m)}
              activeView={settingsWorkspaceView}
              onViewChange={changeSettingsWorkspaceView}
              isBusy={isBusy}
              localServiceState={localServiceState}
              localServiceStatusText={localServiceStatusText}
              gatewaySection={{
                draftBaseUrl: gatewayDraftBaseUrl,
                draftToken: gatewayDraftToken,
                effectiveBase: localServiceBase,
                testState: gatewayTestState,
                onDraftBaseUrlChange: setGatewayDraftBaseUrl,
                onDraftTokenChange: setGatewayDraftToken,
                onTest: () => { void testGatewayConfig(); },
                onSave: () => { void saveGatewayConfig(); },
                onReset: resetGatewayConfig,
              }}
              updateSection={{
                state: desktopUpdate.state,
                updateAvailable: desktopUpdate.updateAvailable,
                checkLog: desktopUpdate.checkLog,
                onCheck: desktopUpdate.check,
                onDownload: desktopUpdate.download,
                onInstall: desktopUpdate.install,
                showToast,
              }}
              preferenceSection={{
                uiTheme,
                uiDensity,
                uiThemePreset,
                uiToneMode,
                resolvedThemeId: resolvedTheme.id,
                resolvedThemeName: resolvedTheme.name,
                systemDark,
                uiBackground,
                uiImgOverlay,
                uiImgBlur,
                customBackgroundImage,
                uiTerminalScheme,
                uiAccentOverride,
                themePresetOptions: THEME_PRESETS,
                backgroundOptions: BG_LAYERS,
                terminalSchemeOptions: TERMINAL_SCHEMES,
                uiFontFamily,
                uiFontSize,
                logFontSize,
                terminalFontSize,
                terminalLineHeight,
                onTerminalLineHeightChange: setTerminalLineHeight,
                terminalCursorStyle,
                onTerminalCursorStyleChange: setTerminalCursorStyle,
                terminalCursorBlink,
                onTerminalCursorBlinkChange: setTerminalCursorBlink,
                terminalFollowPreview,
                logFontFamily,
                onLogFontFamilyChange: setLogFontFamily,
                terminalFontFamily,
                onTerminalFontFamilyChange: setTerminalFontFamily,
                motionMode,
                aiSpriteStyle,
                onAiSpriteStyleChange: setAiSpriteStyle,
                dynamicBackground,
                watermarkEnabled,
                watermarkTemplate,
                watermarkOpacity,
                watermarkScope,
                errorHighlightEnabled,
                sliceLengthMode,
                sliceLength,
                serverStatusAutoRefresh: serverSystemProfileAutoRefresh,
                serverStatusRefreshIntervalMs: SERVER_STATUS_REFRESH_INTERVAL_MS,
                activityPanelHeight,
                activityPanelVisible,
                onToggleActivityPanelVisible: () => setActivityPanelVisible((current) => !current),
                onUiThemeChange: setUiTheme,
                onUiDensityChange: setUiDensity,
                onUiThemePresetChange: setUiThemePreset,
                onUiToneModeChange: setUiToneMode,
                onUiBackgroundChange: setUiBackground,
                uiEmptyStage,
                onUiEmptyStageChange: setUiEmptyStage,
                onUiImgOverlayChange: setUiImgOverlay,
                onUiImgBlurChange: setUiImgBlur,
                onCustomBackgroundImageChange: setCustomBackgroundImage,
                onUiTerminalSchemeChange: setUiTerminalScheme,
                terminalBackdrop,
                terminalBackdropIntensity,
                onTerminalBackdropChange: setTerminalBackdrop,
                onTerminalBackdropIntensityChange: setTerminalBackdropIntensity,
                /* 一键套用组合预设：同时改配色、背景图与强度（纹理已退役） */
                onApplyLookPreset: (presetId: string) => {
                  const preset = TERMINAL_LOOK_PRESETS.find((p) => p.id === presetId);
                  if (!preset) return;
                  setUiTerminalScheme(preset.scheme as any);
                  setTerminalBackdrop(preset.backdrop);
                  setTerminalBackdropIntensity(preset.backdropIntensity);
                  setActionStatus(`已套用外观组合：${preset.name}`);
                },
                onUiAccentOverrideChange: setUiAccentOverride,
                onUiFontFamilyChange: setUiFontFamily,
                onUiFontSizeChange: setUiFontSize,
                onLogFontSizeChange: setLogFontSize,
                onTerminalFontSizeChange: setTerminalFontSize,
                onMotionModeChange: setMotionMode,
                onToggleDynamicBackground: () => setDynamicBackground(!dynamicBackground),
                onToggleWatermark: () => setWatermarkEnabled(!watermarkEnabled),
                onWatermarkTemplateChange: setWatermarkTemplate,
                onWatermarkOpacityChange: setWatermarkOpacity,
                onWatermarkScopeChange: setWatermarkScope,
                onResetUiPreferences: resetUiPreferences,
                onToggleErrorHighlight: () => setErrorHighlightEnabled((current) => !current),
                onSliceLengthModeChange: setSliceLengthMode,
                onSliceLengthChange: setSliceLength,
                onToggleServerStatusAutoRefresh: () => setServerSystemProfileAutoRefresh((current) => !current),
              }}
              importSection={{
                selectedTool: selectedImportTool,
                importStatus,
                xshellImportStatus,
                importPath,
                finalShellPath,
                finalShellDetectedPaths,
                finalShellLastImportedAt,
                xshellDetectedPaths,
                xshellLastImportedAt,
                onSelectTool: setSelectedImportTool,
                onChangeFinalShellPath: setFinalShellPath,
                onCheckService: () => { void checkLocalServiceHealth(); },
                onSaveFinalShellPath: () => { void saveFinalShellPath(); },
                onSaveFinalShellPathWith: (p: string) => { void saveFinalShellPath(p); },
                onProbeFinalShellPath: () => { void probeFinalShellPath(); },
                /* 改走变更预览：先算 diff 并在弹层里确认，再落库。
                   此前直接 importFromTool 会全量覆盖，FinalShell 里删掉一台
                   本工具跟着丢配置且无提示。 */
                onImport: (tool) => {
                  const target = (tool || selectedImportTool) as "finalshell" | "xshell";
                  setImportPreviewTool(target);
                  void previewImport(target);
                },
              }}
              connectionSection={{
                managedServers: servers,
                manualServers,
                importedServers,
                draft: manualServerDraft,
                canSaveDraft: canSaveManualServer,
                onStartCreate: startCreateManualServer,
                onChangeDraft: (patch) => setManualServerDraft((current) => ({ ...current, ...patch })),
                onResetDraft: () => setManualServerDraft(createManualServerDraft()),
                onSaveDraft: () => { void saveManualServer(); },
                onSelectServer: (nextServerId) => {
                  selectServerById(nextServerId);
                  closeSettingsWorkspace();
                },
                onEditManualServer: editManualServerDraft,
                onDeleteServer: requestDeleteServer,
                /* S10：按目标服务器维护凭证——不要求先连接（清除带确认框） */
                onFetchCredentialStatus: (targetServerId) => { void fetchCredentialStatusById(targetServerId); },
                onSaveCredentialFor: (targetServerId) => { void saveCredentialToServer(targetServerId); },
                onLoadCredentialSecretFor: (targetServerId) => { void loadCredentialSecretOfServer(targetServerId); },
                onClearCredentialFor: (targetServerId) => {
                  const targetServer = servers.find((server) => server.id === targetServerId);
                  if (!targetServer) return;
                  setConfirmDialog({
                    title: "清除连接凭证",
                    message: `确定清除「${targetServer.name}」保存的密码 / 私钥？清除后再次连接需重新录入或导入。`,
                    target: `${targetServer.username}@${targetServer.host}:${targetServer.port}`,
                    danger: true,
                    confirmText: "清除",
                    onConfirm: () => { void clearCredentialOfServer(targetServerId); }
                  });
                },
              }}
              currentServerSection={{
                selectedServer,
                connectionDirectory: currentConnectionDirectory,
                credentialStatus,
                credentialUsername,
                credentialPassword,
                credentialPrivateKey,
                onCredentialUsernameChange: setCredentialUsername,
                onCredentialPasswordChange: setCredentialPassword,
                onCredentialPrivateKeyChange: setCredentialPrivateKey,
                onSaveCredential: () => { void saveCredentialForServer(); },
                onLoadCredentialSecret: () => { void loadCredentialSecretForServer(); },
                onClearCredential: () => {
                  if (!selectedServer) return;
                  setConfirmDialog({
                    title: "清除连接凭证",
                    message: `确定清除「${selectedServer.name}」保存的密码 / 私钥？清除后再次连接需重新录入或导入。`,
                    target: `${selectedServer.username}@${selectedServer.host}:${selectedServer.port}`,
                    danger: true,
                    confirmText: "清除",
                    onConfirm: () => { void clearCredentialForServer(); }
                  });
                },
                onTestConnection: () => { void testServerConnection(currentConnectionDirectory); },
                onTestConnectionFor: (targetServerId) => { void testServerCredentialById(targetServerId); },
                onOpenTerminal: (targetServerId) => openTerminalForServer(targetServerId),
                availableBastions,
                preferredBastionId,
                jumpMode,
                jumpSearchKeyword,
                jumpAssetId,
                jumpAssetOptions,
                onPreferredBastionChange: handlePreferredBastionChange,
                onJumpModeChange: setJumpMode,
                onJumpSearchKeywordChange: setJumpSearchKeyword,
                onJumpAssetIdChange: setJumpAssetId,
                onSearchJumpAssets: () => { void searchJumpServerAssets(); },
                onSaveRoute: () => { void saveServerRouteForServer(); },
              }}
            />
        </SettingsModalOverlay>
      </section>
      <FileContextMenu
        menu={contextMenu}
        menuRef={contextMenuRef}
        onClose={() => setContextMenu(null)}
        onOpen={openFileBrowserEntry}
        onPreview={(entry) => { void previewFile(entry); }}
        onDownload={(path) => { void downloadFile(path); }}
        onDownloadDirectory={(entry) => { void downloadSelectedEntries([entry]); }}
        onRename={openRenameDialog}
        onMove={openMoveDialog}
        onExtractHere={(path) => { void extractZipFile(path); }}
        onExtractTo={(entry) => {
          const parentDir = entry.path.substring(0, entry.path.lastIndexOf("/")) || "/";
          setExtractDialog({ filePath: entry.path, fileName: entry.name, targetDir: parentDir });
        }}
        onCompress={(entry) => {
          const parentDir = entry.path.substring(0, entry.path.lastIndexOf("/")) || "/";
          setCompressDialog({ sourcePath: entry.path, sourceName: entry.name, archiveType: "zip", targetDir: parentDir });
        }}
        onMkdir={(parentDir) => {
          setMkdirDialog({ parentDir, dirName: "" });
        }}
        onDelete={(entry) => { void deleteRemoteFile(entry); }}
        onCopyPath={(entry) => {
          void navigator.clipboard.writeText(entry.path);
          setActionStatus("已复制路径");
        }}
        onCopyName={(entry) => {
          void navigator.clipboard.writeText(entry.name);
          setActionStatus("已复制文件名");
        }}
      />

      {/* 空白处右键菜单：目录级操作（用户反馈 2026-09-30）。样式复用 .context-menu 体系 */}
      {blankContextMenu ? (
        <ContextMenuShell
          x={blankContextMenu.x}
          y={blankContextMenu.y}
          menuRef={blankContextMenuRef}
          contentKey="blank-dir-actions"
        >
            <div
              role="button"
              className="context-menu-item"
              onClick={() => { setBlankContextMenu(null); void browseDirectoryWithNav(getParentDirectoryPath(directoryPath || directoryInput || "/")); }}
            >
              返回上级
            </div>
            <div
              role="button"
              className="context-menu-item"
              onClick={() => { setBlankContextMenu(null); browseLogFiles(directoryPath || "/"); }}
            >
              刷新目录
            </div>
            <div className="context-menu-separator" role="separator" />
            <div
              role="button"
              className="context-menu-item"
              onClick={() => { setBlankContextMenu(null); setMkdirDialog({ parentDir: directoryPath || "/", dirName: "" }); }}
            >
              新建目录
            </div>
            <div
              role="button"
              className="context-menu-item"
              onClick={() => { setBlankContextMenu(null); void uploadFiles(); }}
            >
              上传文件
            </div>
            <div
              role="button"
              className="context-menu-item"
              onClick={() => { setBlankContextMenu(null); void uploadDirectory(); }}
            >
              上传目录
            </div>
        </ContextMenuShell>
      ) : null}

      <WorkspaceTabContextMenu
        menu={workspaceTabMenu}
        menuRef={workspaceTabMenuRef}
        onClose={() => setWorkspaceTabMenu(null)}
        onCopyServerName={(session) => {
          void navigator.clipboard.writeText(session.serverName);
          setActionStatus("已复制服务器名称");
          showToast("success", "已复制服务器名称");
        }}
        onCopyServerHost={(session) => {
          void navigator.clipboard.writeText(session.serverHost);
          setActionStatus("已复制主机地址");
          showToast("success", "已复制主机地址");
        }}
        onCreateServer={startCreateManualServer}
        onCloseSession={closeWorkspaceSession}
        onCloseOtherSessions={closeOtherWorkspaceSessions}
      />

      <UploadConflictDialog
        visible={uploadConflicts !== null}
        items={uploadConflicts ?? []}
        targetDirectory={directoryPath}
        formatBytes={formatBytes}
        onCancel={cancelUploadConflicts}
        onConfirm={(options) => { void confirmUpload(options); }}
      />

      {/* 连接失败确认框（2026-10-29 用户要求）：
          替代此前「连接失败就直接跳到设置中心」的强制跳转 —— 那个行为太唐突，
          会打断用户当前正在做的事。现在只弹一个确认框，说明原因 + 给两个选择：
          「去修改凭证」或「稍后再说」。默认不跳转。 */}
      {connectionIssue ? (
        <div className="confirm-backdrop" role="presentation" onClick={() => setConnectionIssue(null)}>
          <div
            className="confirm-dialog conn-issue-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="conn-issue-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="conn-issue-head">
              <span className="conn-issue-icon" aria-hidden="true">
                <AlertTriangle size={16} strokeWidth={1.9} />
              </span>
              <strong id="conn-issue-title">连接失败</strong>
            </div>
            <p className="conn-issue-msg">{connectionIssue.message}</p>
            {/* 候选结构化（chrome v1 2026-11-02）：gateway 的「候选：1:…，2:…」解析成行列表，
                点选 = 落库跳转资产并自动重连（applyJumpAssetCandidate）；解析失败回落纯文本。 */}
            {(() => {
              const candidates = parseJumpServerAssetCandidates(connectionIssue.message);
              if (!candidates.length) return null;
              return (
                <div className="conn-issue-candidates" role="listbox" aria-label="跳转资产候选">
                  {candidates.map((candidate) => (
                    <button
                      key={candidate.id}
                      type="button"
                      className="conn-issue-candidate"
                      onClick={() => { setConnectionIssue(null); void applyJumpAssetCandidate(candidate.id); }}
                      disabled={isBusy}
                    >
                      <span className="conn-issue-candidate-id mono">{candidate.id}</span>
                      <span className="conn-issue-candidate-main">
                        <b>{candidate.name}</b>
                        <span>{candidate.address}</span>
                      </span>
                      <span className="conn-issue-candidate-use">使用</span>
                    </button>
                  ))}
                </div>
              );
            })()}
            {connectionIssue.hint ? <p className="conn-issue-hint">{connectionIssue.hint}</p> : null}
            <div className="conn-issue-actions">
              {/* 重连：功能对齐被移除的常驻横幅（2026-11-02），失败后免进设置中心即可重试 */}
              <button
                type="button"
                className="ghost-button"
                onClick={() => {
                  setConnectionIssue(null);
                  void testServerConnection(selectedServer?.basePath?.trim() || "/");
                }}
                disabled={isBusy}
              >
                重连
              </button>
              <button type="button" className="ghost-button" onClick={() => setConnectionIssue(null)}>
                稍后再说
              </button>
              <button
                type="button"
                className="ghost-button confirm-btn-primary"
                onClick={() => { setConnectionIssue(null); openSettingsWorkspace("connections"); }}
                autoFocus
              >
                去修改凭证
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <ImportPreviewDialog
        visible={importPreviewTool !== null}
        toolId={importPreviewTool ?? "finalshell"}
        toolLabel={importPreviewTool === "xshell" ? "Xshell" : "FinalShell"}
        onClose={() => setImportPreviewTool(null)}
        onStatus={(message) => { setImportStatus(message); pushActivity(message); }}
        onApplied={({ servers: nextServers, summary }) => {
          setServers(nextServers);
          setImportStatus(summary);
          if (nextServers[0]) {
            selectServerById(nextServers[0].id);
          }
        }}
      />

      <FeedbackOverlays
        downloadProgress={downloadProgress}
        toasts={toasts}
        onDismissToast={dismissToast}
        onCancelDownload={cancelDownload}
      />

      {/* 侧栏移动档覆盖层：整屏选服层 / 目录树底部 sheet（宽档由 CSS display:none 隐藏，DOM 常驻） */}
      <DirectorySheet
        open={dirSheetOpen}
        onClose={() => setDirSheetOpen(false)}
        directoryPath={directoryPath || "/"}
        tree={
          /* 与文件模式 viewer-workbench 内的目录树同 props（FileBrowserTreeColumn 原样复用） */
          <FileBrowserTreeColumn
            title="目录树"
            summary={`${formatNumber(directoryEntries.length)} 个目录`}
            serverId={serverId}
            directoryPath={directoryPath || "/"}
            listingTarget={treeListingTarget}
            onBrowse={(path) => { void browseDirectoryWithNav(path); }}
            onOpenContextMenu={(entry, clientX, clientY) => {
              openContextMenu({ path: entry.path, name: entry.label || entry.path.split("/").pop() || "/", kind: "directory" }, clientX, clientY);
            }}
            onDropMove={handleTreeDropMove}
          />
        }
      />

      <DialogOverlays
        uiTheme={uiTheme}
        uploadProgress={uploadProgress}
        downloadProgress={downloadProgress}
        renameDialog={renameDialog}
        moveDialog={moveDialog}
        batchMoveDialog={batchMoveDialog}
        extractDialog={extractDialog}
        mkdirDialog={mkdirDialog}
        compressDialog={compressDialog}
        previewDialog={previewDialog}
        confirmDialog={confirmDialog}
        showTransferHistory={showTransferHistory}
        transferHistoryEntries={currentServerTransferHistory}
        isElectron={isElectron}
        formatBytes={formatBytes}
        formatDateTime={formatDateTime}
        onRenameDialogChange={(value) => setRenameDialog((prev) => prev ? { ...prev, newName: value } : null)}
        onRenameDialogConfirm={() => {
          if (renameDialog && renameDialog.newName.trim() && renameDialog.newName !== renameDialog.entry.name) {
            void renameRemoteFile(renameDialog.entry, renameDialog.newName);
          }
        }}
        onRenameDialogClose={() => setRenameDialog(null)}
        onMoveDialogChange={(value) => setMoveDialog((prev) => prev ? { ...prev, targetDir: value } : null)}
        onMoveDialogConfirm={() => {
          if (moveDialog?.targetDir.trim()) {
            void moveRemoteFile(moveDialog.entry, moveDialog.targetDir);
          }
        }}
        onMoveDialogClose={() => setMoveDialog(null)}
        onBatchMoveDialogChange={(value) => setBatchMoveDialog((prev) => prev ? { ...prev, targetDir: value } : null)}
        onBatchMoveDialogConfirm={() => {
          if (batchMoveDialog?.targetDir.trim()) {
            void moveRemoteEntries(batchMoveDialog.entries, batchMoveDialog.targetDir);
          }
        }}
        onBatchMoveDialogClose={() => setBatchMoveDialog(null)}
        onExtractDialogChange={(value) => setExtractDialog((prev) => prev ? { ...prev, targetDir: value } : null)}
        onExtractDialogConfirm={() => {
          if (extractDialog?.targetDir.trim()) {
            void extractZipFile(extractDialog.filePath, extractDialog.targetDir);
          }
        }}
        onExtractDialogClose={() => setExtractDialog(null)}
        onMkdirDialogChange={(value) => setMkdirDialog((prev) => prev ? { ...prev, dirName: value } : null)}
        onMkdirDialogConfirm={() => {
          if (mkdirDialog?.dirName.trim()) {
            void mkdirRemoteDir(mkdirDialog.parentDir, mkdirDialog.dirName);
          }
        }}
        onMkdirDialogClose={() => setMkdirDialog(null)}
        onCompressDialogChange={(value) => setCompressDialog((prev) => prev ? { ...prev, targetDir: value } : null)}
        onCompressDialogConfirm={() => {
          if (compressDialog) {
            void compressRemotePath(compressDialog.sourcePath, compressDialog.archiveType, compressDialog.targetDir.trim() || undefined);
          }
        }}
        onCompressDialogClose={() => setCompressDialog(null)}
        onPreviewDialogChange={(value) => setPreviewDialog((prev) => prev ? { ...prev, content: value } : null)}
        onPreviewDialogDownload={() => {
          if (previewDialog) {
            void downloadFile(previewDialog.filePath, previewDialog.serverId ? { serverId: previewDialog.serverId } : undefined);
          }
        }}
        onPreviewDialogSave={() => void saveFileContent()}
        onPreviewArchiveEntry={(entryName) => { void previewArchiveEntry(entryName); }}
        onPreviewDialogToggleMaximize={() => setPreviewDialog((prev) => prev ? { ...prev, maximized: !prev.maximized } : null)}
        onPreviewDialogClose={() => {
          if (previewDialog && !previewDialog.readOnly && previewDialog.content !== previewDialog.originalContent) {
            setConfirmDialog({
              title: "未保存的更改",
              message: "文件已修改但未保存，确定放弃更改并关闭？",
              target: previewDialog.filePath,
              danger: true,
              confirmText: "放弃更改",
              onConfirm: () => setPreviewDialog(null),
            });
          } else {
            setPreviewDialog(null);
          }
        }}
        onConfirmDialogClose={() => setConfirmDialog(null)}
        onTransferHistoryBrowsePath={handleBrowseTransferHistoryPath}
        onTransferHistoryCopyRemotePath={(path) => { void handleCopyTransferHistoryValue(path, "远程路径"); }}
        onTransferHistoryCopyLocalPath={(path) => { void handleCopyTransferHistoryValue(path, "本地路径"); }}
        onTransferHistoryRevealLocalPath={(path) => { void handleRevealTransferHistoryLocalPath(path); }}
        onTransferHistoryClear={requestClearTransferHistory}
        onTransferHistoryClose={() => setShowTransferHistory(false)}
        uploadPaused={uploadPaused}
        onPauseUpload={pauseUpload}
        onResumeUpload={resumeUpload}
        onCancelUpload={cancelUpload}
        onOpenTransferWindow={() => { void openTransferWindow(); }}
        onCancelDownload={downloadProgress?.totalFiles ? cancelBatchDownload : cancelDownload}
        downloadPaused={downloadProgress?.totalFiles ? batchDownloadPaused : downloadPaused}
        onPauseDownload={downloadProgress?.totalFiles ? pauseBatchDownload : pauseDownload}
        onResumeDownload={downloadProgress?.totalFiles ? resumeBatchDownload : resumeDownload}
        uploadFileQueue={uploadFileQueue}
      />
      {toolDrawerNode}
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} commands={paletteCommands} />
      <ImmediateTooltip />
      {/* S14-4：水印作用范围=全局时，整屏平铺（默认关闭） */}
      <WatermarkOverlay
        enabled={watermarkEnabled && watermarkScope === "global"}
        template={watermarkTemplate}
        opacity={watermarkOpacity}
        scope="global"
        user={credentialUsername || selectedServer?.username || "用户"}
        host={selectedServer?.name || selectedServer?.host || "主机"}
        time={watermarkTimeLabel}
      />
      {/* Windows 自绘窗口控制：必须排在所有 -webkit-app-region:drag 元素**之后**。
          Electron 按 DOM 顺序叠加拖拽区（drag 并集、no-drag 差集），按钮若先出现，
          后面顶栏的 drag 矩形会把按钮区重新并回标题栏 → 浏览器侧命中测试返回
          HTCAPTION，click 根本进不了网页（表现为无 hover、点不动、双击才最大化）。
          视觉位置不受影响：.win-window-controls 是 position:fixed。 */}
      {hasWinControls ? <WindowControls /> : null}
      {/* 关闭二次确认弹窗（Windows 自绘 ✕ / Alt+F4 统一）：onClose 覆盖取消/Esc/点遮罩，
          未确认时回传主进程清挂起标记，下次关闭会重新询问。无 app-region 样式，
          不影响上方 WindowControls 的拖拽区顺序要求。 */}
      <ConfirmDialog
        dialog={closeConfirmDialog}
        onClose={() => {
          setCloseConfirmDialog(null);
          closeConfirmOpenRef.current = false;
          if (!closeConfirmDecidedRef.current) {
            (window as any).electronAPI?.cancelCloseWindow?.();
          }
        }}
      />
    </main>
  );
}
