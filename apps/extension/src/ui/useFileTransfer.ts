import { useCallback, useRef } from "react";
import type { UploadProgressState, DownloadProgressState } from "./FeedbackOverlays.js";
import {
  apiDownloadFile,
  apiUploadLocalFile,
  apiUploadSmall,
  apiUploadStart,
  apiUploadChunk,
  apiUploadFinish,
  apiGetDirectoryListing,
} from "./api.js";
import type { TransferHistoryEntry } from "./storage.js";
import { TransferGate, TransferCancelledError } from "./transferControl.js";
import type { ConflictResolution, UploadConflictItem } from "./UploadConflictDialog.js";
import type { UploadFileQueueItem } from "./useTransferStateStore.js";

const UPLOAD_JUNK_FILES = new Set([
  ".DS_Store", "._.DS_Store", "Thumbs.db", "thumbs.db", "desktop.ini", "Desktop.ini",
  ".Spotlight-V100", ".Trashes", "__MACOSX", ".fseventsd", ".TemporaryItems",
  "ehthumbs.db", "ehthumbs_vista.db", "$RECYCLE.BIN", "System Volume Information",
].map((name) => name.toLowerCase()));

const UPLOAD_SPEED_SAMPLE_MS = 300;
/* 完成卡驻留时长：完成态改为原型 S8 的可关闭细条卡（✓/查看进度/关闭），
   1.2s 用户来不及看清与点击，放宽到 8s；期间可手动关闭提前消失 */
const TRANSFER_SUCCESS_HOLD_MS = 8000;

type LocalUploadFile = {
  path: string;
  name: string;
  size: number;
};

type Updater<T> = T | ((prev: T) => T);

function getElectronFilePath(file: File): string {
  const directPath = String((file as { path?: string }).path || "").trim();
  if (directPath) {
    return directPath;
  }
  const api = (globalThis as any).electronAPI;
  if (api?.getPathForFile) {
    return String(api.getPathForFile(file) || "").trim();
  }
  return "";
}

function getUploadEtaSeconds(fileSize: number, bytesUploaded: number, speed: number): number | undefined {
  if (!speed || speed <= 0 || bytesUploaded <= 0 || fileSize <= bytesUploaded) return undefined;
  return Math.max(1, (fileSize - bytesUploaded) / speed);
}

function getUploadBatchSize(files: Array<{ size: number }>): number {
  return files.reduce((sum, file) => sum + Math.max(0, file.size || 0), 0);
}

function getUploadPercent(bytesUploaded: number, totalBytes: number): number {
  if (totalBytes <= 0) return 100;
  return Math.min(100, Math.max(0, Math.floor((bytesUploaded / totalBytes) * 100)));
}

function clearTransferProgressAfterHold(
  serverId: string,
  setUploadProgress: (serverId: string, updater: Updater<UploadProgressState | null>) => void,
) {
  window.setTimeout(() => {
    setUploadProgress(serverId, (prev) => prev?.stage === "completed" ? null : prev);
  }, TRANSFER_SUCCESS_HOLD_MS);
}

/* 上传取消判定（2026-11-07）：闸门取消 + 在途请求 abort（AbortError）都算用户取消。
   XHR abort / fetch abort 抛的 DOMException name 都是 "AbortError"。 */
function isUploadCanceled(error: unknown): boolean {
  if (error instanceof TransferCancelledError) return true;
  return error instanceof Error && error.name === "AbortError";
}

function isJunkFile(name: string): boolean {
  const normalized = (name || "").trim().toLowerCase();
  return UPLOAD_JUNK_FILES.has(normalized) || normalized.startsWith("._");
}

function getUploadRelativePath(file: File): string {
  return String((file as { webkitRelativePath?: string }).webkitRelativePath || file.name || "").replace(/^\/+/, "");
}

function getUploadLocalPath(file: File): string {
  const localPath = String((file as { path?: string }).path || "").trim();
  if (localPath) {
    return localPath;
  }
  return getUploadRelativePath(file);
}

function isJunkUploadPath(relativePath: string): boolean {
  const segments = relativePath
    .split("/")
    .map((segment) => segment.trim())
    .filter(Boolean);
  return segments.some((segment) => isJunkFile(segment));
}

function splitUploadFiles(fileList: File[]) {
  const accepted: File[] = [];
  const skipped: File[] = [];

  for (const file of fileList) {
    const relativePath = getUploadRelativePath(file);
    if (!relativePath || isJunkUploadPath(relativePath)) {
      skipped.push(file);
      continue;
    }
    accepted.push(file);
  }

  return { accepted, skipped };
}

async function collectFilesFromEntries(entries: FileSystemEntry[]): Promise<File[]> {
  const files: File[] = [];
  async function readAllEntries(reader: FileSystemDirectoryReader): Promise<FileSystemEntry[]> {
    const all: FileSystemEntry[] = [];
    let batch: FileSystemEntry[];
    do {
      batch = await new Promise<FileSystemEntry[]>((resolve, reject) => reader.readEntries(resolve, reject));
      all.push(...batch);
    } while (batch.length > 0);
    return all;
  }
  async function traverse(entry: FileSystemEntry, pathPrefix: string) {
    if (entry.isFile) {
      const fileEntry = entry as FileSystemFileEntry;
      const file = await new Promise<File>((resolve, reject) => fileEntry.file(resolve, reject));
      const relativePath = pathPrefix ? `${pathPrefix}/${entry.name}` : entry.name;
      Object.defineProperty(file, "webkitRelativePath", { value: relativePath, writable: false });
      files.push(file);
    } else if (entry.isDirectory) {
      if (isJunkFile(entry.name)) return;
      const dirEntry = entry as FileSystemDirectoryEntry;
      const reader = dirEntry.createReader();
      const subEntries = await readAllEntries(reader);
      const nextPrefix = pathPrefix ? `${pathPrefix}/${entry.name}` : entry.name;
      for (const sub of subEntries) await traverse(sub, nextPrefix);
    }
  }
  for (const entry of entries) await traverse(entry, "");
  return files;
}

/** 每个 serverId 一套独立的传输任务载体（闸门 / abort / 待确认冲突）。 */
type UploadTask = {
  gate: TransferGate;
  abort: AbortController;
};

