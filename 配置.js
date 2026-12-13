// 配置文件 — 常量

export const APP_VERSION = "2026-05-09-asset-refresh-1";
export const STORAGE_KEY = "cj-capital-v2-data";
export const SESSION_KEY = "cj-capital-v2-session";
export const REMOTE_DATA_URL = `./data/latest.json?v=${(typeof window !== "undefined" && window.__ASSET_VERSION__) || "0"}`;
