import type {
  FinalShellImportResponse,
  FinalShellSettingsResponse,
  ImportApplyRequest,
  ImportApplyResponse,
  FileTreeResponse,
  ImportPreviewResponse,
  JumpServerAssetSearchResponse,
  LogFileListResponse,
  LogFileMetaResponse,
  LogLineContextResponse,
  LogSearchTaskResponse,
  LogSliceResponse,
  ManualServerUpsertRequest,
  ManualServerUpsertResponse,
  MultiFileLogSearchResponse,
  SshTunnelRequest,
  SshTunnelResponse,
  SshTunnelListResponse,
  BatchCommandRequest,
  BatchCommandResponse,
  ServerConnectionTestResponse,
  ServerDraftConnectionTestRequest,
  ServerDraftConnectionTestResponse,
  SecurityStatusResponse,
  ServerCredentialSecret,
  ServerCredentialStatus,
  ServerRouteConfig,
  ServerDiagnosticsResponse,
  ServerSystemProfileResponse,
  ServerSummary
} from "@server-log-console/shared";

import { readGatewayConfig, writeGatewayConfig } from "./storage.js";

const runtimeOrigin = globalThis.location?.origin ?? "";
export const DEFAULT_GATEWAY_BASE = "http://localhost:4040";

export function normalizeGatewayBase(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) {
    return null;
  }
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`;
  try {
    const url = new URL(candidate);
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return null;
    }
    return `${url.protocol}//${url.host}`;
  } catch {
    return null;
  }
}

/* 连接服务地址解析顺序：显式配置 > 同源（页面由 gateway 托管、origin 以 :4040 结尾）> 默认 localhost:4040。
   ESM live binding：本模块内重新赋值后，其余文件的 `${localServiceBase}` 调用点读取的都是当前值。 */
export let localServiceBase = (() => {
  const configured = normalizeGatewayBase(readGatewayConfig().baseUrl);
  if (configured) {
    return configured;
  }
  return runtimeOrigin && /:4040$/.test(runtimeOrigin) ? runtimeOrigin : DEFAULT_GATEWAY_BASE;
})();

/* 令牌解析顺序：URL ?token=（浏览器打开自托管页面时携带一次）> localStorage（手动填写 / 上次保存）。
   必须在模块初始化时同步完成 —— 组件首次渲染就会发请求，异步补令牌来不及。 */
function readUrlToken(): string {
  try {
    const search = globalThis.location?.search;
    if (!search) return "";
    return new URLSearchParams(search).get("token")?.trim() || "";
  } catch {
    return "";
  }
}

const initialUrlToken = readUrlToken();
let gatewayToken = initialUrlToken || readGatewayConfig().token.trim();

/* URL 里的令牌用后立刻持久化并从地址栏抹掉，避免留在浏览器历史里 */
if (initialUrlToken) {
  try {
    const current = readGatewayConfig();
    writeGatewayConfig({ baseUrl: current.baseUrl, token: initialUrlToken });
  } catch {
    /* localStorage 不可用：本次会话内仍有效 */
  }
  try {
    const url = new URL(globalThis.location.href);
    url.searchParams.delete("token");
    globalThis.history?.replaceState(null, "", url.toString());
  } catch {
    /* 清理失败不影响功能 */
  }
}

/* 桌面端（Electron）自动取令牌：主进程已生成并注入给 gateway，
   前端从 file:// 打开时无法读取密钥文件，因此走 IPC。
   浏览器 / Chrome 扩展形态没有该能力，继续用手动配置的令牌。 */
async function hydrateDesktopGatewayToken(): Promise<void> {
  const bridge = (globalThis as { electronAPI?: { getGatewayToken?: () => Promise<string | null> } }).electronAPI;
  if (!bridge?.getGatewayToken) return;
  if (gatewayToken) return;   // 已手动配置 / URL 带来 / 已注入 → 立即就绪
  try {
    const token = await bridge.getGatewayToken();
    if (typeof token === "string" && token.trim()) {
      gatewayToken = token.trim();
    }
  } catch {
    /* IPC 不可用：保持无令牌，由 401 引导用户手动填写 */
  }
}

/** 启动时调用一次。
 *  2026-10-28 改为返回 Promise：调用方可 await 它，确保令牌就绪后再渲染/发请求。
 *  URL 令牌已在模块初始化时同步取到（readUrlToken），这里只处理桌面端 IPC 异步取令牌。 */
export function bootstrapGatewayAuth(): Promise<void> {
  return hydrateDesktopGatewayToken();
}

export function getGatewayToken(): string {
  return gatewayToken;
}

