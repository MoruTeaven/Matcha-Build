import {
  assertExternalUrl,
  createCapabilityRegistry,
  createStorage,
  type PlatformAdapter,
  type StorageDriver,
} from '@moruteaven/mocha-core';

interface UtoolsDbStorage {
  getItem?(key: string): string | null;
  setItem?(key: string, value: string): void;
  removeItem?(key: string): void;
  getAll?(): Record<string, string>;
  clear?(): void;
}

interface UtoolsApi {
  copyText?(text: string): boolean;
  openExternal?(url: string): void;
  dbStorage?: UtoolsDbStorage;
}

declare global {
  interface Window {
    utools?: UtoolsApi;
    mochaHost?: { platform: string };
  }
}

/** dbStorage 是同步 API，这里 async 包一层统一成 Promise */
const driver: StorageDriver = {
  async readRaw(key) {
    return window.utools?.dbStorage?.getItem?.(key) ?? null;
  },
  async writeRaw(key, value) {
    window.utools?.dbStorage?.setItem?.(key, value);
  },
  async removeRaw(key) {
    window.utools?.dbStorage?.removeItem?.(key);
  },
  async clearRaw() {
    window.utools?.dbStorage?.clear?.();
  },
  async keysRaw() {
    const all = window.utools?.dbStorage?.getAll?.() ?? {};
    return Object.keys(all);
  },
};

export const utoolsAdapter: PlatformAdapter = {
  id: 'utools',
  label: 'uTools',
  capabilities: createCapabilityRegistry({
    clipboard: {
      id: 'clipboard',
      async copyText(text: string) {
        if (!window.utools?.copyText) {
          throw new Error('当前 uTools 版本不支持复制文本');
        }
        window.utools.copyText(text);
      },
    },
    opener: {
      id: 'opener',
      async openExternal(url: string) {
        const safe = assertExternalUrl(url);
        if (!window.utools?.openExternal) {
          throw new Error('当前 uTools 版本不支持打开外部链接');
        }
        window.utools.openExternal(safe);
      },
    },
    storage: createStorage(driver),
  }),
  now: () => Date.now(),
};
