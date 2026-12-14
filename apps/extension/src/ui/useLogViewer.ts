import { useEffect, useMemo, useRef } from "react";
import type {
  LogFileEntry,
  LogFileMetaResponse,
  LogSearchResponse,
  LogSearchTaskResponse,
  LogSliceResponse,
  ServerSummary,
} from "@server-log-console/shared";
import type { ViewerResultTab, LineContextState, LineContextJumpSource } from "./utils.js";
import { pushSearchHistory } from "./storage.js";
import type { WorkspaceSessionSetters } from "./useWorkspaceSessionManager.js";
import {
  apiGetDirectoryListing,
  apiGetLogMeta,
  apiGetLogSlice,
  apiGetLineContext,
  apiCreateSearchTask,
  apiPollSearchTask,
  apiMultiFileSearch,
} from "./api.js";
import {
  clampSliceStart,
  clampPercent,
  copyText,
  downloadTextFile,
  formatBytes,
  formatNumber,
  formatPercent,
  formatSearchViewerContent,
  getParentDirectoryPath,
  normalizeSearchInput,
  parseKeywordTerms,
  resolveSearchTerms,
  searchWithinContent,
  searchWithinMatches,
} from "./utils.js";
import { computeAutoSliceLength } from "./app-utils.js";
import { MAX_RESULT_TABS } from "./types.js";
import { rememberDirectoryIfUseful, pushDirectoryHistory } from "./storage.js";
import { looksLikeJumpServer } from "./terminal-utils.js";

export type LogViewerState = {
  serverId: string;
  filePath: string;
  directoryPath: string;
  directoryInput: string;
  keywordInput: string;
  keywordMode: "phrase" | "any" | "all";
  excludeInput: string;
  contextLines: number;
  useRegex: boolean;
  startDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
  sliceOffset: number;
  sliceLength: number;
  sliceLengthMode: "auto" | "manual";
  sliceData: LogSliceResponse | null;
  fileMeta: LogFileMetaResponse | null;
  fileEntries: LogFileEntry[];
  results: LogSearchResponse | null;
  resultTabs: ViewerResultTab[];
  resultTabCounter: number;
  activeLogView: "search" | "files";
  activeViewerTabId: string;
  activeHighlightIndex: number;
  showPathHistory: boolean;
  showTransferHistory: boolean;
  isBusy: boolean;
  liveFollowEnabled: boolean;
  liveFollowPaused: boolean;
  liveFollowContent: string;
  lineContextState: LineContextState | null;
  resultContextMode: boolean;
  highlightCount: number;
  selectedFilePaths: string[];
  viewerSelMenu: { x: number; y: number; text: string } | null;
  readerPositionDraft: number;
  readerPositionDragging: boolean;
  viewerOverviewDragging: boolean;
  viewerOverviewDraft: number;
  viewerOverviewTotalLines: number | null;
  multiFileMode: boolean;
  filePattern: string;
};

export type LogViewerRefs = {
  jumpToMatchRequestRef: React.MutableRefObject<number>;
  sliceRequestRef: React.MutableRefObject<number>;
  openFileRequestRef: React.MutableRefObject<number>;
  sliceScrollAnchorRef: React.MutableRefObject<"top" | "bottom" | null>;
  wheelSliceLockRef: React.MutableRefObject<boolean>;
  wheelSliceIntentRef: React.MutableRefObject<{ direction: "prev" | "next"; count: number; at: number } | null>;
  readerDraftFrameRef: React.MutableRefObject<number | null>;
  readerRailRef: React.MutableRefObject<HTMLElement | null>;
  viewerOverviewRailRef: React.MutableRefObject<HTMLElement | null>;
  virtualViewerRef: React.MutableRefObject<any>;
  viewerContentShellRef: React.MutableRefObject<HTMLElement | null>;
  directoryInputRef: React.MutableRefObject<HTMLInputElement | null>;
  /** 当前 serverId 的实时镜像（2026-12-08）：上传/下载的异步闭环可能跨服务器切换后
      才回来刷新目录，用它判断「这次刷新是否仍属于当前服务器」，避免把旧服务器的
      目录结果写进新服务器的列表（用户反馈「修改时间被带过去」根因）。 */
  serverIdRef: React.MutableRefObject<string>;
};

export type LogViewerCallbacks = {
  withBusy: <T>(label: string, fn: () => Promise<T>) => Promise<T | null>;
  pushActivity: (msg: string) => void;
  setActionStatus: (msg: string) => void;
  showToast: (type: "loading" | "success" | "error", msg: string) => string;
  setIsBusy: (b: boolean) => void;
  stopLiveFollow: (options?: { keepContent?: boolean }) => void;
  startLiveFollow: (filePath: string, fileName: string, options?: { isReconnect?: boolean }) => void;
  /** 清空实时累积内容：关闭实时后用户再翻页/跳尾部时，新切片才能顶掉冻结的实时缓冲 */
  clearLiveContent: () => void;
  scrollViewerToBottom: (options?: { optimisticHide?: boolean; manual?: boolean }) => void;
  resetFileReaderState: () => void;
  cacheSlicePayload: (payload: LogSliceResponse, offset: number, length: number) => void;
  getCachedSlice: (filePath: string, offset: number, length: number) => LogSliceResponse | null;
  warmSliceFromCache: (filePath: string, offset: number, length: number, fetcher: (p: string, o: number, l: number) => Promise<LogSliceResponse>) => Promise<LogSliceResponse | null>;
  warmNeighborSlicesFromCache: (filePath: string, payload: LogSliceResponse, length: number, fetcher: (p: string, o: number, l: number) => Promise<LogSliceResponse>) => void;
  setContextMenu: (v: { x: number; y: number; entry: LogFileEntry } | null) => void;
};

export type LogViewerParams = {
  state: LogViewerState;
  setters: WorkspaceSessionSetters & {
    setIsBusy: (b: boolean) => void;
    setViewerSelMenu: (v: { x: number; y: number; text: string } | null) => void;
    setViewerOverviewDragging: (b: boolean) => void;
    setViewerOverviewDraft: (v: number) => void;
    setHighlightCount: (n: number) => void;
    setViewerMatchLineIndices: (indices: number[]) => void;
    setViewerScrollState: (s: any) => void;
    setIsDirectoryLoading: (b: boolean) => void;
  };
  refs: LogViewerRefs;
  callbacks: LogViewerCallbacks;
  selectedServer: ServerSummary | null;
};

