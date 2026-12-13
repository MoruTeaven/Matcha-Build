import { load, type Store } from '@tauri-apps/plugin-store';
import { openUrl } from '@tauri-apps/plugin-opener';
import { open, save } from '@tauri-apps/plugin-dialog';
import { readTextFile, writeTextFile } from '@tauri-apps/plugin-fs';
import {
  assertExternalUrl,
  createCapabilityRegistry,
  createStorage,
  type FileCapability,
  type PlatformAdapter,
  type StorageDriver,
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
  }),
  now: () => Date.now(),
};
