import { load, type Store } from '@tauri-apps/plugin-store';
import { openUrl } from '@tauri-apps/plugin-opener';
import { open, save } from '@tauri-apps/plugin-dialog';
import { readTextFile, writeTextFile } from '@tauri-apps/plugin-fs';
import { convertFileSrc } from '@tauri-apps/api/core';
import { type as osType, version as osVersion } from '@tauri-apps/plugin-os';
import {
  assertExternalUrl,
  createCapabilityRegistry,
  createStorage,
  createSystemInfo,
  normalizeSystemName,
  type FileCapability,
  type ImageCapability,
  type PickedMedia,
  type PickMediaOptions,
  type PlatformAdapter,
  type StorageDriver,
  type VideoCapability,
} from '@moruteaven/mocha-core';

/**
 * Tauri 正式存储驱动：@tauri-apps/plugin-store（应用数据目录下的 JSON 文件）。
 * 相比 localStorage：不受 dev/prod origin 隔离影响、无 10MiB 上限、非同步阻塞。
 *
 * driver 完全隔离在此文件，core 与业务代码不感知底层实现（见 PLUGIN-STANDARD.md §10.1）。
 */
const STORE_FILE = 'mocha-store.json';
let storePromise: Promise<Store> | null = null;
function getStore(): Promise<Store> {
  if (!storePromise) storePromise = load(STORE_FILE);
  return storePromise;
}

const driver: StorageDriver = {
  async readRaw(key) {
    const store = await getStore();
    const value = await store.get<string>(key);
    return value ?? null;
  },
  async writeRaw(key, value) {
    const store = await getStore();
    await store.set(key, value);
    await store.save();
  },
  async removeRaw(key) {
    const store = await getStore();
    await store.delete(key);
    await store.save();
  },
  async clearRaw() {
    const store = await getStore();
    await store.clear();
    await store.save();
  },
  async keysRaw() {
    const store = await getStore();
    return store.keys();
  },
};

/** Web 式 MIME accept 在桌面端没有对应概念，只有显式扩展名（.txt,.md）才转成过滤器 */
function acceptToExtensions(accept?: string): string[] | undefined {
  if (!accept || accept.includes('/')) return undefined;
  const list = accept
    .split(',')
    .map((item) => item.trim().replace(/^\./, ''))
    .filter(Boolean);
  return list.length > 0 ? list : undefined;
}

const TEXT_EXTENSIONS = ['txt', 'md', 'json', 'log', 'csv', 'yml', 'yaml'];

/** 文件能力：dialog 选路径 + fs 读写（权限见 src-tauri/capabilities/default.json） */
const file: FileCapability = {
  id: 'file',
  async saveTextFile({ name, content }) {
    const target = await save({
      title: '另存为',
      defaultPath: name,
      filters: [{ name: '文本文件', extensions: TEXT_EXTENSIONS }],
    });
    if (!target) return false;
    await writeTextFile(target, content);
    return true;
  },
  async openTextFile({ accept } = {}) {
    const picked = await open({
      title: '打开文件',
      multiple: false,
      directory: false,
      filters: [
        { name: acceptToExtensions(accept) ? '文件' : '文本文件', extensions: acceptToExtensions(accept) ?? TEXT_EXTENSIONS },
      ],
    });
    if (!picked) return null;
    const target = typeof picked === 'string' ? picked : picked[0];
    if (!target) return null;
    const content = await readTextFile(target);
    return { name: target.split(/[\\/]/).pop() ?? target, content };
  },
};

// ------------------------------------------------------------- 媒体选取

const MIME_BY_EXTENSION: Readonly<Record<string, string>> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
  bmp: 'image/bmp',
  svg: 'image/svg+xml',
  heic: 'image/heic',
  heif: 'image/heif',
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  m4v: 'video/x-m4v',
  webm: 'video/webm',
  avi: 'video/x-msvideo',
  mkv: 'video/x-matroska',
  mpeg: 'video/mpeg',
  mpg: 'video/mpeg',
};

const IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'svg', 'heic', 'heif'];
const VIDEO_EXTENSIONS = ['mp4', 'mov', 'm4v', 'webm', 'avi', 'mkv', 'mpeg', 'mpg'];

function mediaFromPath(path: string, fallbackName: string): PickedMedia {
  const name = path.split(/[\\/]/).pop() ?? fallbackName;
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  return {
    name,
    // asset 协议：把本地路径转成 webview 能渲染的地址。
    // scope 与 fs 读写权限同域（$HOME/$DESKTOP/$DOCUMENT/$DOWNLOAD/$PICTURE/$VIDEO/$TEMP），
    // 不新增暴露面；见 src-tauri/tauri.conf.json app.security.assetProtocol。
    url: convertFileSrc(path),
    mime: MIME_BY_EXTENSION[ext] ?? 'application/octet-stream',
  };
}

async function pickMedia(
  title: string,
  extensions: string[],
  options: PickMediaOptions = {},
): Promise<PickedMedia[] | null> {
  const picked = await open({
    title,
    multiple: options.multiple ?? false,
    directory: false,
    filters: [{ name: '媒体文件', extensions }],
  });
  if (!picked) return null;
  const list: string[] = typeof picked === 'string' ? [picked] : picked;
  const paths = list.slice(0, options.max ?? 7);
  if (paths.length === 0) return null;
  return paths.map((path, index) => mediaFromPath(path, `媒体-${index + 1}`));
}

const image: ImageCapability = {
  id: 'image',
  pickImage: (options) => pickMedia('选取图片', IMAGE_EXTENSIONS, options),
};

const video: VideoCapability = {
  id: 'video',
  pickVideo: (options) => pickMedia('选取视频', VIDEO_EXTENSIONS, options),
};

export const tauriAdapter: PlatformAdapter = {
  id: 'tauri',
  label: 'Tauri',
  capabilities: createCapabilityRegistry({
    clipboard: {
      id: 'clipboard',
      async copyText(text: string) {
        // Tauri 2 的 webview 支持标准 Clipboard API，无需额外插件
        if (!navigator.clipboard?.writeText) {
          throw new Error('当前 WebView 不支持剪贴板写入');
        }
        await navigator.clipboard.writeText(text);
      },
    },
    opener: {
      id: 'opener',
      async openExternal(url: string) {
        const safe = assertExternalUrl(url);
        await openUrl(safe);
      },
    },
    storage: createStorage(driver),
    file,
    image,
    video,
    /**
     * 系统信息：plugin-os 在启动时把 os_type / version 注入窗口，两个函数都是同步的。
     * macOS 的 WKWebView 会冻结 UA（永远是 10_15_7），只有这条路能拿到真版本。
     */
    systemInfo: createSystemInfo(() => {
      const system = normalizeSystemName(osType());
      return system ? { system, version: osVersion() } : null;
    }),
  }),
  now: () => Date.now(),
};