/* 保存/恢复默认配置时调用：重算地址与令牌（调用方负责持久化 storage 并 reload 页面） */
export function applyGatewayConfig(config: { baseUrl: string; token: string }) {
  gatewayToken = config.token.trim();
  const configured = normalizeGatewayBase(config.baseUrl);
  localServiceBase = configured
    ?? (runtimeOrigin && /:4040$/.test(runtimeOrigin) ? runtimeOrigin : DEFAULT_GATEWAY_BASE);
}

/* 统一网关请求入口：注入 Bearer 令牌；401 时给出可引导到设置的报错文案 */
export async function gatewayFetch(input: string, init?: RequestInit): Promise<Response> {
  const headers = new Headers(init?.headers || {});
  if (gatewayToken && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${gatewayToken}`);
  }
  const response = await fetch(input, { ...init, headers });
  if (response.status === 401) {
    throw new Error("连接服务需要访问令牌：设置中心 → 连接服务");
  }
  return response;
}

/* 供 XHR 等无法走 gatewayFetch 的调用方手动注入鉴权头 */
export function gatewayAuthHeaders(): Record<string, string> {
  return gatewayToken ? { Authorization: `Bearer ${gatewayToken}` } : {};
}

/* 设置中心「测试连接」：探测草稿地址（不依赖当前 localServiceBase），区分 网络不通 / 401 / 在线 */
export async function apiProbeGateway(baseUrl: string, token: string): Promise<{ ok: boolean; message: string }> {
  const normalized = normalizeGatewayBase(baseUrl);
  if (!normalized) {
    return { ok: false, message: baseUrl.trim() ? "地址格式无效" : "地址为空" };
  }
  const headers: Record<string, string> = {};
  if (token.trim()) {
    headers.Authorization = `Bearer ${token.trim()}`;
  }
  try {
    const response = await fetch(`${normalized}/health`, { cache: "no-store", headers });
    if (response.status === 401) {
      return { ok: false, message: "服务要求访问令牌，或令牌不正确" };
    }
    if (!response.ok) {
      return { ok: false, message: `HTTP ${response.status}` };
    }
    return { ok: true, message: "连接服务在线" };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "无法连接" };
  }
}

export type FilePreviewResponse = {
  filePath: string;
  content: string;
  size: number;
  readOnly?: boolean;
  previewKind?: "text" | "archive" | "class" | "binary";
  previewLabel?: string;
  entryName?: string;
  fileName?: string;
  archiveEntries?: Array<{
    name: string;
    compressedSize: number;
    uncompressedSize: number;
    directory: boolean;
    modifiedAt: string;
    compressionMethod?: number;
    localHeaderOffset?: number;
  }>;
  archiveInfo?: {
    entryCount: number;
    displayedCount: number;
    truncated: boolean;
    centralDirectorySize: number;
    commentLength: number;
  };
  classInfo?: {
    magic: string;
    version: string;
    javaVersion: string;
    accessFlags: string;
    className: string;
    superClass: string;
    interfaces: string[];
    constantPoolCount: number;
    fields: Array<{ access: string; name: string; descriptor: string; display: string }>;
    methods: Array<{ access: string; name: string; descriptor: string; display: string }>;
    decompiledSource?: string;
    decompileStatus?: "success" | "fallback";
    decompileMessage?: string;
  };
};

async function readPayload<T>(response: Response, fallbackMessage: string): Promise<T> {
  const contentType = response.headers.get("content-type") || "";
  const isJson = contentType.includes("application/json");
  let payload: (T & { message?: string }) | null = null;
  try {
    if (isJson) {
      payload = (await response.json()) as T & { message?: string };
    } else {
      const text = await response.text();
      payload = { message: text.trim() ? fallbackMessage : "" } as T & { message?: string };
    }
  } catch {
    payload = { message: "" } as T & { message?: string };
  }
  if (!response.ok) {
    throw new Error(payload?.message || fallbackMessage);
  }
  if (!isJson) {
    throw new Error(fallbackMessage);
  }
  if (!payload) {
    throw new Error(fallbackMessage);
  }
  return payload;
}

export async function apiHealthCheck(timeoutMs = 1500): Promise<boolean> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await gatewayFetch(`${localServiceBase}/health`, {
      signal: controller.signal,
      cache: "no-store"
    });
    if (!response.ok) {
      if (response.status === 401) {
        throw new Error("连接服务需要访问令牌：设置中心 → 连接服务");
      }
      throw new Error(`HTTP ${response.status}`);
    }
    return true;
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new Error("health check timeout");
    }
    throw error;
  } finally {
    globalThis.clearTimeout(timer);
  }
}

export async function apiGetServers(): Promise<ServerSummary[]> {
  const response = await gatewayFetch(`${localServiceBase}/api/servers`);
  return (await response.json()) as ServerSummary[];
}

export async function apiUpsertManualServer(payload: ManualServerUpsertRequest): Promise<ManualServerUpsertResponse> {
  const response = await gatewayFetch(`${localServiceBase}/api/servers/manual`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  return readPayload<ManualServerUpsertResponse>(response, "保存手动服务器失败");
}

export async function apiDeleteServer(serverId: string): Promise<{ ok: boolean; serverId: string }> {
  const response = await gatewayFetch(`${localServiceBase}/api/servers/${encodeURIComponent(serverId)}`, {
    method: "DELETE"
  });
  return readPayload<{ ok: boolean; serverId: string }>(response, "删除服务器失败");
}

export async function apiGetDirectoryListing(params: {
  serverId?: string;
  bastionId?: string;
  directoryPath: string;
}): Promise<LogFileListResponse> {
  const response = await gatewayFetch(`${localServiceBase}/api/logs/files`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params)
  });
  return readPayload<LogFileListResponse>(response, "读取远程目录失败");
}

export type DirectoryListingTarget = { serverId?: string; bastionId?: string };

/* 递归列目录（2026-11-24 批量下载）：一次取回整棵树，
   由调用方按 relativePath 还原本地结构。 */
export async function apiGetDirectoryTree(params: DirectoryListingTarget & {
  directoryPath: string;
  maxEntries?: number;
}): Promise<FileTreeResponse> {
  const response = await gatewayFetch(`${localServiceBase}/api/files/tree`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params)
  });
  return readPayload<FileTreeResponse>(response, "读取远程目录树失败");
}

// S6 文件树：单目录子目录懒加载封装（复用现有列目录接口，只取 kind === "directory"）
export async function apiListSubdirectories(params: DirectoryListingTarget & {
  directoryPath: string;
}): Promise<string[]> {
  const listing = await apiGetDirectoryListing(params);
  const collator = new Intl.Collator("zh-CN", { numeric: true, sensitivity: "base" });
  return listing.entries
    .filter((entry) => entry.kind === "directory")
    .map((entry) => entry.path)
    .sort((left, right) => collator.compare(left, right));
}

export async function apiGetLogMeta(serverId: string, filePath: string): Promise<LogFileMetaResponse> {
  const response = await gatewayFetch(`${localServiceBase}/api/logs/meta`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ serverId, filePath })
  });
  return readPayload<LogFileMetaResponse>(response, "读取日志元信息失败");
}

export async function apiGetLogSlice(
  serverId: string,
  filePath: string,
  offset: number,
  length: number
): Promise<LogSliceResponse> {
  const response = await gatewayFetch(`${localServiceBase}/api/logs/slice`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ serverId, filePath, offset, length })
  });
  return readPayload<LogSliceResponse>(response, "读取日志切片失败");
}

export async function apiGetLineContext(
  serverId: string,
  filePath: string,
  lineNumber: number,
  contextLines = 12
): Promise<LogLineContextResponse> {
  const response = await gatewayFetch(`${localServiceBase}/api/logs/line-context`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ serverId, filePath, lineNumber, contextLines })
  });
  return readPayload<LogLineContextResponse>(response, "按行定位日志失败");
}

export async function apiCreateSearchTask(params: {
  serverId: string;
  filePath: string;
  keyword: string;
  keywordTerms: string[];
  keywordMode: string;
  excludeTerms?: string[];
  startDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
  contextLines: number;
  useRegex: boolean;
}): Promise<LogSearchTaskResponse> {
  const response = await gatewayFetch(`${localServiceBase}/api/logs/search/tasks`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params)
  });
  return readPayload<LogSearchTaskResponse>(response, "日志搜索任务创建失败");
}

export async function apiPollSearchTask(taskId: string, since?: number): Promise<LogSearchTaskResponse> {
  const query = Number.isFinite(since) ? `?since=${encodeURIComponent(String(since))}` : "";
  const response = await gatewayFetch(`${localServiceBase}/api/logs/search/tasks/${encodeURIComponent(taskId)}${query}`, { cache: "no-store" });
  return readPayload<LogSearchTaskResponse>(response, "读取搜索进度失败");
}

export async function apiGetFinalShellSettings(): Promise<FinalShellSettingsResponse> {
  const response = await gatewayFetch(`${localServiceBase}/api/import/finalshell/settings`);
  return readPayload<FinalShellSettingsResponse>(response, "读取 FinalShell 配置失败");
}

export async function apiSaveFinalShellPath(configuredPath: string): Promise<FinalShellSettingsResponse> {
  const response = await gatewayFetch(`${localServiceBase}/api/import/finalshell/settings`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ configuredPath })
  });
  return readPayload<FinalShellSettingsResponse>(response, "保存 FinalShell 目录失败");
}

/** 识别测试（2026-10-29）：只读检测，不写库 —— 验证自定义配置目录是否有效 */
export type ImportProbeResponse = {
  resolvedPath: string | null;
  searchedPaths: string[];
  serverCount: number;
  folderCount: number;
  missingPrivateKeyServers: string[];
};

export async function apiProbeFinalShellPath(path?: string): Promise<ImportProbeResponse> {
  const response = await gatewayFetch(`${localServiceBase}/api/import/probe`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ toolId: "finalshell", path })
  });
  return readPayload<ImportProbeResponse>(response, "识别测试失败");
}

export async function apiPreviewImport(toolId: string): Promise<ImportPreviewResponse> {
  const response = await gatewayFetch(`${localServiceBase}/api/import/preview`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ toolId })
  });
  return readPayload<ImportPreviewResponse>(response, "读取导入变更失败");
}

export async function apiApplyImport(payload: ImportApplyRequest): Promise<ImportApplyResponse> {
  const response = await gatewayFetch(`${localServiceBase}/api/import/apply`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  return readPayload<ImportApplyResponse>(response, "应用导入变更失败");
}

export async function apiGetSecurityStatus(): Promise<SecurityStatusResponse> {
  const response = await gatewayFetch(`${localServiceBase}/api/security/status`);
  return readPayload<SecurityStatusResponse>(response, "读取安全状态失败");
}

export async function apiGetCredentialStatus(serverId: string): Promise<ServerCredentialStatus> {
  const response = await gatewayFetch(`${localServiceBase}/api/servers/${encodeURIComponent(serverId)}/credential`);
  return readPayload<ServerCredentialStatus>(response, "读取凭证状态失败");
}

export async function apiGetCredentialSecret(serverId: string): Promise<ServerCredentialSecret> {
  const response = await gatewayFetch(`${localServiceBase}/api/servers/${encodeURIComponent(serverId)}/credential/secret`, { cache: "no-store" });
  return readPayload<ServerCredentialSecret>(response, "读取已保存凭证失败");
}

export async function apiSaveCredential(
  serverId: string,
  creds: { username?: string; password?: string; privateKey?: string }
): Promise<ServerCredentialStatus> {
  const response = await gatewayFetch(`${localServiceBase}/api/servers/${encodeURIComponent(serverId)}/credential`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(creds)
  });
  return readPayload<ServerCredentialStatus>(response, "保存凭证失败");
}

export async function apiClearCredential(serverId: string): Promise<ServerCredentialStatus> {
  const response = await gatewayFetch(`${localServiceBase}/api/servers/${encodeURIComponent(serverId)}/credential`, {
    method: "DELETE"
  });
  return readPayload<ServerCredentialStatus>(response, "清除凭证失败");
}

export async function apiGetServerRoute(serverId: string): Promise<ServerRouteConfig> {
  const response = await gatewayFetch(`${localServiceBase}/api/servers/${encodeURIComponent(serverId)}/route`);
  return readPayload<ServerRouteConfig>(response, "读取二跳配置失败");
}

export async function apiSaveServerRoute(
  serverId: string,
  route: { preferredBastionId?: string; jumpMode?: string; jumpSearchKeyword?: string; jumpAssetId?: string }
): Promise<ServerRouteConfig> {
  const response = await gatewayFetch(`${localServiceBase}/api/servers/${encodeURIComponent(serverId)}/route`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(route)
  });
  return readPayload<ServerRouteConfig>(response, "保存二跳设置失败");
}

export async function apiSearchJumpServerAssets(
  serverId: string,
  bastionId: string | undefined,
  keyword: string
): Promise<JumpServerAssetSearchResponse> {
  const response = await gatewayFetch(`${localServiceBase}/api/servers/${encodeURIComponent(serverId)}/jumpserver/assets`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ bastionId, keyword })
  });
  return readPayload<JumpServerAssetSearchResponse>(response, "读取 JumpServer 资产列表失败");
}

export async function apiGetServerSystemProfile(serverId: string, timeoutMs = 30000, contextPath?: string): Promise<ServerSystemProfileResponse> {
  const response = await gatewayFetch(`${localServiceBase}/api/servers/${encodeURIComponent(serverId)}/system-profile`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ timeoutMs, contextPath }),
    cache: "no-store"
  });
  return readPayload<ServerSystemProfileResponse>(response, "读取服务器状态失败");
}

/** 服务器诊断（方案甲，2026-11-08）：一条只读脚本一次 exec，解析全部分区。
    contextPath：堡垒机/jumpserver 会话必传（网关解析虚拟路径定位目标资产）。 */
export async function apiGetServerDiagnostics(
  serverId: string,
  timeoutMs = 45000,
  contextPath?: string
): Promise<ServerDiagnosticsResponse> {
  const response = await gatewayFetch(`${localServiceBase}/api/servers/${encodeURIComponent(serverId)}/diagnostics`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ timeoutMs, contextPath: contextPath || undefined })
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({ message: "诊断执行失败" })) as { message?: string };
    throw new Error(err.message || "诊断执行失败");
  }
  return readPayload<ServerDiagnosticsResponse>(response, "读取诊断结果失败");
}

/**
 * 测试服务器连接（2026-10-21 补超时）。
 *
 * 此前没有任何超时控制：网关侧若因「候选堡垒机串行重试 30s×N + direct 兜底」
 * 而迟迟不返回，前端 `await` 会永久挂住 —— UI 停在「正在连接」，既无结果也无报错，
 * 用户表现为「卡很久，关掉重开才好」。这里加超时后至少能收敛成一次明确失败，
 * 让用户可以重试，而不是无限等待。
 *
 * 超时取 95s：网关最坏路径约为 30s(首选) + 30s(候选堡垒机) + 30s(direct 兜底)，
 * 留 5s 余量，避免前端比网关更早放弃、把「慢成功」误报为失败。
 */
export async function apiTestConnection(
  serverId: string,
  directoryPath: string,
  timeoutMs = 95_000
): Promise<ServerConnectionTestResponse> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await gatewayFetch(`${localServiceBase}/api/servers/${encodeURIComponent(serverId)}/test-connection`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ directoryPath }),
      signal: controller.signal
    });
    return await readPayload<ServerConnectionTestResponse>(response, "连接测试失败");
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new Error(`连接测试超时（${Math.round(timeoutMs / 1000)} 秒未返回）。可重试，或检查该服务器网络/堡垒机配置。`);
    }
    throw error;
  } finally {
    globalThis.clearTimeout(timer);
  }
}

/**
 * 草稿连接测试（2026-10-23）：把设置中心表单里**当前填的值**直接交给网关连一次，
 * 不需要先保存。网关侧不落库、不注册服务器，纯一次 SSH 探测。
 * 超时 30s：网关内部 SSH 连接预算 20s，留余量避免前端先放弃而误报超时。
 */
export async function apiTestDraftConnection(
  payload: ServerDraftConnectionTestRequest,
  timeoutMs = 30_000
): Promise<ServerDraftConnectionTestResponse> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await gatewayFetch(`${localServiceBase}/api/servers/test-draft`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal
    });
    return await readPayload<ServerDraftConnectionTestResponse>(response, "连接测试失败");
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new Error(`连接测试超时（${Math.round(timeoutMs / 1000)} 秒未返回）。可检查主机、端口或网络是否可达。`);
    }
    throw error;
  } finally {
    globalThis.clearTimeout(timer);
  }
}

export async function apiImportFromTool(toolId: string): Promise<FinalShellImportResponse> {
  const response = await gatewayFetch(`${localServiceBase}/api/import/${toolId}`);
  return readPayload<FinalShellImportResponse>(response, `导入 ${toolId} 失败`);
}

export interface LogRecordingSessionResponse {
  sessionId: string;
  serverId: string;
  sourcePath: string;
  outputPath: string;
  pidFilePath: string;
  startedAt: string;
}

export interface LogRecordingStopResponse {
  sessionId: string;
  serverId: string;
  sourcePath: string;
  outputPath: string;
  startedAt: string;
  stoppedAt: string;
  sizeBytes: number;
}

export async function apiStartLogRecording(
  serverId: string,
  filePath: string,
  directoryPath?: string,
): Promise<LogRecordingSessionResponse> {
  const response = await gatewayFetch(`${localServiceBase}/api/logs/recordings/start`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ serverId, filePath, directoryPath }),
  });
  return readPayload<LogRecordingSessionResponse>(response, "开始录制失败");
}

export async function apiStopLogRecording(sessionId: string): Promise<LogRecordingStopResponse> {
  const response = await gatewayFetch(`${localServiceBase}/api/logs/recordings/stop`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sessionId }),
  });
  return readPayload<LogRecordingStopResponse>(response, "结束录制失败");
}

export async function apiDownloadFile(
  serverId: string,
  filePath: string,
  /* 2026-11-07 重构：chunk 通过 onChunk 交给调用方累积（跨恢复重建存活），
     offset 断点续传 —— 网关从该字节起读，Content-Length 为剩余长度。 */
  opts: {
    offset?: number;
    onChunk?: (chunk: Uint8Array) => void;
    onProgress?: (downloaded: number, total: number, speed: number) => void;
    signal?: AbortSignal;
    gate?: { checkpoint: () => Promise<void> };
  } = {},
): Promise<{ received: number; total: number }> {
  const offset = Math.max(0, Math.floor(opts.offset ?? 0));
  const response = await gatewayFetch(`${localServiceBase}/api/files/download`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ serverId, filePath, offset: offset > 0 ? offset : undefined }),
    signal: opts.signal
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({ message: "下载失败" })) as { message?: string };
    throw new Error(err.message || "下载失败");
  }

  const contentLength = Number(response.headers.get("Content-Length") || "0");
  const total = offset + contentLength;

  const reader = response.body?.getReader();
  if (!reader) {
    const blob = await response.blob();
    const buf = new Uint8Array(await blob.arrayBuffer());
    opts.onChunk?.(buf);
    return { received: buf.length, total: offset + buf.length };
  }

  let received = 0;
  let speedSampleTime = Date.now();
  let speedSampleOffset = offset;
  let speed = 0;

  for (;;) {
    /* 暂停/继续闸门：每个 chunk 读取前过检查点 —— 暂停时停止读取，
       TCP 背压会让网关侧 SFTP 流停发（缓冲填满后阻塞），连接保持、恢复从断点续读。 */
    await opts.gate?.checkpoint();
    const { done, value } = await reader.read();
    if (done) break;
    opts.onChunk?.(value);
    received += value.length;
    const now = Date.now();
    const elapsed = (now - speedSampleTime) / 1000;
    if (elapsed >= 0.4) {
      speed = (offset + received - speedSampleOffset) / elapsed;
      speedSampleTime = now;
      speedSampleOffset = offset + received;
    }
    opts.onProgress?.(offset + received, total, speed);
  }

  return { received, total };
}

export async function apiDeleteFile(serverId: string, filePath: string): Promise<void> {
  const response = await gatewayFetch(`${localServiceBase}/api/files/delete`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ serverId, filePath })
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({ message: "删除失败" })) as { message?: string };
    throw new Error(err.message || "删除失败");
  }
}

export async function apiRenameFile(serverId: string, oldPath: string, newPath: string): Promise<void> {
  const response = await gatewayFetch(`${localServiceBase}/api/files/rename`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ serverId, oldPath, newPath })
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({ message: "操作失败" })) as { message?: string };
    throw new Error(err.message || "操作失败");
  }
}

export async function apiPreviewFile(
  serverId: string,
  filePath: string
): Promise<FilePreviewResponse> {
  const response = await gatewayFetch(`${localServiceBase}/api/files/preview`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ serverId, filePath })
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({ message: "加载失败" })) as { message?: string };
    throw new Error(err.message || "加载失败");
  }
  return response.json() as Promise<FilePreviewResponse>;
}

export async function apiPreviewArchiveEntry(
  serverId: string,
  filePath: string,
  entryName: string
): Promise<FilePreviewResponse> {
  const response = await gatewayFetch(`${localServiceBase}/api/files/archive-entry-preview`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ serverId, filePath, entryName })
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({ message: "加载失败" })) as { message?: string };
    throw new Error(err.message || "加载失败");
  }
  return response.json() as Promise<FilePreviewResponse>;
}

export async function apiSaveFile(serverId: string, filePath: string, content: string): Promise<void> {
  const response = await gatewayFetch(`${localServiceBase}/api/files/save`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ serverId, filePath, content })
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({ message: "保存失败" })) as { message?: string };
    throw new Error(err.message || "保存失败");
  }
}

export interface UploadProgressEventPayload {
  loaded: number;
  total: number;
}

function uploadFormData(
  url: string,
  formData: FormData,
  fallbackMessage: string,
  onProgress?: (payload: UploadProgressEventPayload) => void,
  signal?: AbortSignal,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    for (const [name, value] of Object.entries(gatewayAuthHeaders())) {
      xhr.setRequestHeader(name, value);
    }
    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable) return;
      onProgress?.({ loaded: event.loaded, total: event.total });
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve();
        return;
      }
      try {
        const body = JSON.parse(xhr.responseText || "{}") as { message?: string };
        reject(new Error(body.message || `${fallbackMessage} (${xhr.status})`));
      } catch {
        reject(new Error(`${fallbackMessage} (${xhr.status})`));
      }
    };
    xhr.onerror = () => reject(new Error(`${fallbackMessage}：网络异常`));
    /* 取消统一抛 AbortError（2026-11-07）：调用方按 name 识别「用户取消」，
       不再当成传输失败 */
    xhr.onabort = () => reject(new DOMException("上传已取消", "AbortError"));
    if (signal) {
      if (signal.aborted) {
        xhr.abort();
      } else {
        signal.addEventListener("abort", () => xhr.abort(), { once: true });
      }
    }
    xhr.send(formData);
  });
}

export async function apiUploadSmall(
  serverId: string,
  filePath: string,
  file: File,
  onProgress?: (payload: UploadProgressEventPayload) => void,
  signal?: AbortSignal,
): Promise<void> {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("serverId", serverId);
  formData.append("filePath", filePath);
  await uploadFormData(`${localServiceBase}/api/files/upload`, formData, "上传失败", onProgress, signal);
}

export async function apiUploadLocalFile(
  serverId: string,
  filePath: string,
  localPath: string,
  onProgress?: (payload: { transferred: number; chunkBytes: number; totalBytes: number }) => void,
  signal?: AbortSignal,
): Promise<{ filePath: string; size: number }> {
  if (!onProgress) {
    const res = await gatewayFetch(`${localServiceBase}/api/files/upload/local`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ serverId, filePath, localPath }),
      signal
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({})) as { message?: string };
      throw new Error(body.message || `本地文件上传失败 (${res.status})`);
    }
    return res.json() as Promise<{ filePath: string; size: number }>;
  }

  /* abort（2026-11-07）：断开进度流只是第一步 —— 网关在该端点监听 res close
     并销毁 SFTP 通道，fastPut 才会真正停止（否则服务端会把文件静默传完）。 */
  const res = await gatewayFetch(`${localServiceBase}/api/files/upload/local/stream`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ serverId, filePath, localPath }),
    signal
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({})) as { message?: string };
    throw new Error(body.message || `本地文件上传失败 (${res.status})`);
  }

  const reader = res.body?.getReader();
  if (!reader) {
    throw new Error("本地文件上传失败：无法读取进度流");
  }

  /* 进度流静止看门狗（2026-12-14）：网关侧通道半死时可能一直不 write，
     reader.read() 永不返回 —— 整个上传批次就此僵住，用户只能强退。
     这里按「多久没收到任何 NDJSON 行」判定，abort 掉即触发网关 res close
     → 销毁 SFTP 通道，本文件以 AbortError 收场。 */
  const STREAM_STALL_TIMEOUT_MS = 130_000;
  const controller = new AbortController();
  /* 若调用方已给 signal，跟随其取消 */
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener("abort", () => controller.abort(), { once: true });
  }

  let stalled = false;
  let watchdog: ReturnType<typeof setTimeout> | null = null;
  const clearWatchdog = () => {
    if (watchdog) clearTimeout(watchdog);
    watchdog = null;
  };

  /* reader.read() 不认 signal：用 Promise.race 让看门狗/取消能打断等待。
     每次读前重置看门狗；收到任意一行都算「有进展」。 */
  const readNext = async (): Promise<ReadableStreamReadResult<Uint8Array>> => {
    clearWatchdog();
    watchdog = setTimeout(() => {
      stalled = true;
      try { controller.abort(); } catch { /* 已结束 */ }
      /* 主动释放底层流，避免挂起的 read 长期占着连接 */
      try { void reader.cancel(); } catch { /* 忽略 */ }
    }, STREAM_STALL_TIMEOUT_MS);

    const abortPromise = new Promise<never>((_, reject) => {
      const onAbort = () => reject(new DOMException("上传已取消", "AbortError"));
      if (controller.signal.aborted) { onAbort(); return; }
      controller.signal.addEventListener("abort", onAbort, { once: true });
    });
    try {
      return await Promise.race([reader.read(), abortPromise]);
    } finally {
      clearWatchdog();
    }
  };

  const decoder = new TextDecoder();
  let buffer = "";
  let donePayload: { filePath: string; size: number } | null = null;

  const consumeLine = (line: string) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    const payload = JSON.parse(trimmed) as
      | { type: "progress"; transferred: number; chunkBytes: number; totalBytes: number }
      | { type: "done"; filePath: string; size: number }
      | { type: "error"; message?: string };
    if (payload.type === "progress") {
      onProgress({
        transferred: payload.transferred,
        chunkBytes: payload.chunkBytes,
        totalBytes: payload.totalBytes,
      });
      return;
    }
    if (payload.type === "done") {
      donePayload = { filePath: payload.filePath, size: payload.size };
      return;
    }
    throw new Error(payload.message || "本地文件上传失败");
  };

  while (true) {
    const { value, done } = await readNext();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() || "";
    for (const line of lines) consumeLine(line);
  }

  buffer += decoder.decode();
  if (buffer.trim()) consumeLine(buffer);
  if (stalled) {
    throw new Error(`上传长时间无响应（${Math.round(STREAM_STALL_TIMEOUT_MS / 1000)}s 未收到进度）：请检查服务器网络后重试`);
  }
  if (!donePayload) {
    throw new Error("本地文件上传失败：未收到完成状态");
  }
  return donePayload;
}

export async function apiUploadStart(serverId: string, filePath: string): Promise<string> {
  const res = await gatewayFetch(`${localServiceBase}/api/files/upload/start`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ serverId, filePath })
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({})) as { message?: string };
    throw new Error(body.message || `上传初始化失败 (${res.status})`);
  }
  const { uploadId } = await res.json() as { uploadId: string };
  return uploadId;
}

export async function apiUploadChunk(
  uploadId: string,
  chunk: Blob,
  onProgress?: (payload: UploadProgressEventPayload) => void,
  signal?: AbortSignal,
): Promise<void> {
  const formData = new FormData();
  formData.append("chunk", chunk);
  formData.append("uploadId", uploadId);
  await uploadFormData(`${localServiceBase}/api/files/upload/chunk`, formData, "分片上传失败", onProgress, signal);
}

export async function apiUploadFinish(uploadId: string): Promise<void> {
  const res = await gatewayFetch(`${localServiceBase}/api/files/upload/finish`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ uploadId })
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({})) as { message?: string };
    throw new Error(body.message || `上传完成失败 (${res.status})`);
  }
}

export async function apiMkdir(
  serverId: string,
  directoryPath: string
): Promise<{ directoryPath: string }> {
  const response = await gatewayFetch(`${localServiceBase}/api/files/mkdir`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ serverId, directoryPath })
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({ message: "创建目录失败" })) as { message?: string };
    throw new Error(err.message || "创建目录失败");
  }
  return response.json() as Promise<{ directoryPath: string }>;
}

export async function apiCompress(
  serverId: string,
  sourcePath: string,
  archiveType?: "tar.gz" | "zip",
  targetDir?: string
): Promise<{ archivePath: string; output: string }> {
  const response = await gatewayFetch(`${localServiceBase}/api/files/compress`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ serverId, sourcePath, archiveType, targetDir })
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({ message: "压缩失败" })) as { message?: string };
    throw new Error(err.message || "压缩失败");
  }
  return response.json() as Promise<{ archivePath: string; output: string }>;
}

export async function apiExtractZip(
  serverId: string,
  filePath: string,
  targetDir?: string
): Promise<{ filePath: string; targetDir: string; output: string }> {
  const response = await gatewayFetch(`${localServiceBase}/api/files/extract`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ serverId, filePath, targetDir })
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({ message: "解压失败" })) as { message?: string };
    throw new Error(err.message || "解压失败");
  }
  return response.json() as Promise<{ filePath: string; targetDir: string; output: string }>;
}

export async function apiCreateSshTunnel(req: SshTunnelRequest): Promise<SshTunnelResponse> {
  const res = await gatewayFetch(`${localServiceBase}/api/ssh/tunnel`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(req) });
  return res.json();
}

export async function apiCloseSshTunnel(tunnelId: string): Promise<SshTunnelResponse> {
  const res = await gatewayFetch(`${localServiceBase}/api/ssh/tunnel/${encodeURIComponent(tunnelId)}`, { method: "DELETE" });
  return res.json();
}

export async function apiListSshTunnels(): Promise<SshTunnelListResponse> {
  const res = await gatewayFetch(`${localServiceBase}/api/ssh/tunnels`);
  return res.json();
}

export async function apiBatchExec(req: BatchCommandRequest): Promise<BatchCommandResponse> {
  const res = await gatewayFetch(`${localServiceBase}/api/batch/exec`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(req) });
  return res.json();
}

export async function apiMultiFileSearch(params: Record<string, unknown>): Promise<MultiFileLogSearchResponse> {
  const response = await gatewayFetch(`${localServiceBase}/api/logs/search/multi`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params)
  });
  return readPayload<MultiFileLogSearchResponse>(response, "多文件搜索失败");
}
