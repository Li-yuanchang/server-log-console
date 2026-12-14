import { Client, type ClientChannel, type ConnectConfig, type SFTPWrapper } from "ssh2";
import * as SshAlgorithms from "ssh2/lib/protocol/constants.js";
import type {
  CipherAlgorithm as TypesCipher,
  KexAlgorithm as TypesKex,
  MacAlgorithm as TypesMac,
  ServerHostKeyAlgorithm as TypesHostKey
} from "ssh2";
import type { JumpServerAssetOption } from "@server-log-console/shared";
import { CredentialResolverService } from "../servers/credential-resolver.service.js";
import { LocalConfigService } from "../servers/local-config.service.js";
import { ServerRegistryService } from "../servers/server-registry.service.js";

export interface SftpWriteHandle {
  writeChunk(data: Buffer, offset: number): Promise<void>;
  close(): Promise<void>;
}

export interface SftpSession {
  stat(filePath: string): Promise<{ size: number; mtime: number; readable: boolean }>;
  read(filePath: string, offset: number, length: number): Promise<Buffer>;
  write(filePath: string, data: Buffer): Promise<void>;
  fastPut(localPath: string, remotePath: string, onProgress?: (transferred: number, chunkBytes: number, totalBytes: number) => void): Promise<void>;
  openForWrite(filePath: string): Promise<SftpWriteHandle>;
  openForAppend(filePath: string): Promise<SftpWriteHandle>;
  unlink(filePath: string): Promise<void>;
  listDirectory(directoryPath: string): Promise<Array<{ name: string; path: string; kind: "file" | "directory" }>>;
  rmdir(directoryPath: string): Promise<void>;
  rename(oldPath: string, newPath: string): Promise<void>;
  ensureDir(dirPath: string): Promise<void>;
  close(): void;
  /** 掐断底层 SFTP 通道（fastPut 无法中途 abort，取消传输只能销毁通道） */
  destroy(): void;
}

export interface ManagedSshConnection {
  client: Client;
  cleanup: () => void;
  mode: "direct" | "bastion" | "jumpserver-shell";
  shellStream?: ClientChannel;
  initialBuffer?: string;
}

interface JumpServerAssetCandidate {
  id: string;
  name: string;
  address: string;
  platform?: string;
  organization?: string;
  comment?: string;
}

function humanizeSshError(error: unknown, context: { username?: string; host?: string; port?: number }): string {
  const raw = error instanceof Error ? error.message : String(error);
  return humanizeSshErrorText(raw, context);
}

/**
 * 老旧 sshd 算法兼容（XenServer 6.5 / CentOS 5 / RHEL 5 等）。
 *
 * 背景：ssh2 1.x 的默认算法列表只含 SHA-2 起步的现代算法
 * （curve25519-sha256、ecdh-*、group14-sha256…）。XenServer 6.5 底层是
 * OpenSSH_4.3，KEXINIT 只提供 group1 / group14 / group-exchange 的 **sha1** 变体
 * 与 ssh-rsa 主机密钥，与默认列表零交集，连接直接以
 * `Handshake failed: no matching key exchange algorithm` 失败。
 * FinalShell 能连，是因为它自带老算法兜底；这里补上同样的兜底。
 *
 * 策略：先按 ssh2 默认列表连（现代算法优先，不让兼容档拉低所有机器的安全等级）；
 * 只有当首轮失败于算法协商时，才追加「仅老服务器需要」的算法重试一次。
 * 追加的是 ssh2 运行时 SUPPORTED_* 里、但不在 DEFAULT_* 里的算法，
 * 全部在进程内取交集后使用——写死会命中「本机 OpenSSL 不支持该 cipher」
 * 之类的二次失败（实测 blowfish-cbc / cast128-cbc 在 macOS 上不可用）。
 */
function pickLegacyAlgorithms<T>(supported: readonly T[], defaults: readonly T[], order: readonly T[]): T[] {
  const supportedSet = new Set(supported);
  const defaultSet = new Set(defaults);
  return order.filter((item) => supportedSet.has(item) && !defaultSet.has(item));
}

const LEGACY_ALGORITHMS: NonNullable<ConnectConfig["algorithms"]> = {
  kex: pickLegacyAlgorithms(
    SshAlgorithms.SUPPORTED_KEX,
    SshAlgorithms.DEFAULT_KEX,
    [
      "diffie-hellman-group-exchange-sha256",
      "diffie-hellman-group-exchange-sha1",
      "diffie-hellman-group14-sha1",
      "diffie-hellman-group1-sha1"
    ]
  ),
  serverHostKey: pickLegacyAlgorithms(
    SshAlgorithms.SUPPORTED_SERVER_HOST_KEY,
    SshAlgorithms.DEFAULT_SERVER_HOST_KEY,
    ["ssh-rsa", "ssh-dss"]
  ),
  cipher: pickLegacyAlgorithms(
    SshAlgorithms.SUPPORTED_CIPHER,
    SshAlgorithms.DEFAULT_CIPHER,
    [
      "aes128-ctr",
      "aes192-ctr",
      "aes256-ctr",
      "aes128-cbc",
      "aes192-cbc",
      "aes256-cbc",
      "3des-cbc",
      "blowfish-cbc",
      "cast128-cbc"
    ]
  ),
  hmac: pickLegacyAlgorithms(
    SshAlgorithms.SUPPORTED_MAC,
    SshAlgorithms.DEFAULT_MAC,
    ["hmac-sha1", "hmac-sha1-96", "hmac-md5", "hmac-md5-96", "hmac-ripemd160"]
  )
};

/** 首轮失败是否属于「算法协商无交集」——只有这类失败才值得用老算法重试 */
function isAlgorithmNegotiationError(error: unknown): boolean {
  const raw = error instanceof Error ? error.message : String(error);
  return /no matching (key exchange|cipher|mac|host key|compression)|handshake failed|before handshake|kex|algorithm/i.test(raw);
}

/**
 * @types/ssh2 把 algorithms 各字段声明为 `AlgorithmList<T> | T[]`，
 * 其中 AlgorithmList 是 `{ append, prepend, remove }` 形式（不可迭代）。
 * 我们只产出数组形态，非数组一律视为「未指定」。
 */
function toAlgorithmArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

/** ssh2 的 cfg.algorithms 是「追加到默认列表之后」，不是替换：现代算法仍优先 */
function withLegacyAlgorithms(config: ConnectConfig): ConnectConfig {
  const base = (config.algorithms ?? {}) as Record<string, unknown>;
  return {
    ...config,
    algorithms: {
      ...base,
      kex: [...toAlgorithmArray<TypesKex>(base.kex), ...toAlgorithmArray<TypesKex>(LEGACY_ALGORITHMS.kex)],
      serverHostKey: [...toAlgorithmArray<TypesHostKey>(base.serverHostKey), ...toAlgorithmArray<TypesHostKey>(LEGACY_ALGORITHMS.serverHostKey)],
      cipher: [...toAlgorithmArray<TypesCipher>(base.cipher), ...toAlgorithmArray<TypesCipher>(LEGACY_ALGORITHMS.cipher)],
      hmac: [...toAlgorithmArray<TypesMac>(base.hmac), ...toAlgorithmArray<TypesMac>(LEGACY_ALGORITHMS.hmac)]
    }
  };
}

/** sshd 的 MaxSessions（默认 10）耗尽或连接半死时，新通道会被远端拒绝。
    识别这类错误以便上层踢掉整条连接重建，而不是在僵死连接上无限重试。 */
function isChannelOpenFailureError(error: unknown): boolean {
  const raw = error instanceof Error ? error.message : String(error);
  return /channel open failure|open failed|all sessions|too many sessions|session open/i.test(raw);
}

function humanizeSshErrorText(raw: string, context: { username?: string; host?: string; port?: number }): string {
  const target = `${context.username || "?"}@${context.host || "?"}:${context.port || 22}`;

  if (/All configured authentication methods failed/i.test(raw)) {
    return `认证失败 (${target})：用户名或密码/密钥不正确`;
  }
  if (/ECONNREFUSED/i.test(raw)) {
    return `连接被拒绝 (${target})：目标端口未开放或服务未启动`;
  }
  if (/ETIMEDOUT|timed? ?out/i.test(raw)) {
    return `连接超时 (${target})：目标不可达或网络不通`;
  }
  if (/ENOTFOUND|getaddrinfo/i.test(raw)) {
    return `域名解析失败 (${target})：请检查主机地址`;
  }
  if (/EHOSTUNREACH/i.test(raw)) {
    return `主机不可达 (${target})：网络不通`;
  }
  if (/ECONNRESET|socket hang up|connection lost/i.test(raw)) {
    return `连接被重置 (${target})：远程主机关闭了连接`;
  }
  if (/no matching (key exchange|cipher|mac|host key|compression)/i.test(raw)) {
    return `SSH 算法协商失败 (${target})：对方 sshd 过旧或已禁用老算法，与服务端无共同算法`;
  }
  if (/handshake failed|key exchange|before handshake/i.test(raw)) {
    return `SSH 握手失败 (${target})：目标端口可能不是 SSH 服务`;
  }
  if (/ENETUNREACH/i.test(raw)) {
    return `网络不可达 (${target})：无法访问目标网络`;
  }
  if (/No route to host/i.test(raw)) {
    return `无路由 (${target})：目标主机不可达`;
  }
  if (/permission denied/i.test(raw)) {
    return `权限被拒 (${target})：用户名或密码/密钥不正确`;
  }

  return `${raw} (${target})`;
}

