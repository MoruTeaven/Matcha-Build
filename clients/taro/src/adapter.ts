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
import { h5File, h5Share, isHarmony, isH5, isTt, isWeapp, weappFile, weappShare } from './file';
import {
  harmonyImage,
  harmonyVideo,
  h5Image,
  h5Video,
  miniImage,
  miniVideo,
} from './media';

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
    // H5：浏览器下载 / 文件选择器 / 系统分享面板
    ...(isH5 ? { file: h5File, image: h5Image, share: h5Share, video: h5Video } : {}),
    // 微信：聊天记录选文件、保存到磁盘（仅 PC）、转发到聊天、相册取图与视频
    ...(isWeapp
      ? { file: weappFile, image: miniImage, share: weappShare, video: miniVideo }
      : {}),
    // 抖音：只有 chooseImage 在跨端标注内，视频与文件都没有入口，按纪律不注册
    ...(isTt ? { image: miniImage } : {}),
    // 鸿蒙：chooseMedia 覆盖图片与视频；file / share 没有任何对应 API，不注册
    ...(isHarmony ? { image: harmonyImage, video: harmonyVideo } : {}),
  }),
  now: () => Date.now(),
};