export type LogViewerAPI = {
  fetchDirectoryListing: (path: string, targetServerId?: string) => Promise<any>;
  fetchLogMeta: (path: string) => Promise<LogFileMetaResponse>;
  fetchLogSlice: (path: string, offset: number, length: number) => Promise<LogSliceResponse>;
  fetchLineContext: (path: string, line: number, ctx?: number) => Promise<LineContextState>;
  warmSlice: (path: string, offset: number, length: number) => Promise<LogSliceResponse | null>;
  warmNeighborSlices: (path: string, payload: LogSliceResponse, length: number) => void;
  resolveViewerJumpTarget: (lineIndex: number) => LogSearchResponse["matches"][number] | null;
  appendResultTab: (payload: LogSearchResponse, label: string, tabLabelOverride?: string) => void;
  replaceLastResultTab: (payload: LogSearchResponse) => void;
  closeResultTab: (tabId: string) => void;
  focusHighlight: (direction: "prev" | "next") => void;
  applySlicePayload: (payload: LogSliceResponse, options?: { status?: string; activity?: string }) => void;
  jumpToSearchMatch: (match: LogSearchResponse["matches"][number], source?: LineContextJumpSource) => Promise<void>;
  toggleLiveFollow: (enabled: boolean) => Promise<void>;
  enterPathbarEditMode: (options?: { selectAll?: boolean }) => void;
  exitPathbarEditMode: () => void;
  clearViewerSelection: () => void;
  handleViewerSelectionMouseDown: () => void;
  handleViewerSelectionMouseUp: (event: any) => void;
  handleCopyViewerSelection: () => Promise<void>;
  openContextMenu: (entry: LogFileEntry, x: number, y: number) => void;
  runSearch: () => Promise<void>;
  stopSearch: () => void;
  browseLogFiles: (path?: string, options?: { manual?: boolean; silent?: boolean; serverId?: string }) => Promise<string | null>;
  commitDirectoryPath: (path?: string) => Promise<void>;
  openDirectoryFromInput: () => Promise<void>;
  browseParentDirectory: () => Promise<void>;
  openEntry: (entry: LogFileEntry) => Promise<void>;
  loadFileMeta: (path?: string) => Promise<void>;
  loadSlice: (offset?: number, length?: number) => Promise<void>;
  navigateSlice: (direction: "prev" | "next", source?: "button" | "wheel" | "keyboard") => Promise<void>;
  handleViewerWheel: (event: any) => void;
  loadTailSlice: (options?: { forceRefresh?: boolean }) => Promise<void>;
  handleBackToBottom: () => Promise<void>;
  loadHeadSlice: () => Promise<void>;
  jumpToSliceRatio: (ratio: number) => Promise<void>;
  commitReaderPosition: (percent: number) => Promise<void>;
  startReaderRailDrag: (clientY: number) => void;
  startViewerOverviewDrag: (clientY: number) => void;
  exportCurrentResults: () => Promise<void>;
  // Derived values (computed internally)
  selectedFileName: string;
  activeFileMeta: LogFileMetaResponse | null;
  activeSliceData: LogSliceResponse | null;
  activeResultTab: ViewerResultTab | null;
  activeViewerMatches: LogSearchResponse["matches"];
  currentLogContent: string;
  viewerLineClickEnabled: boolean;
  canDragReaderPosition: boolean;
};

