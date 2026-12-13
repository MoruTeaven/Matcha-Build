import {
  getStorageInfo,
  getStorage,
  setStorage,
  removeStorage,
  clearStorage,
  setClipboardData,
  getEnv,
  showToast,
} from '@tarojs/taro';
import {
  assertExternalUrl,
  createCapabilityRegistry,
  createStorage,
  type FileCapability,
  type PlatformAdapter,
  type StorageDriver,
} from '@moruteaven/mocha-core';

/** Taro Storage API 本身异步，直接对接 Promise 驱动 */
const driver: StorageDriver = {
  async readRaw(key) {
    try {
      const res = await getStorage({ key });
      return typeof res.data === 'string' ? res.data : JSON.stringify(res.data);
    } catch {
      return null;
    }
  },
  async writeRaw(key, value) {
    await setStorage({ key, data: value });
  },
  async removeRaw(key) {
    await removeStorage({ key });
  },
  async clearRaw() {
    await clearStorage();
  },
  async keysRaw() {
    try {
      const res = (await getStorageInfo()) as { keys?: string[] };
      return res.keys ?? [];
    } catch {
      return [];
    }
  },
};

/**
 * 文件能力只在 H5 注册：小程序沙箱没有通用文件系统，
 * chooseMessageFile 只能读聊天记录里的文件、saveFileToDisk 仅部分宿主支持，
 * 语义与「另存 / 打开任意文件」不符——按纪律不注册，而不是塞受限实现。
 */
const h5File: FileCapability = {
  id: 'file',
  async saveTextFile({ name, content, mime = 'text/plain;charset=utf-8' }) {
    if (typeof document === 'undefined') throw new Error('当前环境不支持另存文件');
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.rel = 'noopener';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 7_000);
    return true;
  },
  async openTextFile({ accept = 'text/*' } = {}) {
    if (typeof document === 'undefined') throw new Error('当前环境不支持打开文件');
    return new Promise((resolve, reject) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = accept;
      input.style.display = 'none';
      document.body.appendChild(input);

      const cleanup = () => {
        input.onchange = null;
        input.oncancel = null;
        input.remove();
      };

      input.onchange = () => {
        const picked = input.files?.[0];
        if (!picked) {
          cleanup();
          resolve(null);
          return;
        }
        picked
          .text()
          .then((text) => {
            cleanup();
            resolve({ name: picked.name, content: text });
          })
          .catch((error: unknown) => {
            cleanup();
            reject(error);
          });
      };
      input.oncancel = () => {
        cleanup();
        resolve(null);
      };

      input.click();
    });
  },
};

/** getEnv() 在模块加载期可能不可用，失败按非 H5 处理（宁可不注册，不虚报） */
const isH5 = (() => {
  try {
    return getEnv() === 'WEB';
  } catch {
    return false;
  }
})();

export const taroAdapter: PlatformAdapter = {
  id: 'taro',
  label: '小程序',
  capabilities: createCapabilityRegistry({
    clipboard: {
      id: 'clipboard',
      async copyText(text: string) {
        await setClipboardData({ data: text });
      },
    },
    opener: {
      id: 'opener',
      async openExternal(url: string) {
        const safe = assertExternalUrl(url);
        // H5 端可直接新窗口；小程序沙箱没有系统浏览器入口，复制链接兜底
        if (getEnv() === 'WEB' && typeof window !== 'undefined') {
          window.open(safe, '_blank', 'noopener,noreferrer');
          return;
        }
        await setClipboardData({ data: safe });
        await showToast({ title: '链接已复制', icon: 'success' });
      },
    },
    storage: createStorage(driver),
    ...(isH5 ? { file: h5File } : {}),
  }),
  now: () => Date.now(),
};
