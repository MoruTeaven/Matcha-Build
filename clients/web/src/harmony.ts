import {
  assertExternalUrl,
  createCapabilityRegistry,
  createStorage,
  createSystemInfo,
  detectBrowserSystemInfo,
  type ClipboardCapability,
  type FileCapability,
  type ImageCapability,
  type MediaPickResult,
  type PlatformAdapter,
  type RawMochaBridge,
  type ShareCapability,
  type StorageDriver,
  type VideoCapability,
} from '@moruteaven/mocha-core';

/** 桥返回的是 JSON 字符串，统一解析 */
function parse<T>(text: string): T {
  return JSON.parse(text) as T;
}

/** ArkWeb 开了 domStorageAccess，localStorage 可用 */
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

function pickMedia(bridge: RawMochaBridge, kind: 'image' | 'video', options: { multiple?: boolean; max?: number } = {}) {
  const r = parse<MediaPickResult>(
    bridge.mediaPick(
      JSON.stringify({ kind, multiple: options.multiple ?? false, max: options.max ?? 7 }),
    ),
  );
  return r.ok ? (r.files ?? null) : null;
}

/**
 * 鸿蒙端适配器：业务跑在 ArkWeb 的 Chromium 里，能直接用的（storage / systemInfo / opener）
 * 走浏览器 API；需要系统能力的（剪贴板 / 文件 / 图片 / 视频）走 mochaBridge 桥。
 */
export function createHarmonyAdapter(bridge: RawMochaBridge): PlatformAdapter {
  const clipboard: ClipboardCapability = {
    id: 'clipboard',
    async copyText(text) {
      const r = parse<{ ok: boolean }>(bridge.clipboardSet(JSON.stringify({ text })));
      if (!r.ok) throw new Error('鸿蒙剪贴板写入失败');
    },
  };

  const file: FileCapability = {
    id: 'file',
    async saveTextFile({ name, content, mime = 'text/plain;charset=utf-8' }) {
      const r = parse<{ ok: boolean }>(bridge.fileSaveText(JSON.stringify({ name, content, mime })));
      return r.ok;
    },
    async openTextFile() {
      const r = parse<{ ok: boolean; name?: string; content?: string }>(bridge.fileOpenText());
      if (!r.ok || r.name === undefined || r.content === undefined) return null;
      return { name: r.name, content: r.content };
    },
  };

  const image: ImageCapability = {
    id: 'image',
    pickImage: (options) => Promise.resolve(pickMedia(bridge, 'image', options)),
  };

  const video: VideoCapability = {
    id: 'video',
    pickVideo: (options) => Promise.resolve(pickMedia(bridge, 'video', options)),
  };

  const share: ShareCapability = {
    id: 'share',
    async shareTextFile() {
      throw new Error('鸿蒙端暂不支持分享文件');
    },
  };

  return {
    id: 'harmony',
    label: '鸿蒙',
    capabilities: createCapabilityRegistry({
      clipboard,
      opener: {
        id: 'opener',
        async openExternal(url) {
          const safe = assertExternalUrl(url);
          const win = window.open(safe, '_blank', 'noopener,noreferrer');
          if (!win) throw new Error('鸿蒙 Web 组件拦截了新窗口，请允许后重试');
        },
      },
      storage: createStorage(driver),
      file,
      image,
      share,
      video,
      systemInfo: createSystemInfo(() => detectBrowserSystemInfo()),
    }),
    now: () => Date.now(),
  };
}
