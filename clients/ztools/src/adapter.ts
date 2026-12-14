import {
  assertExternalUrl,
  createCapabilityRegistry,
  createStorage,
  createSystemInfo,
  normalizeSystemName,
  type FileCapability,
  type PlatformAdapter,
  type StorageDriver,
  type SystemInfo,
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
  showSaveDialog?(options?: { title?: string; defaultPath?: string }): string | null;
  showOpenDialog?(options?: { title?: string; properties?: string[] }): string[] | string | null;
  dbStorage?: ZtoolsDbStorage;
}

/** preload.js 暴露的文件桥接；同步实现，由能力层 async 包一层 */
interface HostFileBridge {
  fileSupported?: boolean;
  saveTextFile?(options: { name: string; content: string }): boolean;
  openTextFile?(): { name: string; content: string } | null;
}

declare global {
  interface Window {
    ztools?: ZtoolsApi;
    mochaHost?: { platform: string; osName?: string; osVersion?: string } & HostFileBridge;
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

/** 宿主桥接存在时才注册 file；缺失则整块不注册，业务侧按取不到降级 */
const hostFile: FileCapability | null = window.mochaHost?.fileSupported
  ? {
      id: 'file',
      async saveTextFile(options) {
        return window.mochaHost?.saveTextFile?.(options) === true;
      },
      async openTextFile() {
        return window.mochaHost?.openTextFile?.() ?? null;
      },
    }
  : null;

/** 与 uTools 同构，但不共用实现：宿主全局对象不同，桥接字段各自读 */
const hostSystem = window.mochaHost?.osName
  ? normalizeSystemName(window.mochaHost.osName)
  : null;
const hostSystemInfo: SystemInfo | null = hostSystem
  ? { system: hostSystem, version: window.mochaHost?.osVersion ?? '' }
  : null;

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
    ...(hostFile ? { file: hostFile } : {}),
    ...(hostSystemInfo ? { systemInfo: createSystemInfo(() => hostSystemInfo) } : {}),
  }),
  now: () => Date.now(),
};
