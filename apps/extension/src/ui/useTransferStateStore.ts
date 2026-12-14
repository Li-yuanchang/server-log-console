import { useCallback, useState } from "react";
import type { UploadProgressState, DownloadProgressState } from "./FeedbackOverlays.js";
import type { UploadConflictItem } from "./UploadConflictDialog.js";

/**
 * 传输状态 Store（2026-12-08，用户反馈「多服务器切换时上传进度/修改时间串台」）
 *
 * 背景缺陷：此前 uploadProgress / downloadProgress / uploadFileQueue / 暂停态 / 冲突待确认
 * 全是 App 层的**单个 useState**，没有 serverId 维度。同时打开多台服务器（目录往往一致）时：
 *   ① 行内进度条只按「文件名 + 目标目录」匹配 → 另一台服务器同目录同名文件误挂进度条；
 *   ② 上传任务的异步闭环持有旧 serverId 的闭包，仍往全局 state 写 → 覆盖当前服务器数据。
 *
 * 设计：所有传输态按 serverId 分槽存储（Record<serverId, T>），写入一律带 serverId；
 * UI 只读取「当前 serverId」那一槽。这样不同服务器的上传/下载互不可见、互不覆盖，
 * 也天然支持「多个服务器同目录同时上传」各自独立推进。
 *
 * setter 全部用 useCallback 固定引用：传进 useFileTransfer / useBatchDownload 的 deps
 * 不会因进度刷新而变化，避免下游 useCallback 每帧重建。
 */

export type UploadFileQueueItem = {
  name: string;
  size: number;
  transferred: number;
  status: "pending" | "uploading" | "done" | "error";
};

type Updater<T> = T | ((prev: T) => T);

export type TransferStateStore = {
  uploadProgressByServer: Record<string, UploadProgressState>;
  downloadProgressByServer: Record<string, DownloadProgressState>;
  uploadQueueByServer: Record<string, UploadFileQueueItem[]>;
  uploadPausedByServer: Record<string, boolean>;
  uploadConflictsByServer: Record<string, UploadConflictItem[] | null>;
  setUploadProgress: (serverId: string, updater: Updater<UploadProgressState | null>) => void;
  setDownloadProgress: (serverId: string, updater: Updater<DownloadProgressState | null>) => void;
  setUploadQueue: (serverId: string, updater: Updater<UploadFileQueueItem[]>) => void;
  /** 队列清空用 setUploadQueue(sid, [])，内部会删除该 key */
  setUploadPaused: (serverId: string, updater: Updater<boolean>) => void;
  setUploadConflicts: (serverId: string, updater: Updater<UploadConflictItem[] | null>) => void;
};

function resolveUpdater<T>(updater: Updater<T>, prev: T): T {
  return typeof updater === "function" ? (updater as (p: T) => T)(prev) : updater;
}

export function useTransferStateStore(): TransferStateStore {
  const [uploadProgressByServer, setUploadProgressByServer] = useState<Record<string, UploadProgressState>>({});
  const [downloadProgressByServer, setDownloadProgressByServer] = useState<Record<string, DownloadProgressState>>({});
  const [uploadQueueByServer, setUploadQueueByServer] = useState<Record<string, UploadFileQueueItem[]>>({});
  const [uploadPausedByServer, setUploadPausedByServer] = useState<Record<string, boolean>>({});
  const [uploadConflictsByServer, setUploadConflictsByServer] = useState<Record<string, UploadConflictItem[] | null>>({});

  const setUploadProgress = useCallback((serverId: string, updater: Updater<UploadProgressState | null>) => {
    if (!serverId) return;
    setUploadProgressByServer((prev) => {
      const current = prev[serverId] ?? null;
      const next = resolveUpdater(updater, current);
      if (next == null) {
        if (!(serverId in prev)) return prev;
        const copy = { ...prev };
        delete copy[serverId];
        return copy;
      }
      if (prev[serverId] === next) return prev;
      return { ...prev, [serverId]: next };
    });
  }, []);

  const setDownloadProgress = useCallback((serverId: string, updater: Updater<DownloadProgressState | null>) => {
    if (!serverId) return;
    setDownloadProgressByServer((prev) => {
      const current = prev[serverId] ?? null;
      const next = resolveUpdater(updater, current);
      if (next == null) {
        if (!(serverId in prev)) return prev;
        const copy = { ...prev };
        delete copy[serverId];
        return copy;
      }
      if (prev[serverId] === next) return prev;
      return { ...prev, [serverId]: next };
    });
  }, []);

  const setUploadQueue = useCallback((serverId: string, updater: Updater<UploadFileQueueItem[]>) => {
    if (!serverId) return;
    setUploadQueueByServer((prev) => {
      const current = prev[serverId] ?? [];
      const next = resolveUpdater(updater, current);
      if (!next || next.length === 0) {
        if (!(serverId in prev)) return prev;
        const copy = { ...prev };
        delete copy[serverId];
        return copy;
      }
      return { ...prev, [serverId]: next };
    });
  }, []);

  const setUploadPaused = useCallback((serverId: string, updater: Updater<boolean>) => {
    if (!serverId) return;
    setUploadPausedByServer((prev) => {
      const current = Boolean(prev[serverId]);
      const next = resolveUpdater(updater, current);
      if (next === current) return prev;
      if (!next) {
        if (!(serverId in prev)) return prev;
        const copy = { ...prev };
        delete copy[serverId];
        return copy;
      }
      return { ...prev, [serverId]: true };
    });
  }, []);

  const setUploadConflicts = useCallback((serverId: string, updater: Updater<UploadConflictItem[] | null>) => {
    if (!serverId) return;
    setUploadConflictsByServer((prev) => {
      const current = prev[serverId] ?? null;
      const next = resolveUpdater(updater, current);
      if (next == null) {
        if (!(serverId in prev)) return prev;
        const copy = { ...prev };
        delete copy[serverId];
        return copy;
      }
      return { ...prev, [serverId]: next };
    });
  }, []);

  return {
    uploadProgressByServer,
    downloadProgressByServer,
    uploadQueueByServer,
    uploadPausedByServer,
    uploadConflictsByServer,
    setUploadProgress,
    setDownloadProgress,
    setUploadQueue,
    setUploadPaused,
    setUploadConflicts,
  };
}