function escapeShellSingleQuotes(value: string) {
  return value.replace(/'/g, `'"'"'`);
}

const TARGET_SHELL_PROMPT_PATTERN = /(\[[^\]\n]+@[^\]\n]+[^\n]*[#$]\s*$)|([#$]\s*$)/m;

function buildJumpServerCwdMarker() {
  return `__SLC_CWD_READY_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}__`;
}

/**
 * 终端初始目录命令：目录存在则进入；不存在/不可读时逐级回退（$HOME → /），
 * 不向用户暴露内部标记（[slc]），也绝不让 cd 失败把终端留在半途。
 * 绝不使用 clear —— 真 clear 会连滚动缓冲一起清掉（\e[3J），把 SSH 登录横幅
 * （Last login … from …）也抹掉；用户需要看到上次访问时间/IP。
 *
 * 历史（2026-10-04）：旧实现靠命令末尾 `printf '\033[1A\r\033[J'` 擦掉回显，
 * 假设回显只占一行 —— 宽屏成立；窄屏（≤50 列）命令折行 3~4 行，只擦掉了
 * 最后一行，前面几行 cd 语句直接可见（用户反馈"小屏幕多显示了一条 cd"）。
 * 现改为 stty 两步注入：先 `stty -echo; printf '@'`（探针 '@' 出现 = 回显已关、
 * 且 stty 已执行），再发不可见的擦除+cd+恢复回显载荷 —— 与终端宽度彻底解耦。
 *
 * 注意：必须在登录横幅/首个提示符出现之后再注入本命令（见 primeTerminalCwd）。
 */
function buildTerminalCwdPayload(cwd: string) {
  const escapedCwd = escapeShellSingleQuotes(cwd);
  return `cd -- '${escapedCwd}' 2>/dev/null || cd -- "$HOME" 2>/dev/null || cd / 2>/dev/null`;
}

/**
 * 回显抑制两步式：第一步关回显并打探针；第二步载荷开头先擦掉第一步的回显残迹。
 *
 * 探针标记 `@@SLC@@`（CWD_PROBE_MARKER）——两个坑都要绕开：
 *  ① 源码/命令回显里不能出现这个标记：命令用八进制转义写
 *     `printf '\100\100SLC\100\100'`，命令文本本身不含 '@'。历史上写的是字面
 *     `printf '@'`，回显里就带 '@'，探针"命中自己的回显"，在 stty -echo 尚未生效时
 *     就误判命中 → 载荷被回显 → 内部命令泄漏到屏幕。
 *  ② 不能拿历史 buffer 判命中：登录提示符 `[root@localhost …]#` 本身就含 '@'，
 *     全量扫描会在发命令前就命中。故探针只扫"发出关回显命令之后到达的新数据"
 *     （见 injectTerminalCwd 的 probeWindow）。
 */
const CWD_PROBE_MARKER = "@@SLC@@";
const STTY_ECHO_OFF = `stty -echo; printf '\\100\\100SLC\\100\\100'\r`;
const CWD_ERASE_OUTPUT_PATTERN = /\x1b\[J/;

/**
 * 新开 shell 的初始目录注入（回显抑制版，宽度无关）：
 * ① 等登录横幅 + 首个提示符（P1）；
 * ② `stty -echo; printf '\100\100SLC\100\100'` —— 探针标记到达即证明回显已关；
 * ③ 载荷 `printf '\033[1A\r\033[J'`（擦掉 P1 行上的 stty 回显残迹）
 *    + `stty echo`（恢复）+ cd —— 全程不可见；
 * 横幅/回显/擦除的完整字节作为 initialBuffer 返回，交由调用方回放。
 * 任一步超时：回退旧方案（回显可见的 cd + 单行擦除）并恢复回显，保证可用性。
 */
function injectTerminalCwd(
  stream: ClientChannel,
  cwd: string | undefined,
  options: { waitForFirstPrompt: boolean; timeoutMs: number },
  onSettled: (initialBuffer: string) => void
): void {
  const targetCwd = cwd?.trim();
  if (!targetCwd) {
    onSettled("");
    return;
  }
  let buffer = "";
  let phase: "prompt" | "hidden" | "payload" = options.waitForFirstPrompt ? "prompt" : "hidden";
  // 探针窗口：只累积"发出关回显命令之后"到达的数据。绝不能扫全量 buffer ——
  // 登录提示符 `[root@localhost …]#` 自身就含 '@'，全量扫描会在命令生效前误判命中。
  let probeWindow = "";
  let settled = false;
  let settleTimer: ReturnType<typeof setTimeout> | undefined;
  let hardTimer: ReturnType<typeof setTimeout>;

  const finish = () => {
    if (settled) return;
    settled = true;
    clearTimeout(hardTimer);
    if (settleTimer) clearTimeout(settleTimer);
    stream.off("data", onData);
    onSettled(buffer);
  };

  /** 兜底：回退旧行为（回显可见的 cd + 单行擦除），并确保回显处于开启状态 */
  const fallback = () => {
    stream.write(`stty echo\r`);
    stream.write(`${buildTerminalCwdPayload(targetCwd)}; printf '\\033[1A\\r\\033[J'\r`);
    settleTimer = setTimeout(finish, 300);
  };

  /** 进入隐藏阶段：清空探针窗口、关回显并打探针（探针只在窗口内判命中） */
  const beginHidden = () => {
    phase = "hidden";
    probeWindow = "";
    stream.write(STTY_ECHO_OFF);
  };

  const onData = (chunk: Buffer | string) => {
    const text = chunk.toString();
    buffer += text;
    probeWindow += text;
    if (phase === "prompt") {
      // P1：登录横幅已输出、首个提示符出现
      if (SHELL_PROMPT_TAIL_PATTERN.test(buffer)) {
        beginHidden();
      }
      return;
    }
    if (phase === "hidden") {
      // 探针标记到达 = stty -echo 已执行、回显已关 → 载荷不可见。
      // 只认"关回显命令发出后新到达"的数据，避免命中提示符里的 '@' 或命令回显。
      if (probeWindow.includes(CWD_PROBE_MARKER)) {
        phase = "payload";
        stream.write(`printf '\\033[1A\\r\\033[J'; stty echo; ${buildTerminalCwdPayload(targetCwd)}\r`);
      }
      return;
    }
    // 载荷的擦除输出到达后，稍等提示符重绘完成即收尾
    if (CWD_ERASE_OUTPUT_PATTERN.test(buffer)) {
      if (settleTimer) clearTimeout(settleTimer);
      settleTimer = setTimeout(finish, 200);
    }
  };

  // 复用会话（池化连接 / JumpServer shell）：已处于提示符，无需等待首提示符，
  // 立即进入隐藏阶段。原实现该路径漏发 STTY_ECHO_OFF，只能等超时兜底。
  if (!options.waitForFirstPrompt) {
    beginHidden();
  }

  hardTimer = setTimeout(fallback, options.timeoutMs);
  stream.on("data", onData);
}

/** 旧版单行擦除命令：仅作 injectTerminalCwd 超时兜底 */
function buildTerminalCwdLegacyCommand(cwd: string) {
  const escapedCwd = escapeShellSingleQuotes(cwd);
  return `cd -- '${escapedCwd}' 2>/dev/null || cd -- "$HOME" 2>/dev/null || cd / 2>/dev/null; printf '\\033[1A\\r\\033[J'`;
}

/** 提示符行尾（`root@x:~# ` / `$ `）：用于判断登录横幅已输出、可以注入命令 */
const SHELL_PROMPT_TAIL_PATTERN = /[#$]\s*$/;

/**
 * 新开 shell 的初始目录注入：等登录横幅 + 首个提示符出现后走回显抑制注入，
 * 横幅/回显/擦除的完整字节作为 initialBuffer 返回，交由调用方回放。
 */
function primeTerminalCwd(stream: ClientChannel, cwd: string | undefined, timeoutMs = 5000): Promise<string> {
  return new Promise((resolve) => {
    injectTerminalCwd(stream, cwd, { waitForFirstPrompt: true, timeoutMs }, (initialBuffer) => resolve(initialBuffer));
  });
}

function applyTerminalCwd(stream: ClientChannel, cwd?: string) {
  /* 池化复用的活会话（含 JumpServer 堡垒机 shell）：同样走回显抑制注入。
     fire-and-forget；超时兜底会恢复回显并回退旧行为。 */
  injectTerminalCwd(stream, cwd, { waitForFirstPrompt: false, timeoutMs: 3000 }, () => {});
}

/**
 * SSH 连接全链路打点（2026-10-21）。
 *
 * 背景：此前本文件几乎没有任何日志（全文仅 1 处 console.warn），
 * 「打开服务器卡很久、关掉重开才好」这类问题在日志里完全查不到 ——
 * 探针文件里只有 app activate / 窗口事件，没有任何连接尝试记录。
 *
 * 打点范围（只记关键节点，避免噪声）：
 *   - 池命中 / 新建
 *   - 每次尝试的目标与耗时（成功/失败都能算出 30s×N 的串行回退代价）
 *   - 最终失败原因
 * 经 main.cjs 的 console 桥接写入 /tmp/slc-main-probe.txt（前缀 gateway log）。
 */
function sshLog(message: string) {
  console.log(`[ssh] ${message}`);
}

export class SshExecutorService {
  private static readonly IDLE_TTL = 120_000;
  private static readonly MAX_LIFETIME = 600_000;
  /* fastPut 静止看门狗（2026-12-14）：通道半死/被回收时 ssh2 可能把写请求
     缓冲起来永不应答，fastPut 回调永不触发 —— 表现为进度条卡在 0% 永不结束。
     这里按「多久没有新字节」判定，而不是按总耗时（大文件耗时本来就长）。 */
  private static readonly PUT_STALL_TIMEOUT = 120_000;

  private sftpCache = new Map<string, { client: Client; sftp: SFTPWrapper; idleTimer: ReturnType<typeof setTimeout>; maxTimer: ReturnType<typeof setTimeout> }>();
  private execCache = new Map<string, { connection: ManagedSshConnection; idleTimer: ReturnType<typeof setTimeout>; maxTimer: ReturnType<typeof setTimeout>; busy: number; evictPending?: boolean }>();
  /* 在途 SFTP 传输计数（serverId → 条数）：下载流与上传句柄都算在内。
     evict 定时器到点时若有在途传输则顺延，否则 IDLE_TTL=120s/MAX_LIFETIME=600s
     会强拆超过 2 分钟/10 分钟的长传输。此前只统计了下载流，上行长传没被保护 ——
     单个大文件传过 10 分钟必被 MAX_LIFETIME 腰斩，重传还得从零开始。 */
  private sftpActive = new Map<string, number>();

  constructor(
    private readonly serverRegistry: ServerRegistryService,
    private readonly credentialResolver: CredentialResolverService,
    private readonly localConfigService: LocalConfigService
  ) {}

  /**
   * Get or create a cached SFTP connection for the given server.
   * SSH handshake is the bottleneck (~1.3s for JumpServer), so reusing connections
   * across operations (browse → open → slice) saves significant latency.
   */
  private async acquireSftp(serverId: string, timeoutMs = 30000): Promise<SFTPWrapper> {
    const cached = this.sftpCache.get(serverId);
    if (cached) {
      clearTimeout(cached.idleTimer);
      cached.idleTimer = setTimeout(() => this.evictSftp(serverId), SshExecutorService.IDLE_TTL);
      return cached.sftp;
    }

    const server = this.serverRegistry.getServer(serverId);
    const credentials = this.credentialResolver.resolve(server);

    const { client, sftp } = await this.connectWithLegacyFallback<{ client: Client; sftp: SFTPWrapper }>((extra) => new Promise<{ client: Client; sftp: SFTPWrapper }>((resolve, reject) => {
      const c = this.createSshClient(credentials.password);
      let settled = false;

      const timeout = setTimeout(() => {
        if (settled) return;
        settled = true;
        c.end();
        reject(new Error(`SFTP 连接超时 (${credentials.host}:${credentials.port})：超过 ${timeoutMs}ms`));
      }, timeoutMs);

      c
        .on("ready", () => {
          c.sftp((error, s) => {
            if (error) {
              if (!settled) { settled = true; clearTimeout(timeout); c.end(); reject(error); }
              return;
            }
            settled = true;
            clearTimeout(timeout);
            resolve({ client: c, sftp: s });
          });
        })
        .on("error", (error) => {
          if (settled) return;
          settled = true;
          clearTimeout(timeout);
          reject(error);
        })
        .connect({
          host: credentials.host,
          port: credentials.port,
          username: credentials.username,
          password: credentials.password,
          privateKey: credentials.privateKey,
          tryKeyboard: true,
          readyTimeout: Math.min(timeoutMs, 20000),
          keepaliveInterval: 10000,
          keepaliveCountMax: 60,
          ...extra
        });
    })).catch((error) => {
      throw new Error(humanizeSshError(error, credentials));
    });

    // Auto-evict on disconnect / error
    client.on("close", () => this.evictSftp(serverId));
    client.on("error", () => this.evictSftp(serverId));

    const idleTimer = setTimeout(() => this.evictSftp(serverId), SshExecutorService.IDLE_TTL);
    const maxTimer = setTimeout(() => this.evictSftp(serverId), SshExecutorService.MAX_LIFETIME);
    this.sftpCache.set(serverId, { client, sftp, idleTimer, maxTimer });
    return sftp;
  }

  private evictSftp(serverId: string): void {
    /* 在途传输保护：定时器到点但仍有下载流/上传句柄在传 → 顺延两个定时器 */
    if ((this.sftpActive.get(serverId) || 0) > 0) {
      const entry = this.sftpCache.get(serverId);
      if (entry) {
        clearTimeout(entry.idleTimer);
        clearTimeout(entry.maxTimer);
        entry.idleTimer = setTimeout(() => this.evictSftp(serverId), SshExecutorService.IDLE_TTL);
        entry.maxTimer = setTimeout(() => this.evictSftp(serverId), SshExecutorService.MAX_LIFETIME);
        sshLog(`sftp 池跳过回收 server=${serverId}（在途传输 ${this.sftpActive.get(serverId)} 条）`);
      }
      return;
    }
    const entry = this.sftpCache.get(serverId);
    if (entry) {
      clearTimeout(entry.idleTimer);
      clearTimeout(entry.maxTimer);
      try { entry.client.end(); } catch {}
      this.sftpCache.delete(serverId);
      /* 通道已废弃：在途计数一并归零，否则残留计数会让该 server 永远跳过回收。
         在途传输自身的 release 幂等，事后再调用也只是空操作。 */
      this.sftpActive.delete(serverId);
    }
  }

  /* ── SSH exec pool (direct / bastion-forwarded connections) ── */

  private async acquireExecConnection(serverId: string, timeoutMs = 30000): Promise<Client> {
    const cached = this.execCache.get(serverId);
    if (cached) {
      clearTimeout(cached.idleTimer);
      cached.idleTimer = setTimeout(() => this.evictExec(serverId), SshExecutorService.IDLE_TTL);
      cached.busy++;
      sshLog(`exec 池命中 server=${serverId} busy=${cached.busy}`);
      return cached.connection.client;
    }

    // Create new connection using the existing connect chain (direct → bastion fallback)
    const server = this.serverRegistry.getServer(serverId);
    const credentials = this.credentialResolver.resolve(server);
    let connection: ManagedSshConnection;

    const bastions = this.shouldTryBastion(server) ? this.findCandidateBastions(serverId) : [];
    const preferBastionFirst = server.connectionKind === "bastion-target" || (!server.connectionKind && Boolean(server.preferredBastionId));
    const hasBastionRoute = preferBastionFirst && Boolean(server.preferredBastionId) && bastions.length > 0;

    /* 关键：记录「候选数量 + 每个候选的超时」——串行回退的总耗时 ≈ timeoutMs × 候选数，
       这正是「卡很久」的量级来源，此前完全不可见。 */
    const startedAt = Date.now();
    sshLog(
      `exec 新建连接 server=${serverId} host=${credentials.host}:${credentials.port} kind=${server.connectionKind || "direct"} `
      + `候选堡垒机=${bastions.length} 单次超时=${timeoutMs}ms 首选=${hasBastionRoute ? "bastion" : "direct"}`
    );

    /** 包一层计时：记录每次尝试的目标 / 结果 / 耗时 */
    const attempt = async <T>(label: string, run: () => Promise<T>): Promise<T> => {
      const t0 = Date.now();
      sshLog(`尝试 ${label} 开始`);
      try {
        const result = await run();
        sshLog(`尝试 ${label} 成功 耗时=${Date.now() - t0}ms`);
        return result;
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        sshLog(`尝试 ${label} 失败 耗时=${Date.now() - t0}ms 原因=${detail}`);
        throw error;
      }
    };

    if (hasBastionRoute) {
      let lastError: unknown;
      let found = false;
      for (const bastion of bastions) {
        try {
          connection = await attempt(`bastion:${bastion.name || bastion.id}`, () => this.connectManagedViaBastion(serverId, bastion.id, timeoutMs));
          found = true;
          break;
        } catch (bastionError) { lastError = bastionError; }
      }
      if (!found) {
        // Bastion failed — try direct as last resort
        try {
          connection = await attempt("direct(兜底)", () => this.connectManaged(serverId, timeoutMs));
        } catch (directError) {
          sshLog(`exec 连接彻底失败 server=${serverId} 总耗时=${Date.now() - startedAt}ms`);
          throw new Error(humanizeSshError(lastError ?? directError, credentials));
        }
      }
    } else {
      try {
        connection = await attempt("direct", () => this.connectManaged(serverId, timeoutMs));
      } catch (error) {
        if (bastions.length === 0) {
          sshLog(`exec 连接失败（无可用堡垒机）server=${serverId} 总耗时=${Date.now() - startedAt}ms`);
          throw new Error(humanizeSshError(error, credentials));
        }

        let lastError = error;
        let found = false;
        for (const bastion of bastions) {
          try {
            connection = await attempt(`bastion:${bastion.name || bastion.id}`, () => this.connectManagedViaBastion(serverId, bastion.id, timeoutMs));
            found = true;
            break;
          } catch (bastionError) { lastError = bastionError; }
        }
        if (!found) {
          sshLog(`exec 连接彻底失败 server=${serverId} 总耗时=${Date.now() - startedAt}ms`);
          throw new Error(humanizeSshError(lastError, credentials));
        }
      }
    }

    sshLog(`exec 连接建立 server=${serverId} mode=${connection!.mode} 总耗时=${Date.now() - startedAt}ms`);

    // Auto-evict on disconnect / error
    connection!.client.on("close", () => this.evictExec(serverId));
    connection!.client.on("error", () => this.evictExec(serverId));

    const idleTimer = setTimeout(() => this.evictExec(serverId), SshExecutorService.IDLE_TTL);
    const maxTimer = setTimeout(() => this.evictExec(serverId), SshExecutorService.MAX_LIFETIME);
    this.execCache.set(serverId, { connection: connection!, idleTimer, maxTimer, busy: 1 });
    return connection!.client;
  }

  private releaseExecConnection(serverId: string): void {
    const entry = this.execCache.get(serverId);
    if (!entry) return;
    entry.busy = Math.max(0, entry.busy - 1);
    if (entry.evictPending && entry.busy <= 0) {
      this.evictExec(serverId, true);
      return;
    }
    clearTimeout(entry.idleTimer);
    entry.idleTimer = setTimeout(() => this.evictExec(serverId), SshExecutorService.IDLE_TTL);
  }

  private evictExec(serverId: string, force = false): void {
    const entry = this.execCache.get(serverId);
    if (!entry) return;
    if (!force && entry.busy > 0) {
      // Other operations still in-flight — defer eviction until they release
      entry.evictPending = true;
      return;
    }
    clearTimeout(entry.idleTimer);
    clearTimeout(entry.maxTimer);
    try { entry.connection.cleanup(); } catch {}
    this.execCache.delete(serverId);
  }

  /** Dispose all cached connections — call on app shutdown. */
  disposeAllCaches(): void {
    for (const [id] of this.sftpCache) this.evictSftp(id);
    for (const [id] of this.execCache) this.evictExec(id, true);
  }

  async exec(serverId: string, command: string, timeoutMs = 45000): Promise<string> {
    try {
      return await this.execOnce(serverId, command, timeoutMs);
    } catch (error) {
      if (!isChannelOpenFailureError(error)) throw error;
      // 远端拒绝打开新通道：当前连接的会话已耗尽或半死。
      // 踢掉该服务器的全部连接池（含 SFTP），用全新连接重试一次。
      // 必须 force：LIVE tail 常驻占着 busy=1，普通 evict 会永远 defer，
      // 重试会落回同一条僵尸连接（2026-11-04 用户反馈的检索秒败）。
      // tail 的流会被连带断开，由既有自动重连在全新连接上恢复。
      this.evictExec(serverId, true);
      this.evictSftp(serverId);
      return await this.execOnce(serverId, command, timeoutMs);
    }
  }

  private async execOnce(serverId: string, command: string, timeoutMs = 45000): Promise<string> {
    await this.acquireExecConnection(serverId, timeoutMs);
    const cached = this.execCache.get(serverId);
    try {
      if (cached?.connection.mode === "jumpserver-shell" && cached.connection.shellStream) {
        return await this.execWithShellConnection(cached.connection, command, timeoutMs, { preserveConnection: true });
      }
      return await this.execOnClient(cached!.connection.client, command, timeoutMs);
    } catch (error) {
      this.evictExec(serverId);
      throw error;
    } finally {
      this.releaseExecConnection(serverId);
    }
  }

  async execWithStdin(serverId: string, command: string, stdinData: string | Buffer, timeoutMs = 120000): Promise<string> {
    const client = await this.acquireExecConnection(serverId, timeoutMs);
    try {
      return await this.execOnClientStdin(client, command, stdinData, timeoutMs);
    } catch (error) {
      this.evictExec(serverId);
      throw error;
    } finally {
      this.releaseExecConnection(serverId);
    }
  }

  async connectForStreaming(serverId: string, timeoutMs = 45000): Promise<ManagedSshConnection> {
    await this.acquireExecConnection(serverId, timeoutMs);
    const cached = this.execCache.get(serverId)!;
    // Return a lightweight handle — cleanup does NOT close the pooled client
    return {
      client: cached.connection.client,
      shellStream: cached.connection.shellStream,
      cleanup: () => this.releaseExecConnection(serverId),
      mode: cached.connection.mode ?? "direct"
    };
  }

  async execViaBastionHost(bastionId: string, targetHost: string, command: string, timeoutMs = 45000): Promise<string> {
    const bastion = this.serverRegistry.getServer(bastionId);
    if (!this.isJumpServerBastion(bastion)) {
      throw new Error("指定的服务器不是 JumpServer 堡垒机。");
    }
    const bastionCredentials = this.credentialResolver.resolve(bastion);

    return this.connectWithLegacyFallback<string>((extra) => new Promise<string>((resolve, reject) => {
      const client = this.createSshClient(bastionCredentials.password);
      let settled = false;

      const timeout = setTimeout(() => {
        if (settled) return;
        settled = true;
        client.end();
        reject(new Error(`通过堡垒机连接 ${targetHost} 超时，超过 ${timeoutMs}ms`));
      }, timeoutMs);

      client
        .on("ready", () => {
          client.shell({ term: "xterm", cols: 160, rows: 48 }, async (error, stream) => {
            if (error) {
              if (!settled) { settled = true; clearTimeout(timeout); client.end(); reject(error); }
              return;
            }

            try {
              await waitForPatterns(stream, [{ key: "menu", pattern: /Opt>\s*$/m }], timeoutMs, "等待 JumpServer 菜单超时");

              const searchOutput = await sendAndWaitForPatterns(
                stream,
                `/${targetHost}\r`,
                [
                  { key: "host-select", pattern: /\[Host\]>\s*$/m },
                  { key: "target-shell", pattern: TARGET_SHELL_PROMPT_PATTERN },
                  { key: "no-match", pattern: /(没有匹配|No matched asset|没有找到)/i }
                ],
                timeoutMs,
                "JumpServer 资产搜索超时"
              );

              if (searchOutput.key === "no-match") {
                throw new Error(`JumpServer 未找到目标资产：${targetHost}`);
              }

              if (searchOutput.key === "host-select") {
                const candidates = parseJumpServerAssetCandidates(searchOutput.buffer);
                const exact = candidates.filter((c) => c.address === targetHost);
                const pick = exact.length === 1 ? exact[0] : candidates.length === 1 ? candidates[0] : null;
                if (!pick) {
                  const preview = candidates.slice(0, 5).map((c) => `${c.id}:${c.name}@${c.address}`).join("，");
                  throw new Error(`JumpServer 搜索到多个资产，无法自动命中：${preview}`);
                }
                const connectOutput = await sendAndWaitForPatterns(
                  stream,
                  `${pick.id}\r`,
                  [
                    { key: "target-shell", pattern: /(\[[^\]\n]+@[^\]\n]+[^\n]*[#$]\s*$)|([#$]\s*$)/m },
                    { key: "auth-failed", pattern: /(permission denied|认证失败|连接失败)/i }
                  ],
                  timeoutMs,
                  "JumpServer 进入目标主机超时"
                );
                if (connectOutput.key === "auth-failed") {
                  throw new Error(`JumpServer 进入 ${targetHost} 认证失败`);
                }
              }

              if (settled) return;
              settled = true;
              clearTimeout(timeout);

              const conn: ManagedSshConnection = {
                client,
                shellStream: stream,
                cleanup: () => { stream.end("exit\r"); client.end(); },
                mode: "jumpserver-shell"
              };
              try {
                const output = await this.execWithShellConnection(conn, command, timeoutMs);
                resolve(output);
              } catch (execError) {
                reject(execError);
              }
            } catch (shellError) {
              if (settled) return;
              settled = true;
              clearTimeout(timeout);
              stream.end("q\r");
              client.end();
              reject(shellError);
            }
          });
        })
        .on("error", (error) => {
          if (settled) return;
          settled = true;
          clearTimeout(timeout);
          reject(error);
        })
        .connect({
          host: bastionCredentials.host,
          port: bastionCredentials.port,
          username: bastionCredentials.username,
          password: bastionCredentials.password,
          privateKey: bastionCredentials.privateKey,
          tryKeyboard: true,
          readyTimeout: Math.min(timeoutMs, 20000),
          keepaliveInterval: 10000,
          keepaliveCountMax: 30,
          ...extra
        });
    }));
  }

  async execWithManagedConnection(connection: ManagedSshConnection, command: string, timeoutMs = 45000): Promise<string> {
    return this.execWithConnection(connection, command, timeoutMs);
  }

  async execJson<T>(serverId: string, command: string, timeoutMs = 45000): Promise<T> {
    const output = await this.exec(serverId, command, timeoutMs);

    try {
      return JSON.parse(output) as T;
    } catch {
      throw new Error(`Expected JSON output from remote command, received: ${output.slice(0, 500)}`);
    }
  }

  async sftpListDirectory(serverId: string, directoryPath: string): Promise<Array<{ name: string; path: string; kind: "file" | "directory"; size?: number; modifiedTime?: string }>> {
    const sftp = await this.acquireSftp(serverId);

    return new Promise((resolve, reject) => {
      sftp.readdir(directoryPath, (readError, list) => {
        if (readError) {
          this.evictSftp(serverId);
          reject(new Error(`SFTP 读取目录失败：${readError.message}`));
          return;
        }

        const entries = (list || [])
          .filter((item) => !item.filename.startsWith("."))
          .map((item) => {
            const isDir = (item.attrs.mode & 0o40000) !== 0;
            const fullPath = directoryPath === "/" ? `/${item.filename}` : `${directoryPath}/${item.filename}`;
            return {
              name: item.filename,
              path: fullPath,
              kind: (isDir ? "directory" : "file") as "file" | "directory",
              size: isDir ? undefined : item.attrs.size,
              modifiedTime: item.attrs.mtime ? new Date(item.attrs.mtime * 1000).toISOString() : undefined
            };
          })
          .sort((a, b) => {
            if (a.kind !== b.kind) return a.kind === "directory" ? -1 : 1;
            return a.name.localeCompare(b.name);
          });

        resolve(entries);
      });
    });
  }

  async sftpStat(serverId: string, filePath: string): Promise<{ size: number; mtime: number; readable: boolean }> {
    const sftp = await this.acquireSftp(serverId);
    return new Promise((resolve, reject) => {
      sftp.stat(filePath, (statError, stats) => {
        if (statError) {
          this.evictSftp(serverId);
          reject(new Error(`SFTP stat 失败 (${filePath})：${statError.message}`));
          return;
        }
        resolve({ size: stats.size, mtime: stats.mtime, readable: (stats.mode & 0o444) !== 0 });
      });
    });
  }

  /**
   * JumpServer SFTP 不支持 sftp.stat()，改用 readdir 父目录获取文件属性。
   * Uses cached SFTP connection to avoid repeated SSH handshakes.
   */
  async sftpStatViaReaddir(serverId: string, filePath: string): Promise<{ size: number; mtime: number; readable: boolean; kind: "file" | "directory" }> {
    const lastSlash = filePath.lastIndexOf("/");
    const parentDir = lastSlash > 0 ? filePath.substring(0, lastSlash) : "/";
    const fileName = filePath.substring(lastSlash + 1);

    const sftp = await this.acquireSftp(serverId);

    return new Promise((resolve, reject) => {
      sftp.readdir(parentDir, (readError, list) => {
        if (readError) {
          this.evictSftp(serverId);
          reject(new Error(`SFTP readdir 失败 (${parentDir})：${readError.message}`));
          return;
        }
        const entry = (list || []).find((item) => item.filename === fileName);
        if (!entry) {
          reject(new Error(`文件不存在：${filePath}`));
          return;
        }
        resolve({
          size: entry.attrs.size,
          mtime: entry.attrs.mtime,
          readable: (entry.attrs.mode & 0o444) !== 0,
          kind: (entry.attrs.mode & 0o40000) !== 0 ? "directory" : "file"
        });
      });
    });
  }

  async sftpReadRange(serverId: string, filePath: string, offset: number, length: number): Promise<Buffer> {
    const sftp = await this.acquireSftp(serverId);

    return new Promise<Buffer>((resolve, reject) => {
      sftp.open(filePath, "r", (openError, handle) => {
        if (openError) {
          this.evictSftp(serverId);
          reject(new Error(`SFTP open 失败 (${filePath})：${openError.message}`));
          return;
        }
        const buf = Buffer.alloc(length);
        sftp.read(handle, buf, 0, length, offset, (readError, bytesRead) => {
          sftp.close(handle, () => {});
          if (readError) {
            this.evictSftp(serverId);
            reject(new Error(`SFTP read 失败 (${filePath})：${readError.message}`));
            return;
          }
          resolve(buf.subarray(0, bytesRead));
        });
      });
    });
  }

  /**
   * readdir(stat) + open+read using cached SFTP connection.
   * Supports offset=-1 (tail mode) — computes offset from file size internally.
   */
  async sftpStatAndRead(
    serverId: string,
    filePath: string,
    offset: number,
    length: number
  ): Promise<{ stat: { size: number; mtime: number; readable: boolean }; data: Buffer }> {
    const lastSlash = filePath.lastIndexOf("/");
    const parentDir = lastSlash > 0 ? filePath.substring(0, lastSlash) : "/";
    const fileName = filePath.substring(lastSlash + 1);

    const sftp = await this.acquireSftp(serverId);

    // Step 1: readdir parent to get file stat
    const fileStat = await new Promise<{ size: number; mtime: number; readable: boolean }>((resolve, reject) => {
      sftp.readdir(parentDir, (readError, list) => {
        if (readError) {
          this.evictSftp(serverId);
          reject(new Error(`SFTP readdir 失败 (${parentDir})：${readError.message}`));
          return;
        }
        const entry = (list || []).find((item) => item.filename === fileName);
        if (!entry) { reject(new Error(`文件不存在：${filePath}`)); return; }
        resolve({ size: entry.attrs.size, mtime: entry.attrs.mtime, readable: (entry.attrs.mode & 0o444) !== 0 });
      });
    });

    // Compute effective read range
    const effectiveOffset = offset === -1 ? Math.max(0, fileStat.size - length) : offset;
    const remaining = Math.max(0, fileStat.size - effectiveOffset);
    const effectiveLength = Math.min(length, remaining);

    if (effectiveLength <= 0) {
      return { stat: fileStat, data: Buffer.alloc(0) };
    }

    // Step 2: open + read on the same cached connection
    const data = await new Promise<Buffer>((resolve, reject) => {
      sftp.open(filePath, "r", (openError, handle) => {
        if (openError) {
          this.evictSftp(serverId);
          reject(new Error(`SFTP open 失败 (${filePath})：${openError.message}`));
          return;
        }
        const buf = Buffer.alloc(effectiveLength);
        sftp.read(handle, buf, 0, effectiveLength, effectiveOffset, (readErr, bytesRead) => {
          sftp.close(handle, () => {});
          if (readErr) {
            this.evictSftp(serverId);
            reject(new Error(`SFTP read 失败 (${filePath})：${readErr.message}`));
            return;
          }
          resolve(buf.subarray(0, bytesRead));
        });
      });
    });

    return { stat: fileStat, data };
  }

  /**
   * Execute a command and return stdout as a raw Readable stream (for streaming download).
   * The returned object includes the stream and a cleanup function to call on completion/error.
   */
  async execRawStream(serverId: string, command: string, timeoutMs = 600000): Promise<{
    stream: import("stream").Readable;
    cleanup: () => void;
  }> {
    const connection = await this.connectForStreaming(serverId, timeoutMs);

    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        connection.cleanup();
        reject(new Error(`SSH stream command timed out after ${timeoutMs}ms`));
      }, timeoutMs);

      connection.client.exec(command, (error, channel) => {
        if (error) {
          clearTimeout(timeout);
          connection.cleanup();
          reject(error);
          return;
        }

        const cleanup = () => {
          clearTimeout(timeout);
          connection.cleanup();
        };

        channel.on("close", () => cleanup());
        channel.on("error", () => cleanup());

        // Resolve immediately with the stdout stream
        resolve({ stream: channel, cleanup });
      });
    });
  }

  /**
   * Create a readable stream for a remote file using the cached SFTP connection.
   */
  async sftpCreateReadStream(serverId: string, filePath: string, opts?: { start?: number }): Promise<import("ssh2").ReadStream> {
    const sftp = await this.acquireSftp(serverId);
    const stream = sftp.createReadStream(filePath, opts && opts.start ? { start: opts.start } : undefined);
    this.trackSftpStream(serverId, stream);
    return stream;
  }

  /* 在途传输计数：evict 定时器见到在途传输会顺延。
     返回的 release 幂等（下载流的 close 与 error 可能先后触发，防双扣）。 */
  private beginSftpTransfer(serverId: string): () => void {
    this.sftpActive.set(serverId, (this.sftpActive.get(serverId) || 0) + 1);
    let settled = false;
    return () => {
      if (settled) return;
      settled = true;
      const remaining = (this.sftpActive.get(serverId) || 1) - 1;
      if (remaining > 0) {
        this.sftpActive.set(serverId, remaining);
        return;
      }
      this.sftpActive.delete(serverId);
      /* 传输结束后重置空闲基准，回收计时从传输结束起算 */
      const entry = this.sftpCache.get(serverId);
      if (entry) {
        clearTimeout(entry.idleTimer);
        entry.idleTimer = setTimeout(() => this.evictSftp(serverId), SshExecutorService.IDLE_TTL);
      }
    };
  }

  private trackSftpStream(serverId: string, stream: import("ssh2").ReadStream): void {
    const release = this.beginSftpTransfer(serverId);
    stream.on("close", release);
    stream.on("error", release);
  }

  async sftpOpenSession(serverId: string): Promise<SftpSession> {
    const sftp = await this.acquireSftp(serverId);
    const self = this;
    function createWriteHandle(handle: Buffer): SftpWriteHandle {
      /* 写句柄存活期间算作在途传输：分片上传是「开句柄 → 多批写入 → 关闭」，
         整个会话可能远超 MAX_LIFETIME，不保护会被回收定时器强拆。 */
      const release = self.beginSftpTransfer(serverId);
      return {
        writeChunk(data: Buffer, offset: number): Promise<void> {
          return new Promise<void>((res, rej) => {
            const CHUNK = 32 * 1024;
            let pos = 0;
            function next() {
              if (pos >= data.length) return res();
              const end = Math.min(pos + CHUNK, data.length);
              sftp.write(handle, data, pos, end - pos, offset + pos, (err) => {
                if (err) { self.evictSftp(serverId); return rej(new Error(`SFTP write 失败 (offset=${offset + pos})：${err.message}`)); }
                pos = end;
                next();
              });
            }
            next();
          });
        },
        close(): Promise<void> {
          return new Promise<void>((res) => sftp.close(handle, () => { release(); res(); }));
        }
      };
    }

    return {
      stat(filePath: string) {
        return new Promise((resolve, reject) => {
          sftp.stat(filePath, (err, stats) => {
            if (err) { self.evictSftp(serverId); return reject(new Error(`SFTP stat 失败 (${filePath})：${err.message}`)); }
            resolve({ size: stats.size, mtime: stats.mtime, readable: (stats.mode & 0o444) !== 0 });
          });
        });
      },
      read(filePath: string, offset: number, length: number) {
        return new Promise((resolve, reject) => {
          sftp.open(filePath, "r", (openErr, handle) => {
            if (openErr) { self.evictSftp(serverId); return reject(new Error(`SFTP open 失败 (${filePath})：${openErr.message}`)); }
            const buf = Buffer.alloc(length);
            sftp.read(handle, buf, 0, length, offset, (readErr, bytesRead) => {
              sftp.close(handle, () => {});
              if (readErr) { self.evictSftp(serverId); return reject(new Error(`SFTP read 失败 (${filePath})：${readErr.message}`)); }
              resolve(buf.subarray(0, bytesRead));
            });
          });
        });
      },
      write(filePath: string, data: Buffer) {
        return new Promise<void>((resolve, reject) => {
          sftp.open(filePath, "w", (openErr, handle) => {
            if (openErr) { self.evictSftp(serverId); return reject(new Error(`SFTP open(write) 失败 (${filePath})：${openErr.message}`)); }
            const CHUNK = 32 * 1024;
            let offset = 0;
            function writeNext() {
              if (offset >= data.length) { sftp.close(handle, () => {}); return resolve(); }
              const end = Math.min(offset + CHUNK, data.length);
              sftp.write(handle, data, offset, end - offset, offset, (writeErr) => {
                if (writeErr) { sftp.close(handle, () => {}); self.evictSftp(serverId); return reject(new Error(`SFTP write 失败 (${filePath} offset=${offset})：${writeErr.message}`)); }
                offset = end;
                writeNext();
              });
            }
            writeNext();
          });
        });
      },
      fastPut(localPath: string, remotePath: string, onProgress?: (transferred: number, chunkBytes: number, totalBytes: number) => void) {
        /* 上行长传纳入在途保护：否则传超过 MAX_LIFETIME(10min) 会被回收定时器
           强拆通道，fastPut 直接失败，用户只能整文件重传。 */
        const release = self.beginSftpTransfer(serverId);
        return new Promise<void>((resolve, reject) => {
          /* 静止看门狗（2026-12-14）：任何回调（含完成）前，若超过
             PUT_STALL_TIMEOUT 没有任何新字节，判定通道已死 → 踢池 + 让本次
             上传失败，前端立刻看到错误而不是无限等待。 */
          let settled = false;
          let lastActivity = Date.now();
          const stallTimer = setInterval(() => {
            if (settled) return;
            if (Date.now() - lastActivity < SshExecutorService.PUT_STALL_TIMEOUT) return;
            settled = true;
            clearInterval(stallTimer);
            release();
            self.evictSftp(serverId);
            reject(new Error(`SFTP 上传长时间无响应（${Math.round(SshExecutorService.PUT_STALL_TIMEOUT / 1000)}s 内无字节进展）：${remotePath}`));
          }, 5000);

          sftp.fastPut(localPath, remotePath, {
            concurrency: 8,
            chunkSize: 128 * 1024,
            step: (total, chunkBytes, totalBytes) => {
              lastActivity = Date.now();
              onProgress?.(total, chunkBytes, totalBytes);
            },
          }, (error) => {
            if (settled) return;
            settled = true;
            clearInterval(stallTimer);
            release();
            if (error) {
              self.evictSftp(serverId);
              reject(new Error(`SFTP fastPut 失败 (${remotePath})：${error.message}`));
              return;
            }
            resolve();
          });
        });
      },
      openForWrite(filePath: string): Promise<SftpWriteHandle> {
        return new Promise((resolve, reject) => {
          sftp.open(filePath, "w", (openErr, handle) => {
            if (openErr) { self.evictSftp(serverId); return reject(new Error(`SFTP open(write) 失败 (${filePath})：${openErr.message}`)); }
            resolve(createWriteHandle(handle));
          });
        });
      },
      openForAppend(filePath: string): Promise<SftpWriteHandle> {
        return new Promise((resolve, reject) => {
          sftp.open(filePath, "r+", (openErr, handle) => {
            if (openErr) { self.evictSftp(serverId); return reject(new Error(`SFTP open(append) 失败 (${filePath})：${openErr.message}`)); }
            resolve(createWriteHandle(handle));
          });
        });
      },
      unlink(filePath: string) {
        return new Promise<void>((resolve, reject) => {
          sftp.unlink(filePath, (err) => {
            if (err) { self.evictSftp(serverId); return reject(new Error(`SFTP unlink 失败 (${filePath})：${err.message}`)); }
            resolve();
          });
        });
      },
      listDirectory(directoryPath: string) {
        return new Promise<Array<{ name: string; path: string; kind: "file" | "directory" }>>((resolve, reject) => {
          sftp.readdir(directoryPath, (err, list) => {
            if (err) { self.evictSftp(serverId); return reject(new Error(`SFTP 读取目录失败 (${directoryPath})：${err.message}`)); }
            const entries = (list || [])
              .filter((item) => item.filename !== "." && item.filename !== "..")
              .map((item) => {
                const isDir = (item.attrs.mode & 0o40000) !== 0;
                const fullPath = directoryPath === "/" ? `/${item.filename}` : `${directoryPath}/${item.filename}`;
                return {
                  name: item.filename,
                  path: fullPath,
                  kind: (isDir ? "directory" : "file") as "file" | "directory"
                };
              });
            resolve(entries);
          });
        });
      },
      rmdir(directoryPath: string) {
        return new Promise<void>((resolve, reject) => {
          sftp.rmdir(directoryPath, (err) => {
            if (err) { self.evictSftp(serverId); return reject(new Error(`SFTP rmdir 失败 (${directoryPath})：${err.message}`)); }
            resolve();
          });
        });
      },
      rename(oldPath: string, newPath: string) {
        return new Promise<void>((resolve, reject) => {
          sftp.rename(oldPath, newPath, (err) => {
            if (err) { self.evictSftp(serverId); return reject(new Error(`SFTP rename 失败 (${oldPath} → ${newPath})：${err.message}`)); }
            resolve();
          });
        });
      },
      async ensureDir(dirPath: string) {
        const parts = dirPath.split("/").filter(Boolean);
        let current = "";
        for (const part of parts) {
          current += "/" + part;
          await new Promise<void>((resolve) => {
            sftp.mkdir(current, (err) => {
              // Ignore errors (directory may already exist)
              resolve();
            });
          });
        }
      },
      close() {
        // No-op: pool manages connection lifecycle
      },
      /* 传输取消钩子（2026-11-07）：fastPut 无法中途 abort，唯一手段是掐断
         底层 SFTP 通道让传输 promise 以错误收场。连接池会把这条死连接踢掉，
         后续传输自动开新会话（与「通道耗尽后强制踢池」同一套自愈机制）。
         ⚠️ 2026-12-14：「踢掉」此前只是注释里的话 —— destroy 只 end 了通道，
         缓存条目仍在，下一次 acquireSftp 会命中这条 closing 通道；ssh2 的
         sendOrBuffer 在 outgoing.state !== 'open' 时把请求塞进缓冲、回调永不
         触发，表现为「上传卡住不动」。现在显式踢池，确保下次重连。 */
      destroy() {
        try {
          sftp.end();
        } catch {
          /* 通道可能已死，忽略 */
        }
        /* 只踢「确实是这条通道」的缓存，避免误伤期间新建的其他连接 */
        const cached = self.sftpCache.get(serverId);
        if (cached && cached.sftp === sftp) {
          try { cached.client.end(); } catch {}
          clearTimeout(cached.idleTimer);
          clearTimeout(cached.maxTimer);
          self.sftpCache.delete(serverId);
          self.sftpActive.delete(serverId);
        }
      }
    };
  }

  async listBastionAssets(bastionId: string, keyword: string, timeoutMs = 30000): Promise<JumpServerAssetOption[]> {
    const bastion = this.serverRegistry.getServer(bastionId);
    if (!this.isJumpServerBastion(bastion)) {
      throw new Error("指定的服务器不是 JumpServer 堡垒机。");
    }
    const fakeTarget = { host: keyword || "", name: "" } as ReturnType<ServerRegistryService["getServer"]>;
    const assets = await this.queryJumpServerAssets(fakeTarget, bastion.id, keyword || "", timeoutMs);
    return assets.map((asset) => ({
      id: asset.id,
      name: asset.name,
      address: asset.address,
      platform: asset.platform,
      organization: asset.organization,
      comment: asset.comment
    }));
  }

  async searchJumpServerAssets(serverId: string, bastionId: string | undefined, keyword: string, timeoutMs = 30000): Promise<JumpServerAssetOption[]> {
    const targetServer = this.serverRegistry.getServer(serverId);
    const bastion = this.resolveJumpServerBastion(serverId, bastionId);
    if (!this.isJumpServerBastion(bastion)) {
      throw new Error("当前入口不是 JumpServer 账号，无法使用资产搜索。");
    }

    const assets = await this.queryJumpServerAssets(targetServer, bastion.id, keyword.trim() || targetServer.host, timeoutMs);
    return assets.map((asset) => ({
      id: asset.id,
      name: asset.name,
      address: asset.address,
      platform: asset.platform,
      organization: asset.organization,
      comment: asset.comment
    }));
  }

  async probe(serverId: string, timeoutMs = 15000): Promise<{ mode: ManagedSshConnection["mode"] }> {
    const server = this.serverRegistry.getServer(serverId);
    const credentials = this.credentialResolver.resolve(server);
    try {
      const connection = await this.connectManaged(serverId, timeoutMs);
      const mode = connection.mode;
      connection.cleanup();
      return { mode };
    } catch (error) {
      throw new Error(humanizeSshError(error, credentials));
    }
  }

  /** 草稿连接测试（2026-10-23）：用**请求里的**参数直连一次，不查注册表、不写配置。
      供设置中心「新建/编辑连接」表单在保存前验证主机、端口、账号密码是否可用。
      失败时统一过一遍 humanizeSshError，避免把 "All configured authentication methods failed"
      这类英文原文直接甩给用户（与既有 probe / exec 的报错口径保持一致）。 */
  async probeWithCredentials(
    credentials: { host: string; port: number; username: string; password?: string; privateKey?: string },
    command: string,
    timeoutMs = 20000
  ): Promise<string> {
    const connection = await this.connectWithLegacyFallback<Client>((extra) => {
      const client = this.createSshClient(credentials.password);
      return new Promise<Client>((resolve, reject) => {
      let settled = false;
      const timeout = setTimeout(() => {
        if (settled) return;
        settled = true;
        client.end();
        reject(new Error(`SSH connect timed out after ${timeoutMs}ms`));
      }, timeoutMs);

      client
        .on("ready", () => {
          if (settled) return;
          settled = true;
          clearTimeout(timeout);
          resolve(client);
        })
        .on("error", (error) => {
          if (settled) return;
          settled = true;
          clearTimeout(timeout);
          client.end();
          reject(error);
        })
        .connect({
          host: credentials.host,
          port: credentials.port,
          username: credentials.username,
          password: credentials.password,
          privateKey: credentials.privateKey,
          readyTimeout: Math.min(timeoutMs, 20000),
          tryKeyboard: true,
          ...extra
        });
      });
    }).catch((error: unknown) => {
      throw new Error(humanizeSshError(error, credentials));
    });

    try {
      return await this.execOnClient(connection, command, timeoutMs);
    } finally {
      try { connection.end(); } catch {}
    }
  }

  async connectJumpServerTerminal(serverId: string, bastionId: string | undefined, timeoutMs = 30000): Promise<ManagedSshConnection> {
    const currentServer = this.serverRegistry.getServer(serverId);
    if (this.isJumpServerBastion(currentServer)) {
      return this.openJumpServerShellManaged(currentServer.id, timeoutMs);
    }

    const bastion = this.resolveJumpServerBastion(serverId, bastionId);
    if (!this.isJumpServerBastion(bastion)) {
      throw new Error("当前没有可用的 JumpServer 入口账号。");
    }

    return this.openJumpServerShellManaged(bastion.id, timeoutMs);
  }

  async connectTerminal(serverId: string, bastionId: string | undefined, timeoutMs = 30000, cwd?: string): Promise<ManagedSshConnection> {
    const currentServer = this.serverRegistry.getServer(serverId);
    if (this.isJumpServerBastion(currentServer)) {
      return this.connectJumpServerTerminal(serverId, bastionId, timeoutMs);
    }

    let connection: ManagedSshConnection;
    const shouldUseBastion = currentServer.connectionKind === "bastion-target" || (!currentServer.connectionKind && Boolean(bastionId));

    if (shouldUseBastion && bastionId) {
      const bastion = this.serverRegistry.getServer(bastionId);
      connection = this.isJumpServerBastion(bastion)
        ? await this.connectManagedViaJumpServerShell(serverId, bastion.id, timeoutMs)
        : await this.connectManagedViaBastion(serverId, bastion.id, timeoutMs);
    } else {
      connection = await this.connectManaged(serverId, timeoutMs);
    }

    if (connection.shellStream) {
      applyTerminalCwd(connection.shellStream, cwd);
      return connection;
    }

    return this.connectWithLegacyFallback<ManagedSshConnection>((extra) => new Promise<ManagedSshConnection>((resolve, reject) => {
      const shellOpts: Record<string, unknown> = { term: "xterm", cols: 160, rows: 48 };
      connection.client.shell(shellOpts, async (error, stream) => {
        if (error) {
          connection.cleanup();
          reject(error);
          return;
        }

        // 等登录横幅 + 首个提示符出现后再注入 cd，避免回显落在横幅之前、
        // 擦除时误擦横幅；返回的字节由调用方作为 initialBuffer 回放。
        const initialBuffer = await primeTerminalCwd(stream, cwd);

        resolve({
          client: connection.client,
          mode: connection.mode,
          shellStream: stream,
          initialBuffer,
          cleanup: () => {
            stream.end("exit\r");
            connection.cleanup();
          }
        });
      });
    }));
  }

  /** Run command on a pooled Client (no cleanup — pool manages lifecycle). */
  private execOnClient(client: Client, command: string, timeoutMs: number): Promise<string> {
    return new Promise<string>((resolve, reject) => {
      let stdout = "";
      let stderr = "";
      let settled = false;

      const timeout = setTimeout(() => {
        if (settled) return;
        settled = true;
        reject(new Error(`SSH command timed out after ${timeoutMs}ms`));
      }, timeoutMs);

      client.exec(command, (error, stream) => {
        if (error) {
          clearTimeout(timeout);
          settled = true;
          reject(error);
          return;
        }

        stream.on("data", (chunk: Buffer | string) => { stdout += chunk.toString(); });
        stream.stderr.on("data", (chunk: Buffer | string) => { stderr += chunk.toString(); });

        stream.on("close", (code: number | undefined) => {
          if (settled) return;
          clearTimeout(timeout);
          settled = true;
          if (code && code !== 0 && stdout.length === 0) {
            reject(new Error(stderr || `SSH command failed with exit code ${code}`));
            return;
          }
          resolve(stdout || stderr);
        });
      });
    });
  }

  /** Run command with stdin on a pooled Client. */
  private execOnClientStdin(client: Client, command: string, stdinData: string | Buffer, timeoutMs: number): Promise<string> {
    return new Promise<string>((resolve, reject) => {
      let stdout = "";
      let stderr = "";
      let settled = false;

      const timeout = setTimeout(() => {
        if (settled) return;
        settled = true;
        reject(new Error(`SSH command timed out after ${timeoutMs}ms`));
      }, timeoutMs);

      client.exec(command, (error, stream) => {
        if (error) {
          clearTimeout(timeout);
          settled = true;
          reject(error);
          return;
        }

        stream.on("data", (chunk: Buffer | string) => { stdout += chunk.toString(); });
        stream.stderr.on("data", (chunk: Buffer | string) => { stderr += chunk.toString(); });

        stream.on("close", (code: number | undefined) => {
          if (settled) return;
          clearTimeout(timeout);
          settled = true;
          if (code && code !== 0 && stdout.length === 0) {
            reject(new Error(stderr || `SSH command failed with exit code ${code}`));
            return;
          }
          resolve(stdout || stderr);
        });

        stream.write(stdinData);
        stream.end();
      });
    });
  }

  private execWithConnection(connection: ManagedSshConnection, command: string, timeoutMs: number): Promise<string> {
    if (connection.mode === "jumpserver-shell" && connection.shellStream) {
      return this.execWithShellConnection(connection, command, timeoutMs);
    }

    return new Promise<string>((resolve, reject) => {
      let stdout = "";
      let stderr = "";
      let settled = false;

      const timeout = setTimeout(() => {
        if (settled) return;
        settled = true;
        connection.cleanup();
        reject(new Error(`SSH command timed out after ${timeoutMs}ms`));
      }, timeoutMs);

      connection.client.exec(command, (error, stream) => {
        if (error) {
          clearTimeout(timeout);
          settled = true;
          connection.cleanup();
          reject(error);
          return;
        }

        stream.on("data", (chunk: Buffer | string) => {
          stdout += chunk.toString();
        });

        stream.stderr.on("data", (chunk: Buffer | string) => {
          stderr += chunk.toString();
        });

        stream.on("close", (code: number | undefined) => {
          if (settled) return;
          clearTimeout(timeout);
          settled = true;
          connection.cleanup();

          if (code && code !== 0 && stdout.length === 0) {
            reject(new Error(stderr || `SSH command failed with exit code ${code}`));
            return;
          }

          resolve(stdout || stderr);
        });
      });
    });
  }

  private execWithConnectionStdin(
    connection: ManagedSshConnection,
    command: string,
    stdinData: string | Buffer,
    timeoutMs: number
  ): Promise<string> {
    return new Promise<string>((resolve, reject) => {
      let stdout = "";
      let stderr = "";
      let settled = false;

      const timeout = setTimeout(() => {
        if (settled) return;
        settled = true;
        connection.cleanup();
        reject(new Error(`SSH command timed out after ${timeoutMs}ms`));
      }, timeoutMs);

      connection.client.exec(command, (error, stream) => {
        if (error) {
          clearTimeout(timeout);
          settled = true;
          connection.cleanup();
          reject(error);
          return;
        }

        stream.on("data", (chunk: Buffer | string) => {
          stdout += chunk.toString();
        });

        stream.stderr.on("data", (chunk: Buffer | string) => {
          stderr += chunk.toString();
        });

        stream.on("close", (code: number | undefined) => {
          if (settled) return;
          clearTimeout(timeout);
          settled = true;
          connection.cleanup();

          if (code && code !== 0 && stdout.length === 0) {
            reject(new Error(stderr || `SSH command failed with exit code ${code}`));
            return;
          }

          resolve(stdout || stderr);
        });

        stream.write(stdinData);
        stream.end();
      });
    });
  }

  private execWithShellConnection(
    connection: ManagedSshConnection,
    command: string,
    timeoutMs: number,
    options?: { preserveConnection?: boolean }
  ): Promise<string> {
    return new Promise<string>((resolve, reject) => {
      const shellStream = connection.shellStream;
      if (!shellStream) {
        connection.cleanup();
        reject(new Error("JumpServer shell stream is missing."));
        return;
      }

      const token = `SLC_${Date.now()}_${Math.random().toString(16).slice(2, 8)}`;
      const startMarker = `__${token}_BEGIN__`;
      const endMarker = `__${token}_END__`;
      const startLinePattern = new RegExp(`(?:\\r?\\n|^)${escapeRegExp(startMarker)}\\r?\\n`);
      const endLinePattern = new RegExp(`(?:\\r?\\n)${escapeRegExp(endMarker)}:(\\d+)\\r?\\n`);
      let buffer = "";
      let settled = false;

      const timeout = setTimeout(() => {
        if (settled) return;
        settled = true;
        cleanup();
        if (!options?.preserveConnection) {
          connection.cleanup();
        }
        reject(new Error(`JumpServer shell command timed out after ${timeoutMs}ms`));
      }, timeoutMs);

      const onData = (chunk: Buffer | string) => {
        buffer += chunk.toString();
        const startMatch = startLinePattern.exec(buffer);
        if (!startMatch) {
          return;
        }

        const endMatch = endLinePattern.exec(buffer.slice(startMatch.index + startMatch[0].length));
        if (!endMatch) {
          return;
        }

        const contentStart = startMatch.index + startMatch[0].length;
        const endRelativeIndex = buffer.slice(contentStart).indexOf(endMatch[0]);
        const segment = endRelativeIndex >= 0 ? buffer.slice(contentStart, contentStart + endRelativeIndex) : "";
        const exitCode = Number(endMatch[1] || 0);

        settled = true;
        clearTimeout(timeout);
        cleanup();
        if (!options?.preserveConnection) {
          connection.cleanup();
        }

        const cleaned = segment.replace(/^\r?\n/, "").replace(/\r/g, "");
        if (exitCode !== 0 && cleaned.trim().length === 0) {
          reject(new Error(`JumpServer shell command failed with exit code ${exitCode}`));
          return;
        }

        resolve(cleaned);
      };

      const onError = (error: Error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        cleanup();
        if (!options?.preserveConnection) {
          connection.cleanup();
        }
        reject(error);
      };

      const cleanup = () => {
        shellStream.off("data", onData);
        shellStream.off("error", onError);
      };

      shellStream.on("data", onData);
      shellStream.on("error", onError);

      shellStream.write(`printf '${startMarker}\\n'; ${command}; __slc_status=$?; printf '\\n${endMarker}:%s\\n' "$__slc_status"\r`);
    });
  }

  private createSshClient(password?: string): Client {
    const client = new Client();
    client.on("keyboard-interactive", (_name, _instructions, _lang, _prompts, finish) => {
      finish([password || ""]);
    });
    return client;
  }

  /**
   * 建连的统一入口：首轮用默认（现代）算法；若因为算法协商无交集失败，
   * 再追加老算法重试一次（XenServer 6.5 / OpenSSH 4.3 这类机器）。
   *
   * `attempt` 必须是幂等的「造 client + connect + 返回 promise」函数：
   * 失败时会整个重建，不复用上一轮已半死的 socket。
   */
  private async connectWithLegacyFallback<T>(
    attempt: (config?: ConnectConfig) => Promise<T>
  ): Promise<T> {
    try {
      return await attempt();
    } catch (error) {
      if (!isAlgorithmNegotiationError(error)) {
        throw error;
      }
      console.warn(
        `[ssh] 首轮算法协商失败（${formatErrorMessage(error)}），追加老算法（group*-sha1 / ssh-rsa / CBC）重试`
      );
      return await attempt(withLegacyAlgorithms({}));
    }
  }

  private connectManaged(serverId: string, timeoutMs: number): Promise<ManagedSshConnection> {
    const server = this.serverRegistry.getServer(serverId);
    const credentials = this.credentialResolver.resolve(server);

    return this.connectWithLegacyFallback<ManagedSshConnection>((extra) => new Promise<ManagedSshConnection>((resolve, reject) => {
      const client = this.createSshClient(credentials.password);
      let settled = false;

      const timeout = setTimeout(() => {
        if (settled) return;
        settled = true;
        client.end();
        reject(new Error(`SSH connect timed out after ${timeoutMs}ms`));
      }, timeoutMs);

      client
        .on("ready", () => {
          if (settled) return;
          settled = true;
          clearTimeout(timeout);
          resolve({
            client,
            cleanup: () => client.end(),
            mode: "direct"
          });
        })
        .on("error", (error) => {
          if (settled) return;
          settled = true;
          clearTimeout(timeout);
          reject(error);
        })
        .connect({
          host: credentials.host,
          port: credentials.port,
          username: credentials.username,
          password: credentials.password,
          privateKey: credentials.privateKey,
          readyTimeout: Math.min(timeoutMs, 20000),
          tryKeyboard: true,
          keepaliveInterval: 10000,
          keepaliveCountMax: 30,
          ...extra
        });
    }));
  }

  private async connectManagedViaBastion(serverId: string, bastionId: string, timeoutMs: number): Promise<ManagedSshConnection> {
    const targetServer = this.serverRegistry.getServer(serverId);
    const bastionServer = this.serverRegistry.getServer(bastionId);

    if (this.isJumpServerBastion(bastionServer)) {
      return this.connectManagedViaJumpServerShell(serverId, bastionId, timeoutMs);
    }

    const targetCredentials = this.credentialResolver.resolve(targetServer);
    const bastionCredentials = this.credentialResolver.resolve(bastionServer);

    return this.connectWithLegacyFallback<ManagedSshConnection>((extra) => new Promise<ManagedSshConnection>((resolve, reject) => {
      const outer = this.createSshClient(bastionCredentials.password);
      const inner = this.createSshClient(targetCredentials.password);
      let settled = false;

      const timeout = setTimeout(() => {
        if (settled) return;
        settled = true;
        inner.end();
        outer.end();
        reject(new Error(`Bastion SSH connect timed out after ${timeoutMs}ms`));
      }, timeoutMs);

      outer
        .on("ready", () => {
          outer.forwardOut("127.0.0.1", 0, targetCredentials.host, targetCredentials.port, (error, stream) => {
            if (error) {
              if (!settled) {
                settled = true;
                clearTimeout(timeout);
                outer.end();
                reject(error);
              }
              return;
            }

            inner
              .on("ready", () => {
                if (settled) return;
                settled = true;
                clearTimeout(timeout);
                resolve({
                  client: inner,
                  cleanup: () => {
                    inner.end();
                    outer.end();
                  },
                  mode: "bastion"
                });
              })
              .on("error", (innerError) => {
                if (settled) return;
                settled = true;
                clearTimeout(timeout);
                outer.end();
                reject(innerError);
              })
              .connect({
                sock: stream,
                username: targetCredentials.username,
                password: targetCredentials.password,
                privateKey: targetCredentials.privateKey,
                readyTimeout: Math.min(timeoutMs, 20000),
                tryKeyboard: true,
                keepaliveInterval: 10000,
                keepaliveCountMax: 60,
                ...extra
              });
          });
        })
        .on("error", (error) => {
          if (settled) return;
          settled = true;
          clearTimeout(timeout);
          reject(error);
        })
        .connect({
          host: bastionCredentials.host,
          port: bastionCredentials.port,
          username: bastionCredentials.username,
          password: bastionCredentials.password,
          privateKey: bastionCredentials.privateKey,
          tryKeyboard: true,
          readyTimeout: Math.min(timeoutMs, 20000),
          keepaliveInterval: 10000,
          keepaliveCountMax: 30,
          ...extra
        });
    }));
  }

  private async connectManagedViaJumpServerShell(serverId: string, bastionId: string, timeoutMs: number): Promise<ManagedSshConnection> {
    const targetServer = this.serverRegistry.getServer(serverId);
    const bastionServer = this.serverRegistry.getServer(bastionId);
    const bastionCredentials = this.credentialResolver.resolve(bastionServer);
    const route = this.localConfigService.getServerRoute(serverId);

    return this.connectWithLegacyFallback<ManagedSshConnection>((extra) => new Promise<ManagedSshConnection>((resolve, reject) => {
      const client = this.createSshClient(bastionCredentials.password);
      let settled = false;

      const timeout = setTimeout(() => {
        if (settled) return;
        settled = true;
        client.end();
        reject(new Error(`JumpServer 连接超时，超过 ${timeoutMs}ms`));
      }, timeoutMs);

      client
        .on("ready", () => {
          client.shell({ term: "xterm", cols: 160, rows: 48 }, async (error, stream) => {
            if (error) {
              if (!settled) {
                settled = true;
                clearTimeout(timeout);
                client.end();
                reject(error);
              }
              return;
            }

            try {
              await this.enterJumpServerTarget(stream, targetServer, route, timeoutMs);
              if (settled) return;
              settled = true;
              clearTimeout(timeout);
              resolve({
                client,
                shellStream: stream,
                cleanup: () => {
                  stream.end("exit\r");
                  client.end();
                },
                mode: "jumpserver-shell"
              });
            } catch (shellError) {
              if (settled) return;
              settled = true;
              clearTimeout(timeout);
              stream.end("q\n");
              client.end();
              reject(shellError);
            }
          });
        })
        .on("error", (error) => {
          if (settled) return;
          settled = true;
          clearTimeout(timeout);
          reject(error);
        })
        .connect({
          host: bastionCredentials.host,
          port: bastionCredentials.port,
          username: bastionCredentials.username,
          password: bastionCredentials.password,
          privateKey: bastionCredentials.privateKey,
          tryKeyboard: true,
          readyTimeout: Math.min(timeoutMs, 20000),
          keepaliveInterval: 10000,
          keepaliveCountMax: 30,
          ...extra
        });
    }));
  }

  private openJumpServerShellManaged(serverId: string, timeoutMs: number): Promise<ManagedSshConnection> {
    const server = this.serverRegistry.getServer(serverId);
    const credentials = this.credentialResolver.resolve(server);

    return this.connectWithLegacyFallback<ManagedSshConnection>((extra) => new Promise<ManagedSshConnection>((resolve, reject) => {
      const client = this.createSshClient(credentials.password);
      let settled = false;

      const timeout = setTimeout(() => {
        if (settled) return;
        settled = true;
        client.end();
        reject(new Error(`JumpServer 终端连接超时，超过 ${timeoutMs}ms`));
      }, timeoutMs);

      client
        .on("ready", () => {
          client.shell({ term: "xterm", cols: 160, rows: 48 }, async (error, stream) => {
            if (error) {
              if (!settled) {
                settled = true;
                clearTimeout(timeout);
                client.end();
                reject(error);
              }
              return;
            }

            try {
              const initial = await waitForPatterns(
                stream,
                [{ key: "menu", pattern: /Opt>\s*$/m }],
                timeoutMs,
                "等待 JumpServer 菜单超时"
              );

              if (settled) {
                return;
              }

              settled = true;
              clearTimeout(timeout);
              resolve({
                client,
                shellStream: stream,
                initialBuffer: initial.buffer,
                cleanup: () => {
                  stream.end("q\r");
                  client.end();
                },
                mode: "jumpserver-shell"
              });
            } catch (shellError) {
              if (settled) {
                return;
              }
              settled = true;
              clearTimeout(timeout);
              stream.end("q\r");
              client.end();
              reject(shellError);
            }
          });
        })
        .on("error", (error) => {
          if (settled) return;
          settled = true;
          clearTimeout(timeout);
          reject(error);
        })
        .connect({
          host: credentials.host,
          port: credentials.port,
          username: credentials.username,
          password: credentials.password,
          privateKey: credentials.privateKey,
          tryKeyboard: true,
          readyTimeout: Math.min(timeoutMs, 20000),
          keepaliveInterval: 10000,
          keepaliveCountMax: 30,
          ...extra
        });
    }));
  }

  private async queryJumpServerAssets(
    targetServer: ReturnType<ServerRegistryService["getServer"]>,
    bastionId: string,
    keyword: string,
    timeoutMs: number
  ) {
    const bastionServer = this.serverRegistry.getServer(bastionId);
    const bastionCredentials = this.credentialResolver.resolve(bastionServer);

    return this.connectWithLegacyFallback<JumpServerAssetCandidate[]>((extra) => new Promise<JumpServerAssetCandidate[]>((resolve, reject) => {
      const client = this.createSshClient(bastionCredentials.password);
      let settled = false;

      const timeout = setTimeout(() => {
        if (settled) return;
        settled = true;
        client.end();
        reject(new Error(`JumpServer 资产搜索超时，超过 ${timeoutMs}ms`));
      }, timeoutMs);

      client
        .on("ready", () => {
          client.shell({ term: "xterm", cols: 160, rows: 48 }, async (error, stream) => {
            if (error) {
              if (!settled) {
                settled = true;
                clearTimeout(timeout);
                client.end();
                reject(error);
              }
              return;
            }

            try {
              await waitForPatterns(stream, [{ key: "menu", pattern: /Opt>\s*$/m }], timeoutMs, "等待 JumpServer 菜单超时");
              const result = await sendAndWaitForPatterns(
                stream,
                `/${keyword}\r`,
                [
                  { key: "host-select", pattern: /\[Host\]>\s*$/m },
                  { key: "no-match", pattern: /(没有资产|没有匹配|No matched asset)/i }
                ],
                timeoutMs,
                "JumpServer 资产搜索超时"
              );

              settled = true;
              clearTimeout(timeout);
              stream.end("q\r");
              client.end();

              if (result.key === "no-match") {
                resolve([]);
                return;
              }

              resolve(parseJumpServerAssetCandidates(result.buffer));
            } catch (shellError) {
              if (settled) return;
              settled = true;
              clearTimeout(timeout);
              stream.end("q\r");
              client.end();
              reject(shellError);
            }
          });
        })
        .on("error", (error) => {
          if (settled) return;
          settled = true;
          clearTimeout(timeout);
          reject(error);
        })
        .connect({
          host: bastionCredentials.host,
          port: bastionCredentials.port,
          username: bastionCredentials.username,
          password: bastionCredentials.password,
          privateKey: bastionCredentials.privateKey,
          tryKeyboard: true,
          readyTimeout: Math.min(timeoutMs, 20000),
          keepaliveInterval: 10000,
          keepaliveCountMax: 30,
          ...extra
        });
    }));
  }

  private async enterJumpServerTarget(
    stream: ClientChannel,
    targetServer: ReturnType<ServerRegistryService["getServer"]>,
    route: ReturnType<LocalConfigService["getServerRoute"]>,
    timeoutMs: number
  ) {
    await waitForPatterns(
      stream,
      [{ key: "menu", pattern: /Opt>\s*$/m }],
      timeoutMs,
      "等待 JumpServer 菜单超时"
    );

    const searchKeyword = route.jumpSearchKeyword?.trim() || targetServer.host;
    const searchOutput = await sendAndWaitForPatterns(
      stream,
      `/${searchKeyword}\r`,
      [
        { key: "host-select", pattern: /\[Host\]>\s*$/m },
        { key: "target-shell", pattern: /(\[[^\]\n]+@[^\]\n]+[^\n]*[#$]\s*$)|([#$]\s*$)/m },
        { key: "no-match", pattern: /(没有匹配|No matched asset|没有找到)/i }
      ],
      timeoutMs,
      "JumpServer 资产搜索超时"
    );

    if (searchOutput.key === "no-match") {
      throw new Error(`JumpServer 未找到目标资产：${searchKeyword}`);
    }

    if (searchOutput.key === "target-shell") {
      return;
    }

    const assetId = this.pickJumpServerAssetId(searchOutput.buffer, targetServer, route);
    const connectOutput = await sendAndWaitForPatterns(
      stream,
      `${assetId}\r`,
      [
        { key: "target-shell", pattern: /(\[[^\]\n]+@[^\]\n]+[^\n]*[#$]\s*$)|([#$]\s*$)/m },
        { key: "auth-failed", pattern: /(permission denied|认证失败|连接失败|No system user|没有系统用户)/i },
        { key: "host-select", pattern: /\[Host\]>\s*$/m }
      ],
      timeoutMs,
      "JumpServer 进入目标主机超时"
    );

    if (connectOutput.key === "auth-failed") {
      throw new Error(`JumpServer 进入目标主机失败：${compactJumpServerOutput(connectOutput.buffer)}`);
    }

    if (connectOutput.key === "host-select") {
      throw new Error(`JumpServer 资产选择后仍停留在候选列表：${compactJumpServerOutput(connectOutput.buffer)}`);
    }
  }

  private pickJumpServerAssetId(
    output: string,
    targetServer: ReturnType<ServerRegistryService["getServer"]>,
    route: ReturnType<LocalConfigService["getServerRoute"]>
  ) {
    const normalizedOutput = stripAnsi(output);
    if (route.jumpAssetId?.trim()) {
      return route.jumpAssetId.trim();
    }

    const candidates = parseJumpServerAssetCandidates(output);
    if (candidates.length === 0 && /没有资产|没有匹配|No matched asset/i.test(normalizedOutput)) {
      throw new Error(`JumpServer 未找到目标资产：${route.jumpSearchKeyword?.trim() || targetServer.host}`);
    }

    const exactHostMatches = candidates.filter((item) => item.address === targetServer.host);
    if (exactHostMatches.length === 1) {
      return exactHostMatches[0].id;
    }

    const exactNameMatches = exactHostMatches.filter((item) => item.name === targetServer.name);
    if (exactNameMatches.length === 1) {
      return exactNameMatches[0].id;
    }

    if (candidates.length === 1) {
      return candidates[0].id;
    }

    const preview = candidates
      .slice(0, 5)
      .map((item) => `${item.id}:${item.name}@${item.address}`)
      .join("，");

    throw new Error(
      `JumpServer 搜索结果无法自动唯一命中，请在“跳转入口”里补资产编号。候选：${preview || compactJumpServerOutput(output)}`
    );
  }

  async connectToJumpServerAsset(bastionServerId: string, assetKeyword: string, timeoutMs = 45000, cwd?: string): Promise<ManagedSshConnection> {
    const server = this.serverRegistry.getServer(bastionServerId);
    const credentials = this.credentialResolver.resolve(server);

    return this.connectWithLegacyFallback<ManagedSshConnection>((extra) => new Promise<ManagedSshConnection>((resolve, reject) => {
      const client = this.createSshClient(credentials.password);
      let settled = false;

      const timeout = setTimeout(() => {
        if (settled) return;
        settled = true;
        client.end();
        reject(new Error(`JumpServer 连接超时，超过 ${timeoutMs}ms`));
      }, timeoutMs);

      client
        .on("ready", () => {
          client.shell({ term: "xterm", cols: 160, rows: 48 }, async (error, stream) => {
            if (error) {
              if (!settled) { settled = true; clearTimeout(timeout); client.end(); reject(error); }
              return;
            }

            try {
              await waitForPatterns(stream, [{ key: "menu", pattern: /Opt>\s*$/m }], timeoutMs, "等待 JumpServer 菜单超时");

              const searchOutput = await sendAndWaitForPatterns(
                stream,
                `/${assetKeyword}\r`,
                [
                  { key: "host-select", pattern: /\[Host\]>\s*$/m },
                  { key: "target-shell", pattern: TARGET_SHELL_PROMPT_PATTERN },
                  { key: "no-match", pattern: /(没有匹配|No matched asset|没有找到)/i }
                ],
                timeoutMs,
                "JumpServer 资产搜索超时"
              );

              if (searchOutput.key === "no-match") {
                throw new Error(`JumpServer 未找到目标资产：${assetKeyword}`);
              }

              if (searchOutput.key === "host-select") {
                const selectOutput = await sendAndWaitForPatterns(
                  stream,
                  "1\r",
                  [
                    { key: "target-shell", pattern: TARGET_SHELL_PROMPT_PATTERN },
                    { key: "auth-failed", pattern: /(permission denied|认证失败|连接失败)/i }
                  ],
                  timeoutMs,
                  "JumpServer 进入目标主机超时"
                );
                if (selectOutput.key === "auth-failed") {
                  throw new Error(`JumpServer 进入目标主机失败`);
                }
              }

              const targetCwd = cwd?.trim();
              if (targetCwd) {
                const marker = buildJumpServerCwdMarker();
                // 目标目录失效不应中断会话：失败时逐级回退（$HOME → /），仅记录日志。
                const cdOutput = await sendAndWaitForPatterns(
                  stream,
                  `cd -- '${escapeShellSingleQuotes(targetCwd)}' >/dev/null 2>&1 || cd -- "$HOME" >/dev/null 2>&1 || cd / >/dev/null 2>&1; printf '\\n${marker}:%s:%s\\n' "$?" "$PWD"\r`,
                  [
                    { key: "target-shell", pattern: TARGET_SHELL_PROMPT_PATTERN }
                  ],
                  Math.min(timeoutMs, 12000),
                  "JumpServer 切换目标目录超时"
                );
                const markerMatch = cdOutput.buffer.match(new RegExp(`${marker}:(\\d+):([^\\r\\n]*)`));
                if (!markerMatch || markerMatch[1] !== "0") {
                  console.warn(`[jumpserver] 目标目录不存在，已回退：${targetCwd}`);
                }
              }

              if (settled) return;
              settled = true;
              clearTimeout(timeout);
              resolve({
                client,
                shellStream: stream,
                cleanup: () => { stream.end("exit\r"); client.end(); },
                mode: "jumpserver-shell"
              });
            } catch (shellError) {
              if (settled) return;
              settled = true;
              clearTimeout(timeout);
              stream.end("q\n");
              client.end();
              reject(shellError);
            }
          });
        })
        .on("error", (error) => {
          if (settled) return;
          settled = true;
          clearTimeout(timeout);
          reject(error);
        })
        .connect({
          host: credentials.host,
          port: credentials.port,
          username: credentials.username,
          password: credentials.password,
          privateKey: credentials.privateKey,
          tryKeyboard: true,
          readyTimeout: Math.min(timeoutMs, 20000),
          keepaliveInterval: 10000,
          keepaliveCountMax: 30,
          ...extra
        });
    }));
  }

  isJumpServerBastion(server: ReturnType<ServerRegistryService["getServer"]>) {
    const name = (server.name || "").toLowerCase();
    const hint = (server.connectionHint || "").toLowerCase();
    return server.port === 2222 || name.includes("jumpserver") || name.includes("堡垒机") || hint.includes("jumpserver");
  }

  isJumpServerServer(serverId: string) {
    return this.isJumpServerBastion(this.serverRegistry.getServer(serverId));
  }

  private shouldTryBastion(server: ReturnType<ServerRegistryService["getServer"]>) {
    if (server.connectionKind === "bastion") {
      return false;
    }

    return /^192\.168\./.test(server.host);
  }

  private findCandidateBastions(serverId: string) {
    const currentServer = this.serverRegistry.getServer(serverId);
    const bastions = this.serverRegistry
      .listServers()
      .filter((server) => server.id !== serverId && server.connectionKind === "bastion");

    if (bastions.length === 0) {
      return [];
    }

    const assigned = currentServer.preferredBastionId
      ? bastions.find((server) => server.id === currentServer.preferredBastionId)
      : null;
    const alternateSameHost = assigned
      ? bastions.filter(
          (server) => server.id !== assigned.id && server.host === assigned.host && server.port === assigned.port
        )
      : [];
    const remaining = bastions.filter(
      (server) => server.id !== assigned?.id && !alternateSameHost.some((item) => item.id === server.id)
    );

    return [
      ...(assigned ? [assigned] : []),
      ...alternateSameHost.sort((a, b) => a.name.localeCompare(b.name, "zh-CN")),
      ...remaining.sort((a, b) => a.name.localeCompare(b.name, "zh-CN"))
    ];
  }

  private resolveJumpServerBastion(serverId: string, bastionId?: string) {
    const currentServer = this.serverRegistry.getServer(serverId);
    if (this.isJumpServerBastion(currentServer)) {
      if (!bastionId || bastionId === currentServer.id) {
        return currentServer;
      }
    }

    const bastions = this.findCandidateBastions(serverId);
    if (bastionId) {
      const matched = bastions.find((server) => server.id === bastionId);
      if (matched) {
        return matched;
      }
    }

    const jumpServer = bastions.find((server) => this.isJumpServerBastion(server));
    if (jumpServer) {
      return jumpServer;
    }

    throw new Error("当前没有可用的 JumpServer 入口账号。");
  }
}

async function waitForPatterns(
  stream: ClientChannel,
  patterns: Array<{ key: string; pattern: RegExp }>,
  timeoutMs: number,
  timeoutMessage: string
) {
  return new Promise<{ key: string; buffer: string }>((resolve, reject) => {
    let buffer = "";
    let settled = false;

    const timeout = setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error(`${timeoutMessage}：${compactJumpServerOutput(buffer)}`));
    }, timeoutMs);

    const onData = (chunk: Buffer | string) => {
      buffer += chunk.toString();
      for (const item of patterns) {
        if (item.pattern.test(buffer)) {
          settled = true;
          clearTimeout(timeout);
          cleanup();
          resolve({ key: item.key, buffer });
          return;
        }
      }
    };

    const onError = (error: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      cleanup();
      reject(error);
    };

    const cleanup = () => {
      stream.off("data", onData);
      stream.off("error", onError);
    };

    stream.on("data", onData);
    stream.on("error", onError);
  });
}

async function sendAndWaitForPatterns(
  stream: ClientChannel,
  input: string,
  patterns: Array<{ key: string; pattern: RegExp }>,
  timeoutMs: number,
  timeoutMessage: string
) {
  const waiter = waitForPatterns(stream, patterns, timeoutMs, timeoutMessage);
  stream.write(input);
  return waiter;
}

function parseJumpServerAssetCandidates(output: string): JumpServerAssetCandidate[] {
  const lines = output.split(/\r?\n/);
  const candidates: JumpServerAssetCandidate[] = [];

  for (const line of lines) {
    if (!line.includes("|")) {
      continue;
    }

    const cells = line.split("|").map((item) => item.trim()).filter(Boolean);
    if (cells.length < 3 || !/^\d+$/.test(cells[0])) {
      continue;
    }

    candidates.push({
      id: cells[0],
      name: cells[1] || "",
      address: cells[2] || "",
      platform: cells[3] || "",
      organization: cells[4] || "",
      comment: cells[5] || ""
    });
  }

  return candidates;
}

function compactJumpServerOutput(output: string) {
  return stripAnsi(output)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(-6)
    .join(" | ");
}

function stripAnsi(value: string) {
  return value.replace(/\u001b\[[0-9;?]*[ -/]*[@-~]/g, "").replace(/\u001b\][^\u0007]*\u0007/g, "");
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function formatErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error || "未知错误");
}
