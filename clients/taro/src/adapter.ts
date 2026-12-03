import { getStorageInfo, getStorage, setStorage, removeStorage, clearStorage, setClipboardData } from '@tarojs/taro';
import {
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
  capabilities: createCapabilityRegistry({ storage: createStorage(driver) }),
  async copyText(text: string) {
    await setClipboardData({ data: text });
  },
  now: () => Date.now(),
};
