import {
  assertExternalUrl,
  createCapabilityRegistry,
  createStorage,
  createSystemInfo,
  detectBrowserSystemInfo,
  type FileCapability,
  type ImageCapability,
  type PickedMedia,
  type PickMediaOptions,
  type PlatformAdapter,
  type ShareCapability,
  type StorageDriver,
  type VideoCapability,
} from '@moruteaven/mocha-core';

/**
 * 媒体选取：`<input type="file">` + blob URL。
 *
 * 图片与视频共用这段逻辑，两者在 Web 端唯一的差异就是 `accept`——桌面浏览器
 * 两者都进文件选择器，移动端则由系统把它映射成「照片图库 / 相册」。
 * 返回的 `url` 是 blob URL，调用方用完必须调 `dispose()` 释放。
 */
function pickFromInput(
  accept: string,
  { multiple = false, max = 7 }: PickMediaOptions = {},
): Promise<PickedMedia[] | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    if (multiple) input.multiple = true;
    input.style.display = 'none';
    document.body.appendChild(input);

    const cleanup = () => {
      input.onchange = null;
      input.oncancel = null;
      input.remove();
    };

    input.onchange = () => {
      // 必须在移除 input 前取快照，否则 files 会随元素失效
      const files = Array.from(input.files ?? []).slice(0, multiple ? max : 1);
      cleanup();
      if (files.length === 0) {
        resolve(null);
        return;
      }
      resolve(
        files.map((file) => {
          const url = URL.createObjectURL(file);
          return {
            name: file.name,
            url,
            // 部分系统给不出 MIME，退成二进制类型而不是编一个 image/jpeg
            mime: file.type || 'application/octet-stream',
            size: file.size,
            dispose: () => URL.revokeObjectURL(url),
          };
        }),
      );
    };
    // Chrome 113+ 有 cancel 事件；更早的浏览器取消时不会触发 change
    input.oncancel = () => {
      cleanup();
      resolve(null);
    };

    input.click();
  });
}

const image: ImageCapability = {
  id: 'image',
  pickImage: (options) => pickFromInput('image/*', options),
};

const video: VideoCapability = {
  id: 'video',
  pickVideo: (options) => pickFromInput('video/*', options),
};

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

/**
 * 分享能力：走系统分享面板（Web Share API Level 2，能分享文件）。
 * 只有安全上下文 + 浏览器支持文件分享时才真正可用；不支持就抛错，
 * 不偷偷退化成下载——否则用户点「分享」会莫名其妙得到个下载文件。
 */
const share: ShareCapability = {
  id: 'share',
  async shareTextFile({ name, content, mime = 'text/plain;charset=utf-8' }) {
    const payload = new File([content], name, { type: mime });
    if (!navigator.share || !navigator.canShare?.({ files: [payload] })) {
      throw new Error('当前浏览器不支持分享文件');
    }
    try {
      await navigator.share({ files: [payload], title: name });
      return true;
    } catch (error: unknown) {
      // 用户点了取消：正常返回 false，不算失败
      if (error instanceof DOMException && error.name === 'AbortError') return false;
      throw error;
    }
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
    image,
    share,
    video,
    // 浏览器内核宿主（含鸿蒙 ArkWeb 与 Tauri 的 WebView 兜底）：Client Hints 优先，UA 兜底
    systemInfo: createSystemInfo(() => detectBrowserSystemInfo()),
  }),
  now: () => Date.now(),
};