export function useLogViewer(params: LogViewerParams): LogViewerAPI {
  const { state, setters, refs, callbacks, selectedServer } = params;
  /* 当前检索的停止令牌：stopSearch 置 stopped 后，轮询循环下一拍退出。
     每次新检索换新令牌 —— 并发发起检索时旧循环自动让位，不会误清新任务。 */
  const searchStopTokenRef = useRef<{ stopped: boolean } | null>(null);

  // Derived values — computed here to avoid declaration-order issues in App.tsx
  const selectedFileName = state.filePath ? state.filePath.split("/").pop() ?? state.filePath : "";
  const activeFileMeta = state.fileMeta?.filePath === state.filePath ? state.fileMeta : null;
  const activeSliceData = state.sliceData?.filePath === state.filePath ? state.sliceData : null;
  const activeResultTab = useMemo(
    () => state.resultTabs.find((tab) => tab.id === state.activeViewerTabId) ?? null,
    [state.activeViewerTabId, state.resultTabs]
  );
  const showingPrimaryResults = state.activeViewerTabId === "results-root";
  const activeViewerMatches = activeResultTab?.matches ?? (state.activeViewerTabId === "file" ? state.results?.matches ?? [] : (showingPrimaryResults ? state.results?.matches ?? [] : []));
  const currentFileContent = state.liveFollowEnabled
    ? state.liveFollowContent || state.sliceData?.content || ""
    : state.lineContextState?.content || state.liveFollowContent || state.sliceData?.content || "";
  const currentLogContent = activeResultTab
    ? (state.resultContextMode && activeResultTab.fullContent ? activeResultTab.fullContent : activeResultTab.content)
    : (showingPrimaryResults
      ? (state.resultContextMode && state.results?.contextOutput ? state.results.contextOutput : state.results?.rawOutput || "")
      : currentFileContent);
  const viewerLineClickEnabled = state.activeViewerTabId !== "file" && activeViewerMatches.length > 0;
  const canDragReaderPosition = useMemo(() => {
    if (!activeFileMeta?.size || !activeSliceData) {
      return false;
    }
    return activeFileMeta.size > state.sliceLength;
  }, [activeFileMeta, activeSliceData, state.sliceLength]);

  async function fetchDirectoryListing(targetDirectoryPath: string, targetServerIdOverride?: string) {
    const targetServerId = targetServerIdOverride || state.serverId;
    const isBastionSftp = selectedServer?.connectionKind === "bastion" && looksLikeJumpServer(selectedServer);
    return apiGetDirectoryListing(
      isBastionSftp
        ? { bastionId: targetServerId, directoryPath: targetDirectoryPath }
        : { serverId: targetServerId, directoryPath: targetDirectoryPath }
    );
  }

  async function fetchLogMeta(targetFilePath: string) {
    return apiGetLogMeta(state.serverId, targetFilePath);
  }

  async function fetchLogSlice(targetFilePath: string, targetOffset: number, targetLength: number) {
    return apiGetLogSlice(state.serverId, targetFilePath, targetOffset, targetLength);
  }

  async function fetchLineContext(targetFilePath: string, lineNumber: number, context = 12): Promise<LineContextState> {
    const raw = await apiGetLineContext(state.serverId, targetFilePath, lineNumber, context);
    return { ...raw, sourceLabel: targetFilePath.split("/").pop() || targetFilePath };
  }

  async function warmSlice(targetFilePath: string, targetOffset: number, targetLength: number) {
    return callbacks.warmSliceFromCache(targetFilePath, targetOffset, targetLength, fetchLogSlice);
  }

  function warmNeighborSlices(targetFilePath: string, payload: LogSliceResponse, targetLength: number) {
    callbacks.warmNeighborSlicesFromCache(targetFilePath, payload, targetLength, fetchLogSlice);
  }

  function resolveViewerJumpTarget(lineIndex: number): LogSearchResponse["matches"][number] | null {
    if (!activeViewerMatches.length) return null;
    const lines = currentLogContent.split("\n");
    const rawLine = lines[lineIndex] || "";
    const parsed = rawLine.match(/^\s*(\d+)\s*(?:\||\t)\s?(.*)$/);
    if (parsed) {
      const lineNumber = Number(parsed[1]);
      if (Number.isFinite(lineNumber) && lineNumber > 0) {
        const preview = (parsed[2] || rawLine.trim()).trim();
        const matchedByLineAndPreview = activeViewerMatches.find((match) => {
          if (match.lineNumber !== lineNumber) return false;
          const matchPreview = (match.preview || "").trim();
          return !preview || !matchPreview || preview.includes(matchPreview) || matchPreview.includes(preview);
        });
        const matchedByLine = matchedByLineAndPreview || activeViewerMatches.find((match) => match.lineNumber === lineNumber);
        if (matchedByLine) {
          return { ...matchedByLine, preview: matchedByLine.preview || preview };
        }
        const fallbackSource = activeViewerMatches[0]?.source || state.filePath;
        return fallbackSource ? { source: fallbackSource, lineNumber, preview } : null;
      }
      return null;
    }
    return state.resultContextMode ? null : (activeViewerMatches[lineIndex] || null);
  }

  function appendResultTab(payload: LogSearchResponse, sourceLabel: string, tabLabelOverride?: string) {
    const nextId = `result-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const nextLabel = tabLabelOverride || `结果 ${state.resultTabCounter}`;
    const compactContent = formatSearchViewerContent(payload, undefined);
    const fullContent = formatSearchViewerContent(payload, "contextOutput");
    const nextTab: ViewerResultTab = { id: nextId, label: nextLabel, sourceLabel, content: compactContent, fullContent, matches: payload.matches, commandPreview: payload.commandPreview, strategyLabel: payload.strategyLabel, scopeLabel: payload.scopeLabel, matchCount: payload.matches.length };
    setters.setResultTabs((current: ViewerResultTab[]) => {
      const nextTabs = [...current, nextTab];
      return nextTabs.length > MAX_RESULT_TABS ? nextTabs.slice(nextTabs.length - MAX_RESULT_TABS) : nextTabs;
    });
    setters.setActiveViewerTabId(nextId);
    setters.setResultTabCounter((current: number) => current + 1);
  }

  function replaceLastResultTab(payload: LogSearchResponse) {
    setters.setResultTabs((current: ViewerResultTab[]) => {
      if (current.length === 0) return current;
      const last = current[current.length - 1];
      const compactContent = formatSearchViewerContent(payload, undefined);
      const fullContent = payload.contextOutput || (payload.rawOutput && payload.rawOutput !== compactContent ? payload.rawOutput : undefined);
      const updated: ViewerResultTab = { ...last, content: compactContent, fullContent, matches: payload.matches, commandPreview: payload.commandPreview, strategyLabel: payload.strategyLabel, scopeLabel: payload.scopeLabel, matchCount: payload.matches.length };
      return [...current.slice(0, -1), updated];
    });
  }

  function closeResultTab(tabId: string) {
    setters.setResultTabs((current: ViewerResultTab[]) => {
      const nextTabs = current.filter((tab) => tab.id !== tabId);
      if (state.activeViewerTabId === tabId) {
        const fallback = nextTabs[nextTabs.length - 1];
        setters.setActiveViewerTabId(fallback?.id || (state.filePath ? "file" : ""));
      }
      return nextTabs;
    });
  }

  function focusHighlight(direction: "prev" | "next") {
    const count = state.highlightCount;
    if (!count) return;
    const nextIndex = direction === "next" ? (state.activeHighlightIndex + 1) % count : (state.activeHighlightIndex - 1 + count) % count;
    setters.setActiveHighlightIndex(nextIndex);
    refs.virtualViewerRef.current?.scrollToHighlight(nextIndex);
    callbacks.setActionStatus(`已定位到第 ${nextIndex + 1} 个命中，共 ${count} 个。`);
  }

  function applySlicePayload(payload: LogSliceResponse, options?: { status?: string; activity?: string }) {
    setters.setLineContextState(null);
    setters.setSliceOffset(payload.actualOffset);
    setters.setSliceData({ ...payload });
    setters.setActiveLogView("search");
    setters.setActiveViewerTabId("file");
    /* 实时**已关闭**时的主动换切片（翻页 / 跳头部 / 跳尾部 / 比例跳转）意味着
       「以这份切片为准」：必须同时丢掉上一轮实时跟随冻结的缓冲。
       currentFileContent 里 liveFollowContent 的优先级高于 sliceData.content，
       若不清空，关闭实时后翻页会"点不动"（内容永远是被冻结的实时缓冲）。
       实时仍在进行时不清 —— 那时缓冲是活的，翻页只是临时暂停跟随，
       保留它才能保证「回到底部 / 继续」接得上前文。 */
    if (!state.liveFollowEnabled) {
      callbacks.clearLiveContent();
    }
    if (options?.status) callbacks.setActionStatus(options.status);
    if (options?.activity) callbacks.pushActivity(options.activity);
  }

  async function jumpToSearchMatch(match: LogSearchResponse["matches"][number], source?: LineContextJumpSource) {
    if (!match.source || match.source === "临时结果") {
      callbacks.setActionStatus("当前结果页来自临时筛选，暂时不能直接跳回原日志文件。");
      return;
    }
    const targetFilePath = match.source;
    const requestId = refs.jumpToMatchRequestRef.current + 1;
    refs.jumpToMatchRequestRef.current = requestId;

    setters.setFilePath(targetFilePath);
    setters.setActiveLogView("search");
    setters.setActiveViewerTabId("file");
    setters.setFileMeta(null);
    setters.setLineContextState(null);
    setters.setActiveHighlightIndex(-1);
    callbacks.stopLiveFollow();
    callbacks.setActionStatus(`正在定位第 ${formatNumber(match.lineNumber)} 行附近...`);

    try {
      const contextPayload = await fetchLineContext(targetFilePath, match.lineNumber, Math.max(60, state.contextLines * 4));
      if (refs.jumpToMatchRequestRef.current !== requestId) {
        return;
      }

      setters.setLineContextState({ ...contextPayload, sourceLabel: targetFilePath.split("/").pop() || targetFilePath, jumpSource: source });
      callbacks.setActionStatus(`已定位到第 ${formatNumber(match.lineNumber)} 行附近。`);
      callbacks.pushActivity(`已定位搜索命中：${targetFilePath} 第 ${formatNumber(match.lineNumber)} 行。`);

      void fetchLogMeta(targetFilePath)
        .then((metaPayload) => {
          if (refs.jumpToMatchRequestRef.current !== requestId) {
            return;
          }
          setters.setFileMeta(metaPayload);
        })
        .catch(() => {
          // Metadata is supplemental for jump navigation; ignore late failures here.
        });
    } catch (error) {
      if (refs.jumpToMatchRequestRef.current !== requestId) {
        return;
      }
      const detail = error instanceof Error ? error.message : "未知错误";
      callbacks.setActionStatus(`按行定位失败：${detail}`);
      callbacks.pushActivity(`按行定位失败：${detail}`);
    }
  }

  async function toggleLiveFollow(nextEnabled: boolean) {
    if (!state.filePath.trim()) return;
    if (!nextEnabled) {
      callbacks.stopLiveFollow({ keepContent: true });
      callbacks.showToast("success", "已关闭实时跟随。");
      callbacks.pushActivity(`已关闭实时跟随：${state.filePath}。`);
      return;
    }
    await loadTailSlice();
    callbacks.startLiveFollow(state.filePath, selectedFileName || state.filePath);
  }

  function enterPathbarEditMode(options?: { selectAll?: boolean }) {
    if (!state.serverId) return;
    setters.setShowPathHistory(false);
    setters.setDirectoryInput(state.directoryPath || state.directoryInput || "/");
    setters.setPathbarMode("edit");
    window.setTimeout(() => {
      const input = refs.directoryInputRef.current;
      if (!input) return;
      input.focus();
      if (options?.selectAll) { input.select(); return; }
      const length = input.value.length;
      input.setSelectionRange(length, length);
    }, 0);
  }

  function exitPathbarEditMode() {
    setters.setPathbarMode("browse");
    setters.setDirectoryInput(state.directoryPath || "/");
  }

  function clearViewerSelection() { globalThis.getSelection?.()?.removeAllRanges(); }

  function handleViewerSelectionMouseDown() { setters.setViewerSelMenu(null); }

  /* 计算并弹出「复制」pill（2026-10-16 选区手感修复）。
     clientX/clientY 为 null 时按「选区末行右端」兜底定位 —— 快速拖选时指针可能已移出
     窗口，此时拿不到鼠标坐标，但选区仍在，仍应给出复制入口。 */
  function refreshViewerSelectionMenu(clientX: number | null, clientY: number | null) {
    const container = refs.viewerContentShellRef.current;
    const selection = globalThis.getSelection?.();
    const selectedText = selection ? refs.virtualViewerRef.current?.getSelectionText(selection) || selection.toString() : "";
    const text = selectedText.trim();
    if (!container || !selection || selection.isCollapsed || !text || !((selection.anchorNode && container.contains(selection.anchorNode)) || (selection.focusNode && container.contains(selection.focusNode)))) {
      setters.setViewerSelMenu(null);
      return;
    }
    const rect = container.getBoundingClientRect();
    let baseX = clientX;
    let baseY = clientY;
    /* 指针已越出查看器（快速拖选拖到窗口外 / 拖到工具栏）：坐标贴边会误导位置，
       改用「选区末行右端」兜底定位，pill 落在选区附近。 */
    if (baseX != null && baseY != null && (baseX < rect.left || baseX > rect.right || baseY < rect.top || baseY > rect.bottom)) {
      baseX = null;
      baseY = null;
    }
    if (baseX == null || baseY == null) {
      try {
        const range = selection.getRangeAt(Math.max(0, selection.rangeCount - 1));
        const rects = Array.from(range.getClientRects());
        const last = rects[rects.length - 1] || range.getBoundingClientRect();
        baseX = last.left + Math.min(28, Math.max(0, last.width));
        baseY = last.bottom - 6;
      } catch {
        baseX = rect.left + 48;
        baseY = rect.top + 48;
      }
    }
    const nextX = Math.min(Math.max(8, (baseX as number) - rect.left), Math.max(8, rect.width - 72));
    const nextY = Math.min(Math.max(8, (baseY as number) - rect.top), Math.max(8, rect.height - 44));
    setters.setViewerSelMenu({ x: nextX, y: nextY, text });
  }

  function handleViewerSelectionMouseUp(event: any) {
    window.setTimeout(() => refreshViewerSelectionMenu(event?.clientX ?? null, event?.clientY ?? null), 10);
  }

  /* 窗口外松手补弹（2026-10-16 选区手感修复）：在查看器内按下并拖选后，若把指针拖到
     窗口外/工具栏再松开，容器自身的 onMouseUp 收不到，复制 pill 就永远不弹 ——
     用户表现为"拖快了就选不出复制"。这里在 window 捕获级补一次：仅当事件落在查看器外、
     且查看器内确有选区时才补弹（容器内的松手仍由 onMouseUp 处理，不会重复）。 */
  const refreshSelectionMenuRef = useRef(refreshViewerSelectionMenu);
  refreshSelectionMenuRef.current = refreshViewerSelectionMenu;
  useEffect(() => {
    const onWindowMouseUp = (event: MouseEvent) => {
      const container = refs.viewerContentShellRef.current;
      if (!container) {
        return;
      }
      const target = event.target as Node | null;
      if (target && container.contains(target)) {
        return; // 容器内松手：已由 onMouseUp 处理
      }
      const selection = globalThis.getSelection?.();
      if (!selection || selection.isCollapsed) {
        return;
      }
      const anchorIn = Boolean(selection.anchorNode && container.contains(selection.anchorNode));
      const focusIn = Boolean(selection.focusNode && container.contains(selection.focusNode));
      if (!anchorIn || !focusIn) {
        return;
      }
      const { clientX, clientY } = event;
      window.setTimeout(() => refreshSelectionMenuRef.current(clientX, clientY), 10);
    };
    window.addEventListener("mouseup", onWindowMouseUp, true);
    return () => window.removeEventListener("mouseup", onWindowMouseUp, true);
    /* 依赖用 ref 对象本身（稳定），而非 App 每渲染新建的 refs 字面量对象 ——
       否则 effect 每帧重订阅。逻辑体经 refreshSelectionMenuRef 取最新闭包。 */
  }, [refs.viewerContentShellRef]);

  async function handleCopyViewerSelection() {
    const selection = globalThis.getSelection?.();
    const selectedText = selection ? refs.virtualViewerRef.current?.getSelectionText(selection) || selection.toString() : "";
    const text = selectedText.trim() ? selectedText : state.viewerSelMenu?.text;
    if (!text) return;
    try {
      await copyText(text);
      callbacks.setActionStatus("已复制选中文本。");
      callbacks.showToast("success", "已复制选中文本");
    } catch (error) {
      const detail = error instanceof Error ? error.message : "未知错误";
      callbacks.setActionStatus(`复制失败：${detail}`);
      callbacks.showToast("error", `复制失败：${detail}`);
    } finally { clearViewerSelection(); setters.setViewerSelMenu(null); }
  }

  function openContextMenu(entry: LogFileEntry, x: number, y: number) {
    /* 定位交给 FileContextMenu 按真实尺寸量测后再翻转/收敛。
       这里刻意不做「按估算高度预先 clamp」——文件菜单实际 11 项（真实高度约 340~400px），
       而原估算 260/190 远小于真实值：先把 y 夹到一个「看似安全」的位置，组件内再量测时
       基准已经被压变形，贴底右键仍旧越界（用户反馈的遮盖问题根因）。
       保留原始鼠标坐标，尺寸相关判断只由一处负责。 */
    callbacks.setContextMenu({ x, y, entry });
  }

  async function runSearch() {
    const normalizedInput = normalizeSearchInput(state.keywordInput);
    // phrase 模式整句成词（不按逗号拆），any/all 才拆多词；详见 resolveSearchTerms
    const normalizedTerms = resolveSearchTerms(state.keywordInput, state.keywordMode);
    if (!normalizedInput || !normalizedTerms.length) { callbacks.setActionStatus("先输入关键字再搜索。"); return; }
    const excludeTerms = parseKeywordTerms(state.excludeInput);
    if (state.activeViewerTabId !== "file" && activeResultTab) {
      const localResult = activeResultTab.matches.length
        ? searchWithinMatches(activeResultTab.matches, state.keywordMode, normalizedTerms, state.useRegex, state.contextLines, excludeTerms)
        : searchWithinContent(activeResultTab.content, state.keywordMode, normalizedTerms, state.useRegex, state.contextLines, excludeTerms);
      setters.setResults(localResult);
      appendResultTab(localResult, activeResultTab.sourceLabel);
      setters.setActiveLogView("search");
      callbacks.setActionStatus(`已在 ${activeResultTab.label} 内继续筛选，命中 ${localResult.matches.length} 行。`);
      callbacks.pushActivity(`结果页继续筛选完成：${activeResultTab.label} / 命中 ${localResult.matches.length} 行。`);
      return;
    }
    // Multi-file search mode
    if (state.multiFileMode) {
      const startedAt = Date.now();
      setters.setSearchStartedAt(startedAt);
      setters.setIsBusy(true);
      callbacks.setActionStatus("正在跨文件检索...");
      setters.setSearchTask(null);
      setters.setResults(null);
      try {
        const multiResult = await apiMultiFileSearch({
          serverId: state.serverId,
          directoryPath: state.directoryPath || state.filePath,
          filePattern: state.filePattern || "*.log",
          keyword: normalizedInput,
          keywordTerms: normalizedTerms,
          keywordMode: state.keywordMode,
          excludeTerms: excludeTerms.length ? excludeTerms : undefined,
          startDate: state.startDate,
          endDate: state.endDate,
          startTime: state.startTime,
          endTime: state.endTime,
          useRegex: state.useRegex
        });
        const searchResponse: LogSearchResponse = {
          matches: multiResult.matches,
          rawOutput: multiResult.matches.map((m) => `${m.source}:${m.lineNumber}:${m.preview}`).join("\n"),
          truncated: false,
          commandPreview: multiResult.commandPreview || "",
          strategyLabel: "多文件搜索",
          scopeLabel: multiResult.scopeLabel || ""
        };
        setters.setResults(searchResponse);
        appendResultTab(searchResponse, `${state.directoryPath} (${multiResult.scannedFiles} 文件)`);
        setters.setActiveLogView("search");
        pushSearchHistory(normalizedInput);
        callbacks.setActionStatus(`跨文件检索完成，${multiResult.matchedFiles} 个文件命中 ${multiResult.matches.length} 行。`);
        callbacks.pushActivity(`多文件搜索完成：${multiResult.matchedFiles} 文件 / ${multiResult.matches.length} 行`);
      } catch (error) {
        const detail = error instanceof Error ? error.message : "未知错误";
        callbacks.setActionStatus(`多文件搜索失败：${detail}`);
        callbacks.showToast("error", `多文件搜索失败：${detail}`);
        callbacks.pushActivity(`多文件搜索失败：${detail}`);
      } finally { setters.setIsBusy(false); setters.setSearchStartedAt(null); }
      return;
    }
    const startedAt = Date.now();
    setters.setSearchStartedAt(startedAt);
    setters.setIsBusy(true);
    callbacks.setActionStatus("正在检索远程日志...");
    setters.setSearchTask(null);
    setters.setResults(null);
    const stopToken = { stopped: false };
    searchStopTokenRef.current = stopToken;
    let currentTask: LogSearchTaskResponse | null = null;
    try {
      const primaryKeyword = normalizedTerms[0] || "";
      currentTask = await apiCreateSearchTask({ serverId: state.serverId, filePath: state.filePath, keyword: primaryKeyword, keywordTerms: normalizedTerms, keywordMode: state.keywordMode, excludeTerms: excludeTerms.length ? excludeTerms : undefined, startDate: state.startDate, endDate: state.endDate, startTime: state.startTime, endTime: state.endTime, contextLines: state.contextLines, useRegex: state.useRegex });
      setters.setSearchTask(currentTask);
      setters.setActiveLogView("search");
      callbacks.pushActivity(`搜索任务已启动：${currentTask.strategyLabel || "分片扫描"} / ${currentTask.scopeLabel || state.filePath}`);
      let quickResultShown = false;
      let quickResultMatchCount = -1;
      /* 已收到的结果版本号：轮询时带给服务端，版本不变就不会重复下发命中列表 */
      let lastResultVersion = typeof currentTask.resultVersion === "number" ? currentTask.resultVersion : -1;
      while (currentTask.status === "queued" || currentTask.status === "running") {
        if (searchStopTokenRef.current !== stopToken || stopToken.stopped) break;
        await new Promise((resolve) => window.setTimeout(resolve, 450));
        if (searchStopTokenRef.current !== stopToken || stopToken.stopped) break;
        const polled = await apiPollSearchTask(currentTask.taskId, lastResultVersion);
        if (typeof polled.resultVersion === "number") lastResultVersion = polled.resultVersion;
        /* 服务端按版本号省略结果体时，沿用上一拍的任务快照，避免把已有结果清空 */
        currentTask = polled.result || polled.quickResult
          ? polled
          : { ...polled, result: currentTask.result, quickResult: currentTask.quickResult };
        setters.setSearchTask(currentTask);
        /*
         * 首批结果只在「确有命中」时展示（2026-11-19 修正）。
         *
         * 此前只要 quickResult 存在就无条件 setResults，于是首批快搜 0 命中时，
         * 界面会在全文扫描仍在进行（顶部仍显示「检索中」）的同时弹出
         * 「没有匹配的日志」——两个状态互相矛盾，用户会误以为检索已失败。
         *
         * 首批结果只是「预览」，它的 0 命中不代表全文没有命中：
         * 首批只扫前 512KB + 末尾 5MB，中间 11GB 尚未扫描。
         */
        const hasQuickHits = Boolean(currentTask.quickResult && currentTask.quickResult.matches.length > 0);
        if (hasQuickHits && currentTask.quickResult && currentTask.quickResult.matches.length !== quickResultMatchCount) {
          quickResultMatchCount = currentTask.quickResult.matches.length;
          setters.setResults(currentTask.quickResult);
          if (quickResultShown) {
            replaceLastResultTab(currentTask.quickResult);
          } else {
            quickResultShown = true;
            appendResultTab(currentTask.quickResult, selectedFileName || state.filePath || "当前文件");
          }
          callbacks.setActionStatus(`已先返回 ${currentTask.quickResult.matches.length} 条命中，全文扫描继续中...`);
          callbacks.pushActivity(`搜索首批结果：命中 ${currentTask.quickResult.matches.length} 行，全文扫描继续中...`);
        } else if (!hasQuickHits && currentTask.progressPhase === "full_scan") {
          /* 首批无命中、全文仍在扫描：明确告知「还在扫」，不要下「没有匹配」的结论 */
          callbacks.setActionStatus("首批快速预览未命中，正在扫描全文...");
        }
      }
      /* 被更新的检索取代：什么都不写，避免覆盖新检索的任务态 */
      if (searchStopTokenRef.current !== stopToken) return;
      if (stopToken.stopped) {
        setters.setSearchTask(null);
        callbacks.setActionStatus("已停止检索。");
        callbacks.pushActivity("检索已手动停止，已返回的快搜结果保留在页签中。");
        return;
      }
      if (!currentTask) return;
      if (currentTask.status === "failed") throw new Error(currentTask.errorMessage || "搜索任务失败");
      /* 兜底：若最后一拍因版本号相同被省略了结果体（服务端未下发 result），
         完成态必须补拉一次，否则会拿到空结果。 */
      if (!currentTask.result) {
        currentTask = await apiPollSearchTask(currentTask.taskId);
        setters.setSearchTask(currentTask);
      }
      const finalResult = currentTask.result || null;
      setters.setResults(finalResult);
      if (finalResult) { quickResultShown ? replaceLastResultTab(finalResult) : appendResultTab(finalResult, selectedFileName || state.filePath || "当前文件"); }
      pushSearchHistory(normalizedInput);
      /* 命中数用服务端总量（matchCount），保留行数可能因上限而少于总量 */
      const totalHits = Math.max(currentTask.matchCount || 0, finalResult?.matches.length ?? 0);
      const shownHits = finalResult?.matches.length ?? 0;
      const truncationHint = finalResult?.truncated && totalHits > shownHits
        ? `（已显示前 ${shownHits} 条，请收窄条件查看其余）`
        : "";
      callbacks.setActionStatus(`检索完成，命中 ${totalHits} 行${truncationHint}。`);
      callbacks.pushActivity(`检索完成：${selectedServer?.name || state.serverId} / ${state.filePath} / 命中 ${totalHits} 行。`);
      if (truncationHint) {
        callbacks.showToast("success", `命中 ${totalHits} 行，结果过大仅保留前 ${shownHits} 条${truncationHint}`);
      }
    } catch (error) {
      const detail = error instanceof Error ? error.message : "未知错误";
      /* 轮询中途死掉（网关重启后任务 404 / 网络闪断）时任务停在最后一张
         queued/running 快照，isWorkspaceSwitchLocked 会据此永锁工作区切换 ——
         就地落 failed 释放锁；已返回的快搜结果页签保留。 */
      if (currentTask && (currentTask.status === "queued" || currentTask.status === "running")) {
        setters.setSearchTask({ ...currentTask, status: "failed", errorMessage: detail });
      }
      callbacks.setActionStatus(`检索失败：${detail}`);
      callbacks.showToast("error", `检索失败：${detail}`);
      callbacks.pushActivity(`检索失败：${detail}`);
    } finally { setters.setIsBusy(false); setters.setSearchStartedAt(null); }
  }

  /* 手动停止检索：立即释放 isBusy/searchStartedAt 并清掉任务态（解除工作区切换锁），
     轮询循环下一拍检测到令牌后退出；已返回的快搜结果页签保留。 */
  function stopSearch() {
    const token = searchStopTokenRef.current;
    if (token) token.stopped = true;
    setters.setSearchStartedAt(null);
    setters.setIsBusy(false);
    setters.setSearchTask(null);
    callbacks.setActionStatus("已停止检索。");
    callbacks.pushActivity("检索已手动停止。");
  }

  async function browseLogFiles(nextDirectoryPath?: string, options?: { manual?: boolean; silent?: boolean; serverId?: string }): Promise<string | null> {
    /* targetServerId：静默刷新（上传/下载完成后回刷目录）可能发生在这台服务器
       已经切走之后。此时只允许刷新「仍在当前服务器」的列表，否则会把旧服务器
       的目录结果（条目大小/修改时间）写进新服务器的全局 fileEntries —— 正是
       用户反馈「切 tab 后修改时间被带过来，手动刷新才对」的根因。 */
    const targetServerId = options?.serverId || state.serverId;
    if (!targetServerId) return null;
    const isSameServer = () => (refs.serverIdRef?.current ?? state.serverId) === targetServerId;
    /* 只在本台服务器仍是当前服务器时才动全局 loading 态；切走后的静默回刷
       不应改写新服务器的 spinner。 */
    const ownsUi = isSameServer();
    if (ownsUi) setters.setIsDirectoryLoading(true);
    let openedPath: string | null = null;
    const readDirectory = async () => {
      const payload = await fetchDirectoryListing(nextDirectoryPath || state.directoryPath || "/", targetServerId);
      callbacks.stopLiveFollow();
      /* 切走之后的静默回刷：拿到结果也不再写全局 UI 状态（避免污染新服务器），
         仅返回路径。手动/当前服务器的刷新照常写入。 */
      if (!isSameServer()) {
        openedPath = payload.directoryPath;
        return;
      }
      setters.setShowPathHistory(false);
      setters.setShowTransferHistory(false);
      openedPath = payload.directoryPath;
      setters.setDirectoryPath(payload.directoryPath);
      setters.setDirectoryInput(payload.directoryPath);
      setters.setPathbarMode("browse");
      setters.setSelectedFilePaths([]);
      setters.setBatchMoveDialog(null);
      setters.setFileEntries(payload.entries);
      setters.setActiveLogView("files");
      rememberDirectoryIfUseful(targetServerId, payload.directoryPath, payload.entries.length);
      pushDirectoryHistory(targetServerId, payload.directoryPath);
      if (!options?.silent) {
        callbacks.setActionStatus(`目录读取完成，共 ${payload.entries.length} 项。`);
        callbacks.pushActivity(`已打开目录：${payload.directoryPath}，共 ${payload.entries.length} 项。`);
      }
    };
    const task = options?.silent
      ? readDirectory()
      : callbacks.withBusy("正在读取远程目录...", readDirectory);
    await task.finally(() => {
      if (ownsUi && isSameServer()) setters.setIsDirectoryLoading(false);
    });
    return openedPath;
  }

  async function commitDirectoryPath(nextDirectoryPath?: string) {
    if (!state.serverId) return;
    const targetDirectory = nextDirectoryPath?.trim() || state.directoryInput.trim() || state.directoryPath || "/";
    await browseLogFiles(targetDirectory, { manual: true });
  }

  async function openDirectoryFromInput() {
    if (!state.serverId) return;
    await commitDirectoryPath(state.directoryInput);
  }

  async function browseParentDirectory() {
    if (!state.serverId) return;
    await commitDirectoryPath(getParentDirectoryPath(state.directoryPath || state.directoryInput || "/"));
  }

  async function openEntry(entry: LogFileEntry) {
    if (entry.kind === "directory") { await browseLogFiles(entry.path, { manual: true }); return; }
    const requestId = refs.openFileRequestRef.current + 1;
    refs.openFileRequestRef.current = requestId;
    callbacks.stopLiveFollow();
    setters.setFilePath(entry.path);
    callbacks.resetFileReaderState();
    setters.setShowFileTools(false);
    setters.setActiveViewerTabId("file");
    setters.setActiveLogView("search");
    setters.setFileLoadingName(entry.name);
    callbacks.pushActivity(`已选择日志文件：${entry.path}`);
    setters.setIsBusy(true);
    callbacks.setActionStatus("正在打开日志文件...");
    try {
      const lowerName = entry.name.toLowerCase();
      const shouldOpenAtTail = lowerName.endsWith(".log") || lowerName.endsWith(".out");
      if (shouldOpenAtTail) {
        refs.sliceScrollAnchorRef.current = "bottom";
      }
      const effectiveLength = state.sliceLengthMode === "auto" ? computeAutoSliceLength(0) : state.sliceLength;
      const slicePayload = await fetchLogSlice(entry.path, -1, effectiveLength);
      if (refs.openFileRequestRef.current !== requestId || slicePayload.filePath !== entry.path) return;
      const derivedSize = slicePayload.fileSize ?? (slicePayload.actualOffset + slicePayload.actualLength);
      setters.setFileMeta({ filePath: entry.path, size: derivedSize, modifiedTime: slicePayload.modifiedTime ?? new Date().toISOString(), readable: true, encodingHint: "utf-8" });
      const realEffectiveLength = state.sliceLengthMode === "auto" ? computeAutoSliceLength(derivedSize) : state.sliceLength;
      if (state.sliceLengthMode === "auto" && realEffectiveLength !== state.sliceLength) setters.setSliceLength(realEffectiveLength);
      callbacks.cacheSlicePayload(slicePayload, slicePayload.actualOffset, realEffectiveLength);
      warmNeighborSlices(entry.path, slicePayload, realEffectiveLength);
      refs.sliceRequestRef.current += 1;
      setters.setSliceOffset(slicePayload.actualOffset);
      setters.setSliceData(slicePayload);
      setters.setFileLoadingName("");
      callbacks.setActionStatus(`已打开 ${entry.name}，尾部切片已加载。`);
      callbacks.pushActivity(`已打开日志文件：${entry.path}，尾部 ${formatBytes(slicePayload.actualLength)} 已显示。`);
      if (shouldOpenAtTail) {
        callbacks.scrollViewerToBottom();
        window.setTimeout(callbacks.scrollViewerToBottom, 80);
        window.setTimeout(callbacks.scrollViewerToBottom, 180);
        callbacks.startLiveFollow(entry.path, entry.name);
      }
    } catch (error) {
      const detail = error instanceof Error ? error.message : "未知错误";
      callbacks.setActionStatus(`打开失败：${detail}`);
      callbacks.pushActivity(`打开失败：${detail}`);
      callbacks.showToast("error", `打开失败：${detail}`);
    } finally { setters.setIsBusy(false); setters.setFileLoadingName(""); }
  }

  async function loadFileMeta(targetFilePath?: string) {
    const nextFilePath = targetFilePath || state.filePath;
    if (!nextFilePath.trim()) return;
    await callbacks.withBusy("正在读取日志元信息...", async () => {
      const payload = await fetchLogMeta(nextFilePath);
      if (payload.filePath !== nextFilePath) return;
      setters.setFileMeta(payload);
      callbacks.setActionStatus(`已读取元信息，文件大小 ${formatBytes(payload.size)}。`);
      callbacks.pushActivity(`已读取元信息：${payload.filePath}，大小 ${formatBytes(payload.size)}。`);
    });
  }

  async function loadSlice(targetOffset = state.sliceOffset, targetLength = state.sliceLength) {
    const targetFilePath = state.filePath;
    if (!targetFilePath.trim()) return;
    const cachedPayload = callbacks.getCachedSlice(targetFilePath, targetOffset, targetLength);
    if (cachedPayload) {
      applySlicePayload(cachedPayload, { status: `已从缓存切换，偏移 ${formatNumber(cachedPayload.actualOffset)}。`, activity: `已命中缓存切片：偏移 ${formatNumber(cachedPayload.actualOffset)}。` });
      warmNeighborSlices(targetFilePath, cachedPayload, targetLength);
      return;
    }
    const requestId = refs.sliceRequestRef.current + 1;
    refs.sliceRequestRef.current = requestId;
    await callbacks.withBusy("正在按切片读取日志...", async () => {
      const payload = await fetchLogSlice(targetFilePath, targetOffset, targetLength);
      if (refs.sliceRequestRef.current !== requestId || payload.filePath !== targetFilePath) return;
      callbacks.cacheSlicePayload(payload, targetOffset, targetLength);
      warmNeighborSlices(targetFilePath, payload, targetLength);
      applySlicePayload(payload, { status: `切片加载完成，偏移 ${formatNumber(payload.actualOffset)}，返回 ${formatBytes(payload.actualLength)}。`, activity: `切片读取完成：偏移 ${formatNumber(payload.actualOffset)}，长度 ${formatBytes(payload.actualLength)}。` });
    });
  }

  async function navigateSlice(direction: "prev" | "next", source: "button" | "wheel" | "keyboard" = "button") {
    if (!state.filePath.trim() || state.isBusy) return;
    if (state.liveFollowEnabled && !state.liveFollowPaused) { setters.setLiveFollowPaused(true); callbacks.pushActivity(`翻页浏览中，实时跟随已暂停。滚到底部可恢复。`); }
    /* 滚轮翻页锁在 await 后必释放（2026-10-12）：锁本意在切片加载期间抑制后续滚轮，
       但若请求被更新的请求接管（requestId 变化）或失败，sliceData 不变 → 依赖 sliceData
       的 effect 不触发 → 锁永久卡死、滚轮翻页彻底失效。故在 finally 里无条件释放。 */
    const isWheel = source === "wheel";
    try {
      if (direction === "prev") {
        if (state.sliceOffset <= 0 || state.sliceData?.isStart) return;
        refs.sliceScrollAnchorRef.current = "bottom";
        if (isWheel) refs.wheelSliceLockRef.current = true;
        await loadSlice(Math.max(0, state.sliceOffset - state.sliceLength), state.sliceLength);
        return;
      }
      if (state.sliceData?.isEnd) return;
      refs.sliceScrollAnchorRef.current = "top";
      if (isWheel) refs.wheelSliceLockRef.current = true;
      await loadSlice(state.sliceData?.nextOffset ?? state.sliceOffset + state.sliceLength, state.sliceLength);
    } finally {
      if (isWheel) {
        refs.wheelSliceLockRef.current = false;
      }
    }
  }

  function handleViewerWheel(event: any) {
    if (state.activeLogView !== "search" || state.activeViewerTabId !== "file" || !state.filePath.trim() || state.isBusy || refs.wheelSliceLockRef.current) return;
    const scrollState = refs.virtualViewerRef.current?.getScrollState();
    if (!scrollState) return;
    const { scrollTop, scrollHeight, clientHeight } = scrollState;
    const maxScrollTop = Math.max(0, scrollHeight - clientHeight);
    const direction = event.deltaY < 0 && scrollTop <= 4 && state.sliceOffset > 0 && !state.sliceData?.isStart
      ? "prev"
      : event.deltaY > 0 && scrollTop >= maxScrollTop - 4 && !state.sliceData?.isEnd
        ? "next"
        : null;
    if (!direction) {
      refs.wheelSliceIntentRef.current = null;
      return;
    }

    const now = Date.now();
    const previous = refs.wheelSliceIntentRef.current;
    const count = previous?.direction === direction && now - previous.at < 900 ? previous.count + 1 : 1;
    refs.wheelSliceIntentRef.current = { direction, count, at: now };
    if (count < 2) {
      callbacks.setActionStatus(direction === "prev" ? "已到当前片段顶部，再向上滚动加载上一段。" : "已到当前片段底部，再向下滚动加载下一段。");
      return;
    }
    refs.wheelSliceIntentRef.current = null;
    void navigateSlice(direction, "wheel");
  }

  async function loadTailSlice(options?: { forceRefresh?: boolean; optimisticHide?: boolean; manual?: boolean }) {
    const targetFilePath = state.filePath;
    if (!targetFilePath.trim()) return;
    refs.sliceScrollAnchorRef.current = "bottom";
    const meta = activeFileMeta;
    const cachedTailOffset = meta ? Math.max(0, meta.size - state.sliceLength) : null;
    if (!options?.forceRefresh && meta && cachedTailOffset !== null) {
      const cachedPayload = callbacks.getCachedSlice(targetFilePath, cachedTailOffset, state.sliceLength);
      if (cachedPayload) {
        applySlicePayload(cachedPayload, { status: `已跳转到文件尾部，当前偏移 ${formatNumber(cachedPayload.actualOffset)}。`, activity: `已跳转文件尾部：${targetFilePath}。` });
        warmNeighborSlices(targetFilePath, cachedPayload, state.sliceLength);
        callbacks.scrollViewerToBottom({ optimisticHide: options?.optimisticHide, manual: options?.manual });
        window.setTimeout(() => callbacks.scrollViewerToBottom({ optimisticHide: options?.optimisticHide, manual: options?.manual }), 80);
        window.setTimeout(() => callbacks.scrollViewerToBottom({ optimisticHide: options?.optimisticHide, manual: options?.manual }), 180);
        return;
      }
    }
    const requestId = refs.sliceRequestRef.current + 1;
    refs.sliceRequestRef.current = requestId;
    await callbacks.withBusy("正在定位文件尾部切片...", async () => {
      const resolvedMeta = (activeFileMeta?.filePath === targetFilePath ? activeFileMeta : null) ?? (await (async () => { const payload = await fetchLogMeta(targetFilePath); if (payload.filePath !== targetFilePath || refs.sliceRequestRef.current !== requestId) return null; setters.setFileMeta(payload); return payload; })());
      if (!resolvedMeta) return;
      const nextOffset = Math.max(0, resolvedMeta.size - state.sliceLength);
      const payload = await fetchLogSlice(targetFilePath, nextOffset, state.sliceLength);
      if (refs.sliceRequestRef.current !== requestId || payload.filePath !== targetFilePath) return;
      callbacks.cacheSlicePayload(payload, nextOffset, state.sliceLength);
      warmNeighborSlices(targetFilePath, payload, state.sliceLength);
      applySlicePayload(payload, { status: `已跳转到文件尾部，当前偏移 ${formatNumber(payload.actualOffset)}。`, activity: `已跳转文件尾部：${targetFilePath}。` });
      callbacks.scrollViewerToBottom({ optimisticHide: options?.optimisticHide, manual: options?.manual });
      window.setTimeout(() => callbacks.scrollViewerToBottom({ optimisticHide: options?.optimisticHide, manual: options?.manual }), 80);
      window.setTimeout(() => callbacks.scrollViewerToBottom({ optimisticHide: options?.optimisticHide, manual: options?.manual }), 180);
    });
  }

  async function handleBackToBottom() {
    /* 第一优先：先给反馈再干活（2026-10-30 用户反馈「点了跟没反馈一样」）。
       旧实现把首滚放在 await loadTailSlice 之后 —— 切尾部切片要走一次网络请求，
       那几百毫秒里按钮一动不动，用户以为没点上就又点一次。
       现在进函数第一件事就是标「跳转中」+ 立即滚一帧，请求回来后再收敛。 */
    const shouldResumeLiveFollow = state.liveFollowEnabled && state.liveFollowPaused;
    const isFileView = state.activeViewerTabId === "file";
    refs.sliceScrollAnchorRef.current = "bottom";
    callbacks.scrollViewerToBottom({ optimisticHide: false, manual: true });
    if (isFileView) {
      const tailOffset = activeFileMeta ? Math.max(0, activeFileMeta.size - state.sliceLength) : null;
      const alreadyTailSlice = Boolean(activeSliceData?.isEnd || (tailOffset !== null && state.sliceOffset >= Math.max(0, tailOffset - 8)));
      if (alreadyTailSlice) {
        callbacks.setActionStatus("已回到底部。");
      } else {
        await loadTailSlice({ forceRefresh: true, optimisticHide: false, manual: true });
      }
    }
    if (shouldResumeLiveFollow) {
      setters.setLiveFollowPaused(false);
    }
    /* 手动到底重做（2026-10-30 用户反馈「有时慢 / 要点好几次 / 有时不管用」）：
       1) 弱三连滚（0/40/120ms 强滚，总窗口 ~150ms）换成收敛式重钉 settleScrollTo("bottom")
          —— 与翻页落点同一实现：逐帧钉底直到真正贴底（或帧数上限），期间用户滚动立即让位。
          旧窗口扛不住实时模式（每 100ms 追加一批 + 未测量行高，落点常在半途），
          900ms 抑制窗一过 nearBottom 回调还会把跟随重新暂停 —— 表现即「慢 / 点几次 / 没反应」。
       2) optimisticHide:false —— 按钮保持可见直到真正贴底；没到底就能继续点，
          每次点击都是新一轮收敛（旧实现点了按钮就消失，落空后只能手动滚动找回按钮）。
       3) manual:true —— 开 1200ms 点击优先窗：窗口内 nearBottom=false 被吞掉并立即补钉，
          跟随不会因中途那次「还没贴底」的上报被重新暂停（这才是「点了没反应」的主因）。 */
    callbacks.scrollViewerToBottom({ optimisticHide: false, manual: true });
    /* graceMs: 420 —— 点完那一刻手常还搭在滚轮/触控板上，默认 150ms 宽限会被
       残留 wheel 事件立刻取消重钉（表现就是"点了没反应"）。手动路径放宽到 420ms。 */
    refs.virtualViewerRef.current?.settleScrollTo("bottom", { graceMs: 420 });
  }

  async function loadHeadSlice() {
    const targetFilePath = state.filePath;
    if (!targetFilePath.trim()) return;
    refs.sliceScrollAnchorRef.current = "top";
    if (state.liveFollowEnabled) setters.setLiveFollowPaused(true);
    const cachedPayload = callbacks.getCachedSlice(targetFilePath, 0, state.sliceLength);
    if (cachedPayload) { applySlicePayload(cachedPayload, { status: "已跳转到文件头部。", activity: `已跳转文件头部：${targetFilePath}。` }); warmNeighborSlices(targetFilePath, cachedPayload, state.sliceLength); return; }
    const requestId = refs.sliceRequestRef.current + 1;
    refs.sliceRequestRef.current = requestId;
    await callbacks.withBusy("正在定位文件头部切片...", async () => {
      const payload = await fetchLogSlice(targetFilePath, 0, state.sliceLength);
      if (refs.sliceRequestRef.current !== requestId || payload.filePath !== targetFilePath) return;
      callbacks.cacheSlicePayload(payload, 0, state.sliceLength);
      warmNeighborSlices(targetFilePath, payload, state.sliceLength);
      applySlicePayload(payload, { status: "已跳转到文件头部。", activity: `已跳转文件头部：${targetFilePath}。` });
    });
  }

  async function jumpToSliceRatio(ratio: number) {
    const targetFilePath = state.filePath;
    if (!targetFilePath.trim()) return;
    refs.sliceScrollAnchorRef.current = "top";
    if (state.liveFollowEnabled) setters.setLiveFollowPaused(true);
    const directMeta = activeFileMeta?.filePath === targetFilePath ? activeFileMeta : null;
    if (directMeta) {
      const targetOffset = clampSliceStart(directMeta.size, Math.floor(directMeta.size * ratio), state.sliceLength);
      const cachedPayload = callbacks.getCachedSlice(targetFilePath, targetOffset, state.sliceLength);
      if (cachedPayload) { applySlicePayload(cachedPayload, { status: `已跳转到 ${formatPercent(ratio * 100)} 附近，当前偏移 ${formatNumber(cachedPayload.actualOffset)}。`, activity: `已跳转日志位置：${formatPercent(ratio * 100)} / ${targetFilePath}。` }); warmNeighborSlices(targetFilePath, cachedPayload, state.sliceLength); return; }
    }
    const requestId = refs.sliceRequestRef.current + 1;
    refs.sliceRequestRef.current = requestId;
    await callbacks.withBusy("正在按位置跳转日志...", async () => {
      const meta = (activeFileMeta?.filePath === targetFilePath ? activeFileMeta : null) ?? (await (async () => { const payload = await fetchLogMeta(targetFilePath); if (payload.filePath !== targetFilePath || refs.sliceRequestRef.current !== requestId) return null; setters.setFileMeta(payload); return payload; })());
      if (!meta) return;
      const targetOffset = clampSliceStart(meta.size, Math.floor(meta.size * ratio), state.sliceLength);
      const payload = await fetchLogSlice(targetFilePath, targetOffset, state.sliceLength);
      if (refs.sliceRequestRef.current !== requestId || payload.filePath !== targetFilePath) return;
      callbacks.cacheSlicePayload(payload, targetOffset, state.sliceLength);
      warmNeighborSlices(targetFilePath, payload, state.sliceLength);
      applySlicePayload(payload, { status: `已跳转到 ${formatPercent(ratio * 100)} 附近，当前偏移 ${formatNumber(payload.actualOffset)}。`, activity: `已跳转日志位置：${formatPercent(ratio * 100)} / ${targetFilePath}。` });
    });
  }

  async function commitReaderPosition(nextPercent: number) {
    setters.setReaderPositionDragging(false);
    if (refs.readerDraftFrameRef.current !== null) { window.cancelAnimationFrame(refs.readerDraftFrameRef.current); refs.readerDraftFrameRef.current = null; }
    if (!canDragReaderPosition) { setters.setReaderPositionDraft(0); setters.setReaderPreviewContent(""); setters.setReaderPreviewOffset(null); setters.setReaderPreviewLoading(false); return; }
    const normalizedPercent = Math.max(0, Math.min(100, nextPercent));
    setters.setReaderPositionDraft(normalizedPercent);
    setters.setReaderPreviewContent("");
    setters.setReaderPreviewOffset(null);
    setters.setReaderPreviewLoading(false);
    refs.sliceScrollAnchorRef.current = "top";
    await jumpToSliceRatio(normalizedPercent / 100);
  }

  function startReaderRailDrag(clientY: number) {
    if (!canDragReaderPosition || state.isBusy) return;
    const rail = refs.readerRailRef.current;
    if (!rail) return;
    const rect = rail.getBoundingClientRect();
    if (!rect.height) return;
    const nextPercent = clampPercent(((clientY - rect.top) / rect.height) * 100);
    setters.setReaderPositionDragging(true);
    setters.setReaderPreviewLoading(false);
    setters.setReaderPositionDraft(nextPercent);
  }

  function startViewerOverviewDrag(clientY: number) {
    const rail = refs.viewerOverviewRailRef.current;
    if (!rail) return;
    const rect = rail.getBoundingClientRect();
    if (!rect.height) return;
    const nextPercent = clampPercent(((clientY - rect.top) / rect.height) * 100);
    setters.setViewerOverviewDragging(true);
    setters.setViewerOverviewDraft(nextPercent);
    if (state.viewerOverviewTotalLines) {
      const targetLine = Math.round((nextPercent / 100) * Math.max(0, state.viewerOverviewTotalLines - 1));
      refs.virtualViewerRef.current?.scrollToLine(targetLine, "auto");
    }
  }

  async function exportCurrentResults() {
    const exportContent = activeResultTab?.content || (state.results ? state.results.rawOutput : "");
    if (!exportContent) return;
    await downloadTextFile(exportContent, `server-log-console/检索结果-${Date.now()}.log`);
    callbacks.setActionStatus("当前结果页已触发下载。");
    callbacks.pushActivity("已触发当前结果页下载。");
  }

  return {
    fetchDirectoryListing, fetchLogMeta, fetchLogSlice, fetchLineContext, warmSlice, warmNeighborSlices,
    resolveViewerJumpTarget, appendResultTab, replaceLastResultTab, closeResultTab, focusHighlight, applySlicePayload,
    jumpToSearchMatch, toggleLiveFollow, enterPathbarEditMode, exitPathbarEditMode, clearViewerSelection,
    handleViewerSelectionMouseDown, handleViewerSelectionMouseUp, handleCopyViewerSelection, openContextMenu,
    runSearch, stopSearch, browseLogFiles, commitDirectoryPath, openDirectoryFromInput, browseParentDirectory,
    openEntry, loadFileMeta, loadSlice, navigateSlice, handleViewerWheel, loadTailSlice,
    handleBackToBottom, loadHeadSlice, jumpToSliceRatio, commitReaderPosition, startReaderRailDrag,
    startViewerOverviewDrag, exportCurrentResults,
    selectedFileName, activeFileMeta, activeSliceData, activeResultTab, activeViewerMatches, currentLogContent, viewerLineClickEnabled, canDragReaderPosition,
  };
}
