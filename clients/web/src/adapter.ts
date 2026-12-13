import {
  assertExternalUrl,
  createCapabilityRegistry,
  createStorage,
  type FileCapability,
  type PlatformAdapter,
  type StorageDriver,
} from '@moruteaven/mocha-core';

/** localStorage 是同步 API，这里 async 包一层统一成 Promise */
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

/**
 * 文件能力：浏览器原生下载 + 文件选择器，无额外依赖。
 * 「另存为」的位置由浏览器接管，返回 true 只代表下载已触发（见 core 契约注释）。
 */
const file: FileCapability = {
  id: 'file',
  async saveTextFile({ name, content, mime = 'text/plain;charset=utf-8' }) {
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
    // 立刻 revoke 会让部分浏览器下载中断，延迟释放
    window.setTimeout(() => URL.revokeObjectURL(url), 7_000);
    return true;
  },
  async openTextFile({ accept = 'text/*' } = {}) {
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
      // Chrome 113+ 有 cancel 事件；其它浏览器取消时不会触发 change，只能等用户再选
      input.oncancel = () => {
        cleanup();
        resolve(null);
      };

      input.click();
    });
  },
};

export const webAdapter: PlatformAdapter = {
  id: 'web',
  label: 'Web',
  capabilities: createCapabilityRegistry({
    clipboard: {
      id: 'clipboard',
      async copyText(text: string) {
        // 安全上下文（https/localhost）才有 async clipboard；http、file:// 会缺
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(text);
          return;
        }
        // 退回 textarea + execCommand，覆盖非安全上下文
        const area = document.createElement('textarea');
        area.value = text;
        area.setAttribute('readonly', '');
        area.style.position = 'fixed';
        area.style.opacity = '0';
        document.body.appendChild(area);
        area.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(area);
        if (!ok) throw new Error('复制失败：浏览器未授予剪贴板权限');
      },
    },
    opener: {
      id: 'opener',
      async openExternal(url: string) {
        const safe = assertExternalUrl(url);
        const win = window.open(safe, '_blank', 'noopener,noreferrer');
        if (!win) throw new Error('浏览器拦截了新窗口，请允许弹窗后重试');
      },
    },
    storage: createStorage(driver),
    file,
  }),
  now: () => Date.now(),
};