type PendingUpload = {
  files: File[];
  localFiles: LocalUploadFile[] | null;
  perFile: Record<string, ConflictResolution>;
};

/** 每个 serverId 一套独立的下载任务载体（含断点续传、看门狗状态）。 */
type DownloadTask = {
  serverId: string;
  path: string;
  gate: TransferGate;
  controller: AbortController;
  chunks: Uint8Array[];
  bytes: number;
  paused: boolean;
  recoverCount: number;
  recovering: boolean;
  arm: (delayMs: number) => void;
};

export type FileTransferAPI = {
  downloadFile: (targetFilePath: string, options?: { serverId?: string }) => Promise<void>;
  /** 取消当前下载（AbortController；网关检测到连接断开会自动销毁 SFTP 流） */
  cancelDownload: () => void;
  /** 下载暂停/继续（2026-11-07）：chunk 读取检查点上挂起，恢复从断点续读 */
  downloadPaused: boolean;
  pauseDownload: () => void;
  resumeDownload: () => void;
  uploadFiles: () => Promise<void>;
  /** 直传 File 列表（终端工具行「上传」用：容器选好文件后走同一上传通道，目标 = 应用层联动目录） */
  uploadFileList: (files: File[]) => Promise<void>;
  uploadDirectory: () => Promise<void>;
  handleFileDrop: (e: React.DragEvent) => void;
  /** 上传前冲突检测结果（非空时由 App 弹确认框，用户确认后再调用 confirmUpload） */
  uploadConflicts: UploadConflictItem[] | null;
  /** 用户确认冲突处理方式后继续上传 */
  confirmUpload: (options: { resolution: ConflictResolution; perFile?: Record<string, ConflictResolution> }) => Promise<void>;
  /** 放弃本次冲突待确认的上传 */
  cancelUploadConflicts: () => void;
  /** 上传是否处于暂停态（驱动抽屉按钮的「暂停/继续」切换） */
  uploadPaused: boolean;
  pauseUpload: () => void;
  resumeUpload: () => void;
  cancelUpload: () => void;
};

