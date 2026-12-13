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
  }),
  now: () => Date.now(),
};
