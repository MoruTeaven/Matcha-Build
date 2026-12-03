import {
  createCapabilityRegistry,
  createStorage,
  type PlatformAdapter,
  type StorageDriver,
} from '@moruteaven/mocha-core';

/**
 * 雏形阶段：Tauri webview 自带 localStorage，可直接作为 KV 存储驱动。
 * 正式版应换成 @tauri-apps/plugin-store（需装 npm 包 + Rust 侧注册插件 + permissions），
 * 换实现时只需替换本 driver，core 与业务代码不动（见 docs/PLUGIN-STANDARD.md §10.1）。
 */
const driver: StorageDriver = {
  async readRaw(key) {
    return window.localStorage.getItem(key);
  },
  async writeRaw(key, value) {
    window.localStorage.setItem(key, value);
  },
  async removeRaw(key) {
    window.localStorage.removeItem(key);
  },
  async clearRaw() {
    window.localStorage.clear();
  },
  async keysRaw() {
    return Object.keys(window.localStorage);
  },
};

export const tauriAdapter: PlatformAdapter = {
  id: 'tauri',
  label: 'Tauri',
  capabilities: createCapabilityRegistry({ storage: createStorage(driver) }),
  async copyText(text: string) {
    await navigator.clipboard?.writeText(text);
  },
  now: () => Date.now(),
};
