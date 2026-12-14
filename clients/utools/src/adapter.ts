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
  showSaveDialog?(options?: { title?: string; defaultPath?: string }): string | null;
  showOpenDialog?(options?: { title?: string; properties?: string[] }): string[] | string | null;
  dbStorage?: UtoolsDbStorage;
}

/** preload.js 暴露的文件桥接；同步实现，由能力层 async 包一层 */
interface HostFileBridge {
  fileSupported?: boolean;
  saveTextFile?(options: { name: string; content: string }): boolean;
  openTextFile?(): { name: string; content: string } | null;
}

declare global {
  interface Window {
    utools?: UtoolsApi;
    mochaHost?: { platform: string; osName?: string; osVersion?: string } & HostFileBridge;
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

/**
 * 宿主桥接给出系统名时才注册 systemInfo：preload 里的 process.platform 是
 * win32 / darwin / linux，归一化交给 core，不认的值就当没拿到（不虚报）。
 */
const hostSystem = window.mochaHost?.osName
  ? normalizeSystemName(window.mochaHost.osName)
  : null;
const hostSystemInfo: SystemInfo | null = hostSystem
  ? { system: hostSystem, version: window.mochaHost?.osVersion ?? '' }
  : null;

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
    ...(hostFile ? { file: hostFile } : {}),
    ...(hostSystemInfo ? { systemInfo: createSystemInfo(() => hostSystemInfo) } : {}),
  }),
  now: () => Date.now(),
};
