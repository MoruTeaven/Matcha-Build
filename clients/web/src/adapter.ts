import {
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
  capabilities: createCapabilityRegistry({ storage: createStorage(driver) }),
  async copyText(text: string) {
    await navigator.clipboard?.writeText(text);
  },
  now: () => Date.now(),
};
