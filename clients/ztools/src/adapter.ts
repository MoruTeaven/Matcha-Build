import {
  assertExternalUrl,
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
  openExternal?(url: string): void;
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
  capabilities: createCapabilityRegistry({
    clipboard: {
      id: 'clipboard',
      async copyText(text: string) {
        if (window.ztools?.copyText) {
          window.ztools.copyText(text);
          return;
        }
        // 宿主未提供桥接时退回浏览器剪贴板，保证行为可用
        if (!navigator.clipboard?.writeText) {
          throw new Error('当前宿主不支持复制文本');
        }
        await navigator.clipboard.writeText(text);
      },
    },
    opener: {
      id: 'opener',
      async openExternal(url: string) {
        const safe = assertExternalUrl(url);
        if (window.ztools?.openExternal) {
          window.ztools.openExternal(safe);
          return;
        }
        // 宿主未提供桥接时退回浏览器新窗口，保证行为可用
        window.open(safe, '_blank', 'noopener,noreferrer');
      },
    },
    storage: createStorage(driver),
  }),
  now: () => Date.now(),
};
