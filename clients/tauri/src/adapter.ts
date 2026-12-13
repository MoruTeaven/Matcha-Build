import { load, type Store } from '@tauri-apps/plugin-store';
import { openUrl } from '@tauri-apps/plugin-opener';
import {
  assertExternalUrl,
  createCapabilityRegistry,
  createStorage,
  type PlatformAdapter,
  type StorageDriver,
} from '@moruteaven/mocha-core';

/**
 * Tauri 正式存储驱动：@tauri-apps/plugin-store（应用数据目录下的 JSON 文件）。
 * 相比 localStorage：不受 dev/prod origin 隔离影响、无 10MiB 上限、非同步阻塞。
 *
 * driver 完全隔离在此文件，core 与业务代码不感知底层实现（见 PLUGIN-STANDARD.md §10.1）。
 */
const STORE_FILE = 'mocha-store.json';
let storePromise: Promise<Store> | null = null;
function getStore(): Promise<Store> {
  if (!storePromise) storePromise = load(STORE_FILE);
  return storePromise;
}

const driver: StorageDriver = {
  async readRaw(key) {
    const store = await getStore();
    const value = await store.get<string>(key);
    return value ?? null;
  },
  async writeRaw(key, value) {
    const store = await getStore();
    await store.set(key, value);
    await store.save();
  },
  async removeRaw(key) {
    const store = await getStore();
    await store.delete(key);
    await store.save();
  },
  async clearRaw() {
    const store = await getStore();
    await store.clear();
    await store.save();
  },
  async keysRaw() {
    const store = await getStore();
    return store.keys();
  },
};

export const tauriAdapter: PlatformAdapter = {
  id: 'tauri',
  label: 'Tauri',
  capabilities: createCapabilityRegistry({
    clipboard: {
      id: 'clipboard',
      async copyText(text: string) {
        // Tauri 2 的 webview 支持标准 Clipboard API，无需额外插件
        if (!navigator.clipboard?.writeText) {
          throw new Error('当前 WebView 不支持剪贴板写入');
        }
        await navigator.clipboard.writeText(text);
      },
    },
    opener: {
      id: 'opener',
      async openExternal(url: string) {
        const safe = assertExternalUrl(url);
        await openUrl(safe);
      },
    },
    storage: createStorage(driver),
  }),
  now: () => Date.now(),
};
