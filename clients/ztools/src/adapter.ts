import {
  createCapabilityRegistry,
  createStorage,
  type PlatformAdapter,
  type StorageDriver,
} from '@moruteaven/mocha-core';

interface ZtoolsDbStorage {
  getItem?(key: string): string | null;
  setItem?(key: string, value: string): void;
  removeItem?(key: string): void;
  getAll?(): Record<string, string>;
  clear?(): void;
}

interface ZtoolsApi {
  copyText?(text: string): boolean;
  dbStorage?: ZtoolsDbStorage;
}

declare global {
  interface Window {
    ztools?: ZtoolsApi;
    mochaHost?: { platform: string };
  }
}

/** dbStorage 是同步 API，这里 async 包一层统一成 Promise */
const driver: StorageDriver = {
  async readRaw(key) {
    return window.ztools?.dbStorage?.getItem?.(key) ?? null;
  },
  async writeRaw(key, value) {
    window.ztools?.dbStorage?.setItem?.(key, value);
  },
  async removeRaw(key) {
    window.ztools?.dbStorage?.removeItem?.(key);
  },
  async clearRaw() {
    window.ztools?.dbStorage?.clear?.();
  },
  async keysRaw() {
    const all = window.ztools?.dbStorage?.getAll?.() ?? {};
    return Object.keys(all);
  },
};

export const ztoolsAdapter: PlatformAdapter = {
  id: 'ztools',
  label: 'ZTools',
  capabilities: createCapabilityRegistry({ storage: createStorage(driver) }),
  async copyText(text: string) {
    window.ztools?.copyText?.(text);
  },
  now: () => Date.now(),
};
