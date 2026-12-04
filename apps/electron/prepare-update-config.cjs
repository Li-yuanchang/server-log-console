/**
 * 打包前准备：写入在线更新源配置到 .update-config/update-config.json
 * 该文件随包分发到 resources/update-config/，供主进程解析更新源地址。
 * 取值优先级：环境变量 SLC_UPDATE_URL → 已存在的 update-config.local.json → package.json 的 generic 发布地址
 */
const fs = require("fs");
const path = require("path");

const CONFIG_DIR = path.join(__dirname, ".update-config");
const CONFIG_FILE = path.join(CONFIG_DIR, "update-config.json");
const LOCAL_FILE = path.join(__dirname, "update-config.local.json");

function readPublishUrl() {
  try {
    const publish = require("./package.json").build?.publish;
    if (publish?.provider !== "generic" || typeof publish.url !== "string") return "";
    const url = new URL(publish.url);
    return (url.protocol === "http:" || url.protocol === "https:") && url.hostname
      && !url.username && !url.password && !url.search && !url.hash ? publish.url.trim() : "";
  } catch {
    return "";
  }
}

function readLocalUrl() {
  try {
    if (!fs.existsSync(LOCAL_FILE)) return "";
    const parsed = JSON.parse(fs.readFileSync(LOCAL_FILE, "utf8"));
    const url = typeof parsed === "string" ? parsed : parsed?.updateUrl;
    return typeof url === "string" ? url.trim() : "";
  } catch {
    return "";
  }
}

const envUrl = (process.env.SLC_UPDATE_URL || "").trim();
const updateUrl = envUrl || readLocalUrl() || readPublishUrl();

fs.mkdirSync(CONFIG_DIR, { recursive: true });
fs.writeFileSync(CONFIG_FILE, `${JSON.stringify({ updateUrl }, null, 2)}\n`, "utf8");
console.log(`[prepare-update-config] updateUrl=${updateUrl || "(empty)"}`);
