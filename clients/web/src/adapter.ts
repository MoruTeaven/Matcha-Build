import {
  assertExternalUrl,
  createCapabilityRegistry,
  createStorage,
  type PlatformAdapter,
  type StorageDriver,
} from '@moruteaven/mocha-core';

/** localStorage 是同步 API，这里 async 包一层统一成 Promise */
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

export const webAdapter: PlatformAdapter = {
  id: 'web',
  label: 'Web',
  capabilities: createCapabilityRegistry({
    opener: {
      id: 'opener',
      async openExternal(url: string) {
        const safe = assertExternalUrl(url);
        const win = window.open(safe, '_blank', 'noopener,noreferrer');
        if (!win) throw new Error('浏览器拦截了新窗口，请允许弹窗后重试');
      },
    },
    storage: createStorage(driver),
  }),
  now: () => Date.now(),
};