export function useFileTransfer(deps: {
  serverId: string;
  directoryPath: string;
  isBusy: boolean;
  /* 传输状态按 serverId 分槽（2026-12-08）：setter 全部带 serverId，供本 hook 在
     异步闭环里写“发起该任务时的那台服务器”，即使中途切走也写回正确槽位。 */
  setUploadProgress: (serverId: string, updater: Updater<UploadProgressState | null>) => void;
  setDownloadProgress: (serverId: string, updater: Updater<DownloadProgressState | null>) => void;
  setUploadQueue: (serverId: string, updater: Updater<UploadFileQueueItem[]>) => void;
  setUploadPaused: (serverId: string, updater: Updater<boolean>) => void;
  setUploadConflicts: (serverId: string, updater: Updater<UploadConflictItem[] | null>) => void;
  /** 当前 serverId 的上传队列/暂停态/冲突视图（由 App 从 store 派生后传入，供返回） */
  uploadFileQueue: UploadFileQueueItem[];
  uploadPaused: boolean;
  uploadConflicts: UploadConflictItem[] | null;
  setActionStatus: (s: string) => void;
  pushActivity: (a: string) => void;
  showToast: (type: "success" | "error" | "loading", message: string) => string | number;
  updateToast: (id: string, type: "success" | "error" | "loading", message: string) => void;
  dismissToast: (id: string) => void;
  appendTransferHistory: (entry: Omit<TransferHistoryEntry, "id" | "serverId" | "serverLabel" | "createdAt">) => void;
  browseLogFiles: (path: string, options?: { manual?: boolean; silent?: boolean; serverId?: string }) => Promise<unknown>;
  setIsDragOver: (v: boolean) => void;
}): FileTransferAPI {
  const {
    serverId,
    directoryPath,
    isBusy,
    setUploadProgress,
    setDownloadProgress,
    setUploadQueue,
    setUploadPaused,
    setUploadConflicts,
    uploadFileQueue,
    uploadPaused,
    uploadConflicts,
    setActionStatus,
    pushActivity,
    showToast,
    appendTransferHistory,
    browseLogFiles,
    setIsDragOver,
  } = deps;

  /* ── 上传任务载体：每个 serverId 各自一套闸门 + AbortController ──
     多台服务器同目录同时上传时，A 的上传循环读 A 的任务，B 的读 B 的，
     互不覆盖；暂停/取消也各自寻址，不再出现「B 点取消把 A 打断」。 */
  const uploadTasksRef = useRef(new Map<string, UploadTask>());
  const pendingUploadsRef = useRef(new Map<string, PendingUpload>());

  /* ── 下载任务载体：同样按 serverId 隔离（含断点续传缓冲与看门狗状态） ── */
  const downloadTasksRef = useRef(new Map<string, DownloadTask>());

  const getUploadTask = useCallback((sid: string): UploadTask | undefined => uploadTasksRef.current.get(sid), []);

  const pauseDownload = useCallback(() => {
    const task = downloadTasksRef.current.get(serverId);
    const gate = task?.gate;
    if (!task || !gate || gate.isCancelled || gate.isPaused) return;
    gate.pause();
    task.paused = true;
    setDownloadProgress(serverId, (prev) => prev ? { ...prev, paused: true } : prev);
    setActionStatus("下载已暂停");
  }, [serverId, setDownloadProgress, setActionStatus]);

  const resumeDownload = useCallback(() => {
    const task = downloadTasksRef.current.get(serverId);
    const gate = task?.gate;
    if (!task || !gate || gate.isCancelled || !gate.isPaused) return;
    gate.resume();
    task.paused = false;
    setDownloadProgress(serverId, (prev) => prev ? { ...prev, paused: false } : prev);
    setActionStatus("继续下载...");
    /* 恢复看门狗：4 秒无新字节 → 连接已死 → 自动重建下载 */
    task.arm(4000);
  }, [serverId, setDownloadProgress, setActionStatus]);

  const cancelDownload = useCallback(() => {
    const task = downloadTasksRef.current.get(serverId);
    if (!task) return;
    task.gate.cancel();
    task.paused = false;
    task.controller.abort();
    setActionStatus("正在取消下载...");
  }, [serverId, setActionStatus]);

  /** 开启一轮新的上传：为当前 serverId 新建闸门并接管（同 serverId 旧任务作废） */
  const beginUploadGate = useCallback((): TransferGate => {
    const sid = serverId;
    const gate = new TransferGate();
    uploadTasksRef.current.set(sid, { gate, abort: new AbortController() });
    setUploadPaused(sid, false);
    return gate;
  }, [serverId, setUploadPaused]);

  const pauseUpload = useCallback(() => {
    const task = uploadTasksRef.current.get(serverId);
    const gate = task?.gate;
    if (!task || !gate || gate.isCancelled || gate.isPaused) return;
    gate.pause();
    setUploadPaused(serverId, true);
    setActionStatus("上传已暂停");
  }, [serverId, setUploadPaused, setActionStatus]);

  const resumeUpload = useCallback(() => {
    const task = uploadTasksRef.current.get(serverId);
    const gate = task?.gate;
    if (!task || !gate || gate.isCancelled || !gate.isPaused) return;
    gate.resume();
    setUploadPaused(serverId, false);
    setActionStatus("继续上传...");
  }, [serverId, setUploadPaused, setActionStatus]);

  const cancelUpload = useCallback(() => {
    const task = uploadTasksRef.current.get(serverId);
    if (!task) return;
    task.gate.cancel();
    /* 立即断流（2026-11-07）：不等检查点。在途请求 abort 后，
       分片通道当前片以 AbortError 收场；直传通道由网关销毁 SFTP 通道。 */
    task.abort.abort();
    setUploadPaused(serverId, false);
    setActionStatus("正在取消上传...");
  }, [serverId, setUploadPaused, setActionStatus]);

  const uploadOneFileWithBatchProgress = useCallback(async (
    file: File,
    targetPath: string,
    batch: {
      uploadedBefore: number;
      totalBytes: number;
      fileIndex: number;
      totalFiles: number;
      displayName: string;
      targetDir: string;
      speedState: { sampleTime: number; sampleOffset: number; speed: number };
    },
    gate?: TransferGate,
  ): Promise<void> => {
    const sid = serverId;
    const abortSignal = uploadTasksRef.current.get(sid)?.abort.signal;
    const CHUNK_THRESHOLD = 10 * 1024 * 1024;
    const updateBatchProgress = (
      fileBytesUploaded: number,
      stage: UploadProgressState["stage"] = "uploading",
      chunkIndex?: number,
      totalChunks?: number,
    ) => {
      const uploaded = Math.min(batch.totalBytes, batch.uploadedBefore + Math.min(fileBytesUploaded, file.size));
      const now = Date.now();
      const elapsedMs = now - batch.speedState.sampleTime;
      if (elapsedMs >= UPLOAD_SPEED_SAMPLE_MS || uploaded >= batch.totalBytes) {
        const delta = uploaded - batch.speedState.sampleOffset;
        if (delta > 0) {
          batch.speedState.speed = (delta / Math.max(elapsedMs, 1)) * 1000;
          batch.speedState.sampleTime = now;
          batch.speedState.sampleOffset = uploaded;
        }
      }
      const current = batch.totalBytes > 0
        ? getUploadPercent(uploaded, batch.totalBytes)
        : 100;
      /* 单文件进度同步进队列（抽屉批次子行 / 小窗逐文件条共用） */
      setUploadQueue(sid, (prev) => prev.map((item, index) =>
        index === batch.fileIndex - 1 ? { ...item, transferred: Math.min(fileBytesUploaded, file.size), status: "uploading" as const } : item
      ));
      setUploadProgress(sid, (prev) => prev ? {
        ...prev,
        current: Math.max(prev.current, current),
        fileName: `(${batch.fileIndex}/${batch.totalFiles}) ${batch.displayName}`,
        currentFileName: batch.displayName.split("/").pop() || batch.displayName,
        currentTargetDir: batch.targetDir,
        fileSize: batch.totalBytes,
        bytesUploaded: uploaded,
        speed: batch.speedState.speed,
        stage,
        transferMode: "browser",
        fileIndex: batch.fileIndex,
        totalFiles: batch.totalFiles,
        remainingFiles: Math.max(0, batch.totalFiles - batch.fileIndex),
        chunkIndex,
        totalChunks,
        etaSeconds: getUploadEtaSeconds(batch.totalBytes, uploaded, batch.speedState.speed),
      } : null);
    };

    if (file.size < CHUNK_THRESHOLD) {
      /* 小文件单个 POST 无法中途打断：先过闸门（暂停/取消在文件边界生效） */
      await gate?.checkpoint();
      updateBatchProgress(0, "uploading");
      await apiUploadSmall(serverId!, targetPath, file, ({ loaded }) => {
        updateBatchProgress(Math.min(loaded, file.size), "uploading");
      }, abortSignal);
      updateBatchProgress(file.size, "uploading");
      return;
    }

    /* 大文件走分片：每片发送前过闸门 → 真正的暂停/继续（片间可停，已传分片保留） */
    await gate?.checkpoint();
    const chunkSize = 1024 * 1024;
    const totalChunks = Math.ceil(file.size / chunkSize);
    const uploadId = await apiUploadStart(serverId, targetPath);
    let offset = 0;

    for (let i = 0; i < totalChunks; i++) {
      await gate?.checkpoint();
      const end = Math.min(offset + chunkSize, file.size);
      const blob = file.slice(offset, end);
      const chunkStart = offset;
      updateBatchProgress(offset, "uploading", i + 1, totalChunks);
      await apiUploadChunk(uploadId, blob, ({ loaded }) => {
        updateBatchProgress(Math.min(chunkStart + loaded, file.size), "uploading", i + 1, totalChunks);
      }, uploadTasksRef.current.get(sid)?.abort.signal);

      offset = end;
      updateBatchProgress(offset, "uploading", i + 1, totalChunks);
    }

    await apiUploadFinish(uploadId);
  }, [serverId, setUploadProgress, setUploadQueue]);

  const downloadFile = useCallback(async (targetFilePath: string, options?: { serverId?: string; isRecovery?: boolean }) => {
    const effectiveServerId = options?.serverId || serverId;
    if (!effectiveServerId) return;
    const fileName = targetFilePath.split("/").pop() || "download";
    const isRecovery = Boolean(options?.isRecovery);

    /* 复用/新建该服务器上的下载任务载体。恢复时复用同一 task（保留 chunk 缓冲）。 */
    let task = downloadTasksRef.current.get(effectiveServerId);
    if (!task || !isRecovery) {
      const gate = new TransferGate();
      const controller = new AbortController();
      task = {
        serverId: effectiveServerId,
        path: targetFilePath,
        gate,
        controller,
        chunks: [],
        bytes: 0,
        paused: false,
        recoverCount: 0,
        recovering: false,
        arm: () => {},
      };
      downloadTasksRef.current.set(effectiveServerId, task);
    } else {
      /* 恢复：沿用缓冲与 bytes，只换新闸门/controller */
      task.gate = new TransferGate();
      task.controller = new AbortController();
      task.path = targetFilePath;
    }
    const currentTask = task;
    const gate = currentTask.gate;
    const controller = currentTask.controller;
    const startOffset = isRecovery ? currentTask.bytes : 0;
    if (!isRecovery) {
      currentTask.chunks = [];
      currentTask.bytes = 0;
      currentTask.recoverCount = 0;
    }
    currentTask.recovering = false;
    currentTask.paused = false;
    let downloadedBytes = startOffset;
    let totalBytes = 0;

    /* 恢复/开始后的看门狗：delayMs 内字节无增长且不在暂停态 → 连接已死，自动重建。
       gate.cancel() 让挂在检查点上的循环退出；abort 让挂在 read() 上的循环退出；
       两者都被 catch 的 recovering 分支静默吞掉，不写取消历史。 */
    const armWatchdog = (delayMs: number) => {
      const bytesAtArm = currentTask.bytes;
      window.setTimeout(() => {
        /* 该服务器任务已被替换（新下载/取消）→ 放弃这轮看门狗 */
        if (downloadTasksRef.current.get(effectiveServerId) !== currentTask) return;
        if (controller.signal.aborted) return;
        if (gate.isPaused || currentTask.paused) return;
        if (currentTask.bytes !== bytesAtArm) return;
        if (currentTask.recoverCount >= 3) {
          setActionStatus("下载连接多次中断，请停止后重新下载");
          return;
        }
        currentTask.recoverCount += 1;
        currentTask.recovering = true;
        setActionStatus("下载连接已中断，正在重新建立…");
        gate.cancel();
        controller.abort();
        window.setTimeout(() => {
          currentTask.recovering = false;
          void downloadFile(targetFilePath, { serverId: effectiveServerId, isRecovery: true });
        }, 80);
      }, delayMs);
    };
    currentTask.arm = armWatchdog;
    setDownloadProgress(effectiveServerId, { fileName, filePath: targetFilePath, fileSize: 0, bytesDownloaded: startOffset, speed: 0, percent: 0, paused: false });
    armWatchdog(8000);
    try {
      const { total } = await apiDownloadFile(effectiveServerId, targetFilePath, {
        offset: startOffset,
        onChunk: (chunk) => { currentTask.chunks.push(chunk); },
        onProgress: (downloaded, totalSize, speed) => {
          downloadedBytes = downloaded;
          totalBytes = totalSize;
          currentTask.bytes = downloaded;
          setDownloadProgress(effectiveServerId, { fileName, filePath: targetFilePath, fileSize: totalSize, bytesDownloaded: downloaded, speed, percent: totalSize > 0 ? Math.round((downloaded / totalSize) * 100) : 0, paused: currentTask.paused });
        },
        signal: controller.signal,
        gate,
      });
      totalBytes = total || totalBytes;
      const blob = new Blob(currentTask.chunks as BlobPart[], { type: "application/octet-stream" });
      currentTask.chunks = [];
      setDownloadProgress(effectiveServerId, null);
      const api = (window as any).electronAPI;
      if (api?.saveFile) {
        const buf = await blob.arrayBuffer();
        const result = await api.saveFile(buf, fileName);
        if (!result?.ok) {
          if (result?.canceled) {
            const message = "用户取消了下载保存";
            setActionStatus("下载已取消");
            pushActivity(`${message}：${targetFilePath}`);
            appendTransferHistory({
              direction: "download",
              status: "canceled",
              fileName,
              filePath: targetFilePath,
              size: blob.size || downloadedBytes,
              message,
            });
            return;
          }
          throw new Error(result?.message || "保存下载文件失败");
        }
        setActionStatus(`已保存到 ${result.filePath}`);
        pushActivity(`已下载文件：${targetFilePath} → ${result.filePath}`);
        appendTransferHistory({
          direction: "download",
          status: "success",
          fileName,
          filePath: targetFilePath,
          size: blob.size || downloadedBytes,
          localPath: result.filePath,
        });
        showToast("success", `已保存到 ${result.filePath}`);
      } else {
        const url = URL.createObjectURL(blob);
        try {
          const chromeDownloads = (globalThis as any).chrome?.downloads;
          const chromeRuntime = (globalThis as any).chrome?.runtime;
          if (chromeDownloads?.download) {
            await new Promise<void>((resolve, reject) => {
              chromeDownloads.download({ url, filename: fileName, saveAs: true }, () => {
                const lastError = chromeRuntime?.lastError;
                if (lastError) {
                  reject(new Error(lastError.message || "浏览器下载失败"));
                  return;
                }
                resolve();
              });
            });
            setActionStatus(`浏览器已弹出保存对话框：${fileName}`);
            pushActivity(`已触发浏览器保存：${targetFilePath}`);
            appendTransferHistory({
              direction: "download",
              status: "success",
              fileName,
              filePath: targetFilePath,
              size: blob.size || downloadedBytes,
              message: "浏览器已弹出保存对话框",
            });
            showToast("success", `请选择保存位置：${fileName}`);
          } else {
            const a = document.createElement("a");
            a.href = url;
            a.download = fileName;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setActionStatus(`浏览器已开始下载 ${fileName}`);
            pushActivity(`已触发浏览器下载：${targetFilePath}`);
            appendTransferHistory({
              direction: "download",
              status: "success",
              fileName,
              filePath: targetFilePath,
              size: blob.size || downloadedBytes,
              message: "浏览器已开始下载",
            });
            showToast("success", `已开始下载 ${fileName}`);
          }
        } finally {
          window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        }
        return;
      }
      return;
    } catch (error) {
      /* 恢复重建触发的 abort/取消：静默收场，不写历史、不弹提示 */
      if (currentTask.recovering) {
        currentTask.recovering = false;
        return;
      }
      /* 断点失效（远端文件被截断/替换）：丢弃已收 chunk，从头重下一次 */
      if (isRecovery && error instanceof Error && error.message.includes("断点")) {
        currentTask.recoverCount += 1;
        if (currentTask.recoverCount <= 3) {
          setActionStatus("远端文件已变化，从头重新下载…");
          currentTask.chunks = [];
          currentTask.bytes = 0;
          void downloadFile(targetFilePath, { serverId: effectiveServerId, isRecovery: true });
          return;
        }
      }
      /* 用户取消：abort / 闸门取消（暂停中取消走这里）都以「取消」收场，不记失败 */
      if (controller.signal.aborted || error instanceof TransferCancelledError || (error instanceof Error && error.name === "AbortError")) {
        const message = "用户取消下载";
        setActionStatus("已取消下载");
        pushActivity(`已取消下载：${targetFilePath}`);
        appendTransferHistory({
          direction: "download",
          status: "canceled",
          fileName,
          filePath: targetFilePath,
          size: downloadedBytes,
          message
        });
        showToast("success", "已取消下载");
        return;
      }
      const detail = error instanceof Error ? error.message : "未知错误";
      setActionStatus(`下载失败：${detail}`);
      pushActivity(`下载失败：${detail}`);
      appendTransferHistory({
        direction: "download",
        status: "error",
        fileName,
        filePath: targetFilePath,
        size: downloadedBytes,
        message: detail,
      });
      showToast("error", `下载失败：${detail}`);
    } finally {
      /* 恢复重建中：保留任务（新流会从断点续传）；其余收场（完成/取消/失败）全部清空 */
      if (!currentTask.recovering && downloadTasksRef.current.get(effectiveServerId) === currentTask) {
        downloadTasksRef.current.delete(effectiveServerId);
        setDownloadProgress(effectiveServerId, null);
      }
    }
  }, [serverId, setDownloadProgress, setActionStatus, pushActivity, showToast, appendTransferHistory]);

  const uploadLocalFileList = useCallback(async (files: LocalUploadFile[], gate?: TransferGate) => {
    if (!serverId || !directoryPath || files.length === 0) return;
    const sid = serverId;
    const abortSignal = () => uploadTasksRef.current.get(sid)?.abort.signal;
    const total = files.length;
    const batchTotalBytes = getUploadBatchSize(files);
    const uploadDir = directoryPath.endsWith("/") ? directoryPath.slice(0, -1) : directoryPath;
    let currentUpload: { fileName: string; localPath: string; targetPath: string; size: number } | null = null;
    let uploadedBefore = 0;
    const speedState = { sampleTime: Date.now(), sampleOffset: 0, speed: 0 };
    setActionStatus(`正在本地直传 ${total} 个文件...`);
    /* 逐文件队列（2026-11-07 修复）：直传通道此前不填 uploadFileQueue，
       抽屉批次组与小窗文件列表都拿不到数据 —— 文件夹上传只显示当前一行
       （还误标「仅可取消」）、小窗空空如也。现与浏览器通道同构填充。 */
    setUploadQueue(sid, files.map((file) => ({
      name: file.name,
      size: file.size,
      transferred: 0,
      status: "pending" as const
    })));
    /* 上传开始即刷新目标目录（2026-11-07）：SFTP 对部分写入的文件可见，
       早刷新让文件行立刻出现在列表里、行内进度就地挂上 —— 此前要等传完才
       刷新，用户「看不到正在上传的文件」。2s 后补一次：首写落盘往往晚于首轮刷新。
       注意：browseLogFiles 现在带 serverId/路径守卫，切服务器后不会污染新服务器列表。 */
    void browseLogFiles(uploadDir, { silent: true, serverId: sid });
    window.setTimeout(() => { void browseLogFiles(uploadDir, { silent: true, serverId: sid }); }, 2000);
    try {
      for (let i = 0; i < files.length; i++) {
        /* 直传是服务端一条流式拷贝，无法中途打断 → 暂停/取消在文件边界生效 */
        await gate?.checkpoint();
        const file = files[i];
        const targetPath = `${uploadDir}/${file.name}`;
        currentUpload = { fileName: file.name, localPath: file.path, targetPath, size: file.size };
        setUploadQueue(sid, (prev) => prev.map((item, index) =>
          index === i ? { ...item, status: "uploading" as const } : item
        ));
        const updateLocalProgress = (bytesUploaded: number, chunkBytes = 0, _remoteTotalBytes = file.size) => {
          const now = Date.now();
          const overallUploaded = Math.min(batchTotalBytes, uploadedBefore + Math.min(bytesUploaded, file.size));
          const elapsedMs = now - speedState.sampleTime;
          if (elapsedMs >= UPLOAD_SPEED_SAMPLE_MS || overallUploaded >= batchTotalBytes) {
            const delta = overallUploaded - speedState.sampleOffset;
            if (delta > 0) {
              speedState.speed = (delta / Math.max(elapsedMs, 1)) * 1000;
              speedState.sampleTime = now;
              speedState.sampleOffset = overallUploaded;
            } else if (chunkBytes > 0) {
              speedState.speed = (chunkBytes / Math.max(elapsedMs, 1)) * 1000;
            }
          }
          const current = getUploadPercent(overallUploaded, batchTotalBytes);
          /* 单文件进度同步进队列（抽屉批次子行 / 小窗逐文件条共用） */
          setUploadQueue(sid, (prev) => prev.map((item, index) =>
            index === i ? { ...item, transferred: Math.min(bytesUploaded, file.size), status: "uploading" as const } : item
          ));
          setUploadProgress(sid, (prev) => prev ? {
            ...prev,
            current: Math.max(prev.current, current),
            fileName: `(${i + 1}/${total}) ${file.name}`,
            currentFileName: file.name,
            currentTargetDir: uploadDir,
            fileSize: batchTotalBytes,
            bytesUploaded: overallUploaded,
            speed: speedState.speed,
            stage: overallUploaded >= batchTotalBytes && batchTotalBytes > 0 ? "finishing" : "uploading",
            transferMode: "local",
            fileIndex: i + 1,
            totalFiles: total,
            remainingFiles: Math.max(0, total - i - 1),
            etaSeconds: getUploadEtaSeconds(batchTotalBytes, overallUploaded, speedState.speed),
          } : null);
        };

        setUploadProgress(sid, {
          current: getUploadPercent(uploadedBefore, batchTotalBytes),
          total,
          fileName: `(${i + 1}/${total}) ${file.name}`,
          currentFileName: file.name,
          currentTargetDir: uploadDir,
          fileSize: batchTotalBytes,
          bytesUploaded: uploadedBefore,
          speed: speedState.speed,
          stage: "uploading",
          transferMode: "local",
          fileIndex: i + 1,
          totalFiles: total,
          remainingFiles: Math.max(0, total - i - 1),
        });
        await apiUploadLocalFile(serverId, targetPath, file.path, ({ transferred, chunkBytes, totalBytes }) => {
          updateLocalProgress(transferred, chunkBytes, totalBytes);
        }, abortSignal());
        updateLocalProgress(file.size, 0, file.size);
        setUploadQueue(sid, (prev) => prev.map((item, index) =>
          index === i ? { ...item, transferred: file.size, status: "done" as const } : item
        ));
        uploadedBefore += file.size;
        pushActivity(`已本地直传文件：${targetPath}`);
        appendTransferHistory({
          direction: "upload",
          status: "success",
          fileName: file.name,
          filePath: targetPath,
          size: file.size,
          localPath: file.path,
          message: "本地路径直传",
        });
      }
      setUploadProgress(sid, (prev) => prev ? {
        ...prev,
        current: 100,
        bytesUploaded: prev.fileSize,
        stage: "completed",
        etaSeconds: undefined,
      } : null);
      setActionStatus(`已本地直传 ${total} 个文件到 ${uploadDir}`);
      await browseLogFiles(uploadDir, { silent: true, serverId: sid });
      clearTransferProgressAfterHold(sid, setUploadProgress);
    } catch (error) {
      if (isUploadCanceled(error)) {
        /* 用户取消：不记为失败，仅提示已取消 */
        setActionStatus("已取消上传");
        if (currentUpload) {
          appendTransferHistory({
            direction: "upload",
            status: "canceled",
            fileName: currentUpload.fileName,
            filePath: currentUpload.targetPath,
            size: currentUpload.size,
            localPath: currentUpload.localPath,
            message: "用户取消",
          });
        }
        return;
      }
      const detail = error instanceof Error ? error.message : "未知错误";
      setUploadQueue(sid, (prev) => prev.map((item) =>
        item.status === "uploading" ? { ...item, status: "error" as const } : item
      ));
      setActionStatus(`上传失败：${detail}`);
      pushActivity(`上传失败：${detail}`);
      if (currentUpload) {
        appendTransferHistory({
          direction: "upload",
          status: "error",
          fileName: currentUpload.fileName,
          filePath: currentUpload.targetPath,
          size: currentUpload.size,
          localPath: currentUpload.localPath,
          message: detail,
        });
      }
      showToast("error", `上传失败：${detail}`);
    } finally {
      setUploadProgress(sid, (prev) => prev?.stage === "completed" ? prev : null);
    }
  }, [serverId, directoryPath, setUploadProgress, setUploadQueue, setActionStatus, pushActivity, showToast, appendTransferHistory, browseLogFiles]);

  /** 检测同名文件。返回 null 表示无需确认（无冲突或检测失败 —— 失败时按原行为继续，
      不因为一次目录读失败就阻断上传）。 */
  const detectConflicts = useCallback(async (files: File[]): Promise<UploadConflictItem[] | null> => {
    if (!serverId || !directoryPath) return null;
    try {
      const listing = await apiGetDirectoryListing({ serverId, directoryPath });
      const existing = new Map(
        listing.entries
          .filter((entry) => entry.kind === "file")
          .map((entry) => [entry.name, entry.size ?? 0])
      );
      const items: UploadConflictItem[] = files.map((file) => {
        const name = getUploadRelativePath(file) || file.name;
        const existingSize = existing.get(name);
        return {
          name,
          incomingSize: file.size,
          existingSize,
          conflicted: existingSize !== undefined
        };
      });
      return items.some((item) => item.conflicted) ? items : null;
    } catch {
      /* 目录读不到（权限、路径不存在、网络抖动）→ 不做冲突拦截，
         沿原有流程上传，由上传本身报错。 */
      return null;
    }
  }, [serverId, directoryPath]);

  /** 实际执行上传（不含冲突检测）。fileList 已由调用方确认过冲突处理方式。 */
  const performUpload = useCallback(async (fileList: File[]) => {
    if (!serverId || !directoryPath || fileList.length === 0) return;
    const sid = serverId;
    const { accepted, skipped } = splitUploadFiles(fileList);
    if (accepted.length === 0) {
      const message = skipped.length > 0 ? `已过滤 ${skipped.length} 个垃圾文件，无需上传` : "没有可上传的文件";
      setActionStatus(message);
      pushActivity(message);
      showToast("success", message);
      return;
    }
    const electronLocalFiles = accepted
      .map((file): LocalUploadFile | null => {
        const localPath = getElectronFilePath(file);
        if (!localPath) {
          return null;
        }
        return { path: localPath, name: getUploadRelativePath(file) || file.name, size: file.size };
      });
    /* 开启本轮上传闸门（暂停/继续/取消的载体） */
    const gate = beginUploadGate();
    if (electronLocalFiles.every(Boolean)) {
      await uploadLocalFileList(electronLocalFiles as LocalUploadFile[], gate);
      return;
    }
    const skippedCount = skipped.length;
    const total = accepted.length;
    const totalBytes = getUploadBatchSize(accepted);
    /* 初始化逐文件队列：全部先标 pending，随循环推进 */
    setUploadQueue(sid,
      accepted.map((file) => ({
        name: getUploadRelativePath(file) || file.name,
        size: file.size,
        transferred: 0,
        status: "pending" as const
      }))
    );
    const uploadDir = directoryPath.endsWith("/") ? directoryPath.slice(0, -1) : directoryPath;
    let currentUpload: { fileName: string; relativePath: string; localPath: string; targetPath: string; size: number } | null = null;
    let uploadedBefore = 0;
    const speedState = { sampleTime: Date.now(), sampleOffset: 0, speed: 0 };
    setActionStatus(`正在上传 ${total} 个文件${skippedCount ? `（已过滤 ${skippedCount} 个垃圾文件）` : ""}...`);
    /* 同 uploadLocalFileList：开始即刷新目标目录，正在上传的文件立刻可见 */
    void browseLogFiles(uploadDir, { silent: true, serverId: sid });
    window.setTimeout(() => { void browseLogFiles(uploadDir, { silent: true, serverId: sid }); }, 2000);
    try {
      for (let i = 0; i < accepted.length; i++) {
        /* 文件边界检查点：暂停时挂起，取消时抛 TransferCancelledError */
        await gate?.checkpoint();
        const file = accepted[i];
        const relativePath = getUploadRelativePath(file);
        const localPath = getUploadLocalPath(file);
        const targetPath = `${uploadDir}/${relativePath}`;
        currentUpload = { fileName: file.name, relativePath, localPath, targetPath, size: file.size };
        setUploadQueue(sid, (prev) => prev.map((item, index) =>
          index === i ? { ...item, status: "uploading" as const } : item
        ));
        setUploadProgress(sid, {
          current: getUploadPercent(uploadedBefore, totalBytes),
          total,
          fileName: `(${i + 1}/${total}) ${relativePath}`,
          currentFileName: relativePath.split("/").pop() || relativePath,
          currentTargetDir: uploadDir,
          fileSize: totalBytes,
          bytesUploaded: uploadedBefore,
          speed: speedState.speed,
          stage: "preparing",
          transferMode: "browser",
          fileIndex: i + 1,
          totalFiles: total,
          remainingFiles: Math.max(0, total - i - 1),
        });
        await uploadOneFileWithBatchProgress(file, targetPath, {
          uploadedBefore,
          totalBytes,
          fileIndex: i + 1,
          totalFiles: total,
          displayName: relativePath,
          targetDir: uploadDir,
          speedState,
        }, gate);
        uploadedBefore += file.size;
        setUploadQueue(sid, (prev) => prev.map((item, index) =>
          index === i ? { ...item, transferred: file.size, status: "done" as const } : item
        ));
        pushActivity(`已上传文件：${targetPath}`);
        appendTransferHistory({
          direction: "upload",
          status: "success",
          fileName: file.name,
          filePath: targetPath,
          size: file.size,
          localPath,
        });
      }
      setUploadProgress(sid, (prev) => prev ? {
        ...prev,
        current: 100,
        bytesUploaded: prev.fileSize,
        stage: "completed",
        etaSeconds: undefined,
      } : null);
      setActionStatus(`已上传 ${total} 个文件到 ${uploadDir}${skippedCount ? `（跳过 ${skippedCount} 个垃圾文件）` : ""}`);
      await browseLogFiles(uploadDir, { silent: true, serverId: sid });
      clearTransferProgressAfterHold(sid, setUploadProgress);
    } catch (error) {
      if (isUploadCanceled(error)) {
        /* 用户取消：不记为失败，仅提示已取消 */
        setActionStatus("已取消上传");
        if (currentUpload) {
          appendTransferHistory({
            direction: "upload",
            status: "canceled",
            fileName: currentUpload.fileName,
            filePath: currentUpload.targetPath,
            size: currentUpload.size,
            localPath: currentUpload.localPath,
            message: "用户取消",
          });
        }
        return;
      }
      const detail = error instanceof Error ? error.message : "未知错误";
      setActionStatus(`上传失败：${detail}`);
      pushActivity(`上传失败：${detail}`);
      if (currentUpload) {
        appendTransferHistory({
          direction: "upload",
          status: "error",
          fileName: currentUpload.fileName,
          filePath: currentUpload.targetPath,
          size: currentUpload.size,
          localPath: currentUpload.localPath,
          message: detail,
        });
      }
      showToast("error", `上传失败：${detail}`);
    } finally {
      setUploadProgress(sid, (prev) => prev?.stage === "completed" ? prev : null);
    }
  }, [serverId, directoryPath, uploadOneFileWithBatchProgress, uploadLocalFileList, setUploadProgress, setUploadQueue, setActionStatus, pushActivity, showToast, appendTransferHistory, browseLogFiles, beginUploadGate]);

  /** 本地路径直传（Electron）的同名检测。返回 null 表示无需确认。 */
  const detectLocalFileConflicts = useCallback(async (
    localFiles: Array<{ name: string; size: number }>
  ): Promise<UploadConflictItem[] | null> => {
    if (!serverId || !directoryPath) return null;
    try {
      const listing = await apiGetDirectoryListing({ serverId, directoryPath });
      const existing = new Map(
        listing.entries
          .filter((entry) => entry.kind === "file")
          .map((entry) => [entry.name, entry.size ?? 0])
      );
      const items: UploadConflictItem[] = localFiles.map((file) => {
        const existingSize = existing.get(file.name);
        return {
          name: file.name,
          incomingSize: file.size,
          existingSize,
          conflicted: existingSize !== undefined
        };
      });
      return items.some((item) => item.conflicted) ? items : null;
    } catch {
      return null;
    }
  }, [serverId, directoryPath]);

  const uploadFileList = useCallback(async (fileList: File[]) => {
    if (!serverId || !directoryPath || fileList.length === 0) return;
    const { accepted } = splitUploadFiles(fileList);
    if (accepted.length === 0) {
      /* 全部被过滤：交给 performUpload 走原有的提示逻辑 */
      await performUpload(fileList);
      return;
    }
    const conflicts = await detectConflicts(accepted);
    if (conflicts) {
      pendingUploadsRef.current.set(serverId, { files: accepted, localFiles: null, perFile: {} });
      setUploadConflicts(serverId, conflicts);
      return;
    }
    await performUpload(accepted);
  }, [serverId, directoryPath, performUpload, detectConflicts, setUploadConflicts]);

  /**
   * 用户确认冲突处理：对 skip 的文件排除，对 rename 的加后缀，其余原样覆盖。
   */
  const confirmUpload = useCallback(async (options: {
    resolution: ConflictResolution;
    perFile?: Record<string, ConflictResolution>;
  }) => {
    const sid = serverId;
    const pending = pendingUploadsRef.current.get(sid) ?? null;
    setUploadConflicts(sid, null);
    pendingUploadsRef.current.delete(sid);
    if (!pending) return;

    /* Electron 本地路径直传分支 */
    if (pending.localFiles && pending.localFiles.length > 0) {
      const resolutionOfLocal = (name: string): ConflictResolution =>
        (options.perFile || {})[name] ?? options.resolution;
      const kept = pending.localFiles.filter((file) => resolutionOfLocal(file.name) !== "skip");
      const skippedLocal = pending.localFiles.length - kept.length;
      if (skippedLocal > 0) {
        const message = `已跳过 ${skippedLocal} 个同名文件`;
        setActionStatus(message);
        pushActivity(message);
      }
      if (kept.length > 0) {
        await uploadLocalFileList(kept, beginUploadGate());
      }
      return;
    }

    const perFile = options.perFile || {};
    const resolutionOf = (file: File): ConflictResolution => {
      const name = getUploadRelativePath(file) || file.name;
      return perFile[name] ?? options.resolution;
    };

    const toUpload: File[] = [];
    let skippedCount = 0;
    for (const file of pending.files) {
      const resolution = resolutionOf(file);
      if (resolution === "skip") {
        skippedCount += 1;
        continue;
      }
      if (resolution === "rename") {
        /* 重命名走「加时间戳后缀」，不改文件内容；
           远端落点由 performUpload 用 file.name 推导，这里替换 name。 */
        const stamp = Date.now().toString().slice(-6);
        const dot = file.name.lastIndexOf(".");
        const renamed = dot > 0
          ? `${file.name.slice(0, dot)}.${stamp}${file.name.slice(dot)}`
          : `${file.name}.${stamp}`;
        toUpload.push(new File([file], renamed, { type: file.type, lastModified: file.lastModified }));
        continue;
      }
      toUpload.push(file);
    }

    if (skippedCount > 0) {
      const message = `已跳过 ${skippedCount} 个同名文件`;
      setActionStatus(message);
      pushActivity(message);
    }
    if (toUpload.length > 0) {
      await performUpload(toUpload);
    }
  }, [serverId, performUpload, uploadLocalFileList, beginUploadGate, setUploadConflicts, setActionStatus, pushActivity]);

  const cancelUploadConflicts = useCallback(() => {
    pendingUploadsRef.current.delete(serverId);
    setUploadConflicts(serverId, null);
  }, [serverId, setUploadConflicts]);

  const uploadFiles = useCallback(async () => {
    if (!serverId || !directoryPath) return;
    const electronAPI = (window as any).electronAPI;
    if (electronAPI?.localPickFiles) {
      const result = await electronAPI.localPickFiles();
      if (result?.ok && Array.isArray(result.files) && result.files.length > 0) {
        /* Electron 走本地路径直传，没有 File 对象；
           仍要做同名检测 —— 否则这条路径依旧是静默覆盖。 */
        const conflictItems = await detectLocalFileConflicts(result.files);
        if (conflictItems) {
          pendingUploadsRef.current.set(serverId, {
            files: [],
            localFiles: result.files as LocalUploadFile[],
            perFile: {}
          });
          setUploadConflicts(serverId, conflictItems);
          return;
        }
        await uploadLocalFileList(result.files, beginUploadGate());
      }
      return;
    }
    const input = document.createElement("input");
    input.type = "file";
    input.multiple = true;
    input.onchange = async () => {
      const files = input.files;
      if (!files || files.length === 0) return;
      await uploadFileList(Array.from(files));
    };
    input.click();
  }, [serverId, directoryPath, uploadFileList, uploadLocalFileList, beginUploadGate, detectLocalFileConflicts, setUploadConflicts]);

  const uploadDirectory = useCallback(async () => {
    if (!serverId || !directoryPath) return;
    const input = document.createElement("input");
    input.type = "file";
    (input as any).webkitdirectory = true;
    input.onchange = async () => {
      const files = input.files;
      if (!files || files.length === 0) return;
      await uploadFileList(Array.from(files));
    };
    input.click();
  }, [serverId, directoryPath, uploadFileList]);

  const handleFileDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    if (!serverId || !directoryPath || isBusy) return;

    const items = e.dataTransfer.items;
    if (items && items.length > 0) {
      const entries: FileSystemEntry[] = [];
      for (let i = 0; i < items.length; i++) {
        const entry = items[i].webkitGetAsEntry?.();
        if (entry) entries.push(entry);
      }
      if (entries.some((en) => en.isDirectory)) {
        void (async () => {
          const allFiles = await collectFilesFromEntries(entries);
          if (allFiles.length > 0) void uploadFileList(allFiles);
        })();
        return;
      }
    }

    const files = Array.from(e.dataTransfer.files);
    if (files.length === 0) return;
    void uploadFileList(files);
  }, [serverId, directoryPath, isBusy, setIsDragOver, uploadFileList]);

  return {
    downloadFile,
    cancelDownload,
    /* 下载暂停/继续（2026-11-07）：与上传同一套闸门模型 */
    downloadPaused: downloadTasksRef.current.get(serverId)?.paused ?? false,
    pauseDownload,
    resumeDownload,
    uploadFiles,
    uploadFileList,
    uploadDirectory,
    handleFileDrop,
    /* 同名冲突检测（静默覆盖修复）：返回当前 serverId 的槽位值 */
    uploadConflicts,
    confirmUpload,
    cancelUploadConflicts,
    /* 上传流程控制（暂停 / 继续 / 取消） */
    uploadPaused,
    pauseUpload,
    resumeUpload,
    cancelUpload,
  };
}
